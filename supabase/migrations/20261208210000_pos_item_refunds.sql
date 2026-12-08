-- Auditable, idempotent item-level POS refunds.
-- Each refund locks the original transaction and sale lines, apportions the
-- original discount deterministically, validates the original tender limits,
-- restores only returned product quantities and records only cash actually paid.

create unique index if not exists pos_transaction_items_transaction_id_uidx
  on public.pos_transaction_items (transaction_id, id);

create unique index if not exists pos_cash_sessions_tenant_id_uidx
  on public.pos_cash_sessions (barbershop_id, id);

create table if not exists public.pos_transaction_refunds (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete restrict,
  transaction_id uuid not null,
  cash_session_id uuid not null references public.pos_cash_sessions(id) on delete restrict,
  idempotency_key uuid not null,
  request_fingerprint text not null,
  reason text not null check (char_length(reason) between 3 and 300),
  refund_total numeric(12,2) not null check (refund_total >= 0),
  status text not null default 'completed' check (status = 'completed'),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint pos_transaction_refunds_tenant_id_uidx unique (barbershop_id, id),
  constraint pos_transaction_refunds_tenant_id_transaction_uidx unique (barbershop_id, id, transaction_id),
  constraint pos_transaction_refunds_cash_session_fkey
    foreign key (barbershop_id, cash_session_id)
    references public.pos_cash_sessions(barbershop_id, id) on delete restrict,
  constraint pos_transaction_refunds_transaction_fkey
    foreign key (barbershop_id, transaction_id)
    references public.pos_transactions(barbershop_id, id) on delete restrict
);

create unique index if not exists pos_transaction_refunds_tenant_idempotency_uidx
  on public.pos_transaction_refunds (barbershop_id, idempotency_key);
create index if not exists pos_transaction_refunds_transaction_created_idx
  on public.pos_transaction_refunds (barbershop_id, transaction_id, created_at desc);

create table if not exists public.pos_transaction_refund_items (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null,
  refund_id uuid not null,
  transaction_id uuid not null,
  transaction_item_id uuid not null,
  quantity numeric(12,3) not null check (quantity > 0),
  amount numeric(12,2) not null check (amount >= 0),
  created_at timestamptz not null default now(),
  constraint pos_transaction_refund_items_refund_fkey
    foreign key (barbershop_id, refund_id, transaction_id)
    references public.pos_transaction_refunds(barbershop_id, id, transaction_id) on delete restrict,
  constraint pos_transaction_refund_items_sale_item_fkey
    foreign key (transaction_id, transaction_item_id)
    references public.pos_transaction_items(transaction_id, id) on delete restrict,
  constraint pos_transaction_refund_items_once_per_refund_uidx
    unique (refund_id, transaction_item_id)
);
create index if not exists pos_transaction_refund_items_sale_item_idx
  on public.pos_transaction_refund_items (transaction_item_id, refund_id);

create table if not exists public.pos_transaction_refund_payments (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null,
  refund_id uuid not null,
  transaction_id uuid not null,
  payment_method text not null check (payment_method in ('cash', 'card', 'transfer', 'other')),
  amount numeric(12,2) not null check (amount > 0),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint pos_transaction_refund_payments_refund_fkey
    foreign key (barbershop_id, refund_id, transaction_id)
    references public.pos_transaction_refunds(barbershop_id, id, transaction_id) on delete restrict,
  constraint pos_transaction_refund_payments_once_per_method_uidx
    unique (refund_id, payment_method)
);
create index if not exists pos_transaction_refund_payments_sale_method_idx
  on public.pos_transaction_refund_payments (barbershop_id, transaction_id, payment_method);

alter table public.pos_transaction_refunds enable row level security;
alter table public.pos_transaction_refund_items enable row level security;
alter table public.pos_transaction_refund_payments enable row level security;
revoke all on table public.pos_transaction_refunds, public.pos_transaction_refund_items,
  public.pos_transaction_refund_payments from public, anon, authenticated;
grant select, insert on table public.pos_transaction_refunds to service_role;
grant select, insert on table public.pos_transaction_refund_items to service_role;
grant select, insert on table public.pos_transaction_refund_payments to service_role;

create or replace function public.prevent_pos_transaction_refund_mutation()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  raise exception using errcode = '55000', message = 'POS refund records are immutable';
end;
$$;

drop trigger if exists pos_transaction_refunds_append_only on public.pos_transaction_refunds;
create trigger pos_transaction_refunds_append_only
before update or delete on public.pos_transaction_refunds
for each row execute function public.prevent_pos_transaction_refund_mutation();
drop trigger if exists pos_transaction_refund_items_append_only on public.pos_transaction_refund_items;
create trigger pos_transaction_refund_items_append_only
before update or delete on public.pos_transaction_refund_items
for each row execute function public.prevent_pos_transaction_refund_mutation();
drop trigger if exists pos_transaction_refund_payments_append_only on public.pos_transaction_refund_payments;
create trigger pos_transaction_refund_payments_append_only
before update or delete on public.pos_transaction_refund_payments
for each row execute function public.prevent_pos_transaction_refund_mutation();

