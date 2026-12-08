-- Persisted split-tender allocations and exact cash drawer accounting.
-- Additive migration. Checkout writes remain behind service-role-only RPCs.

alter table public.pos_transactions
  drop constraint if exists pos_transactions_payment_method_check;
alter table public.pos_transactions
  add constraint pos_transactions_payment_method_check
  check (payment_method in ('cash', 'card', 'transfer', 'other', 'split'));

create unique index if not exists pos_transactions_tenant_id_uidx
  on public.pos_transactions (barbershop_id, id);

create table if not exists public.pos_transaction_payments (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete restrict,
  transaction_id uuid not null,
  payment_method text not null,
  amount numeric(12,2) not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint pos_transaction_payments_method_check
    check (payment_method in ('cash', 'card', 'transfer', 'other')),
  constraint pos_transaction_payments_amount_check check (amount >= 0),
  constraint pos_transaction_payments_transaction_method_uidx unique (transaction_id, payment_method),
  constraint pos_transaction_payments_transaction_fkey
    foreign key (barbershop_id, transaction_id)
    references public.pos_transactions(barbershop_id, id) on delete restrict
);
create index if not exists pos_transaction_payments_tenant_transaction_idx
  on public.pos_transaction_payments (barbershop_id, transaction_id);

insert into public.pos_transaction_payments (
  barbershop_id, transaction_id, payment_method, amount, created_by
)
select barbershop_id, id, payment_method, total, created_by
from public.pos_transactions
where payment_method in ('cash', 'card', 'transfer', 'other')
on conflict (transaction_id, payment_method) do nothing;

alter table public.pos_transaction_payments enable row level security;
revoke all on table public.pos_transaction_payments from public, anon, authenticated, service_role;
grant select on table public.pos_transaction_payments to service_role;

create or replace function public.prevent_pos_transaction_payment_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception using errcode = '55000',
    message = 'POS transaction payment allocations are immutable';
end;
$$;

drop trigger if exists pos_transaction_payments_append_only on public.pos_transaction_payments;
create trigger pos_transaction_payments_append_only
before update or delete on public.pos_transaction_payments
for each row execute function public.prevent_pos_transaction_payment_mutation();

revoke all on function public.prevent_pos_transaction_payment_mutation() from public, anon, authenticated;
grant execute on function public.prevent_pos_transaction_payment_mutation() to service_role;

create or replace function public.create_pos_transaction_atomic(
  p_barbershop_id uuid,
  p_location_id uuid,
  p_client_id uuid,
  p_appointment_id uuid,
  p_payment_method text,
  p_discount numeric,
  p_created_by uuid,
  p_items jsonb
)
returns public.pos_transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transaction public.pos_transactions;
  v_item jsonb;
  v_product public.inventory_products;
  v_service public.services;
  v_product_id uuid;
  v_service_id uuid;
  v_quantity numeric;
  v_unit_price numeric;
  v_expected_price numeric;
  v_description text;
  v_subtotal numeric := 0;
  v_discount numeric := greatest(coalesce(p_discount, 0), 0);
  v_total numeric;
