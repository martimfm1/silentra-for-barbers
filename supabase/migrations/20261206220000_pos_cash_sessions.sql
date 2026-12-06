-- Professional POS cash sessions and append-only drawer ledger.
-- All writes are exposed through service-role-only SECURITY DEFINER RPCs.
-- This migration is additive; existing POS transactions remain valid with NULL cash_session_id.

alter table public.pos_transactions
  add column if not exists cash_session_id uuid,
  add column if not exists idempotency_key uuid,
  add column if not exists idempotency_fingerprint text,
  add column if not exists reversal_idempotency_key uuid,
  add column if not exists reversal_cash_session_id uuid,
  add column if not exists reversal_reason text,
  add column if not exists reversed_by uuid references auth.users(id) on delete restrict,
  add column if not exists reversed_at timestamptz;

create unique index if not exists pos_transactions_tenant_idempotency_uidx
  on public.pos_transactions (barbershop_id, idempotency_key)
  where idempotency_key is not null;

create unique index if not exists pos_transactions_tenant_reversal_idempotency_uidx
  on public.pos_transactions (barbershop_id, reversal_idempotency_key)
  where reversal_idempotency_key is not null;

create table if not exists public.pos_cash_sessions (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete restrict,
  location_id uuid null references public.locations(id) on delete restrict,
  register_key text not null default 'main',
  status text not null default 'open',
  opening_float numeric(12,2) not null default 0,
  opened_by uuid not null references auth.users(id) on delete restrict,
  opened_at timestamptz not null default now(),
  closed_by uuid null references auth.users(id) on delete restrict,
  closed_at timestamptz null,
  expected_cash numeric(12,2) null,
  counted_cash numeric(12,2) null,
  variance numeric(12,2) null,
  closing_note text null,
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pos_cash_sessions_status_check
    check (status in ('open', 'closed')),
  constraint pos_cash_sessions_register_key_check
    check (
      register_key = lower(trim(register_key))
      and char_length(register_key) between 1 and 40
    ),
  constraint pos_cash_sessions_opening_float_check
    check (opening_float >= 0),
  constraint pos_cash_sessions_closing_note_check
    check (closing_note is null or char_length(closing_note) <= 500),
  constraint pos_cash_sessions_close_state_check
    check (
      (
        status = 'open'
        and closed_by is null
        and closed_at is null
        and expected_cash is null
        and counted_cash is null
        and variance is null
      )
      or
      (
        status = 'closed'
        and closed_by is not null
        and closed_at is not null
        and expected_cash is not null
        and counted_cash is not null
        and variance is not null
      )
    ),
  constraint pos_cash_sessions_counted_cash_check
    check (counted_cash is null or counted_cash >= 0)
);

create unique index if not exists pos_cash_sessions_tenant_idempotency_uidx
  on public.pos_cash_sessions (barbershop_id, idempotency_key);

create unique index if not exists pos_cash_sessions_one_open_register_uidx
  on public.pos_cash_sessions (
    barbershop_id,
    (coalesce(location_id, '00000000-0000-0000-0000-000000000000'::uuid)),
    register_key
  )
  where status = 'open';

create index if not exists pos_cash_sessions_location_history_idx
  on public.pos_cash_sessions (barbershop_id, location_id, opened_at desc);