revoke all on function public.prevent_pos_transaction_refund_mutation() from public, anon, authenticated;
grant execute on function public.prevent_pos_transaction_refund_mutation() to service_role;

create or replace function public.refund_pos_transaction_atomic(
  p_transaction_id uuid,
  p_barbershop_id uuid,
  p_user_id uuid,
  p_mode text default 'refund'
)
returns public.pos_transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transaction public.pos_transactions;
  v_item record;
  v_product public.inventory_products;
  v_target_status text;
begin
  if p_transaction_id is null or p_barbershop_id is null or p_user_id is null then
    raise exception using errcode = '22023', message = 'Transaction, barbershop and user are required';
  end if;

  if p_mode not in ('refund', 'void') then
    raise exception using errcode = '22023', message = 'Invalid POS reversal mode';
  end if;

  select * into v_transaction
  from public.pos_transactions
  where id = p_transaction_id
    and barbershop_id = p_barbershop_id
  for update;

  if not found then
    raise exception using errcode = '42501', message = 'Transaction does not belong to this barbershop';
  end if;

  if exists (
    select 1
    from public.pos_transaction_refunds refund
    where refund.barbershop_id = p_barbershop_id
      and refund.transaction_id = p_transaction_id
  ) then
    raise exception using errcode = '40902',
      message = 'Transaction has item-level refunds; use the item refund workflow';
  end if;

  if v_transaction.status <> 'completed' then
    raise exception using errcode = '40901', message = 'Only completed transactions can be refunded or voided';
  end if;

  for v_item in
    select i.*
    from public.pos_transaction_items i
    where i.transaction_id = v_transaction.id
      and i.product_id is not null
    order by i.product_id
  loop
    select * into v_product
    from public.inventory_products
    where id = v_item.product_id
      and barbershop_id = p_barbershop_id
    for update;

    if not found then
      raise exception using errcode = '42501', message = 'POS product does not belong to this barbershop';
    end if;

    update public.inventory_products
    set stock_quantity = stock_quantity + v_item.quantity,
        updated_at = now()
    where id = v_item.product_id
      and barbershop_id = p_barbershop_id;

    insert into public.inventory_movements (
      product_id, barbershop_id, quantity, reason, reference_id, created_by
    ) values (
      v_item.product_id, p_barbershop_id, v_item.quantity, 'return', v_transaction.id, p_user_id
    );
  end loop;

  v_target_status := case when p_mode = 'void' then 'void' else 'refunded' end;

  update public.pos_transactions
  set status = v_target_status
  where id = v_transaction.id
  returning * into v_transaction;

  return v_transaction;
end;
$$;