begin
  if p_payment_method not in ('cash', 'card', 'transfer', 'other', 'split') then
    raise exception using errcode = '22023', message = 'Invalid payment method';
  end if;

  if p_created_by is null then
    raise exception using errcode = '22023', message = 'Created by is required';
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100 then
    raise exception using errcode = '22023', message = 'At least one POS item is required';
  end if;

  if p_location_id is not null and not exists (
    select 1 from public.locations l
    where l.id = p_location_id and l.parent_barbershop_id = p_barbershop_id
  ) then
    raise exception using errcode = '42501', message = 'Location does not belong to this barbershop';
  end if;

  if p_client_id is not null and not exists (
    select 1 from public.users u
    where u.id = p_client_id and u.barbershop_id = p_barbershop_id
  ) then
    raise exception using errcode = '42501', message = 'Client does not belong to this barbershop';
  end if;

  if p_appointment_id is not null and not exists (
    select 1 from public.appointments a
    where a.id = p_appointment_id and a.barbershop_id = p_barbershop_id
  ) then
    raise exception using errcode = '42501', message = 'Appointment does not belong to this barbershop';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_product_id := nullif(v_item->>'productId', '')::uuid;
    v_service_id := nullif(v_item->>'serviceId', '')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;
    v_unit_price := (v_item->>'unitPrice')::numeric;
    v_description := left(trim(coalesce(v_item->>'description', '')), 200);

    if (v_product_id is null and v_service_id is null) or (v_product_id is not null and v_service_id is not null) then
      raise exception using errcode = '22023', message = 'Each POS item must reference exactly one product or service';
    end if;

    if v_quantity is null or v_quantity <= 0 or v_quantity > 100000 then
      raise exception using errcode = '22023', message = 'Invalid item quantity';
    end if;

    if v_unit_price is null or v_unit_price < 0 then
      raise exception using errcode = '22023', message = 'Invalid item price';
    end if;

    if v_description = '' then
      raise exception using errcode = '22023', message = 'Item description is required';
    end if;

    if v_product_id is not null then
      select * into v_product
      from public.inventory_products
      where id = v_product_id and barbershop_id = p_barbershop_id and active = true
      for update;

      if not found then
        raise exception using errcode = '42501', message = 'Product does not belong to this barbershop';
      end if;

      v_expected_price := v_product.unit_price;

      if round(v_unit_price, 2) <> round(v_expected_price, 2) then
        raise exception using errcode = '22023', message = 'Product price changed; refresh the POS';
      end if;

      if v_product.stock_quantity < v_quantity then
        raise exception using errcode = 'P0001', message = format('Insufficient stock for product %s', v_product.name);
      end if;
    else
      select s.* into v_service
      from public.services s
      where s.id = v_service_id and s.barbershop_id = p_barbershop_id;

      if not found then
        raise exception using errcode = '42501', message = 'Service does not belong to this barbershop';
      end if;

      v_expected_price := v_service.price;

      if round(v_unit_price, 2) <> round(v_expected_price, 2) then
        raise exception using errcode = '22023', message = 'Service price changed; refresh the POS';
      end if;
    end if;

    v_subtotal := v_subtotal + round(v_quantity * v_expected_price, 2);
  end loop;

  v_subtotal := round(v_subtotal, 2);
  v_discount := least(v_discount, v_subtotal);
  v_total := round(v_subtotal - v_discount, 2);

  insert into public.pos_transactions (
    barbershop_id, location_id, client_id, appointment_id,
    subtotal, discount, total, payment_method, status, created_by
  ) values (
    p_barbershop_id, p_location_id, p_client_id, p_appointment_id,
    v_subtotal, v_discount, v_total, p_payment_method, 'completed', p_created_by
  ) returning * into v_transaction;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_product_id := nullif(v_item->>'productId', '')::uuid;
    v_service_id := nullif(v_item->>'serviceId', '')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;
    v_unit_price := (v_item->>'unitPrice')::numeric;
    v_description := left(trim(coalesce(v_item->>'description', '')), 200);

    insert into public.pos_transaction_items (
      transaction_id, product_id, service_id, description, quantity, unit_price
    ) values (
      v_transaction.id, v_product_id, v_service_id, v_description, v_quantity, v_unit_price
    );

    if v_product_id is not null then
      update public.inventory_products
      set stock_quantity = stock_quantity - v_quantity,
          updated_at = now()
      where id = v_product_id and barbershop_id = p_barbershop_id;

      insert into public.inventory_movements (
        product_id, barbershop_id, quantity, reason, reference_id, created_by
      ) values (
        v_product_id, p_barbershop_id, -v_quantity, 'sale', v_transaction.id, p_created_by
      );
    end if;
  end loop;

  return v_transaction;
