begin;

create table if not exists public.enterprise_contracts (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  quote_id uuid not null unique references public.enterprise_quotes(id) on delete restrict,
  accepted_quote_version_id uuid not null references public.enterprise_quote_versions(id) on delete restrict,
  current_version_id uuid,
  contract_number bigint generated always as identity,
  status text not null default 'pending_payment' check (status in ('pending_payment','active','past_due','suspended','cancelled','expired')),
  payment_method text not null default 'manual' check (payment_method in ('manual','stripe')),
  currency text not null default 'EUR' check (currency='EUR'),
  billing_interval text not null check (billing_interval in ('month','year')),
  base_amount_cents bigint not null default 0 check (base_amount_cents >= 0),
  recurring_amount_cents bigint not null default 0 check (recurring_amount_cents >= 0),
  monthly_equivalent_cents bigint not null default 0 check (monthly_equivalent_cents >= 0),
  one_time_amount_cents bigint not null default 0 check (one_time_amount_cents >= 0),
  discount_amount_cents bigint not null default 0 check (discount_amount_cents >= 0),
  tax_amount_cents bigint not null default 0 check (tax_amount_cents >= 0),
  total_amount_cents bigint not null default 0 check (total_amount_cents >= 0),
  locations_contracted integer not null default 1 check (locations_contracted between 1 and 500),
  professionals_contracted integer not null default 1 check (professionals_contracted between 1 and 500),
  extras_snapshot jsonb not null default '[]'::jsonb check (jsonb_typeof(extras_snapshot)='array'),
  discounts_snapshot jsonb not null default '[]'::jsonb check (jsonb_typeof(discounts_snapshot)='array'),
  special_conditions text not null default '',
  authorized_features jsonb not null default '[]'::jsonb,
  starts_at timestamptz not null,
  renews_at timestamptz,
  duration_months integer check (duration_months is null or duration_months between 1 and 120),
  ends_at timestamptz,
  stripe_customer_id text,
  stripe_subscription_id text unique,
  stripe_schedule_id text,
  stripe_checkout_session_id text,
  stripe_checkout_url text,
  stripe_status text,
  stripe_last_synced_at timestamptz,
  last_invoice_id text,
  last_payment_status text not null default 'unpaid' check (last_payment_status in ('unpaid','pending','paid','failed','refunded','partially_refunded')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (barbershop_id, contract_number),
  unique (id, barbershop_id)
);

create table if not exists public.enterprise_contract_versions (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  source text not null check (source in ('quote','amendment','renewal','system')),
  snapshot jsonb not null check (jsonb_typeof(snapshot)='object'),
  pricing_result jsonb not null check (jsonb_typeof(pricing_result)='object'),
  billing_interval text not null check (billing_interval in ('month','year')),
  recurring_amount_cents bigint not null check (recurring_amount_cents >= 0),
  monthly_equivalent_cents bigint not null check (monthly_equivalent_cents >= 0),
  one_time_amount_cents bigint not null default 0 check (one_time_amount_cents >= 0),
  discount_amount_cents bigint not null default 0 check (discount_amount_cents >= 0),
  tax_amount_cents bigint not null default 0 check (tax_amount_cents >= 0),
  total_amount_cents bigint not null check (total_amount_cents >= 0),
  effective_at timestamptz not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (contract_id, version_number),
  unique (id, barbershop_id),
  foreign key (contract_id, barbershop_id) references public.enterprise_contracts(id,barbershop_id) on delete cascade
);

alter table public.enterprise_contracts
  drop constraint if exists enterprise_contracts_current_version_id_fkey;
alter table public.enterprise_contracts
  add constraint enterprise_contracts_current_version_id_fkey
  foreign key (current_version_id,barbershop_id)
  references public.enterprise_contract_versions(id,barbershop_id)
  deferrable initially deferred;

create table if not exists public.enterprise_contract_amendments (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  previous_version_id uuid,
  new_version_id uuid not null,
  amendment_type text not null check (amendment_type in (
    'professionals_changed','locations_changed','extras_changed','interval_changed',
    'discount_changed','terms_changed','renewal','suspension','reactivation','cancellation','manual_adjustment'
  )),
  effective_at timestamptz not null,
  financial_impact_cents bigint not null default 0,
  reason text not null default '',
  snapshot jsonb not null check (jsonb_typeof(snapshot)='object'),
  status text not null default 'applied' check (status in ('pending','pending_payment','applied','rejected','cancelled')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (contract_id,barbershop_id) references public.enterprise_contracts(id,barbershop_id) on delete cascade,
  foreign key (previous_version_id,barbershop_id) references public.enterprise_contract_versions(id,barbershop_id) on delete restrict,
  foreign key (new_version_id,barbershop_id) references public.enterprise_contract_versions(id,barbershop_id) on delete restrict
);
create index if not exists enterprise_contract_amendments_timeline_idx
  on public.enterprise_contract_amendments(contract_id,created_at desc);

create table if not exists public.enterprise_contract_events (
  id bigint generated always as identity primary key,
  contract_id uuid not null,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  event_type text not null,
  actor_id uuid references auth.users(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata)='object'),
  created_at timestamptz not null default now(),
  foreign key (contract_id,barbershop_id) references public.enterprise_contracts(id,barbershop_id) on delete cascade
);
create index if not exists enterprise_contract_events_timeline_idx
  on public.enterprise_contract_events(contract_id,created_at desc);

create table if not exists public.enterprise_contract_resources (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  resource_type text not null check (resource_type in ('professional','location')),
  professional_id uuid,
  location_id uuid,
  status text not null default 'active' check (status in ('active','inactive','temporarily_disabled')),
  billable boolean not null default true,
  included_in_minimum boolean not null default false,
  included_in_contract boolean not null default false,
  effective_from timestamptz not null default now(),
  effective_until timestamptz,
  supersedes_id uuid references public.enterprise_contract_resources(id) on delete restrict,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (contract_id,barbershop_id) references public.enterprise_contracts(id,barbershop_id) on delete cascade,
  foreign key (barbershop_id,professional_id) references public.professionals(barbershop_id,id) on delete restrict,
  foreign key (barbershop_id,location_id) references public.locations(parent_barbershop_id,id) on delete restrict,
  check ((resource_type='professional' and professional_id is not null and location_id is null)
      or (resource_type='location' and location_id is not null and professional_id is null)),
  check (effective_until is null or effective_until > effective_from)
);
create unique index if not exists enterprise_contract_resource_professional_current_uidx
  on public.enterprise_contract_resources(contract_id,professional_id)
  where resource_type='professional' and effective_until is null;
create unique index if not exists enterprise_contract_resource_location_current_uidx
  on public.enterprise_contract_resources(contract_id,location_id)
  where resource_type='location' and effective_until is null;
create index if not exists enterprise_contract_resources_billing_idx
  on public.enterprise_contract_resources(contract_id,resource_type,status,billable,effective_until);

create table if not exists public.enterprise_stripe_products (
  product_key text primary key,
  stripe_product_id text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.enterprise_stripe_prices (
  price_key text primary key,
  stripe_price_id text not null unique,
  stripe_product_id text not null,
  amount_cents bigint not null check (amount_cents >= 0),
  currency text not null check (currency='eur'),
  billing_interval text not null check (billing_interval in ('month','year','one_time')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.enterprise_contract_billing_operations (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  operation_type text not null check (operation_type in ('checkout','subscription_update','subscription_cancel','subscription_schedule','reconcile')),
  idempotency_key text not null unique,
  request_snapshot jsonb not null check (jsonb_typeof(request_snapshot)='object'),
  status text not null default 'pending' check (status in ('pending','processing','succeeded','failed')),
  stripe_object_id text,
  result_snapshot jsonb,
  last_error_code text,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (contract_id,barbershop_id) references public.enterprise_contracts(id,barbershop_id) on delete cascade
);
create index if not exists enterprise_contract_billing_operations_retry_idx
  on public.enterprise_contract_billing_operations(status,updated_at);

create table if not exists public.enterprise_contract_invoices (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  stripe_invoice_id text not null unique,
  stripe_payment_intent_id text,
  invoice_number text,
  status text not null,
  currency text not null default 'EUR',
  amount_due_cents bigint not null default 0,
  amount_paid_cents bigint not null default 0,
  amount_remaining_cents bigint not null default 0,
  subtotal_cents bigint not null default 0,
  discount_cents bigint not null default 0,
  tax_cents bigint not null default 0,
  total_cents bigint not null default 0,
  period_start timestamptz,
  period_end timestamptz,
  due_at timestamptz,
  paid_at timestamptz,
  hosted_invoice_url text,
  invoice_pdf_url text,
  stripe_event_id text,
  last_synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (contract_id,barbershop_id) references public.enterprise_contracts(id,barbershop_id) on delete cascade
);
alter table public.enterprise_contract_invoices
  alter column stripe_invoice_id drop not null;
alter table public.enterprise_contract_invoices
  add column if not exists source text not null default 'stripe';
alter table public.enterprise_contract_invoices
  add column if not exists external_reference text;
alter table public.enterprise_contract_invoices
  add column if not exists idempotency_key text;
alter table public.enterprise_contract_invoices
  drop constraint if exists enterprise_contract_invoices_source_check;
alter table public.enterprise_contract_invoices
  add constraint enterprise_contract_invoices_source_check
  check (
    (source='stripe' and stripe_invoice_id is not null)
    or (source='manual' and external_reference is not null)
  );
create unique index if not exists enterprise_contract_invoices_idempotency_uidx
  on public.enterprise_contract_invoices(idempotency_key)
  where idempotency_key is not null;
create index if not exists enterprise_contract_invoices_period_idx
  on public.enterprise_contract_invoices(contract_id,period_start desc);

create table if not exists public.enterprise_contract_payments (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  stripe_payment_intent_id text not null unique,
  stripe_charge_id text,
  stripe_invoice_id text,
  status text not null,
  currency text not null default 'EUR',
  amount_cents bigint not null check (amount_cents >= 0),
  amount_refunded_cents bigint not null default 0 check (amount_refunded_cents >= 0),
  reference text,
  paid_at timestamptz,
  last_synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (contract_id,barbershop_id) references public.enterprise_contracts(id,barbershop_id) on delete cascade
);

alter table public.enterprise_contract_payments
  alter column stripe_payment_intent_id drop not null;
alter table public.enterprise_contract_payments
  add column if not exists payment_method text not null default 'stripe';
alter table public.enterprise_contract_payments
  add column if not exists idempotency_key text;
alter table public.enterprise_contract_payments
  drop constraint if exists enterprise_contract_payments_payment_method_check;
alter table public.enterprise_contract_payments
  add constraint enterprise_contract_payments_payment_method_check
  check (payment_method in ('stripe','manual'));
alter table public.enterprise_contract_payments
  drop constraint if exists enterprise_contract_payments_refund_limit_check;
alter table public.enterprise_contract_payments
  add constraint enterprise_contract_payments_refund_limit_check
  check (amount_refunded_cents <= amount_cents);
create unique index if not exists enterprise_contract_payments_idempotency_uidx
  on public.enterprise_contract_payments(idempotency_key)
  where idempotency_key is not null;

create table if not exists public.enterprise_contract_adjustments (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  adjustment_type text not null check (adjustment_type in ('credit','debit','discount','tax_correction','refund')),
  amount_cents bigint not null check (amount_cents >= 0),
  currency text not null default 'EUR',
  reason text not null,
  reference text,
  effective_at timestamptz not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (contract_id,barbershop_id) references public.enterprise_contracts(id,barbershop_id) on delete cascade
);

alter table public.enterprise_contract_adjustments
  add column if not exists stripe_refund_id text;
alter table public.enterprise_contract_adjustments
  add column if not exists idempotency_key text;
create unique index if not exists enterprise_contract_adjustments_idempotency_uidx
  on public.enterprise_contract_adjustments(idempotency_key)
  where idempotency_key is not null;
create unique index if not exists enterprise_contract_adjustments_stripe_refund_uidx
  on public.enterprise_contract_adjustments(stripe_refund_id)
  where stripe_refund_id is not null;

create or replace function private.prevent_manual_enterprise_payment_mutation()
returns trigger language plpgsql set search_path=''
as $$
begin
  if old.payment_method='manual' then
    raise exception 'MANUAL_ENTERPRISE_PAYMENT_IMMUTABLE' using errcode='55000';
  end if;
  return old;
end;
$$;
drop trigger if exists enterprise_contract_manual_payments_immutable on public.enterprise_contract_payments;
create trigger enterprise_contract_manual_payments_immutable before update or delete
on public.enterprise_contract_payments for each row execute function private.prevent_manual_enterprise_payment_mutation();

create or replace function private.prevent_enterprise_contract_delete()
returns trigger language plpgsql set search_path=''
as $$
begin
  raise exception 'ENTERPRISE_CONTRACT_HISTORY_CANNOT_BE_DELETED' using errcode='55000';
end;
$$;
drop trigger if exists enterprise_contracts_no_delete on public.enterprise_contracts;
create trigger enterprise_contracts_no_delete before delete
on public.enterprise_contracts for each row execute function private.prevent_enterprise_contract_delete();
drop trigger if exists enterprise_contract_resources_no_delete on public.enterprise_contract_resources;
create trigger enterprise_contract_resources_no_delete before delete
on public.enterprise_contract_resources for each row execute function private.prevent_enterprise_contract_delete();
drop trigger if exists enterprise_contract_invoices_no_delete on public.enterprise_contract_invoices;
create trigger enterprise_contract_invoices_no_delete before delete
on public.enterprise_contract_invoices for each row execute function private.prevent_enterprise_contract_delete();
drop trigger if exists enterprise_contract_payments_no_delete on public.enterprise_contract_payments;
create trigger enterprise_contract_payments_no_delete before delete
on public.enterprise_contract_payments for each row execute function private.prevent_enterprise_contract_delete();

create or replace function private.prevent_enterprise_contract_resource_mutation()
returns trigger language plpgsql set search_path=''
as $$
begin
  if (to_jsonb(new) - 'effective_until') is distinct from (to_jsonb(old) - 'effective_until') then
    raise exception 'ENTERPRISE_CONTRACT_RESOURCE_HISTORY_IMMUTABLE' using errcode='55000';
  end if;
  return new;
end;
$$;
drop trigger if exists enterprise_contract_resources_immutable on public.enterprise_contract_resources;
create trigger enterprise_contract_resources_immutable before update
on public.enterprise_contract_resources for each row execute function private.prevent_enterprise_contract_resource_mutation();

create or replace function private.prevent_enterprise_contract_ledger_mutation()
returns trigger language plpgsql set search_path=''
as $$
begin
  raise exception 'ENTERPRISE_CONTRACT_LEDGER_IMMUTABLE' using errcode='55000';
end;
$$;
drop trigger if exists enterprise_contract_versions_immutable on public.enterprise_contract_versions;
create trigger enterprise_contract_versions_immutable before update or delete
on public.enterprise_contract_versions for each row execute function private.prevent_enterprise_contract_ledger_mutation();
drop trigger if exists enterprise_contract_amendments_immutable on public.enterprise_contract_amendments;
create trigger enterprise_contract_amendments_immutable before update or delete
on public.enterprise_contract_amendments for each row execute function private.prevent_enterprise_contract_ledger_mutation();
drop trigger if exists enterprise_contract_events_immutable on public.enterprise_contract_events;
create trigger enterprise_contract_events_immutable before update or delete
on public.enterprise_contract_events for each row execute function private.prevent_enterprise_contract_ledger_mutation();
drop trigger if exists enterprise_contract_adjustments_immutable on public.enterprise_contract_adjustments;
create trigger enterprise_contract_adjustments_immutable before update or delete
on public.enterprise_contract_adjustments for each row execute function private.prevent_enterprise_contract_ledger_mutation();

create or replace function public.create_enterprise_contract_from_quote(
  p_quote_id uuid,p_barbershop_id uuid,p_user_id uuid,p_payment_method text,p_starts_at timestamptz
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare q public.enterprise_quotes%rowtype;
declare v public.enterprise_quote_versions%rowtype;
declare cv public.enterprise_contract_versions%rowtype;
declare c public.enterprise_contracts%rowtype;
declare pricing jsonb;
declare snap jsonb;
declare recurring bigint;
declare monthly bigint;
declare one_time bigint;
declare discount bigint;
declare tax bigint;
declare total bigint;
declare duration integer;
declare next_renewal timestamptz;
declare contract_end timestamptz;
begin
  select * into q from public.enterprise_quotes
    where id=p_quote_id and barbershop_id=p_barbershop_id for update;
  if not found then return jsonb_build_object('ok',false,'code','QUOTE_NOT_FOUND'); end if;
  select * into c from public.enterprise_contracts where quote_id=q.id;
  if found then return jsonb_build_object('ok',true,'created',false,'contract_id',c.id,'status',c.status); end if;
  if q.status not in ('accepted','converted') or q.accepted_version_id is null then
    return jsonb_build_object('ok',false,'code','QUOTE_NOT_ACCEPTED');
  end if;
  if p_payment_method not in ('manual','stripe') then
    return jsonb_build_object('ok',false,'code','INVALID_PAYMENT_METHOD');
  end if;
  if p_starts_at is null then raise exception 'CONTRACT_START_REQUIRED'; end if;
  select * into v from public.enterprise_quote_versions
    where id=q.accepted_version_id and quote_id=q.id and barbershop_id=q.barbershop_id;
  if not found then return jsonb_build_object('ok',false,'code','ACCEPTED_VERSION_MISSING'); end if;
  snap := v.snapshot;
  pricing := v.pricing_result;
  duration := q.contract_duration_months;
  recurring := case when v.interval='year'
    then coalesce((pricing->>'annualRecurringCents')::bigint,0)
    else coalesce((pricing->>'monthlyRecurringCents')::bigint,0) end;
  monthly := coalesce((pricing->>'monthlyRecurringCents')::bigint,0);
  one_time := coalesce((pricing->>'oneTimeCents')::bigint,0);
  discount := coalesce((pricing->>'discountCents')::bigint,0);
  tax := coalesce((pricing->>'taxCents')::bigint,0);
  total := coalesce((pricing->>'totalCents')::bigint,0);
  next_renewal := case when v.interval='year' then p_starts_at + interval '1 year' else p_starts_at + interval '1 month' end;
  contract_end := case when duration is null then null else p_starts_at + make_interval(months=>duration) end;
  insert into public.enterprise_contracts(
    barbershop_id,quote_id,accepted_quote_version_id,status,payment_method,currency,billing_interval,
    base_amount_cents,recurring_amount_cents,monthly_equivalent_cents,one_time_amount_cents,
    discount_amount_cents,tax_amount_cents,total_amount_cents,locations_contracted,professionals_contracted,
    extras_snapshot,discounts_snapshot,special_conditions,authorized_features,starts_at,renews_at,duration_months,ends_at,created_by
  ) values (
    p_barbershop_id,q.id,v.id,case when p_payment_method='stripe' then 'pending_payment' else 'active' end,
    p_payment_method,v.currency,v.interval,coalesce((pricing->>'subtotalCents')::bigint,0),recurring,monthly,one_time,
    discount,tax,total,coalesce((snap->>'locations')::integer,1),coalesce((snap->>'professionals')::integer,1),
    coalesce(snap->'extras','[]'::jsonb),coalesce(snap->'discounts','[]'::jsonb),v.conditions,
    coalesce(snap->'features',snap->'components','[]'::jsonb),p_starts_at,next_renewal,duration,
    contract_end,p_user_id
  ) returning * into c;
  insert into public.enterprise_contract_versions(
    contract_id,barbershop_id,version_number,source,snapshot,pricing_result,billing_interval,
    recurring_amount_cents,monthly_equivalent_cents,one_time_amount_cents,discount_amount_cents,
    tax_amount_cents,total_amount_cents,effective_at,created_by
  ) values(c.id,p_barbershop_id,1,'quote',snap,pricing,v.interval,recurring,monthly,one_time,discount,tax,total,p_starts_at,p_user_id)
  returning * into cv;
  update public.enterprise_contracts set current_version_id=cv.id where id=c.id;
  update public.enterprise_quotes set status='converted',updated_at=now() where id=q.id;
  update public.enterprise_quote_conversion_intents set status='completed',contract_reference=c.id::text,updated_at=now()
    where quote_id=q.id;
  insert into public.enterprise_contract_events(contract_id,barbershop_id,event_type,actor_id,metadata)
    values(c.id,p_barbershop_id,'contract.created',p_user_id,jsonb_build_object('quote_id',q.id,'quote_version_id',q.accepted_version_id,'payment_method',p_payment_method));
  return jsonb_build_object('ok',true,'created',true,'contract_id',c.id,'status',c.status,'version_id',cv.id);
end;
$$;
revoke all on function public.create_enterprise_contract_from_quote(uuid,uuid,uuid,text,timestamptz) from public,anon,authenticated;
grant execute on function public.create_enterprise_contract_from_quote(uuid,uuid,uuid,text,timestamptz) to service_role;

create or replace function public.append_enterprise_contract_amendment(
  p_contract_id uuid,p_barbershop_id uuid,p_user_id uuid,p_amendment_type text,
  p_snapshot jsonb,p_pricing_result jsonb,p_effective_at timestamptz,
  p_financial_impact_cents bigint,p_reason text,p_version_id uuid default null
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare c public.enterprise_contracts%rowtype;
declare old_version public.enterprise_contract_versions%rowtype;
declare new_version public.enterprise_contract_versions%rowtype;
declare next_number integer;
declare recurring bigint;
declare monthly bigint;
declare one_time bigint;
declare discount bigint;
declare tax bigint;
declare total bigint;
declare next_interval text;
begin
  select * into c from public.enterprise_contracts
    where id=p_contract_id and barbershop_id=p_barbershop_id for update;
  if not found then return jsonb_build_object('ok',false,'code','CONTRACT_NOT_FOUND'); end if;
  if c.status in ('cancelled','expired') then return jsonb_build_object('ok',false,'code','CONTRACT_TERMINAL'); end if;
  if p_effective_at is null or p_effective_at < c.starts_at then raise exception 'INVALID_EFFECTIVE_DATE'; end if;
  if p_amendment_type not in ('professionals_changed','locations_changed','extras_changed','interval_changed','discount_changed','terms_changed','renewal','suspension','reactivation','cancellation','manual_adjustment') then
    raise exception 'INVALID_AMENDMENT_TYPE';
  end if;
  if p_version_id is not null then
    select * into new_version from public.enterprise_contract_versions
      where id=p_version_id and contract_id=c.id;
    if found then
      if new_version.snapshot is distinct from p_snapshot
        or new_version.pricing_result is distinct from p_pricing_result
        or new_version.effective_at is distinct from p_effective_at then
        raise exception 'AMENDMENT_IDEMPOTENCY_PAYLOAD_MISMATCH';
      end if;
      return jsonb_build_object('ok',true,'reused',true,'version_id',new_version.id,'version_number',new_version.version_number);
    end if;
  end if;
  select * into old_version from public.enterprise_contract_versions
    where id=c.current_version_id and contract_id=c.id;
  next_number := old_version.version_number + 1;
  next_interval := coalesce(p_snapshot->>'interval',c.billing_interval);
  recurring := case when next_interval='year'
    then coalesce((p_pricing_result->>'annualRecurringCents')::bigint,0)
    else coalesce((p_pricing_result->>'monthlyRecurringCents')::bigint,0) end;
  monthly := coalesce((p_pricing_result->>'monthlyRecurringCents')::bigint,0);
  one_time := coalesce((p_pricing_result->>'oneTimeCents')::bigint,0);
  discount := coalesce((p_pricing_result->>'discountCents')::bigint,0);
  tax := coalesce((p_pricing_result->>'taxCents')::bigint,0);
  total := coalesce((p_pricing_result->>'totalCents')::bigint,0);
  insert into public.enterprise_contract_versions(
    id,contract_id,barbershop_id,version_number,source,snapshot,pricing_result,billing_interval,
    recurring_amount_cents,monthly_equivalent_cents,one_time_amount_cents,discount_amount_cents,
    tax_amount_cents,total_amount_cents,effective_at,created_by
  ) values(coalesce(p_version_id,gen_random_uuid()),c.id,p_barbershop_id,next_number,'amendment',p_snapshot,p_pricing_result,next_interval,
    recurring,monthly,one_time,discount,tax,total,p_effective_at,p_user_id)
  returning * into new_version;
  update public.enterprise_contracts set
    current_version_id=new_version.id,billing_interval=next_interval,
    base_amount_cents=coalesce((p_pricing_result->>'subtotalCents')::bigint,0),
    recurring_amount_cents=recurring,monthly_equivalent_cents=monthly,
    one_time_amount_cents=one_time,discount_amount_cents=discount,tax_amount_cents=tax,total_amount_cents=total,
    locations_contracted=coalesce((p_snapshot->>'locations')::integer,locations_contracted),
    professionals_contracted=coalesce((p_snapshot->>'professionals')::integer,professionals_contracted),
    extras_snapshot=coalesce(p_snapshot->'extras','[]'::jsonb),
    discounts_snapshot=coalesce(p_snapshot->'discounts','[]'::jsonb),
    special_conditions=coalesce(p_snapshot->>'customerTerms',special_conditions),
    authorized_features=coalesce(p_snapshot->'features',p_snapshot->'components',authorized_features),
    duration_months=coalesce((p_snapshot->>'durationMonths')::integer,duration_months),
    status=case p_amendment_type
      when 'suspension' then 'suspended'
      when 'reactivation' then 'active'
      when 'cancellation' then case when p_effective_at <= now() then 'cancelled' else status end
      when c.payment_method='stripe' and c.stripe_subscription_id is not null and p_amendment_type <> 'renewal' then 'pending_payment'
      else status end,
    ends_at=case
      when p_amendment_type='cancellation' then p_effective_at
      when p_amendment_type='renewal' and coalesce((p_snapshot->>'durationMonths')::integer,c.duration_months) is not null
        then p_effective_at + make_interval(months=>coalesce((p_snapshot->>'durationMonths')::integer,c.duration_months))
      else ends_at end,
    renews_at=case when p_amendment_type='renewal'
      then case when next_interval='year' then p_effective_at + interval '1 year' else p_effective_at + interval '1 month' end
      else renews_at end,
    updated_at=now()
    where id=c.id;
  insert into public.enterprise_contract_amendments(
    contract_id,barbershop_id,previous_version_id,new_version_id,amendment_type,
    effective_at,financial_impact_cents,reason,snapshot,status,created_by
  ) values(c.id,p_barbershop_id,old_version.id,new_version.id,p_amendment_type,
    p_effective_at,p_financial_impact_cents,left(coalesce(p_reason,''),2000),p_snapshot,
    case when c.payment_method='stripe' and c.stripe_subscription_id is not null and p_amendment_type <> 'renewal'
      then 'pending_payment' else 'applied' end,p_user_id);
  insert into public.enterprise_contract_events(contract_id,barbershop_id,event_type,actor_id,metadata)
    values(c.id,p_barbershop_id,'contract.amended',p_user_id,jsonb_build_object(
      'amendment_type',p_amendment_type,'effective_at',p_effective_at,
      'financial_impact_cents',p_financial_impact_cents,'version',next_number));
  return jsonb_build_object('ok',true,'version_id',new_version.id,'version_number',next_number);
end;
$$;
revoke all on function public.append_enterprise_contract_amendment(uuid,uuid,uuid,text,jsonb,jsonb,timestamptz,bigint,text,uuid) from public,anon,authenticated;
grant execute on function public.append_enterprise_contract_amendment(uuid,uuid,uuid,text,jsonb,jsonb,timestamptz,bigint,text,uuid) to service_role;

create or replace function public.sync_enterprise_contract_subscription(
  p_contract_id uuid,p_barbershop_id uuid,p_customer_id text,p_subscription_id text,
  p_stripe_status text,p_contract_status text,p_period_end timestamptz,p_event_id text
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare c public.enterprise_contracts%rowtype;
begin
  select * into c from public.enterprise_contracts
    where id=p_contract_id and barbershop_id=p_barbershop_id for update;
  if not found then return jsonb_build_object('ok',false,'code','CONTRACT_NOT_FOUND'); end if;
  if c.stripe_subscription_id is not null and c.stripe_subscription_id <> p_subscription_id then
    return jsonb_build_object('ok',false,'code','STRIPE_SUBSCRIPTION_MISMATCH');
  end if;
  update public.enterprise_contracts set
    stripe_customer_id=coalesce(p_customer_id,stripe_customer_id),
    stripe_subscription_id=p_subscription_id,stripe_status=p_stripe_status,
    status=case when status in ('cancelled','expired') then status else p_contract_status end,
    renews_at=coalesce(p_period_end,renews_at),
    last_payment_status=case
      when p_contract_status='pending_payment' then 'pending'
      when p_contract_status='past_due' then 'failed'
      else last_payment_status end,
    stripe_last_synced_at=now(),updated_at=now()
    where id=c.id;
  insert into public.enterprise_contract_events(contract_id,barbershop_id,event_type,metadata)
    values(c.id,p_barbershop_id,'stripe.subscription.synced',jsonb_build_object(
      'stripe_event_id',p_event_id,'stripe_status',p_stripe_status,'subscription_id',p_subscription_id));
  return jsonb_build_object('ok',true);
end;
$$;
revoke all on function public.sync_enterprise_contract_subscription(uuid,uuid,text,text,text,text,timestamptz,text) from public,anon,authenticated;
grant execute on function public.sync_enterprise_contract_subscription(uuid,uuid,text,text,text,text,timestamptz,text) to service_role;

create or replace function public.record_enterprise_contract_invoice(
  p_contract_id uuid,p_barbershop_id uuid,p_invoice jsonb,p_event_id text
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare c public.enterprise_contracts%rowtype;
declare invoice_id text;
begin
  select * into c from public.enterprise_contracts
    where id=p_contract_id and barbershop_id=p_barbershop_id for update;
  if not found then return jsonb_build_object('ok',false,'code','CONTRACT_NOT_FOUND'); end if;
  invoice_id := p_invoice->>'id';
  if invoice_id is null or invoice_id='' then raise exception 'INVOICE_ID_REQUIRED'; end if;
  insert into public.enterprise_contract_invoices(
    contract_id,barbershop_id,stripe_invoice_id,stripe_payment_intent_id,invoice_number,status,currency,
    amount_due_cents,amount_paid_cents,amount_remaining_cents,subtotal_cents,discount_cents,tax_cents,total_cents,
    period_start,period_end,due_at,paid_at,hosted_invoice_url,invoice_pdf_url,stripe_event_id,last_synced_at
  ) values (
    c.id,p_barbershop_id,invoice_id,nullif(p_invoice->>'payment_intent',''),p_invoice->>'number',
    coalesce(p_invoice->>'status','unknown'),upper(coalesce(p_invoice->>'currency','EUR')),
    coalesce((p_invoice->>'amount_due')::bigint,0),coalesce((p_invoice->>'amount_paid')::bigint,0),
    coalesce((p_invoice->>'amount_remaining')::bigint,0),coalesce((p_invoice->>'subtotal')::bigint,0),
    coalesce((p_invoice->>'discount')::bigint,0),coalesce((p_invoice->>'tax')::bigint,0),
    coalesce((p_invoice->>'total')::bigint,0),
    nullif(p_invoice->>'period_start','')::timestamptz,nullif(p_invoice->>'period_end','')::timestamptz,
    nullif(p_invoice->>'due_at','')::timestamptz,nullif(p_invoice->>'paid_at','')::timestamptz,
    p_invoice->>'hosted_invoice_url',p_invoice->>'invoice_pdf',p_event_id,now()
  ) on conflict(stripe_invoice_id) do update set
    status=excluded.status,amount_due_cents=excluded.amount_due_cents,
    amount_paid_cents=excluded.amount_paid_cents,amount_remaining_cents=excluded.amount_remaining_cents,
    subtotal_cents=excluded.subtotal_cents,discount_cents=excluded.discount_cents,
    tax_cents=excluded.tax_cents,total_cents=excluded.total_cents,
    due_at=excluded.due_at,paid_at=excluded.paid_at,
    hosted_invoice_url=excluded.hosted_invoice_url,invoice_pdf_url=excluded.invoice_pdf_url,
    stripe_event_id=excluded.stripe_event_id,last_synced_at=now()
  where public.enterprise_contract_invoices.contract_id=excluded.contract_id;
  if nullif(p_invoice->>'payment_intent','') is not null then
    insert into public.enterprise_contract_payments(
      contract_id,barbershop_id,stripe_payment_intent_id,stripe_charge_id,stripe_invoice_id,status,
      currency,amount_cents,reference,paid_at,last_synced_at
    ) values (
      c.id,p_barbershop_id,p_invoice->>'payment_intent',nullif(p_invoice->>'charge',''),
      invoice_id,coalesce(p_invoice->>'payment_status','unknown'),
      upper(coalesce(p_invoice->>'currency','EUR')),
      case when p_invoice->>'payment_status'='succeeded'
        then coalesce((p_invoice->>'payment_received')::bigint,(p_invoice->>'payment_amount')::bigint,0)
        else coalesce((p_invoice->>'payment_amount')::bigint,(p_invoice->>'amount_due')::bigint,0) end,
      coalesce(p_invoice->>'number',invoice_id),
      nullif(p_invoice->>'paid_at','')::timestamptz,now()
    ) on conflict(stripe_payment_intent_id) do update set
      status=excluded.status,amount_cents=excluded.amount_cents,
      stripe_charge_id=coalesce(excluded.stripe_charge_id,public.enterprise_contract_payments.stripe_charge_id),
      reference=excluded.reference,paid_at=coalesce(excluded.paid_at,public.enterprise_contract_payments.paid_at),
      last_synced_at=now()
    where public.enterprise_contract_payments.contract_id=excluded.contract_id;
  end if;
  update public.enterprise_contracts set
    last_invoice_id=case when coalesce((p_invoice->>'is_latest')::boolean,false) then invoice_id else last_invoice_id end,
    last_payment_status=case when coalesce((p_invoice->>'is_latest')::boolean,false) then
      case when p_invoice->>'status'='paid' then 'paid'
        when p_invoice->>'status'='open' then 'pending'
        when p_invoice->>'status' in ('uncollectible','void') then 'failed'
        else last_payment_status end
      else last_payment_status end,
    status=case when coalesce((p_invoice->>'is_latest')::boolean,false) and p_invoice->>'status'='paid'
        and status in ('pending_payment','past_due') then 'active'
      when coalesce((p_invoice->>'is_latest')::boolean,false)
        and (p_invoice->>'status'='open' or p_invoice->>'payment_status' in ('requires_payment_method','canceled'))
        and status='active' then 'past_due'
      else status end,
    updated_at=now()
    where id=c.id;
  insert into public.enterprise_contract_events(contract_id,barbershop_id,event_type,metadata)
    values(c.id,p_barbershop_id,'stripe.invoice.synced',jsonb_build_object(
      'stripe_event_id',p_event_id,'stripe_invoice_id',invoice_id,'status',p_invoice->>'status'));
  return jsonb_build_object('ok',true);
end;
$$;
revoke all on function public.record_enterprise_contract_invoice(uuid,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.record_enterprise_contract_invoice(uuid,uuid,jsonb,text) to service_role;


create or replace function public.set_enterprise_contract_resource(
  p_contract_id uuid,p_barbershop_id uuid,p_user_id uuid,p_resource_type text,
  p_resource_id uuid,p_status text,p_billable boolean,p_included_in_minimum boolean,
  p_included_in_contract boolean,p_effective_from timestamptz
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare c public.enterprise_contracts%rowtype;
declare current_row public.enterprise_contract_resources%rowtype;
declare created_row public.enterprise_contract_resources%rowtype;
begin
  select * into c from public.enterprise_contracts
    where id=p_contract_id and barbershop_id=p_barbershop_id for update;
  if not found then return jsonb_build_object('ok',false,'code','CONTRACT_NOT_FOUND'); end if;
  if c.status in ('cancelled','expired') then return jsonb_build_object('ok',false,'code','CONTRACT_TERMINAL'); end if;
  if p_resource_type not in ('professional','location') or p_status not in ('active','inactive','temporarily_disabled')
     or p_resource_id is null or p_effective_from is null then
    raise exception 'INVALID_CONTRACT_RESOURCE';
  end if;
  if p_resource_type='professional' and not exists(
    select 1 from public.professionals p where p.id=p_resource_id and p.barbershop_id=p_barbershop_id
  ) then raise exception 'RESOURCE_NOT_IN_ORGANIZATION'; end if;
  if p_resource_type='location' and not exists(
    select 1 from public.locations l where l.id=p_resource_id and l.parent_barbershop_id=p_barbershop_id
  ) then raise exception 'RESOURCE_NOT_IN_ORGANIZATION'; end if;
  select * into current_row from public.enterprise_contract_resources
    where contract_id=p_contract_id and barbershop_id=p_barbershop_id
      and resource_type=p_resource_type
      and (case when p_resource_type='professional' then professional_id=p_resource_id else location_id=p_resource_id end)
      and effective_until is null
    for update;
  if found then
    if p_effective_from <= current_row.effective_from then raise exception 'RESOURCE_EFFECTIVE_DATE_MUST_ADVANCE'; end if;
    update public.enterprise_contract_resources set effective_until=p_effective_from where id=current_row.id;
  end if;
  insert into public.enterprise_contract_resources(
    contract_id,barbershop_id,resource_type,professional_id,location_id,status,billable,
    included_in_minimum,included_in_contract,effective_from,supersedes_id,created_by
  ) values (
    p_contract_id,p_barbershop_id,p_resource_type,
    case when p_resource_type='professional' then p_resource_id else null end,
    case when p_resource_type='location' then p_resource_id else null end,
    p_status,p_billable,p_included_in_minimum,p_included_in_contract,p_effective_from,
    case when current_row.id is null then null else current_row.id end,p_user_id
  ) returning * into created_row;
  insert into public.enterprise_contract_events(contract_id,barbershop_id,event_type,actor_id,metadata)
    values(p_contract_id,p_barbershop_id,'contract.resource.changed',p_user_id,jsonb_build_object(
      'resource_type',p_resource_type,'resource_id',p_resource_id,'status',p_status,
      'billable',p_billable,'included_in_minimum',p_included_in_minimum,'effective_from',p_effective_from));
  return jsonb_build_object('ok',true,'resource',to_jsonb(created_row));
end;
$$;
revoke all on function public.set_enterprise_contract_resource(uuid,uuid,uuid,text,uuid,text,boolean,boolean,boolean,timestamptz) from public,anon,authenticated;
grant execute on function public.set_enterprise_contract_resource(uuid,uuid,uuid,text,uuid,text,boolean,boolean,boolean,timestamptz) to service_role;

create or replace function public.record_enterprise_contract_refund(
  p_refund_id text,p_payment_intent_id text,p_amount_cents bigint,p_status text,p_event_id text
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare payment public.enterprise_contract_payments%rowtype;
declare adjustment_id uuid;
begin
  if p_status <> 'succeeded' then return jsonb_build_object('ok',true,'created',false,'ignored',true); end if;
  if p_amount_cents <= 0 or p_refund_id is null or p_payment_intent_id is null then
    raise exception 'INVALID_REFUND';
  end if;
  select * into payment from public.enterprise_contract_payments
    where stripe_payment_intent_id=p_payment_intent_id for update;
  if not found then return jsonb_build_object('ok',false,'code','PAYMENT_NOT_FOUND'); end if;
  if exists(select 1 from public.enterprise_contract_adjustments where stripe_refund_id=p_refund_id) then
    return jsonb_build_object('ok',true,'created',false,'reused',true);
  end if;
  if payment.amount_refunded_cents + p_amount_cents > payment.amount_cents then
    raise exception 'REFUND_EXCEEDS_PAYMENT';
  end if;
  insert into public.enterprise_contract_adjustments(
    contract_id,barbershop_id,adjustment_type,amount_cents,currency,reason,reference,
    stripe_refund_id,effective_at
  ) values(
    payment.contract_id,payment.barbershop_id,'refund',p_amount_cents,payment.currency,
    'Stripe refund',payment.stripe_invoice_id,p_refund_id,now()
  ) on conflict(stripe_refund_id) where stripe_refund_id is not null do nothing
  returning id into adjustment_id;
  if adjustment_id is not null then
    update public.enterprise_contract_payments set
      amount_refunded_cents=amount_refunded_cents+p_amount_cents,
      status=case when amount_refunded_cents+p_amount_cents >= amount_cents
        then 'refunded' else 'partially_refunded' end,
      last_synced_at=now()
      where id=payment.id;
    update public.enterprise_contracts set
      last_payment_status=case
        when payment.amount_refunded_cents+p_amount_cents >= payment.amount_cents then 'refunded'
        else 'partially_refunded' end,
      updated_at=now()
      where id=payment.contract_id and barbershop_id=payment.barbershop_id;
    insert into public.enterprise_contract_events(contract_id,barbershop_id,event_type,metadata)
      values(payment.contract_id,payment.barbershop_id,'stripe.refund.recorded',jsonb_build_object(
        'stripe_refund_id',p_refund_id,'stripe_payment_intent_id',p_payment_intent_id,
        'amount_cents',p_amount_cents,'stripe_event_id',p_event_id));
  end if;
  return jsonb_build_object('ok',true,'created',adjustment_id is not null);
end;
$$;
revoke all on function public.record_enterprise_contract_refund(text,text,bigint,text,text) from public,anon,authenticated;
grant execute on function public.record_enterprise_contract_refund(text,text,bigint,text,text) to service_role;

alter table public.enterprise_contracts enable row level security;
alter table public.enterprise_contract_versions enable row level security;
alter table public.enterprise_contract_amendments enable row level security;
alter table public.enterprise_contract_events enable row level security;
alter table public.enterprise_contract_resources enable row level security;
alter table public.enterprise_stripe_products enable row level security;
alter table public.enterprise_stripe_prices enable row level security;
alter table public.enterprise_contract_billing_operations enable row level security;
alter table public.enterprise_contract_invoices enable row level security;
alter table public.enterprise_contract_payments enable row level security;
alter table public.enterprise_contract_adjustments enable row level security;
revoke all on public.enterprise_contracts,public.enterprise_contract_versions,public.enterprise_contract_amendments,
  public.enterprise_contract_events,public.enterprise_contract_resources,public.enterprise_stripe_products,
  public.enterprise_stripe_prices,public.enterprise_contract_billing_operations,public.enterprise_contract_invoices,
  public.enterprise_contract_payments,public.enterprise_contract_adjustments from anon,authenticated;
grant all on public.enterprise_contracts,public.enterprise_contract_versions,public.enterprise_contract_amendments,
  public.enterprise_contract_events,public.enterprise_contract_resources,public.enterprise_stripe_products,
  public.enterprise_stripe_prices,public.enterprise_contract_billing_operations,public.enterprise_contract_invoices,
  public.enterprise_contract_payments,public.enterprise_contract_adjustments to service_role;

commit;