revoke all on function public.refund_pos_transaction_atomic(uuid, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.refund_pos_transaction_atomic(uuid, uuid, uuid, text)
  to service_role;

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

  if exists (
    select 1
    from public.pos_transaction_refunds refund
    where refund.barbershop_id = p_barbershop_id
      and refund.transaction_id = p_transaction_id
  ) then
    raise exception using errcode = '40902',
      message = 'Transaction has item-level refunds; use the item refund workflow';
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

revoke all on function public.reverse_pos_transaction_with_cash_session_atomic(uuid, uuid, uuid, text, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.reverse_pos_transaction_with_cash_session_atomic(uuid, uuid, uuid, text, uuid, uuid, text)
  to service_role;

create or replace function public.refund_pos_transaction_items_atomic(
  p_transaction_id uuid,
  p_barbershop_id uuid,
  p_user_id uuid,
  p_cash_session_id uuid,
  p_idempotency_key uuid,
  p_reason text,
  p_items jsonb,
  p_payments jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transaction public.pos_transactions;
  v_session public.pos_cash_sessions;
  v_item public.pos_transaction_items;
  v_product_id uuid;
  v_product record;
  v_submission jsonb;
  v_payment jsonb;
  v_refund_id uuid := gen_random_uuid();
  v_refund_total_cents bigint := 0;
  v_cash_refund_cents bigint := 0;
  v_payment_total_cents bigint := 0;
  v_paid_cents bigint;
  v_already_refunded_cents bigint;
  v_amount_cents bigint;
  v_subtotal_cents bigint;
  v_discount_cents bigint;
  v_gross_before_cents bigint;
  v_gross_line_cents bigint;
  v_discount_before_cents bigint;
  v_discount_after_cents bigint;
  v_net_line_cents bigint;
  v_returned_quantity numeric(12,3);
  v_next_returned_quantity numeric(12,3);
  v_previous_amount_cents bigint;
  v_target_amount_cents bigint;
  v_line_refund_cents bigint;
  v_expected_cash numeric(12,2);
  v_cash_refund_amount numeric(12,2);
  v_request_fingerprint text;
  v_canonical_items jsonb;
  v_canonical_payments jsonb;
  v_computed_items jsonb := '[]'::jsonb;
  v_existing public.pos_transaction_refunds;
  v_seen_items uuid[] := array[]::uuid[];
  v_seen_methods text[] := array[]::text[];
  v_method text;
  v_status text;
  v_all_items_returned boolean;
begin
  if p_transaction_id is null or p_barbershop_id is null
    or p_user_id is null or p_cash_session_id is null
    or p_idempotency_key is null
    or p_reason is null or char_length(trim(p_reason)) < 3
    or char_length(trim(p_reason)) > 300 then
    raise exception using errcode = '22023', message = 'Invalid item refund details';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Refund items must be an array';
  end if;
  if jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 100 then
    raise exception using errcode = '22023', message = 'A refund must contain between 1 and 100 items';
  end if;
  if jsonb_typeof(p_payments) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Refund payments must be an array';
  end if;
  if jsonb_array_length(p_payments) > 4 then
    raise exception using errcode = '22023', message = 'Refund payments must contain at most four methods';
  end if;

  -- Validate and canonicalize item-return inputs before fingerprinting.
  for v_submission in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_submission) is distinct from 'object' then
      raise exception using errcode = '22023', message = 'Refund item must be an object';
    end if;
    if exists (
      select 1 from jsonb_object_keys(v_submission) as input_key(key)
      where key not in ('transactionItemId', 'quantity')
    ) then
      raise exception using errcode = '22023', message = 'Refund item contains unsupported fields';
    end if;
    if coalesce(v_submission->>'transactionItemId', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
    if (v_submission->>'quantity')::numeric <= 0
      or (v_submission->>'quantity')::numeric > 100000
      or (v_submission->>'quantity')::numeric <> round((v_submission->>'quantity')::numeric, 3) then
      raise exception using errcode = '22023', message = 'Refund quantity must be positive with at most three decimal places';
    end if;
    if (v_submission->>'transactionItemId')::uuid = any(v_seen_items) then
      raise exception using errcode = '22023', message = 'A transaction item can only appear once per refund';
    end if;
    v_seen_items := array_append(v_seen_items, (v_submission->>'transactionItemId')::uuid);
  end loop;

  for v_payment in select value from jsonb_array_elements(p_payments) loop
    if jsonb_typeof(v_payment) is distinct from 'object' then
      raise exception using errcode = '22023', message = 'Refund payment must be an object';
    end if;
    if exists (
      select 1 from jsonb_object_keys(v_payment) as input_key(key)
      where key not in ('method', 'amount')
    ) then
      raise exception using errcode = '22023', message = 'Refund payment contains unsupported fields';
    end if;
    v_method := v_payment->>'method';
    if v_method is null or v_method not in ('cash', 'card', 'transfer', 'other') then
      raise exception using errcode = '22023', message = 'Invalid refund payment method';
    end if;
    if v_method = any(v_seen_methods) then
      raise exception using errcode = '22023', message = 'Refund payment methods must be distinct';
    end if;
    if jsonb_typeof(v_payment->'amount') is distinct from 'number' then
      raise exception using errcode = '22023', message = 'Refund payment amount must be a JSON number';
    end if;
    if (v_payment->>'amount')::numeric <= 0
      or (v_payment->>'amount')::numeric >= 10000000000
      or (v_payment->>'amount')::numeric <> round((v_payment->>'amount')::numeric, 2) then
      raise exception using errcode = '22023', message = 'Refund payment amount must be positive and have at most two decimal places';
    end if;
    v_seen_methods := array_append(v_seen_methods, v_method);
  end loop;

  select jsonb_agg(
    jsonb_build_object(
      'transactionItemId', (entry->>'transactionItemId')::uuid,
      'quantity', (entry->>'quantity')::numeric
    ) order by (entry->>'transactionItemId')::uuid
  ) into v_canonical_items
  from jsonb_array_elements(p_items) as submitted(entry);

  select jsonb_agg(
    jsonb_build_object(
      'method', entry->>'method',
      'amount', (entry->>'amount')::numeric
    ) order by entry->>'method'
  ) into v_canonical_payments
  from jsonb_array_elements(p_payments) as submitted(entry);

  v_request_fingerprint := md5(jsonb_build_object(
    'transaction_id', p_transaction_id,
    'cash_session_id', p_cash_session_id,
    'user_id', p_user_id,
    'reason', trim(p_reason),
    'items', coalesce(v_canonical_items, '[]'::jsonb),
    'payments', coalesce(v_canonical_payments, '[]'::jsonb)
  )::text);

  -- Serialize retries for the same tenant/idempotency key.
  perform pg_advisory_xact_lock(
    hashtextextended(p_barbershop_id::text || ':item-refund:' || p_idempotency_key::text, 0)
  );

  select * into v_existing
  from public.pos_transaction_refunds
  where barbershop_id = p_barbershop_id
    and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.transaction_id is distinct from p_transaction_id
      or v_existing.cash_session_id is distinct from p_cash_session_id
      or v_existing.request_fingerprint is distinct from v_request_fingerprint then
      raise exception using errcode = '22023', message = 'Refund idempotency key was already used for a different return';
    end if;
    return jsonb_build_object(
      'refundId', v_existing.id,
      'transactionId', v_existing.transaction_id,
      'amount', v_existing.refund_total,
      'status', v_existing.status,
      'createdAt', v_existing.created_at,
      'idempotentReplay', true
    );
  end if;

  select * into v_transaction
  from public.pos_transactions
  where id = p_transaction_id
    and barbershop_id = p_barbershop_id
  for update;
  if not found then
    raise exception using errcode = '42501', message = 'Transaction does not belong to this barbershop';
  end if;
  if v_transaction.status <> 'completed' then
    raise exception using errcode = '40901', message = 'Only completed transactions can receive item refunds';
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
  if v_session.location_id is distinct from v_transaction.location_id then
    raise exception using errcode = '42501', message = 'Cash session location does not match the transaction location';
  end if;

  v_subtotal_cents := round(v_transaction.subtotal * 100)::bigint;
  v_discount_cents := round(v_transaction.discount * 100)::bigint;

  -- Lock original sale lines and compute the exact net amount returned per
  -- item. Discount is apportioned proportionally using cumulative rounding,
  -- so allocations add up to the exact sale discount with no lost cents.
  for v_submission in
    select value from jsonb_array_elements(v_canonical_items)
    order by (value->>'transactionItemId')::uuid
  loop
    select * into v_item
    from public.pos_transaction_items
    where id = (v_submission->>'transactionItemId')::uuid
      and transaction_id = p_transaction_id
    for update;
    if not found then
      raise exception using errcode = '42501', message = 'Refund item does not belong to this transaction';
    end if;

    v_returned_quantity := coalesce((
      select sum(refund_item.quantity)
      from public.pos_transaction_refund_items refund_item
      join public.pos_transaction_refunds refund
        on refund.id = refund_item.refund_id
       and refund.barbershop_id = refund_item.barbershop_id
      where refund_item.transaction_item_id = v_item.id
        and refund.barbershop_id = p_barbershop_id
    ), 0);
    v_next_returned_quantity := v_returned_quantity + (v_submission->>'quantity')::numeric;
    if v_next_returned_quantity > v_item.quantity then
      raise exception using errcode = '22023', message = 'Refund quantity exceeds the remaining sold quantity';
    end if;

    v_previous_amount_cents := round(coalesce((
      select sum(refund_item.amount)
      from public.pos_transaction_refund_items refund_item
      join public.pos_transaction_refunds refund
        on refund.id = refund_item.refund_id
       and refund.barbershop_id = refund_item.barbershop_id
      where refund_item.transaction_item_id = v_item.id
        and refund.barbershop_id = p_barbershop_id
    ), 0) * 100)::bigint;

    v_gross_before_cents := round(coalesce((
      select sum(round(other_item.total * 100))
      from public.pos_transaction_items other_item
      where other_item.transaction_id = p_transaction_id
        and other_item.id < v_item.id
    ), 0))::bigint;
    v_gross_line_cents := round(v_item.total * 100)::bigint;

    if v_subtotal_cents > 0 then
      v_discount_before_cents := round(
        v_discount_cents::numeric * v_gross_before_cents / v_subtotal_cents,
        0
      )::bigint;
      v_discount_after_cents := round(
        v_discount_cents::numeric * (v_gross_before_cents + v_gross_line_cents) / v_subtotal_cents,
        0
      )::bigint;
    else
      v_discount_before_cents := 0;
      v_discount_after_cents := 0;
    end if;

    v_net_line_cents := v_gross_line_cents
      - (v_discount_after_cents - v_discount_before_cents);
    v_target_amount_cents := round(
      v_net_line_cents::numeric * v_next_returned_quantity / v_item.quantity,
      0
    )::bigint;
    v_line_refund_cents := v_target_amount_cents - v_previous_amount_cents;
    if v_line_refund_cents < 0 then
      raise exception using errcode = '22023', message = 'Refund calculation cannot be negative';
    end if;

    v_refund_total_cents := v_refund_total_cents + v_line_refund_cents;
    v_computed_items := v_computed_items || jsonb_build_array(jsonb_build_object(
      'transactionItemId', v_item.id,
      'quantity', (v_submission->>'quantity')::numeric,
      'amountCents', v_line_refund_cents
    ));
  end loop;

  -- A refund can only be paid back using the methods present on the original
  -- sale, and cumulative refunds for each method cannot exceed the amount paid.
  for v_payment in select value from jsonb_array_elements(v_canonical_payments) loop
    v_method := v_payment->>'method';
    v_amount_cents := round((v_payment->>'amount')::numeric * 100)::bigint;

    select round(payment.amount * 100)::bigint into v_paid_cents
    from public.pos_transaction_payments payment
    where payment.barbershop_id = p_barbershop_id
      and payment.transaction_id = p_transaction_id
      and payment.payment_method = v_method;
    if not found then
      raise exception using errcode = '22023', message = 'Refund method was not used for the original sale';
    end if;

    v_already_refunded_cents := round(coalesce((
      select sum(refund_payment.amount)
      from public.pos_transaction_refund_payments refund_payment
      join public.pos_transaction_refunds refund
        on refund.id = refund_payment.refund_id
       and refund.barbershop_id = refund_payment.barbershop_id
      where refund.barbershop_id = p_barbershop_id
        and refund.transaction_id = p_transaction_id
        and refund_payment.payment_method = v_method
    ), 0) * 100)::bigint;

    if v_amount_cents > v_paid_cents - v_already_refunded_cents then
      raise exception using errcode = '22023', message = 'Refund exceeds the remaining amount paid by this method';
    end if;

    v_payment_total_cents := v_payment_total_cents + v_amount_cents;
    if v_method = 'cash' then v_cash_refund_cents := v_cash_refund_cents + v_amount_cents; end if;
  end loop;

  if v_payment_total_cents <> v_refund_total_cents then
    raise exception using errcode = '22023', message = 'Refund payment allocations must exactly match the calculated item return amount';
  end if;

  v_cash_refund_amount := v_cash_refund_cents / 100.0;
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

  insert into public.pos_transaction_refunds (
    id, barbershop_id, transaction_id, cash_session_id,
    idempotency_key, request_fingerprint, reason,
    refund_total, created_by
  ) values (
    v_refund_id, p_barbershop_id, p_transaction_id, p_cash_session_id,
    p_idempotency_key, v_request_fingerprint, trim(p_reason),
    v_refund_total_cents / 100.0, p_user_id
  );

  -- Lock product rows in a stable order before updating stock.
  for v_product in
    select distinct product.id
    from public.inventory_products product
    join public.pos_transaction_items sale_item
      on sale_item.product_id = product.id
    join jsonb_array_elements(v_computed_items) returned(value)
      on returned.value->>'transactionItemId' = sale_item.id::text
    where sale_item.transaction_id = p_transaction_id
    order by product.id
  loop
    perform 1 from public.inventory_products
    where id = v_product.id and barbershop_id = p_barbershop_id
    for update;
    if not found then
      raise exception using errcode = '42501', message = 'Returned product does not belong to this barbershop';
    end if;
  end loop;

  for v_submission in select value from jsonb_array_elements(v_computed_items) loop
    insert into public.pos_transaction_refund_items (
      barbershop_id, refund_id, transaction_id,
      transaction_item_id, quantity, amount
    ) values (
      p_barbershop_id, v_refund_id, p_transaction_id,
      (v_submission->>'transactionItemId')::uuid,
      (v_submission->>'quantity')::numeric,
      (v_submission->>'amountCents')::bigint / 100.0
    );

    select product_id into v_product_id
    from public.pos_transaction_items
    where id = (v_submission->>'transactionItemId')::uuid
      and transaction_id = p_transaction_id;

    if v_product_id is not null then
      update public.inventory_products
      set stock_quantity = stock_quantity + (v_submission->>'quantity')::numeric,
          updated_at = now()
      where id = v_product_id and barbershop_id = p_barbershop_id;

      if not found then
        raise exception using errcode = '42501', message = 'Returned product does not belong to this barbershop';
      end if;

      insert into public.inventory_movements (
        product_id, barbershop_id, quantity, reason, reference_id, created_by
      ) values (
        v_product_id, p_barbershop_id,
        (v_submission->>'quantity')::numeric,
        'return', v_refund_id, p_user_id
      );
    end if;
  end loop;

  for v_payment in select value from jsonb_array_elements(v_canonical_payments) loop
    insert into public.pos_transaction_refund_payments (
      barbershop_id, refund_id, transaction_id,
      payment_method, amount, created_by
    ) values (
      p_barbershop_id, v_refund_id, p_transaction_id,
      v_payment->>'method', (v_payment->>'amount')::numeric, p_user_id
    );
  end loop;

  if v_cash_refund_amount > 0 then
    insert into public.pos_cash_movements (
      barbershop_id, cash_session_id, movement_type, amount,
      reason, pos_transaction_id, created_by, idempotency_key
    ) values (
      p_barbershop_id, p_cash_session_id, 'cash_refund',
      v_cash_refund_amount, trim(p_reason),
      p_transaction_id, p_user_id, p_idempotency_key
    );
  end if;

  select not exists (
    select 1
    from public.pos_transaction_items sale_item
    where sale_item.transaction_id = p_transaction_id
      and sale_item.quantity > coalesce((
        select sum(refund_item.quantity)
        from public.pos_transaction_refund_items refund_item
        join public.pos_transaction_refunds refund
          on refund.id = refund_item.refund_id
         and refund.barbershop_id = refund_item.barbershop_id
        where refund.barbershop_id = p_barbershop_id
          and refund.transaction_id = p_transaction_id
          and refund_item.transaction_item_id = sale_item.id
      ), 0)
  ) into v_all_items_returned;

  if v_all_items_returned
    and coalesce((
      select sum(refund.refund_total)
      from public.pos_transaction_refunds refund
      where refund.barbershop_id = p_barbershop_id
        and refund.transaction_id = p_transaction_id
    ), 0) >= v_transaction.total then
    update public.pos_transactions
    set status = 'refunded'
    where id = p_transaction_id and barbershop_id = p_barbershop_id;
    v_status := 'refunded';
  else
    v_status := 'completed';
  end if;

  return jsonb_build_object(
    'refundId', v_refund_id,
    'transactionId', p_transaction_id,
    'amount', v_refund_total_cents / 100.0,
    'cashRefund', v_cash_refund_amount,
    'status', v_status,
    'createdAt', now(),
    'idempotentReplay', false,
    'items', v_computed_items,
    'payments', coalesce(v_canonical_payments, '[]'::jsonb)
  );
end;
$$;

revoke all on function public.refund_pos_transaction_items_atomic(uuid, uuid, uuid, uuid, uuid, text, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.refund_pos_transaction_items_atomic(uuid, uuid, uuid, uuid, uuid, text, jsonb, jsonb)
  to service_role;
 then
      raise exception using errcode = '22023', message = 'Invalid refund item identifier';
    end if;
    if jsonb_typeof(v_submission->'quantity') is distinct from 'number' then
      raise exception using errcode = '22023', message = 'Refund quantity must be a JSON number';
    end if;
    if (v_submission->>'quantity')::numeric <= 0
      or (v_submission->>'quantity')::numeric > 100000
      or (v_submission->>'quantity')::numeric <> round((v_submission->>'quantity')::numeric, 3) then
      raise exception using errcode = '22023', message = 'Refund quantity must be positive with at most three decimal places';
    end if;
    if (v_submission->>'transactionItemId')::uuid = any(v_seen_items) then
      raise exception using errcode = '22023', message = 'A transaction item can only appear once per refund';
    end if;
    v_seen_items := array_append(v_seen_items, (v_submission->>'transactionItemId')::uuid);
  end loop;

  for v_payment in select value from jsonb_array_elements(p_payments) loop
    if jsonb_typeof(v_payment) is distinct from 'object' then
      raise exception using errcode = '22023', message = 'Refund payment must be an object';
    end if;
    if exists (
      select 1 from jsonb_object_keys(v_payment) as input_key(key)
      where key not in ('method', 'amount')
    ) then
      raise exception using errcode = '22023', message = 'Refund payment contains unsupported fields';
    end if;
    v_method := v_payment->>'method';
    if v_method is null or v_method not in ('cash', 'card', 'transfer', 'other') then
      raise exception using errcode = '22023', message = 'Invalid refund payment method';
    end if;
    if v_method = any(v_seen_methods) then
      raise exception using errcode = '22023', message = 'Refund payment methods must be distinct';
    end if;
    if jsonb_typeof(v_payment->'amount') is distinct from 'number' then
      raise exception using errcode = '22023', message = 'Refund payment amount must be a JSON number';
    end if;
    if (v_payment->>'amount')::numeric <= 0
      or (v_payment->>'amount')::numeric >= 10000000000
      or (v_payment->>'amount')::numeric <> round((v_payment->>'amount')::numeric, 2) then
      raise exception using errcode = '22023', message = 'Refund payment amount must be positive and have at most two decimal places';
    end if;
    v_seen_methods := array_append(v_seen_methods, v_method);
  end loop;

  select jsonb_agg(
    jsonb_build_object(
      'transactionItemId', (entry->>'transactionItemId')::uuid,
      'quantity', (entry->>'quantity')::numeric
    ) order by (entry->>'transactionItemId')::uuid
  ) into v_canonical_items
  from jsonb_array_elements(p_items) as submitted(entry);

  select jsonb_agg(
    jsonb_build_object(
      'method', entry->>'method',
      'amount', (entry->>'amount')::numeric
    ) order by entry->>'method'
  ) into v_canonical_payments
  from jsonb_array_elements(p_payments) as submitted(entry);

  v_request_fingerprint := md5(jsonb_build_object(
    'transaction_id', p_transaction_id,
    'cash_session_id', p_cash_session_id,
    'user_id', p_user_id,
    'reason', trim(p_reason),
    'items', coalesce(v_canonical_items, '[]'::jsonb),
    'payments', coalesce(v_canonical_payments, '[]'::jsonb)
  )::text);

  -- Serialize retries for the same tenant/idempotency key.
  perform pg_advisory_xact_lock(
    hashtextextended(p_barbershop_id::text || ':item-refund:' || p_idempotency_key::text, 0)
  );

  select * into v_existing
  from public.pos_transaction_refunds
  where barbershop_id = p_barbershop_id
    and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.transaction_id is distinct from p_transaction_id
      or v_existing.cash_session_id is distinct from p_cash_session_id
      or v_existing.request_fingerprint is distinct from v_request_fingerprint then
      raise exception using errcode = '22023', message = 'Refund idempotency key was already used for a different return';
    end if;
    return jsonb_build_object(
      'refundId', v_existing.id,
      'transactionId', v_existing.transaction_id,
      'amount', v_existing.refund_total,
      'status', v_existing.status,
      'createdAt', v_existing.created_at,
      'idempotentReplay', true
    );
  end if;

  select * into v_transaction
  from public.pos_transactions
  where id = p_transaction_id
    and barbershop_id = p_barbershop_id
  for update;
  if not found then
    raise exception using errcode = '42501', message = 'Transaction does not belong to this barbershop';
  end if;
  if v_transaction.status <> 'completed' then
    raise exception using errcode = '40901', message = 'Only completed transactions can receive item refunds';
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
  if v_session.location_id is distinct from v_transaction.location_id then
    raise exception using errcode = '42501', message = 'Cash session location does not match the transaction location';
  end if;

  v_subtotal_cents := round(v_transaction.subtotal * 100)::bigint;
  v_discount_cents := round(v_transaction.discount * 100)::bigint;

  -- Lock original sale lines and compute the exact net amount returned per
  -- item. Discount is apportioned proportionally using cumulative rounding,
  -- so allocations add up to the exact sale discount with no lost cents.
  for v_submission in
    select value from jsonb_array_elements(v_canonical_items)
    order by (value->>'transactionItemId')::uuid
  loop
    select * into v_item
    from public.pos_transaction_items
    where id = (v_submission->>'transactionItemId')::uuid
      and transaction_id = p_transaction_id
    for update;
    if not found then
      raise exception using errcode = '42501', message = 'Refund item does not belong to this transaction';
    end if;

    v_returned_quantity := coalesce((
      select sum(refund_item.quantity)
      from public.pos_transaction_refund_items refund_item
      join public.pos_transaction_refunds refund
        on refund.id = refund_item.refund_id
       and refund.barbershop_id = refund_item.barbershop_id
      where refund_item.transaction_item_id = v_item.id
        and refund.barbershop_id = p_barbershop_id
    ), 0);
    v_next_returned_quantity := v_returned_quantity + (v_submission->>'quantity')::numeric;
    if v_next_returned_quantity > v_item.quantity then
      raise exception using errcode = '22023', message = 'Refund quantity exceeds the remaining sold quantity';
    end if;

    v_previous_amount_cents := round(coalesce((
      select sum(refund_item.amount)
      from public.pos_transaction_refund_items refund_item
      join public.pos_transaction_refunds refund
        on refund.id = refund_item.refund_id
       and refund.barbershop_id = refund_item.barbershop_id
      where refund_item.transaction_item_id = v_item.id
        and refund.barbershop_id = p_barbershop_id
    ), 0) * 100)::bigint;

    v_gross_before_cents := round(coalesce((
      select sum(round(other_item.total * 100))
      from public.pos_transaction_items other_item
      where other_item.transaction_id = p_transaction_id
        and other_item.id < v_item.id
    ), 0))::bigint;
    v_gross_line_cents := round(v_item.total * 100)::bigint;

    if v_subtotal_cents > 0 then
      v_discount_before_cents := round(
        v_discount_cents::numeric * v_gross_before_cents / v_subtotal_cents,
        0
      )::bigint;
      v_discount_after_cents := round(
        v_discount_cents::numeric * (v_gross_before_cents + v_gross_line_cents) / v_subtotal_cents,
        0
      )::bigint;
    else
      v_discount_before_cents := 0;
      v_discount_after_cents := 0;
    end if;

    v_net_line_cents := v_gross_line_cents
      - (v_discount_after_cents - v_discount_before_cents);
    v_target_amount_cents := round(
      v_net_line_cents::numeric * v_next_returned_quantity / v_item.quantity,
      0
    )::bigint;
    v_line_refund_cents := v_target_amount_cents - v_previous_amount_cents;
    if v_line_refund_cents < 0 then
      raise exception using errcode = '22023', message = 'Refund calculation cannot be negative';
    end if;

    v_refund_total_cents := v_refund_total_cents + v_line_refund_cents;
    v_computed_items := v_computed_items || jsonb_build_array(jsonb_build_object(
      'transactionItemId', v_item.id,
      'quantity', (v_submission->>'quantity')::numeric,
      'amountCents', v_line_refund_cents
    ));
  end loop;

  -- A refund can only be paid back using the methods present on the original
  -- sale, and cumulative refunds for each method cannot exceed the amount paid.
  for v_payment in select value from jsonb_array_elements(v_canonical_payments) loop
    v_method := v_payment->>'method';
    v_amount_cents := round((v_payment->>'amount')::numeric * 100)::bigint;

    select round(payment.amount * 100)::bigint into v_paid_cents
    from public.pos_transaction_payments payment
    where payment.barbershop_id = p_barbershop_id
      and payment.transaction_id = p_transaction_id
      and payment.payment_method = v_method;
    if not found then
      raise exception using errcode = '22023', message = 'Refund method was not used for the original sale';
    end if;

    v_already_refunded_cents := round(coalesce((
      select sum(refund_payment.amount)
      from public.pos_transaction_refund_payments refund_payment
      join public.pos_transaction_refunds refund
        on refund.id = refund_payment.refund_id
       and refund.barbershop_id = refund_payment.barbershop_id
      where refund.barbershop_id = p_barbershop_id
        and refund.transaction_id = p_transaction_id
        and refund_payment.payment_method = v_method
    ), 0) * 100)::bigint;

    if v_amount_cents > v_paid_cents - v_already_refunded_cents then
      raise exception using errcode = '22023', message = 'Refund exceeds the remaining amount paid by this method';
    end if;

    v_payment_total_cents := v_payment_total_cents + v_amount_cents;
    if v_method = 'cash' then v_cash_refund_cents := v_cash_refund_cents + v_amount_cents; end if;
  end loop;

  if v_payment_total_cents <> v_refund_total_cents then
    raise exception using errcode = '22023', message = 'Refund payment allocations must exactly match the calculated item return amount';
  end if;

  v_cash_refund_amount := v_cash_refund_cents / 100.0;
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

  insert into public.pos_transaction_refunds (
    id, barbershop_id, transaction_id, cash_session_id,
    idempotency_key, request_fingerprint, reason,
    refund_total, created_by
  ) values (
    v_refund_id, p_barbershop_id, p_transaction_id, p_cash_session_id,
    p_idempotency_key, v_request_fingerprint, trim(p_reason),
    v_refund_total_cents / 100.0, p_user_id
  );

  -- Lock product rows in a stable order before updating stock.
  for v_product in
    select distinct product.id
    from public.inventory_products product
    join public.pos_transaction_items sale_item
      on sale_item.product_id = product.id
    join jsonb_array_elements(v_computed_items) returned(value)
      on returned.value->>'transactionItemId' = sale_item.id::text
    where sale_item.transaction_id = p_transaction_id
    order by product.id
  loop
    perform 1 from public.inventory_products
    where id = v_product.id and barbershop_id = p_barbershop_id
    for update;
    if not found then
      raise exception using errcode = '42501', message = 'Returned product does not belong to this barbershop';
    end if;
  end loop;

  for v_submission in select value from jsonb_array_elements(v_computed_items) loop
    insert into public.pos_transaction_refund_items (
      barbershop_id, refund_id, transaction_id,
      transaction_item_id, quantity, amount
    ) values (
      p_barbershop_id, v_refund_id, p_transaction_id,
      (v_submission->>'transactionItemId')::uuid,
      (v_submission->>'quantity')::numeric,
      (v_submission->>'amountCents')::bigint / 100.0
    );

    select product_id into v_product_id
    from public.pos_transaction_items
    where id = (v_submission->>'transactionItemId')::uuid
      and transaction_id = p_transaction_id;

    if v_product_id is not null then
      update public.inventory_products
      set stock_quantity = stock_quantity + (v_submission->>'quantity')::numeric,
          updated_at = now()
      where id = v_product_id and barbershop_id = p_barbershop_id;

      if not found then
        raise exception using errcode = '42501', message = 'Returned product does not belong to this barbershop';
      end if;

      insert into public.inventory_movements (
        product_id, barbershop_id, quantity, reason, reference_id, created_by
      ) values (
        v_product_id, p_barbershop_id,
        (v_submission->>'quantity')::numeric,
        'return', v_refund_id, p_user_id
      );
    end if;
  end loop;

  for v_payment in select value from jsonb_array_elements(v_canonical_payments) loop
    insert into public.pos_transaction_refund_payments (
      barbershop_id, refund_id, transaction_id,
      payment_method, amount, created_by
    ) values (
      p_barbershop_id, v_refund_id, p_transaction_id,
      v_payment->>'method', (v_payment->>'amount')::numeric, p_user_id
    );
  end loop;

  if v_cash_refund_amount > 0 then
    insert into public.pos_cash_movements (
      barbershop_id, cash_session_id, movement_type, amount,
      reason, pos_transaction_id, created_by, idempotency_key
    ) values (
      p_barbershop_id, p_cash_session_id, 'cash_refund',
      v_cash_refund_amount, trim(p_reason),
      p_transaction_id, p_user_id, p_idempotency_key
    );
  end if;

  select not exists (
    select 1
    from public.pos_transaction_items sale_item
    where sale_item.transaction_id = p_transaction_id
      and sale_item.quantity > coalesce((
        select sum(refund_item.quantity)
        from public.pos_transaction_refund_items refund_item
        join public.pos_transaction_refunds refund
          on refund.id = refund_item.refund_id
         and refund.barbershop_id = refund_item.barbershop_id
        where refund.barbershop_id = p_barbershop_id
          and refund.transaction_id = p_transaction_id
          and refund_item.transaction_item_id = sale_item.id
      ), 0)
  ) into v_all_items_returned;

  if v_all_items_returned
    and coalesce((
      select sum(refund.refund_total)
      from public.pos_transaction_refunds refund
      where refund.barbershop_id = p_barbershop_id
        and refund.transaction_id = p_transaction_id
    ), 0) >= v_transaction.total then
    update public.pos_transactions
    set status = 'refunded'
    where id = p_transaction_id and barbershop_id = p_barbershop_id;
    v_status := 'refunded';
  else
    v_status := 'completed';
  end if;

  return jsonb_build_object(
    'refundId', v_refund_id,
    'transactionId', p_transaction_id,
    'amount', v_refund_total_cents / 100.0,
    'cashRefund', v_cash_refund_amount,
    'status', v_status,
    'createdAt', now(),
    'idempotentReplay', false,
    'items', v_computed_items,
    'payments', coalesce(v_canonical_payments, '[]'::jsonb)
  );
end;
$$;

revoke all on function public.refund_pos_transaction_items_atomic(uuid, uuid, uuid, uuid, uuid, text, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.refund_pos_transaction_items_atomic(uuid, uuid, uuid, uuid, uuid, text, jsonb, jsonb)
  to service_role;