end;
$$;

revoke all on function public.create_pos_transaction_atomic(uuid, uuid, uuid, uuid, text, numeric, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_pos_transaction_atomic(uuid, uuid, uuid, uuid, text, numeric, uuid, jsonb)
  to service_role;

create or replace function public.create_pos_transaction_with_cash_session_and_payments_atomic(
  p_barbershop_id uuid, p_location_id uuid, p_client_id uuid,
  p_appointment_id uuid, p_payment_method text, p_discount numeric,
  p_created_by uuid, p_items jsonb, p_cash_session_id uuid,
  p_idempotency_key uuid, p_payment_allocations jsonb
)
returns public.pos_transactions
language plpgsql security definer set search_path = public
as $$
declare
  v_session public.pos_cash_sessions;
  v_transaction public.pos_transactions;
  v_allocation jsonb;
  v_method text;
  v_amount numeric;
  v_total_allocated numeric(12,2) := 0;
  v_cash_amount numeric(12,2) := 0;
  v_request_fingerprint text;
  v_canonical_payments jsonb;
  v_seen_methods text[] := array[]::text[];
begin
  if p_cash_session_id is null or p_idempotency_key is null
    or p_barbershop_id is null or p_created_by is null then
    raise exception using errcode = '22023', message = 'An open cash session and idempotency key are required';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array'
    or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 100 then
    raise exception using errcode = '22023', message = 'A sale must contain between 1 and 100 items';
  end if;

  -- Serialize the same tenant/key pair even when concurrent retries target
  -- different cash sessions; the second request then reads the committed row.
  perform pg_advisory_xact_lock(
    hashtextextended(p_barbershop_id::text || ':' || p_idempotency_key::text, 0)
  );

  if p_payment_method = 'split' then
    if jsonb_typeof(p_payment_allocations) is distinct from 'array'
      or jsonb_array_length(p_payment_allocations) < 2
      or jsonb_array_length(p_payment_allocations) > 4 then
      raise exception using errcode = '22023', message = 'Split tender requires between two and four payment allocations';
    end if;
    for v_allocation in select value from jsonb_array_elements(p_payment_allocations) loop
      if jsonb_typeof(v_allocation) is distinct from 'object'
        or exists (
          select 1 from jsonb_object_keys(v_allocation) as allocation_key(key)
          where key not in ('method', 'amount')
        ) then
        raise exception using errcode = '22023', message = 'Split payment allocation contains unsupported fields';
      end if;
      v_method := v_allocation->>'method';
      if v_method is null or v_method not in ('cash', 'card', 'transfer', 'other') then
        raise exception using errcode = '22023', message = 'Split payment method is invalid';
      end if;
      if v_method = any(v_seen_methods) then
        raise exception using errcode = '22023', message = 'Split payment methods must be distinct';
      end if;
      if jsonb_typeof(v_allocation->'amount') is distinct from 'number' then
        raise exception using errcode = '22023', message = 'Split payment amount must be a JSON number';
      end if;
      v_amount := (v_allocation->>'amount')::numeric;
      if v_amount <= 0 or v_amount >= 10000000000 or v_amount <> round(v_amount, 2) then
        raise exception using errcode = '22023', message = 'Split payment amount must be positive and have at most two decimal places';
      end if;
      v_seen_methods := array_append(v_seen_methods, v_method);
      v_total_allocated := v_total_allocated + v_amount;
      if v_method = 'cash' then v_cash_amount := v_cash_amount + v_amount; end if;
    end loop;
    select jsonb_agg(
      jsonb_build_object('method', allocation->>'method', 'amount', (allocation->>'amount')::numeric)
      order by allocation->>'method'
    )
    into v_canonical_payments
    from jsonb_array_elements(p_payment_allocations) as submitted(allocation);
  else
    if p_payment_method not in ('cash', 'card', 'transfer', 'other')
      or p_payment_allocations is not null then
      raise exception using errcode = '22023', message = 'Invalid POS payment details';
    end if;
    v_canonical_payments := jsonb_build_array(jsonb_build_object('method', p_payment_method));
  end if;

  select md5(jsonb_build_object(
    'location_id', p_location_id,
    'client_id', p_client_id,
    'appointment_id', p_appointment_id,
    'payment_method', p_payment_method,
    'payment_allocations', v_canonical_payments,
    'created_by', p_created_by,
    'discount', round(greatest(coalesce(p_discount, 0), 0), 2),
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'product_id', nullif(submitted.item->>'productId', '')::uuid,
          'service_id', nullif(submitted.item->>'serviceId', '')::uuid,
          'description', left(trim(coalesce(submitted.item->>'description', '')), 200),
          'quantity', (submitted.item->>'quantity')::numeric,
          'unit_price', (submitted.item->>'unitPrice')::numeric
        )
        order by
          coalesce(nullif(submitted.item->>'productId', '')::uuid::text, ''),
          coalesce(nullif(submitted.item->>'serviceId', '')::uuid::text, ''),
          left(trim(coalesce(submitted.item->>'description', '')), 200),
          (submitted.item->>'quantity')::numeric,
          (submitted.item->>'unitPrice')::numeric
      )
      from jsonb_array_elements(p_items) as submitted(item)
    ), '[]'::jsonb)
  )::text) into v_request_fingerprint;

  select * into v_transaction from public.pos_transactions
  where barbershop_id = p_barbershop_id and idempotency_key = p_idempotency_key;
  if found then
    if v_transaction.cash_session_id is distinct from p_cash_session_id
      or v_transaction.idempotency_fingerprint is distinct from v_request_fingerprint then
      raise exception using errcode = '22023', message = 'Idempotency key was already used for a different cash session, sale payload or payment allocation';
    end if;
    return v_transaction;
  end if;

  select * into v_session from public.pos_cash_sessions
  where id = p_cash_session_id and barbershop_id = p_barbershop_id for update;
  if not found then
    raise exception using errcode = '42501', message = 'Cash session does not belong to this barbershop';
  end if;
  if v_session.status <> 'open' then
    raise exception using errcode = '55000', message = 'Cash session is already closed';
  end if;
  if v_session.location_id is distinct from p_location_id then
    raise exception using errcode = '42501', message = 'Cash session location does not match the sale location';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_items) as submitted(item)
    join public.inventory_products product
      on product.id = nullif(submitted.item->>'productId', '')::uuid
    where product.barbershop_id = p_barbershop_id
      and product.location_id is not null
      and product.location_id is distinct from p_location_id
  ) then
    raise exception using errcode = '42501', message = 'Product stock belongs to a different location';
  end if;

  select * into v_transaction from public.pos_transactions
  where barbershop_id = p_barbershop_id and idempotency_key = p_idempotency_key;
  if found then
    if v_transaction.cash_session_id is distinct from p_cash_session_id
      or v_transaction.idempotency_fingerprint is distinct from v_request_fingerprint then
      raise exception using errcode = '22023', message = 'Idempotency key was already used for a different cash session, sale payload or payment allocation';
    end if;
    return v_transaction;
  end if;

  v_transaction := public.create_pos_transaction_atomic(
    p_barbershop_id, p_location_id, p_client_id, p_appointment_id,
    p_payment_method, p_discount, p_created_by, p_items
  );

  if p_payment_method = 'split' then
    if v_transaction.total <= 0 or v_total_allocated <> v_transaction.total then
      raise exception using errcode = '22023', message = 'Split payment allocations must exactly match the sale total';
    end if;
    for v_allocation in select value from jsonb_array_elements(p_payment_allocations) loop
      insert into public.pos_transaction_payments (
        barbershop_id, transaction_id, payment_method, amount, created_by
      ) values (
        p_barbershop_id, v_transaction.id, v_allocation->>'method',
        (v_allocation->>'amount')::numeric, p_created_by
      );
    end loop;
  else
    insert into public.pos_transaction_payments (
      barbershop_id, transaction_id, payment_method, amount, created_by
    ) values (
      p_barbershop_id, v_transaction.id, p_payment_method, v_transaction.total, p_created_by
    );
    if p_payment_method = 'cash' then v_cash_amount := v_transaction.total; end if;
  end if;

  update public.pos_transactions
  set cash_session_id = p_cash_session_id,
      idempotency_key = p_idempotency_key,
      idempotency_fingerprint = v_request_fingerprint
  where id = v_transaction.id returning * into v_transaction;

  if v_cash_amount > 0 then
    insert into public.pos_cash_movements (
      barbershop_id, cash_session_id, movement_type, amount,
      pos_transaction_id, created_by, idempotency_key
    ) values (
      p_barbershop_id, p_cash_session_id, 'cash_sale', v_cash_amount,
      v_transaction.id, p_created_by, p_idempotency_key
    );
  end if;
  return v_transaction;