create table if not exists public.pos_cash_movements (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete restrict,
  cash_session_id uuid not null references public.pos_cash_sessions(id) on delete restrict,
  movement_type text not null,
  amount numeric(12,2) not null,
  reason text null,
  pos_transaction_id uuid null references public.pos_transactions(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  constraint pos_cash_movements_type_check
    check (
      movement_type in (
        'opening_float',
        'cash_sale',
        'cash_in',
        'cash_out',
        'cash_refund'
      )
    ),
  constraint pos_cash_movements_amount_check
    check (amount > 0),
  constraint pos_cash_movements_reason_check
    check (reason is null or char_length(reason) <= 300),
  constraint pos_cash_movements_reference_check
    check (
      (movement_type = 'cash_sale' and pos_transaction_id is not null)
      or
      (movement_type <> 'cash_sale')
    )
);

create unique index if not exists pos_cash_movements_tenant_idempotency_uidx
  on public.pos_cash_movements (barbershop_id, idempotency_key);

create unique index if not exists pos_cash_movements_cash_sale_transaction_uidx
  on public.pos_cash_movements (pos_transaction_id)
  where movement_type = 'cash_sale' and pos_transaction_id is not null;

create index if not exists pos_cash_movements_session_created_idx
  on public.pos_cash_movements (cash_session_id, created_at desc);

alter table public.pos_transactions
  add constraint pos_transactions_cash_session_id_fkey
  foreign key (cash_session_id)
  references public.pos_cash_sessions(id)
  on delete restrict;

alter table public.pos_transactions
  add constraint pos_transactions_reversal_cash_session_id_fkey
  foreign key (reversal_cash_session_id)
  references public.pos_cash_sessions(id)
  on delete restrict;

-- Locations with an open register cannot be deactivated. Historical sale,
-- cash-session and stock references must survive; archiving is preferred
-- over physical deletion.
alter table public.inventory_products
  drop constraint if exists inventory_products_location_id_fkey;
alter table public.inventory_products
  add constraint inventory_products_location_id_fkey
  foreign key (location_id) references public.locations(id) on delete restrict;

alter table public.inventory_movements
  drop constraint if exists inventory_movements_product_id_fkey;
alter table public.inventory_movements
  add constraint inventory_movements_product_id_fkey
  foreign key (product_id) references public.inventory_products(id) on delete restrict;

alter table public.pos_transactions
  drop constraint if exists pos_transactions_location_id_fkey;
alter table public.pos_transactions
  add constraint pos_transactions_location_id_fkey
  foreign key (location_id) references public.locations(id) on delete restrict;

create or replace function public.prevent_location_deactivation_with_open_pos_cash_session()
returns trigger
language plpgsql
security definer
set search_path = public
as $location_guard$
begin
  if old.active = true and new.active = false and exists (
    select 1
    from public.pos_cash_sessions cash_session
    where cash_session.location_id = old.id
      and cash_session.status = 'open'
  ) then
    raise exception using errcode = '55000',
      message = 'Location cannot be deactivated while a POS cash session is open';
  end if;
  return new;
end;
$location_guard$;

drop trigger if exists locations_prevent_open_pos_cash_deactivation on public.locations;
create trigger locations_prevent_open_pos_cash_deactivation
before update of active on public.locations
for each row
when (old.active is distinct from new.active)
execute function public.prevent_location_deactivation_with_open_pos_cash_session();



alter table public.pos_cash_sessions enable row level security;
alter table public.pos_cash_movements enable row level security;

revoke all on table public.pos_cash_sessions from public, anon, authenticated;
revoke all on table public.pos_cash_movements from public, anon, authenticated;
grant all on table public.pos_cash_sessions to service_role;
grant all on table public.pos_cash_movements to service_role;

create or replace function public.open_pos_cash_session_atomic(
  p_barbershop_id uuid,
  p_location_id uuid,
  p_register_key text,
  p_opening_float numeric,
  p_opened_by uuid,
  p_idempotency_key uuid
)
returns public.pos_cash_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.pos_cash_sessions;
  v_register_key text := lower(trim(coalesce(p_register_key, 'main')));
begin
  if p_barbershop_id is null
    or p_opened_by is null
    or p_idempotency_key is null
    or p_opening_float is null
    or p_opening_float < 0
    or p_opening_float > 9999999999.99
    or char_length(v_register_key) < 1
    or char_length(v_register_key) > 40
  then
    raise exception using errcode = '22023', message = 'Invalid cash session opening details';
  end if;

  select * into v_session
  from public.pos_cash_sessions
  where barbershop_id = p_barbershop_id
    and idempotency_key = p_idempotency_key;

  if found then
    if v_session.location_id is distinct from p_location_id
      or v_session.register_key is distinct from v_register_key
      or v_session.opening_float is distinct from round(p_opening_float, 2)
      or v_session.opened_by is distinct from p_opened_by
    then
      raise exception using errcode = '22023', message = 'Cash session idempotency key was already used for different opening details';
    end if;
    return v_session;
  end if;

  if p_location_id is not null and not exists (
    select 1
    from public.locations l
    where l.id = p_location_id
      and l.parent_barbershop_id = p_barbershop_id
      and l.active = true
  ) then
    raise exception using errcode = '42501', message = 'Cash session location does not belong to this barbershop';
  end if;

  insert into public.pos_cash_sessions (
    barbershop_id,
    location_id,
    register_key,
    opening_float,
    opened_by,
    idempotency_key
  )
  values (
    p_barbershop_id,
    p_location_id,
    v_register_key,
    round(p_opening_float, 2),
    p_opened_by,
    p_idempotency_key
  )
  on conflict (barbershop_id, idempotency_key) do nothing
  returning * into v_session;

  if v_session.id is null then
    select * into v_session
    from public.pos_cash_sessions
    where barbershop_id = p_barbershop_id
      and idempotency_key = p_idempotency_key;
    if v_session.id is null then
      raise exception using errcode = '23505', message = 'A cash register session is already open';
    end if;
    return v_session;
  end if;

  if v_session.opening_float > 0 then
    insert into public.pos_cash_movements (
      barbershop_id,
      cash_session_id,
      movement_type,
      amount,
      created_by,
      idempotency_key
    )
    values (
      p_barbershop_id,
      v_session.id,
      'opening_float',
      v_session.opening_float,
      p_opened_by,
      gen_random_uuid()
    );
  end if;

  return v_session;
exception
  when unique_violation then
    raise exception using errcode = '23505', message = 'A cash register session is already open';
end;
$$;

create or replace function public.record_pos_cash_movement_atomic(
  p_barbershop_id uuid,
  p_cash_session_id uuid,
  p_user_id uuid,
  p_movement_type text,
  p_amount numeric,
  p_reason text,
  p_idempotency_key uuid
)
returns public.pos_cash_movements
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.pos_cash_sessions;
  v_existing public.pos_cash_movements;
  v_movement public.pos_cash_movements;
  v_expected_cash numeric(12,2);
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if p_barbershop_id is null
    or p_cash_session_id is null
    or p_user_id is null
    or p_idempotency_key is null
    or p_movement_type is null
    or p_movement_type not in ('cash_in', 'cash_out')
    or p_amount is null
    or p_amount <= 0
    or p_amount > 9999999999.99
    or v_reason is null
    or char_length(v_reason) > 300
  then
    raise exception using errcode = '22023', message = 'Invalid cash movement details';
  end if;

  select * into v_existing
  from public.pos_cash_movements
  where barbershop_id = p_barbershop_id
    and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.cash_session_id <> p_cash_session_id
      or v_existing.movement_type <> p_movement_type
      or v_existing.amount <> round(p_amount, 2)
      or v_existing.reason is distinct from v_reason
    then
      raise exception using errcode = '22023', message = 'Idempotency key was already used for a different cash movement';
    end if;
    return v_existing;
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

  select * into v_existing
  from public.pos_cash_movements
  where barbershop_id = p_barbershop_id
    and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.cash_session_id <> p_cash_session_id
      or v_existing.movement_type <> p_movement_type
      or v_existing.amount <> round(p_amount, 2)
      or v_existing.reason is distinct from v_reason
    then
      raise exception using errcode = '22023', message = 'Idempotency key was already used for a different cash movement';
    end if;
    return v_existing;
  end if;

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

  if p_movement_type = 'cash_out'
    and v_expected_cash < round(p_amount, 2)
  then
    raise exception using errcode = '22023', message = 'Cash out exceeds the expected drawer balance';
  end if;

  insert into public.pos_cash_movements (
    barbershop_id,
    cash_session_id,
    movement_type,
    amount,
    reason,
    created_by,
    idempotency_key
  )
  values (
    p_barbershop_id,
    p_cash_session_id,
    p_movement_type,
    round(p_amount, 2),
    v_reason,
    p_user_id,
    p_idempotency_key
  )
  returning * into v_movement;

  return v_movement;
end;
$$;

create or replace function public.close_pos_cash_session_atomic(
  p_barbershop_id uuid,
  p_cash_session_id uuid,
  p_user_id uuid,
  p_counted_cash numeric,
  p_closing_note text default null
)
returns public.pos_cash_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.pos_cash_sessions;
  v_expected_cash numeric(12,2);
  v_note text := nullif(trim(coalesce(p_closing_note, '')), '');
begin
  if p_barbershop_id is null
    or p_cash_session_id is null
    or p_user_id is null
    or p_counted_cash is null
    or p_counted_cash < 0
    or p_counted_cash > 9999999999.99
    or char_length(coalesce(p_closing_note, '')) > 500
  then
    raise exception using errcode = '22023', message = 'Invalid cash session close details';
  end if;

  select * into v_session
  from public.pos_cash_sessions
  where id = p_cash_session_id
    and barbershop_id = p_barbershop_id
  for update;

  if not found then
    raise exception using errcode = '42501', message = 'Cash session does not belong to this barbershop';
  end if;

  if v_session.status = 'closed' then
    if v_session.closed_by = p_user_id
      and v_session.counted_cash = round(p_counted_cash, 2)
      and v_session.closing_note is not distinct from v_note
    then
      return v_session;
    end if;
    raise exception using errcode = '55000', message = 'Cash session is already closed';
  end if;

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

  if round(p_counted_cash, 2) <> round(v_expected_cash, 2)
    and v_note is null
  then
    raise exception using errcode = '22023', message = 'A closing note is required when the cash variance is not zero';
  end if;

  update public.pos_cash_sessions
  set status = 'closed',
      closed_by = p_user_id,
      closed_at = now(),
      expected_cash = round(v_expected_cash, 2),
      counted_cash = round(p_counted_cash, 2),
      variance = round(p_counted_cash - v_expected_cash, 2),
      closing_note = v_note,
      updated_at = now()
  where id = p_cash_session_id
  returning * into v_session;

  return v_session;
end;
$$;



create or replace function public.get_pos_cash_session_summary(
  p_barbershop_id uuid,
  p_cash_session_id uuid
)
returns table (
  expected_cash numeric(12,2),
  cash_sales numeric(12,2),
  cash_in numeric(12,2),
  cash_out numeric(12,2),
  cash_refunds numeric(12,2),
  movement_count bigint
)
language sql
security definer
set search_path = public
as $$
  select
    round(
      s.opening_float
      + coalesce(sum(m.amount) filter (
          where m.movement_type in ('cash_sale', 'cash_in')
        ), 0)
      - coalesce(sum(m.amount) filter (
          where m.movement_type in ('cash_out', 'cash_refund')
        ), 0),
      2
    ) as expected_cash,
    coalesce(sum(m.amount) filter (where m.movement_type = 'cash_sale'), 0)::numeric(12,2) as cash_sales,
    coalesce(sum(m.amount) filter (where m.movement_type = 'cash_in'), 0)::numeric(12,2) as cash_in,
    coalesce(sum(m.amount) filter (where m.movement_type = 'cash_out'), 0)::numeric(12,2) as cash_out,
    coalesce(sum(m.amount) filter (where m.movement_type = 'cash_refund'), 0)::numeric(12,2) as cash_refunds,
    count(m.id) as movement_count
  from public.pos_cash_sessions s
  left join public.pos_cash_movements m
    on m.cash_session_id = s.id
   and m.barbershop_id = p_barbershop_id
  where s.id = p_cash_session_id
    and s.barbershop_id = p_barbershop_id
  group by s.id;
$$;

create or replace function public.create_pos_transaction_with_cash_session_atomic(
  p_barbershop_id uuid,
  p_location_id uuid,
  p_client_id uuid,
  p_appointment_id uuid,
  p_payment_method text,
  p_discount numeric,
  p_created_by uuid,
  p_items jsonb,
  p_cash_session_id uuid,
  p_idempotency_key uuid
)
returns public.pos_transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.pos_cash_sessions;
  v_transaction public.pos_transactions;
  v_request_fingerprint text;
begin
  if p_cash_session_id is null
    or p_idempotency_key is null
    or p_barbershop_id is null
    or p_created_by is null
  then
    raise exception using errcode = '22023', message = 'An open cash session and idempotency key are required';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array'
    or jsonb_array_length(p_items) < 1
    or jsonb_array_length(p_items) > 100
  then
    raise exception using errcode = '22023', message = 'A sale must contain between 1 and 100 items';
  end if;

  select md5(
    jsonb_build_object(
      'location_id', p_location_id,
      'client_id', p_client_id,
      'appointment_id', p_appointment_id,
      'payment_method', p_payment_method,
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
    )::text
  )
  into v_request_fingerprint;

  select * into v_transaction
  from public.pos_transactions
  where barbershop_id = p_barbershop_id
    and idempotency_key = p_idempotency_key;

  if found then
    if v_transaction.cash_session_id is distinct from p_cash_session_id
      or v_transaction.idempotency_fingerprint is distinct from v_request_fingerprint
    then
      raise exception using errcode = '22023', message = 'Idempotency key was already used for a different cash session or sale payload';
    end if;
    return v_transaction;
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
  if v_session.location_id is distinct from p_location_id then
    raise exception using errcode = '42501', message = 'Cash session location does not match the sale location';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as submitted(item)
    join public.inventory_products product
      on product.id = nullif(submitted.item->>'productId', '')::uuid
    where product.barbershop_id = p_barbershop_id
      and product.location_id is not null
      and product.location_id is distinct from p_location_id
  ) then
    raise exception using errcode = '42501', message = 'Product stock belongs to a different location';
  end if;

  select * into v_transaction
  from public.pos_transactions
  where barbershop_id = p_barbershop_id
    and idempotency_key = p_idempotency_key;

  if found then
    if v_transaction.cash_session_id is distinct from p_cash_session_id
      or v_transaction.idempotency_fingerprint is distinct from v_request_fingerprint
    then
      raise exception using errcode = '22023', message = 'Idempotency key was already used for a different cash session or sale payload';
    end if;
    return v_transaction;
  end if;

  v_transaction := public.create_pos_transaction_atomic(
    p_barbershop_id,
    p_location_id,
    p_client_id,
    p_appointment_id,
    p_payment_method,
    p_discount,
    p_created_by,
    p_items
  );

  update public.pos_transactions
  set cash_session_id = p_cash_session_id,
      idempotency_key = p_idempotency_key,
      idempotency_fingerprint = v_request_fingerprint
  where id = v_transaction.id
  returning * into v_transaction;

  if p_payment_method = 'cash' and v_transaction.total > 0 then
    insert into public.pos_cash_movements (
      barbershop_id,
      cash_session_id,
      movement_type,
      amount,
      pos_transaction_id,
      created_by,
      idempotency_key
    )
    values (
      p_barbershop_id,
      p_cash_session_id,
      'cash_sale',
      v_transaction.total,
      v_transaction.id,
      p_created_by,
      p_idempotency_key
    );
  end if;

  return v_transaction;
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

  if v_transaction.payment_method = 'cash'
    and v_transaction.total > 0
  then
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

    if v_expected_cash < v_transaction.total then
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

  if v_transaction.payment_method = 'cash'
    and v_transaction.total > 0
  then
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
      v_transaction.total,
      trim(p_reason),
      v_transaction.id,
      p_user_id,
      p_idempotency_key
    );
  end if;

  return v_transaction;