end;
$$;

create or replace function public.create_pos_transaction_with_cash_session_atomic(
  p_barbershop_id uuid, p_location_id uuid, p_client_id uuid,
  p_appointment_id uuid, p_payment_method text, p_discount numeric,
  p_created_by uuid, p_items jsonb, p_cash_session_id uuid, p_idempotency_key uuid
)
returns public.pos_transactions
language plpgsql security definer set search_path = public
as $$
begin
  return public.create_pos_transaction_with_cash_session_and_payments_atomic(
    p_barbershop_id, p_location_id, p_client_id, p_appointment_id,
    p_payment_method, p_discount, p_created_by, p_items,
    p_cash_session_id, p_idempotency_key, null
  );
end;
$$;

create or replace function public.reverse_pos_transaction_with_cash_session_atomic(
  p_transaction_id uuid,
  p_barbershop_id uuid,
  p_user_id uuid,
  p_mode text,
  p_cash_session_id uuid,
  p_idempotency_key uuid,
  p_reason text
)
returns public.pos_transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transaction public.pos_transactions;
  v_session public.pos_cash_sessions;
  v_expected_cash numeric(12,2);
  v_cash_refund_amount numeric(12,2) := 0;
begin
  if p_transaction_id is null
    or p_mode is null
    or p_barbershop_id is null
    or p_user_id is null
    or p_cash_session_id is null
    or p_idempotency_key is null
    or p_reason is null
    or char_length(trim(p_reason)) < 3
    or char_length(trim(p_reason)) > 300
    or p_mode not in ('refund', 'void')
  then
    raise exception using errcode = '22023', message = 'Invalid POS reversal details';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(p_barbershop_id::text || ':reverse:' || p_idempotency_key::text, 0)
  );

  select * into v_transaction
  from public.pos_transactions
  where barbershop_id = p_barbershop_id
    and reversal_idempotency_key = p_idempotency_key;

  if found then
    if v_transaction.id <> p_transaction_id
      or v_transaction.reversal_cash_session_id is distinct from p_cash_session_id
      or v_transaction.status is distinct from
        (case when p_mode = 'void' then 'void' else 'refunded' end)
      or v_transaction.reversal_reason is distinct from trim(p_reason)
    then
      raise exception using errcode = '22023', message = 'Reversal idempotency key was already used for a different transaction or cash session';
    end if;
    return v_transaction;
  end if;

  select * into v_transaction
  from public.pos_transactions
  where id = p_transaction_id
    and barbershop_id = p_barbershop_id
  for update;

  if not found then
    raise exception using errcode = '42501', message = 'Transaction does not belong to this barbershop';
  end if;

  -- Recheck after acquiring the transaction row lock so concurrent retries
  -- with the same idempotency key return the already-committed reversal.
  select * into v_transaction
  from public.pos_transactions
  where barbershop_id = p_barbershop_id
    and reversal_idempotency_key = p_idempotency_key;

  if found then
    if v_transaction.id <> p_transaction_id
      or v_transaction.reversal_cash_session_id is distinct from p_cash_session_id
      or v_transaction.status is distinct from
        (case when p_mode = 'void' then 'void' else 'refunded' end)
      or v_transaction.reversal_reason is distinct from trim(p_reason)
    then
      raise exception using errcode = '22023', message = 'Reversal idempotency key was already used for a different transaction, session, mode or reason';
    end if;
    return v_transaction;
  end if;

  if v_transaction.status <> 'completed' then
    raise exception using errcode = '40901', message = 'Only completed transactions can be refunded or voided';
  end if;

  select * into v_session
  from public.pos_cash_sessions
  where id = p_cash_session_id
    and barbershop_id = p_barbershop_id
  for update;

  if not found then
    raise exception using errcode = '42501', message = 'Cash session does not belong to this barbershop';
  end if;
  if v_session.status <> 'open' then
    raise exception using errcode = '55000', message = 'Cash session is already closed';
  end if;

  if v_transaction.location_id is distinct from v_session.location_id then
    raise exception using errcode = '42501', message = 'Cash session location does not match the transaction location';
  end if;

  select coalesce(sum(amount), 0)
  into v_cash_refund_amount
  from public.pos_transaction_payments
  where transaction_id = v_transaction.id
    and barbershop_id = p_barbershop_id
    and payment_method = 'cash';

  if v_cash_refund_amount > 0 then
    select
      v_session.opening_float
      + coalesce(sum(
          case
            when movement_type in ('cash_sale', 'cash_in') then amount
            when movement_type in ('cash_out', 'cash_refund') then -amount
            else 0
          end
        ), 0)
    into v_expected_cash
    from public.pos_cash_movements
    where cash_session_id = p_cash_session_id;

    if v_expected_cash < v_cash_refund_amount then
      raise exception using errcode = '22023', message = 'Cash refund exceeds the expected drawer balance';
    end if;
  end if;

  v_transaction := public.refund_pos_transaction_atomic(
    p_transaction_id,
    p_barbershop_id,
    p_user_id,
    p_mode
  );

  update public.pos_transactions
  set reversal_idempotency_key = p_idempotency_key,
      reversal_cash_session_id = p_cash_session_id,
      reversal_reason = trim(p_reason),
      reversed_by = p_user_id,
      reversed_at = now()
  where id = p_transaction_id
  returning * into v_transaction;

  if v_cash_refund_amount > 0 then
    insert into public.pos_cash_movements (
      barbershop_id,
      cash_session_id,
      movement_type,
      amount,
      reason,
      pos_transaction_id,
      created_by,
      idempotency_key
    )
    values (
      p_barbershop_id,
      p_cash_session_id,
      'cash_refund',
      v_cash_refund_amount,
      trim(p_reason),
      v_transaction.id,
      p_user_id,
      p_idempotency_key
    );
  end if;

  return v_transaction;
end;
$$;

revoke all on function public.create_pos_transaction_with_cash_session_and_payments_atomic(uuid, uuid, uuid, uuid, text, numeric, uuid, jsonb, uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_pos_transaction_with_cash_session_and_payments_atomic(uuid, uuid, uuid, uuid, text, numeric, uuid, jsonb, uuid, uuid, jsonb)
  to service_role;
revoke all on function public.create_pos_transaction_with_cash_session_atomic(uuid, uuid, uuid, uuid, text, numeric, uuid, jsonb, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.create_pos_transaction_with_cash_session_atomic(uuid, uuid, uuid, uuid, text, numeric, uuid, jsonb, uuid, uuid)
  to service_role;
revoke all on function public.reverse_pos_transaction_with_cash_session_atomic(uuid, uuid, uuid, text, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.reverse_pos_transaction_with_cash_session_atomic(uuid, uuid, uuid, text, uuid, uuid, text)
  to service_role;