end;
$$;

-- Cash movement rows are append-only. Corrections must be represented by a
-- compensating movement rather than mutating the historical record.
create or replace function public.prevent_pos_cash_movement_mutation()
returns trigger
language plpgsql
set search_path = public
as $function$
begin
  raise exception using errcode = '55000', message = 'POS cash movements are immutable';
end;
$function$;

drop trigger if exists pos_cash_movements_immutable on public.pos_cash_movements;
create trigger pos_cash_movements_immutable
before update or delete on public.pos_cash_movements
for each row execute function public.prevent_pos_cash_movement_mutation();

create or replace function public.guard_pos_cash_session_mutation()
returns trigger
language plpgsql
set search_path = public
as $function$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = '55000', message = 'POS cash sessions cannot be deleted';
  end if;

  if current_user <> 'postgres'
    or old.status <> 'open'
    or new.status <> 'closed'
    or new.id is distinct from old.id
    or new.barbershop_id is distinct from old.barbershop_id
    or new.location_id is distinct from old.location_id
    or new.register_key is distinct from old.register_key
    or new.opening_float is distinct from old.opening_float
    or new.opened_by is distinct from old.opened_by
    or new.opened_at is distinct from old.opened_at
    or new.idempotency_key is distinct from old.idempotency_key
    or new.created_at is distinct from old.created_at
  then
    raise exception using errcode = '55000', message = 'POS cash session can only be closed once through the cash close operation';
  end if;

  return new;
end;
$function$;

drop trigger if exists pos_cash_sessions_guard on public.pos_cash_sessions;
create trigger pos_cash_sessions_guard
before update or delete on public.pos_cash_sessions
for each row execute function public.guard_pos_cash_session_mutation();

revoke all on function public.get_pos_cash_session_summary(uuid, uuid)
  from public, anon, authenticated;

revoke all on function public.create_pos_transaction_atomic(uuid, uuid, uuid, uuid, text, numeric, uuid, jsonb)
  from public, anon, authenticated, service_role;
revoke all on function public.refund_pos_transaction_atomic(uuid, uuid, uuid, text)
  from public, anon, authenticated, service_role;
revoke all on function public.open_pos_cash_session_atomic(uuid, uuid, text, numeric, uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.record_pos_cash_movement_atomic(uuid, uuid, uuid, text, numeric, text, uuid)
  from public, anon, authenticated;
revoke all on function public.close_pos_cash_session_atomic(uuid, uuid, uuid, numeric, text)
  from public, anon, authenticated;
revoke all on function public.create_pos_transaction_with_cash_session_atomic(uuid, uuid, uuid, uuid, text, numeric, uuid, jsonb, uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.reverse_pos_transaction_with_cash_session_atomic(uuid, uuid, uuid, text, uuid, uuid, text)
  from public, anon, authenticated;

grant execute on function public.open_pos_cash_session_atomic(uuid, uuid, text, numeric, uuid, uuid)
  to service_role;
grant execute on function public.record_pos_cash_movement_atomic(uuid, uuid, uuid, text, numeric, text, uuid)
  to service_role;
grant execute on function public.close_pos_cash_session_atomic(uuid, uuid, uuid, numeric, text)
  to service_role;
grant execute on function public.create_pos_transaction_with_cash_session_atomic(uuid, uuid, uuid, uuid, text, numeric, uuid, jsonb, uuid, uuid)
  to service_role;
grant execute on function public.get_pos_cash_session_summary(uuid, uuid)
  to service_role;
grant execute on function public.reverse_pos_transaction_with_cash_session_atomic(uuid, uuid, uuid, text, uuid, uuid, text)
  to service_role;
