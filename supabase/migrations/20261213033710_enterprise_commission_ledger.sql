-- Enterprise commissions: append-only POS-derived ledger, scoped rules and settlement periods.
-- Historical commission rows remain untouched. Every new sale snapshots its rule per POS line.
begin;

alter table public.pos_transaction_items
  add column if not exists professional_id uuid references public.professionals(id) on delete set null;

alter table public.commissions
  add column if not exists transaction_id uuid references public.pos_transactions(id) on delete restrict,
  add column if not exists transaction_item_id uuid references public.pos_transaction_items(id) on delete restrict,
  add column if not exists location_id uuid references public.locations(id) on delete restrict,
  add column if not exists service_id uuid references public.services(id) on delete set null,
  add column if not exists product_id uuid references public.inventory_products(id) on delete set null,
  add column if not exists gross_discount numeric(12,2) not null default 0,
  add column if not exists net_amount numeric(12,2) not null default 0,
  add column if not exists fixed_amount numeric(12,2),
  add column if not exists rule_id uuid,
  add column if not exists rule_snapshot jsonb not null default '{}'::jsonb,
  add column if not exists period_id uuid,
  add column if not exists created_by uuid references auth.users(id) on delete set null,
  add column if not exists approved_by uuid references auth.users(id) on delete set null,
  add column if not exists approved_at timestamptz,
  add column if not exists paid_by uuid references auth.users(id) on delete set null,
  add column if not exists paid_at timestamptz,
  add column if not exists source_type text not null default 'legacy'
    check (source_type in ('legacy', 'pos_sale'));

-- Keep the legacy percentage column type: commission_amount is a stored generated column
-- derived from it, and PostgreSQL does not permit altering its type while that dependency exists.
-- numeric(5,2) preserves percentage precision to 0.01%, sufficient for the commission ledger.

create unique index if not exists commissions_pos_line_uidx
  on public.commissions (transaction_item_id)
  where transaction_item_id is not null;
create index if not exists commissions_tenant_location_created_idx
  on public.commissions (barbershop_id, location_id, created_at desc);
create index if not exists commissions_tenant_professional_created_idx
  on public.commissions (barbershop_id, professional_id, created_at desc);

create table if not exists public.commission_rules (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 100),
  location_id uuid references public.locations(id) on delete restrict,
  professional_id uuid references public.professionals(id) on delete restrict,
  item_type text not null default 'all' check (item_type in ('all', 'service', 'product')),
  service_id uuid references public.services(id) on delete restrict,
  product_id uuid references public.inventory_products(id) on delete restrict,
  calculation_type text not null check (calculation_type in ('percentage', 'fixed')),
  percentage numeric(7,4),
  fixed_amount numeric(12,2),
  priority integer not null default 0 check (priority between -10000 and 10000),
  effective_from timestamptz not null default now(),
  effective_until timestamptz,
  active boolean not null default true,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint commission_rules_date_range_check check (effective_until is null or effective_until > effective_from),
  constraint commission_rules_calculation_check check (
    (calculation_type = 'percentage' and percentage is not null and percentage between 0 and 100 and fixed_amount is null)
    or (calculation_type = 'fixed' and fixed_amount is not null and fixed_amount >= 0 and percentage is null)
  ),
  constraint commission_rules_item_scope_check check (
    (item_type = 'all' and service_id is null and product_id is null)
    or (item_type = 'service' and product_id is null)
    or (item_type = 'product' and service_id is null)
  )
);
create index if not exists commission_rules_resolution_idx
  on public.commission_rules (
    barbershop_id, active, item_type, priority desc, effective_from desc
  );

create table if not exists public.commission_periods (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  location_id uuid references public.locations(id) on delete restrict,
  professional_id uuid references public.professionals(id) on delete restrict,
  period_start date not null,
  period_end date not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'paid')),
  gross_amount numeric(14,2) not null default 0,
  discount_amount numeric(14,2) not null default 0,
  net_revenue numeric(14,2) not null default 0,
  commission_total numeric(14,2) not null default 0,
  net_after_commission numeric(14,2) not null default 0,
  created_by uuid not null references auth.users(id) on delete restrict,
  approved_by uuid references auth.users(id) on delete restrict,
  paid_by uuid references auth.users(id) on delete restrict,
  approved_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint commission_periods_date_check check (period_end >= period_start),
  constraint commission_periods_paid_check check (
    (status <> 'paid') or (paid_by is not null and paid_at is not null)
  )
);
create unique index if not exists commission_periods_scope_dates_uidx
  on public.commission_periods (
    barbershop_id,
    coalesce(location_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(professional_id, '00000000-0000-0000-0000-000000000000'::uuid),
    period_start,
    period_end
  );
create index if not exists commission_periods_tenant_status_idx
  on public.commission_periods (barbershop_id, status, period_start desc);

alter table public.commissions
  drop constraint if exists commissions_period_id_fkey;
alter table public.commissions
  add constraint commissions_period_id_fkey
  foreign key (period_id) references public.commission_periods(id) on delete restrict;

create table if not exists public.commission_adjustments (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  commission_id uuid references public.commissions(id) on delete restrict,
  transaction_id uuid references public.pos_transactions(id) on delete restrict,
  professional_id uuid not null references public.professionals(id) on delete restrict,
  location_id uuid references public.locations(id) on delete restrict,
  source_refund_item_id uuid references public.pos_transaction_refund_items(id) on delete restrict,
  period_id uuid references public.commission_periods(id) on delete restrict,
  adjustment_type text not null check (adjustment_type in ('manual', 'refund', 'reversal')),
  amount numeric(12,2) not null,
  reason text not null check (char_length(trim(reason)) between 3 and 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'paid')),
  created_by uuid not null references auth.users(id) on delete restrict,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  paid_by uuid references auth.users(id) on delete set null,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint commission_adjustments_manual_amount_check check (
    adjustment_type <> 'manual' or amount <> 0
  ),
  constraint commission_adjustments_refund_amount_check check (
    adjustment_type not in ('refund', 'reversal') or amount <= 0
  )
);
create unique index if not exists commission_adjustments_refund_source_uidx
  on public.commission_adjustments (source_refund_item_id)
  where source_refund_item_id is not null;
create unique index if not exists commission_adjustments_reversal_uidx
  on public.commission_adjustments (commission_id)
  where adjustment_type = 'reversal' and commission_id is not null;
create index if not exists commission_adjustments_tenant_status_idx
  on public.commission_adjustments (barbershop_id, status, created_at desc);

create or replace function public.validate_commission_adjustment_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_commission public.commissions;
  v_period public.commission_periods;
  v_transaction_tenant uuid;
  v_refund_tenant uuid;
begin
  if not exists (
    select 1 from public.professionals professional
    where professional.id = new.professional_id
      and professional.barbershop_id = new.barbershop_id
  ) then
    raise exception using errcode = '23514', message = 'COMMISSION_ADJUSTMENT_PROFESSIONAL_TENANT_MISMATCH';
  end if;

  if new.location_id is not null then
    if not exists (
      select 1 from public.locations location
      where location.id = new.location_id
        and location.parent_barbershop_id = new.barbershop_id
    ) then
      raise exception using errcode = '23514', message = 'COMMISSION_ADJUSTMENT_LOCATION_TENANT_MISMATCH';
    end if;
    if new.adjustment_type = 'manual' and not exists (
      select 1 from public.professional_locations assignment
      where assignment.barbershop_id = new.barbershop_id
        and assignment.location_id = new.location_id
        and assignment.professional_id = new.professional_id
    ) then
      raise exception using errcode = '23514', message = 'COMMISSION_ADJUSTMENT_PROFESSIONAL_LOCATION_MISMATCH';
    end if;
  end if;

  if new.transaction_id is not null then
    select transaction.barbershop_id into v_transaction_tenant
    from public.pos_transactions transaction
    where transaction.id = new.transaction_id;
    if v_transaction_tenant is distinct from new.barbershop_id then
      raise exception using errcode = '23514', message = 'COMMISSION_ADJUSTMENT_TRANSACTION_TENANT_MISMATCH';
    end if;
  end if;

  if new.commission_id is not null then
    select * into v_commission
    from public.commissions commission
    where commission.id = new.commission_id;
    if not found
      or v_commission.barbershop_id is distinct from new.barbershop_id
      or v_commission.professional_id is distinct from new.professional_id
      or v_commission.location_id is distinct from new.location_id
      or (new.transaction_id is not null and v_commission.transaction_id is distinct from new.transaction_id)
    then
      raise exception using errcode = '23514', message = 'COMMISSION_ADJUSTMENT_COMMISSION_SCOPE_MISMATCH';
    end if;
  end if;

  if new.source_refund_item_id is not null then
    select refund_item.barbershop_id into v_refund_tenant
    from public.pos_transaction_refund_items refund_item
    where refund_item.id = new.source_refund_item_id;
    if v_refund_tenant is distinct from new.barbershop_id
      or new.adjustment_type <> 'refund'
      or new.commission_id is null
      or new.transaction_id is null
    then
      raise exception using errcode = '23514', message = 'COMMISSION_ADJUSTMENT_REFUND_SCOPE_MISMATCH';
    end if;
  elsif new.adjustment_type = 'refund' then
    raise exception using errcode = '23514', message = 'COMMISSION_ADJUSTMENT_REFUND_SOURCE_REQUIRED';
  end if;

  if new.period_id is not null then
    select * into v_period
    from public.commission_periods period
    where period.id = new.period_id;
    if not found
      or v_period.barbershop_id is distinct from new.barbershop_id
      or (v_period.location_id is not null and v_period.location_id is distinct from new.location_id)
      or (v_period.professional_id is not null and v_period.professional_id is distinct from new.professional_id)
    then
      raise exception using errcode = '23514', message = 'COMMISSION_ADJUSTMENT_PERIOD_SCOPE_MISMATCH';
    end if;
  end if;

  return new;
end;
$function$;
drop trigger if exists commission_adjustments_validate_scope on public.commission_adjustments;
create trigger commission_adjustments_validate_scope
before insert or update on public.commission_adjustments
for each row execute function public.validate_commission_adjustment_scope();

create table if not exists public.commission_audit_events (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  entity_type text not null,
  entity_id uuid not null,
  action text not null,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);
create index if not exists commission_audit_tenant_created_idx
  on public.commission_audit_events (barbershop_id, created_at desc);

-- Restrict direct reads of existing commission rows to active assigned locations.
drop policy if exists commissions_staff_read on public.commissions;
create policy commissions_staff_read
on public.commissions
for select
to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['commissions']::text[]))
  or
  (location_id is not null and private.has_location_permission(location_id, array['commissions']::text[]))
);

alter table public.commission_rules enable row level security;
alter table public.commission_periods enable row level security;
alter table public.commission_adjustments enable row level security;
alter table public.commission_audit_events enable row level security;
revoke all on public.commission_rules, public.commission_periods,
  public.commission_adjustments, public.commission_audit_events
  from public, anon, authenticated;
grant select, insert, update on public.commission_rules,
  public.commission_periods, public.commission_adjustments,
  public.commission_audit_events to service_role;
grant select, insert, update on public.commissions to service_role;
revoke insert, update, delete on public.commissions from public, anon, authenticated;

create or replace function public.validate_commission_rule_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.location_id is not null and not exists (
    select 1 from public.locations l
    where l.id = new.location_id and l.parent_barbershop_id = new.barbershop_id
  ) then
    raise exception using errcode = '23514', message = 'COMMISSION_RULE_LOCATION_TENANT_MISMATCH';
  end if;
  if new.active and new.location_id is not null and not exists (
    select 1 from public.locations l
    where l.id = new.location_id and l.parent_barbershop_id = new.barbershop_id and l.active = true
  ) then
    raise exception using errcode = '23514', message = 'COMMISSION_RULE_LOCATION_INACTIVE';
  end if;
  if new.professional_id is not null and not exists (
    select 1 from public.professionals p
    where p.id = new.professional_id and p.barbershop_id = new.barbershop_id
  ) then
    raise exception using errcode = '23514', message = 'COMMISSION_RULE_PROFESSIONAL_TENANT_MISMATCH';
  end if;
  if new.active and new.location_id is not null and new.professional_id is not null and not exists (
    select 1 from public.professional_locations assignment
    where assignment.barbershop_id = new.barbershop_id
      and assignment.location_id = new.location_id
      and assignment.professional_id = new.professional_id
      and assignment.active = true
  ) then
    raise exception using errcode = '23514', message = 'COMMISSION_RULE_PROFESSIONAL_LOCATION_MISMATCH';
  end if;
  if new.service_id is not null and not exists (
    select 1 from public.services s
    where s.id = new.service_id and s.barbershop_id = new.barbershop_id
  ) then
    raise exception using errcode = '23514', message = 'COMMISSION_RULE_SERVICE_TENANT_MISMATCH';
  end if;
  if new.product_id is not null and not exists (
    select 1 from public.inventory_products p
    where p.id = new.product_id and p.barbershop_id = new.barbershop_id
  ) then
    raise exception using errcode = '23514', message = 'COMMISSION_RULE_PRODUCT_TENANT_MISMATCH';
  end if;
  if new.active and new.location_id is not null and new.product_id is not null and exists (
    select 1 from public.inventory_products p
    where p.id = new.product_id and p.barbershop_id = new.barbershop_id
      and p.location_id is not null and p.location_id <> new.location_id
  ) then
    raise exception using errcode = '23514', message = 'COMMISSION_RULE_PRODUCT_LOCATION_MISMATCH';
  end if;
  new.name := trim(new.name);
  new.updated_at := now();
  return new;
end;
$function$;
drop trigger if exists commission_rules_validate_scope on public.commission_rules;
create trigger commission_rules_validate_scope
before insert or update on public.commission_rules
for each row execute function public.validate_commission_rule_scope();

create or replace function public.prevent_commission_snapshot_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = '55000', message = 'COMMISSION_LEDGER_APPEND_ONLY';
  end if;
  if row(
    new.barbershop_id, new.professional_id, new.appointment_id, new.gross_amount,
    new.commission_percentage, new.commission_amount, new.transaction_id,
    new.transaction_item_id, new.location_id, new.service_id, new.product_id,
    new.gross_discount, new.net_amount, new.fixed_amount, new.rule_id,
    new.rule_snapshot, new.created_by, new.source_type
  ) is distinct from row(
    old.barbershop_id, old.professional_id, old.appointment_id, old.gross_amount,
    old.commission_percentage, old.commission_amount, old.transaction_id,
    old.transaction_item_id, old.location_id, old.service_id, old.product_id,
    old.gross_discount, old.net_amount, old.fixed_amount, old.rule_id,
    old.rule_snapshot, old.created_by, old.source_type
  ) then
    raise exception using errcode = '55000', message = 'COMMISSION_SNAPSHOT_IMMUTABLE';
  end if;
  new.updated_at := now();
  return new;
end;
$function$;
drop trigger if exists commissions_snapshot_guard on public.commissions;
create trigger commissions_snapshot_guard
before update or delete on public.commissions
for each row execute function public.prevent_commission_snapshot_mutation();

create or replace function public.prevent_commission_adjustment_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = '55000', message = 'COMMISSION_ADJUSTMENTS_APPEND_ONLY';
  end if;
  if row(
    new.barbershop_id, new.commission_id, new.transaction_id, new.professional_id,
    new.location_id, new.source_refund_item_id, new.adjustment_type, new.amount,
    new.reason, new.created_by
  ) is distinct from row(
    old.barbershop_id, old.commission_id, old.transaction_id, old.professional_id,
    old.location_id, old.source_refund_item_id, old.adjustment_type, old.amount,
    old.reason, old.created_by
  ) then
    raise exception using errcode = '55000', message = 'COMMISSION_ADJUSTMENT_IMMUTABLE';
  end if;
  new.updated_at := now();
  return new;
end;
$function$;
drop trigger if exists commission_adjustments_snapshot_guard on public.commission_adjustments;
create trigger commission_adjustments_snapshot_guard
before update or delete on public.commission_adjustments
for each row execute function public.prevent_commission_adjustment_mutation();

create or replace function public.audit_commission_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_before jsonb;
  v_after jsonb;
  v_tenant uuid;
  v_entity_id uuid;
  v_actor uuid;
begin
  if tg_op <> 'INSERT' then v_before := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_after := to_jsonb(new); end if;
  v_tenant := coalesce((v_after->>'barbershop_id')::uuid, (v_before->>'barbershop_id')::uuid);
  v_entity_id := coalesce((v_after->>'id')::uuid, (v_before->>'id')::uuid);
  v_actor := coalesce(
    (v_after->>'updated_by')::uuid,
    (v_after->>'approved_by')::uuid,
    (v_after->>'paid_by')::uuid,
    (v_after->>'created_by')::uuid,
    auth.uid()
  );
  if v_tenant is not null and v_entity_id is not null then
    insert into public.commission_audit_events (
      barbershop_id, actor_id, entity_type, entity_id, action, before_data, after_data
    ) values (
      v_tenant, v_actor, tg_table_name, v_entity_id, lower(tg_op), v_before, v_after
    );
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

drop trigger if exists commission_rules_audit on public.commission_rules;
create trigger commission_rules_audit
after insert or update on public.commission_rules
for each row execute function public.audit_commission_mutation();
drop trigger if exists commissions_audit on public.commissions;
create trigger commissions_audit
after insert or update on public.commissions
for each row execute function public.audit_commission_mutation();
drop trigger if exists commission_periods_audit on public.commission_periods;
create trigger commission_periods_audit
after insert or update on public.commission_periods
for each row execute function public.audit_commission_mutation();
drop trigger if exists commission_adjustments_audit on public.commission_adjustments;
create trigger commission_adjustments_audit
after insert or update on public.commission_adjustments
for each row execute function public.audit_commission_mutation();

create or replace function public.resolve_pos_item_professional()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant uuid;
  v_created_by uuid;
  v_location_id uuid;
  v_appointment_professional uuid;
begin
  select tx.barbershop_id, tx.created_by, tx.location_id, appointment.professional_id
    into v_tenant, v_created_by, v_location_id, v_appointment_professional
  from public.pos_transactions tx
  left join public.appointments appointment
    on appointment.id = tx.appointment_id
   and appointment.barbershop_id = tx.barbershop_id
  where tx.id = new.transaction_id;

  if new.professional_id is null then
    new.professional_id := v_appointment_professional;
  end if;
  if new.professional_id is null and v_created_by is not null then
    select professional.id into new.professional_id
    from public.professionals professional
    where professional.barbershop_id = v_tenant
      and professional.user_id = v_created_by
    order by professional.created_at asc
    limit 1;
  end if;
  if new.professional_id is not null and not exists (
    select 1 from public.professionals professional
    where professional.id = new.professional_id
      and professional.barbershop_id = v_tenant
  ) then
    raise exception using errcode = '23514', message = 'POS_ITEM_PROFESSIONAL_TENANT_MISMATCH';
  end if;
  if new.professional_id is not null and v_location_id is not null and not exists (
    select 1 from public.professional_locations assignment
    where assignment.barbershop_id = v_tenant
      and assignment.professional_id = new.professional_id
      and assignment.location_id = v_location_id
      and assignment.active = true
  ) then
    raise exception using errcode = '42501', message = 'Professional is not assigned to this sale location';
  end if;
  return new;
end;
$function$;
drop trigger if exists pos_items_resolve_commission_professional on public.pos_transaction_items;
create trigger pos_items_resolve_commission_professional
before insert on public.pos_transaction_items
for each row execute function public.resolve_pos_item_professional();

create or replace function public.create_commission_for_pos_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_transaction public.pos_transactions;
  v_professional public.professionals;
  v_rule public.commission_rules;
  v_item_type text;
  v_gross numeric(12,2);
  v_subtotal numeric(14,2);
  v_discount numeric(14,2);
  v_gross_before numeric(14,2);
  v_gross_after numeric(14,2);
  v_discount_before numeric(14,2);
  v_discount_after numeric(14,2);
  v_allocated_discount numeric(12,2);
  v_net numeric(12,2);
  v_rate numeric(7,4) := 0;
  v_fixed numeric(12,2);
  v_calculation_type text;
  v_commission numeric(12,2);
  v_rule_id uuid;
  v_rule_name text;
  v_rule_priority integer;
  v_snapshot jsonb;
begin
  select * into v_transaction
  from public.pos_transactions tx
  where tx.id = new.transaction_id;
  if not found or v_transaction.status <> 'completed' then return null; end if;

  select * into v_professional
  from public.professionals professional
  where professional.id = new.professional_id
    and professional.barbershop_id = v_transaction.barbershop_id;
  if not found then return null; end if;

  v_item_type := case when new.product_id is not null then 'product' else 'service' end;
  v_gross := round(coalesce(new.total, new.quantity * new.unit_price), 2);
  v_subtotal := round(v_transaction.subtotal, 2);
  v_discount := round(v_transaction.discount, 2);

  select
    coalesce(sum(round(coalesce(item.total, item.quantity * item.unit_price), 2)), 0)
  into v_gross_before
  from public.pos_transaction_items item
  where item.transaction_id = new.transaction_id
    and item.id < new.id;

  v_gross_after := v_gross_before + v_gross;
  if v_subtotal > 0 then
    v_discount_before := round(v_discount * v_gross_before / v_subtotal, 2);
    v_discount_after := round(v_discount * v_gross_after / v_subtotal, 2);
  else
    v_discount_before := 0;
    v_discount_after := 0;
  end if;
  v_allocated_discount := greatest(0, v_discount_after - v_discount_before);
  v_net := greatest(0, round(v_gross - v_allocated_discount, 2));

  select rule.* into v_rule
  from public.commission_rules rule
  where rule.barbershop_id = v_transaction.barbershop_id
    and rule.active = true
    and rule.effective_from <= v_transaction.created_at
    and (rule.effective_until is null or rule.effective_until > v_transaction.created_at)
    and (rule.location_id is null or rule.location_id is not distinct from v_transaction.location_id)
    and (rule.professional_id is null or rule.professional_id = new.professional_id)
    and (
      rule.item_type = 'all'
      or (rule.item_type = 'service' and new.service_id is not null
        and (rule.service_id is null or rule.service_id = new.service_id))
      or (rule.item_type = 'product' and new.product_id is not null
        and (rule.product_id is null or rule.product_id = new.product_id))
    )
  order by
    rule.priority desc,
    (case when rule.professional_id is not null then 4 else 0 end
      + case when rule.location_id is not null then 2 else 0 end
      + case when rule.item_type <> 'all' then 1 else 0 end
      + case when rule.service_id is not null or rule.product_id is not null then 2 else 0 end) desc,
    rule.updated_at desc,
    rule.created_at desc,
    rule.id
  limit 1;

  if found then
    v_calculation_type := v_rule.calculation_type;
    v_rate := coalesce(v_rule.percentage, 0);
    v_fixed := v_rule.fixed_amount;
    v_rule_id := v_rule.id;
    v_rule_name := v_rule.name;
    v_rule_priority := v_rule.priority;
  else
    v_calculation_type := 'percentage';
    v_rate := coalesce(v_professional.commission_percentage, 50);
    v_fixed := null;
    v_rule_id := null;
    v_rule_name := 'Legacy professional default';
    v_rule_priority := 0;
  end if;

  if v_calculation_type = 'fixed' then
    -- Fixed commission is discounted proportionally with the sold line.
    v_commission := case
      when v_gross > 0 then round(coalesce(v_fixed, 0) * new.quantity * v_net / v_gross, 2)
      else 0
    end;
  else
    v_commission := round(v_net * v_rate / 100, 2);
  end if;

  if v_commission < 0 then return null; end if;

  v_snapshot := jsonb_build_object(
    'version', 1,
    'calculationType', v_calculation_type,
    'percentage', case when v_calculation_type = 'percentage' then v_rate else null end,
    'fixedAmount', v_fixed,
    'fixedUnit', 'per_item',
    'ruleId', v_rule_id,
    'ruleName', v_rule_name,
    'priority', v_rule_priority,
    'locationId', v_transaction.location_id,
    'professionalId', new.professional_id,
    'serviceId', new.service_id,
    'productId', new.product_id,
    'itemType', v_item_type,
    'quantity', new.quantity,
    'unitPrice', new.unit_price,
    'grossAmount', v_gross,
    'discountAmount', v_allocated_discount,
    'netAmount', v_net,
    'commissionAmount', v_commission,
    'effectiveAt', v_transaction.created_at
  );

  insert into public.commissions (
    barbershop_id, professional_id, appointment_id, transaction_id,
    transaction_item_id, location_id, service_id, product_id,
    gross_amount, commission_percentage, commission_amount,
    gross_discount, net_amount, fixed_amount, rule_id, rule_snapshot,
    created_by, source_type, status
  ) values (
    v_transaction.barbershop_id, new.professional_id, v_transaction.appointment_id,
    v_transaction.id, new.id, v_transaction.location_id, new.service_id, new.product_id,
    v_gross, v_rate, v_commission, v_allocated_discount, v_net,
    v_fixed, v_rule_id, v_snapshot, v_transaction.created_by, 'pos_sale', 'pending'
  )
  on conflict (transaction_item_id) where transaction_item_id is not null do nothing;

  return null;
end;
$function$;

drop trigger if exists pos_items_create_commission on public.pos_transaction_items;
create constraint trigger pos_items_create_commission
after insert on public.pos_transaction_items
deferrable initially deferred
for each row execute function public.create_commission_for_pos_item();

create or replace function public.record_commission_refund_adjustment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_commission public.commissions;
  v_rate numeric(7,4);
  v_fixed numeric(12,2);
  v_calculation_type text;
  v_target numeric(12,2);
  v_previously_reversed numeric(12,2);
  v_delta numeric(12,2);
  v_created_by uuid;
begin
  select * into v_commission
  from public.commissions commission
  where commission.transaction_item_id = new.transaction_item_id
    and commission.barbershop_id = new.barbershop_id;
  if not found then return null; end if;

  v_calculation_type := v_commission.rule_snapshot->>'calculationType';
  v_rate := coalesce((v_commission.rule_snapshot->>'percentage')::numeric, 0);
  v_fixed := coalesce((v_commission.rule_snapshot->>'fixedAmount')::numeric, 0);

  if v_calculation_type = 'fixed' then
    -- Reverse the discounted share of the fixed-per-unit commission.
    select round(
      coalesce(sum(refund_item.quantity), 0) * v_fixed
      * coalesce(v_commission.net_amount / nullif(v_commission.gross_amount, 0), 0),
      2
    )
      into v_target
    from public.pos_transaction_refund_items refund_item
    where refund_item.transaction_item_id = new.transaction_item_id
      and refund_item.barbershop_id = new.barbershop_id;
  else
    select round(coalesce(sum(refund_item.amount), 0) * v_rate / 100, 2)
      into v_target
    from public.pos_transaction_refund_items refund_item
    where refund_item.transaction_item_id = new.transaction_item_id
      and refund_item.barbershop_id = new.barbershop_id;
  end if;

  select abs(coalesce(sum(adjustment.amount), 0))
    into v_previously_reversed
  from public.commission_adjustments adjustment
  where adjustment.commission_id = v_commission.id
    and adjustment.adjustment_type = 'refund';

  v_delta := greatest(0, round(v_target - v_previously_reversed, 2));
  select refund.created_by into v_created_by
  from public.pos_transaction_refunds refund
  where refund.id = new.refund_id
    and refund.barbershop_id = new.barbershop_id;
  insert into public.commission_adjustments (
    barbershop_id, commission_id, transaction_id, professional_id,
    location_id, source_refund_item_id, adjustment_type, amount, reason,
    status, created_by
  ) values (
    new.barbershop_id, v_commission.id, v_commission.transaction_id,
    v_commission.professional_id, v_commission.location_id, new.id,
    'refund', -v_delta, 'POS item refund', 'pending', v_created_by
  )
  on conflict (source_refund_item_id) where source_refund_item_id is not null do nothing;
  return null;
end;
$function$;

drop trigger if exists pos_refund_items_adjust_commission on public.pos_transaction_refund_items;
create trigger pos_refund_items_adjust_commission
after insert on public.pos_transaction_refund_items
for each row execute function public.record_commission_refund_adjustment();

create or replace function public.record_commission_full_reversal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if old.status = 'completed' and new.status in ('refunded', 'void')
    and not exists (
      select 1 from public.pos_transaction_refunds refund
      where refund.transaction_id = new.id
        and refund.barbershop_id = new.barbershop_id
    )
  then
    insert into public.commission_adjustments (
      barbershop_id, commission_id, transaction_id, professional_id,
      location_id, adjustment_type, amount, reason, status, created_by
    )
    select
      commission.barbershop_id, commission.id, commission.transaction_id,
      commission.professional_id, commission.location_id, 'reversal',
      -commission.commission_amount,
      case when new.status = 'void' then 'POS sale voided' else 'POS sale fully refunded' end,
      'pending', coalesce(new.reversed_by, new.created_by)
    from public.commissions commission
    where commission.transaction_id = new.id
      and commission.source_type = 'pos_sale'
    on conflict (commission_id) where adjustment_type = 'reversal' and commission_id is not null
    do nothing;
  end if;
  return new;
end;
$function$;
drop trigger if exists pos_transactions_reverse_commissions on public.pos_transactions;
create trigger pos_transactions_reverse_commissions
after update of status on public.pos_transactions
for each row execute function public.record_commission_full_reversal();

create or replace function public.create_commission_period_atomic(
  p_barbershop_id uuid,
  p_created_by uuid,
  p_period_start date,
  p_period_end date,
  p_location_id uuid default null,
  p_professional_id uuid default null
)
returns public.commission_periods
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_period public.commission_periods;
  v_gross numeric(14,2);
  v_discount numeric(14,2);
  v_net numeric(14,2);
  v_commissions numeric(14,2);
begin
  if p_barbershop_id is null or p_created_by is null or p_period_start is null
    or p_period_end is null or p_period_end < p_period_start
    or p_period_end - p_period_start > 366 then
    raise exception using errcode = '22023', message = 'COMMISSION_PERIOD_INVALID_RANGE';
  end if;
  if p_location_id is not null and not exists (
    select 1 from public.locations l
    where l.id = p_location_id and l.parent_barbershop_id = p_barbershop_id
  ) then
    raise exception using errcode = '42501', message = 'COMMISSION_PERIOD_INVALID_LOCATION';
  end if;
  if p_professional_id is not null and not exists (
    select 1 from public.professionals p
    where p.id = p_professional_id and p.barbershop_id = p_barbershop_id
  ) then
    raise exception using errcode = '42501', message = 'COMMISSION_PERIOD_INVALID_PROFESSIONAL';
  end if;
  if p_location_id is not null and p_professional_id is not null and not exists (
    select 1 from public.professional_locations assignment
    where assignment.barbershop_id = p_barbershop_id
      and assignment.location_id = p_location_id
      and assignment.professional_id = p_professional_id
  ) then
    raise exception using errcode = '42501', message = 'COMMISSION_PERIOD_PROFESSIONAL_LOCATION_MISMATCH';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(
    p_barbershop_id::text || ':commission-period:'
    || coalesce(p_location_id::text, '*') || ':'
    || coalesce(p_professional_id::text, '*') || ':'
    || p_period_start::text || ':' || p_period_end::text, 0
  ));

  select * into v_period from public.commission_periods period
  where period.barbershop_id = p_barbershop_id
    and period.location_id is not distinct from p_location_id
    and period.professional_id is not distinct from p_professional_id
    and period.period_start = p_period_start
    and period.period_end = p_period_end
  for update;
  if found then
    raise exception using errcode = '23505', message = 'COMMISSION_PERIOD_ALREADY_EXISTS';
  end if;

  insert into public.commission_periods (
    barbershop_id, location_id, professional_id,
    period_start, period_end, created_by
  ) values (
    p_barbershop_id, p_location_id, p_professional_id,
    p_period_start, p_period_end, p_created_by
  ) returning * into v_period;

  update public.commissions commission
  set period_id = v_period.id
  where commission.barbershop_id = p_barbershop_id
    and commission.status = 'pending'
    and commission.period_id is null
    and (p_location_id is null or commission.location_id = p_location_id)
    and (p_professional_id is null or commission.professional_id = p_professional_id)
    and (commission.created_at at time zone coalesce((
      select location.timezone from public.locations location where location.id = commission.location_id
    ), 'Europe/Lisbon'))::date between p_period_start and p_period_end;

  update public.commission_adjustments adjustment
  set period_id = v_period.id
  where adjustment.barbershop_id = p_barbershop_id
    and adjustment.status = 'pending'
    and adjustment.period_id is null
    and (p_location_id is null or adjustment.location_id = p_location_id)
    and (p_professional_id is null or adjustment.professional_id = p_professional_id)
    and (adjustment.created_at at time zone coalesce((
      select location.timezone from public.locations location where location.id = adjustment.location_id
    ), 'Europe/Lisbon'))::date between p_period_start and p_period_end;

  select
    coalesce(sum(commission.gross_amount), 0),
    coalesce(sum(commission.gross_discount), 0),
    coalesce(sum(commission.net_amount), 0),
    coalesce(sum(commission.commission_amount), 0)
  into v_gross, v_discount, v_net, v_commissions
  from public.commissions commission
  where commission.period_id = v_period.id;

  select v_commissions + coalesce(sum(adjustment.amount), 0)
    into v_commissions
  from public.commission_adjustments adjustment
  where adjustment.period_id = v_period.id;

  update public.commission_periods
  set gross_amount = v_gross,
      discount_amount = v_discount,
      net_revenue = v_net,
      commission_total = v_commissions,
      net_after_commission = v_net - v_commissions,
      updated_at = now()
  where id = v_period.id
  returning * into v_period;

  return v_period;
end;
$function$;

create or replace function public.transition_commission_period_atomic(
  p_period_id uuid,
  p_barbershop_id uuid,
  p_actor_id uuid,
  p_action text
)
returns public.commission_periods
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_period public.commission_periods;
  v_next_status text;
begin
  if p_period_id is null or p_barbershop_id is null or p_actor_id is null
    or p_action not in ('approve', 'pay') then
    raise exception using errcode = '22023', message = 'COMMISSION_PERIOD_INVALID_TRANSITION';
  end if;
  select * into v_period from public.commission_periods
  where id = p_period_id and barbershop_id = p_barbershop_id
  for update;
  if not found then
    raise exception using errcode = '42501', message = 'COMMISSION_PERIOD_NOT_FOUND';
  end if;

  if p_action = 'approve' and v_period.status = 'pending' then
    v_next_status := 'approved';
    update public.commission_periods
    set status = v_next_status, approved_by = p_actor_id, approved_at = now(), updated_at = now()
    where id = p_period_id returning * into v_period;
    update public.commissions
    set status = 'approved', approved_by = p_actor_id, approved_at = now(), updated_at = now()
    where period_id = p_period_id and status = 'pending';
    update public.commission_adjustments
    set status = 'approved', approved_by = p_actor_id, approved_at = now(), updated_at = now()
    where period_id = p_period_id and status = 'pending';
  elsif p_action = 'pay' and v_period.status = 'approved' then
    v_next_status := 'paid';
    update public.commission_periods
    set status = v_next_status, paid_by = p_actor_id, paid_at = now(), updated_at = now()
    where id = p_period_id returning * into v_period;
    update public.commissions
    set status = 'paid', paid_by = p_actor_id, paid_at = now(), updated_at = now()
    where period_id = p_period_id and status = 'approved';
    update public.commission_adjustments
    set status = 'paid', paid_by = p_actor_id, paid_at = now(), updated_at = now()
    where period_id = p_period_id and status = 'approved';
  else
    raise exception using errcode = '40901', message = 'COMMISSION_PERIOD_INVALID_TRANSITION';
  end if;
  return v_period;
end;
$function$;

create or replace function public.get_commission_dashboard_metrics(
  p_barbershop_id uuid,
  p_from date,
  p_to date,
  p_location_ids uuid[] default null,
  p_professional_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_payload jsonb;
  v_invalid_locations integer;
begin
  if p_barbershop_id is null or p_from is null or p_to is null
    or p_to < p_from or p_to - p_from > 366 then
    raise exception using errcode = '22023', message = 'COMMISSION_DASHBOARD_INVALID_RANGE';
  end if;
  if coalesce(cardinality(p_location_ids), 0) > 0 then
    select count(*) into v_invalid_locations
    from unnest(p_location_ids) requested(id)
    left join public.locations location
      on location.id = requested.id and location.parent_barbershop_id = p_barbershop_id
    where location.id is null;
    if v_invalid_locations > 0 then
      raise exception using errcode = '42501', message = 'COMMISSION_DASHBOARD_INVALID_LOCATION';
    end if;
  end if;

  with selected_commissions as (
    select commission.*
    from public.commissions commission
    where commission.barbershop_id = p_barbershop_id
      and commission.created_at::date between p_from and p_to
      and (coalesce(cardinality(p_location_ids), 0) = 0 or commission.location_id = any(p_location_ids))
      and (p_professional_id is null or commission.professional_id = p_professional_id)
  ),
  selected_adjustments as (
    select adjustment.*
    from public.commission_adjustments adjustment
    where adjustment.barbershop_id = p_barbershop_id
      and adjustment.created_at::date between p_from and p_to
      and (coalesce(cardinality(p_location_ids), 0) = 0 or adjustment.location_id = any(p_location_ids))
      and (p_professional_id is null or adjustment.professional_id = p_professional_id)
  ),
  pos_revenue as (
    select coalesce(sum(
      case
        when transaction.status = 'completed' then
          greatest(0, transaction.total - coalesce(refunds.refunded, 0))
        else 0
      end
    ), 0)::numeric as revenue
    from public.pos_transactions transaction
    left join lateral (
      select sum(refund.refund_total)::numeric as refunded
      from public.pos_transaction_refunds refund
      where refund.transaction_id = transaction.id
        and refund.barbershop_id = transaction.barbershop_id
    ) refunds on true
    where transaction.barbershop_id = p_barbershop_id
      and transaction.created_at::date between p_from and p_to
      and (coalesce(cardinality(p_location_ids), 0) = 0 or transaction.location_id = any(p_location_ids))
  ),
  professional_commissions as (
    select professional_id,
      sum(commission_amount)::numeric as amount,
      sum(net_amount)::numeric as net_revenue
    from selected_commissions
    group by professional_id
  ),
  professional_adjustments as (
    select professional_id, sum(amount)::numeric as amount
    from selected_adjustments
    group by professional_id
  ),
  professional_rows as (
    select
      professional.id,
      professional.name,
      coalesce(commission.amount, 0) + coalesce(adjustment.amount, 0) as total_commission,
      coalesce(commission.net_revenue, 0) as net_revenue
    from public.professionals professional
    left join professional_commissions commission on commission.professional_id = professional.id
    left join professional_adjustments adjustment on adjustment.professional_id = professional.id
    where professional.barbershop_id = p_barbershop_id
      and (p_professional_id is null or professional.id = p_professional_id)
      and (
        exists (
          select 1 from professional_commissions event
          where event.professional_id = professional.id
        )
        or exists (
          select 1 from professional_adjustments event
          where event.professional_id = professional.id
        )
      )
  ),
  location_commissions as (
    select location_id, sum(commission_amount)::numeric as amount,
      sum(net_amount)::numeric as net_revenue
    from selected_commissions
    where location_id is not null
    group by location_id
  ),
  location_adjustments as (
    select location_id, sum(amount)::numeric as amount
    from selected_adjustments
    where location_id is not null
    group by location_id
  ),
  location_rows as (
    select
      location.id,
      location.name,
      coalesce(commission.amount, 0) + coalesce(adjustment.amount, 0) as total_commission,
      coalesce(commission.net_revenue, 0) as net_revenue
    from public.locations location
    left join location_commissions commission on commission.location_id = location.id
    left join location_adjustments adjustment on adjustment.location_id = location.id
    where location.parent_barbershop_id = p_barbershop_id
      and (coalesce(cardinality(p_location_ids), 0) = 0 or location.id = any(p_location_ids))
  ),
  month_rows as (
    select month, sum(amount)::numeric as commission
    from (
      select
        to_char(date_trunc('month', commission.created_at), 'YYYY-MM') as month,
        commission.commission_amount as amount
      from selected_commissions commission
      union all
      select
        to_char(date_trunc('month', adjustment.created_at), 'YYYY-MM') as month,
        adjustment.amount as amount
      from selected_adjustments adjustment
    ) monthly_events
    group by month
  )
  select jsonb_build_object(
    'overview', jsonb_build_object(
      'posRevenue', (select revenue from pos_revenue),
      'grossAmount', coalesce((select sum(gross_amount) from selected_commissions), 0),
      'discountAmount', coalesce((select sum(gross_discount) from selected_commissions), 0),
      'commissionAmount',
        coalesce((select sum(commission_amount) from selected_commissions), 0)
        + coalesce((select sum(amount) from selected_adjustments), 0),
      'pending',
        coalesce((select sum(commission_amount) from selected_commissions where status = 'pending'), 0)
        + coalesce((select sum(amount) from selected_adjustments where status = 'pending'), 0),
      'approved',
        coalesce((select sum(commission_amount) from selected_commissions where status = 'approved'), 0)
        + coalesce((select sum(amount) from selected_adjustments where status = 'approved'), 0),
      'paid',
        coalesce((select sum(commission_amount) from selected_commissions where status = 'paid'), 0)
        + coalesce((select sum(amount) from selected_adjustments where status = 'paid'), 0),
      'netRevenue', coalesce((select revenue from pos_revenue), 0)
        - coalesce((select sum(commission_amount) from selected_commissions), 0)
        - coalesce((select sum(amount) from selected_adjustments), 0)
    ),
    'professionals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'professionalId', id, 'name', name,
        'commissionAmount', total_commission, 'netRevenue', net_revenue
      ) order by total_commission desc)
      from professional_rows
    ), '[]'::jsonb),
    'locations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'locationId', id, 'name', name,
        'commissionAmount', total_commission, 'netRevenue', net_revenue
      ) order by total_commission desc)
      from location_rows
    ), '[]'::jsonb),
    'monthly', coalesce((
      select jsonb_agg(jsonb_build_object('month', month, 'commissionAmount', commission) order by month)
      from month_rows
    ), '[]'::jsonb)
  )
  into v_payload;

  return coalesce(v_payload, '{}'::jsonb);
end;
$function$;

revoke all on function public.validate_commission_adjustment_scope() from public, anon, authenticated;
revoke all on function public.validate_commission_rule_scope() from public, anon, authenticated;
revoke all on function public.prevent_commission_snapshot_mutation() from public, anon, authenticated;
revoke all on function public.prevent_commission_adjustment_mutation() from public, anon, authenticated;
revoke all on function public.audit_commission_mutation() from public, anon, authenticated;
revoke all on function public.resolve_pos_item_professional() from public, anon, authenticated;
revoke all on function public.create_commission_for_pos_item() from public, anon, authenticated;
revoke all on function public.record_commission_refund_adjustment() from public, anon, authenticated;
revoke all on function public.record_commission_full_reversal() from public, anon, authenticated;
revoke all on function public.create_commission_period_atomic(uuid, uuid, date, date, uuid, uuid) from public, anon, authenticated;
revoke all on function public.transition_commission_period_atomic(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.get_commission_dashboard_metrics(uuid, date, date, uuid[], uuid) from public, anon, authenticated;
grant execute on function public.create_commission_period_atomic(uuid, uuid, date, date, uuid, uuid) to service_role;
grant execute on function public.transition_commission_period_atomic(uuid, uuid, uuid, text) to service_role;
grant execute on function public.get_commission_dashboard_metrics(uuid, date, date, uuid[], uuid) to service_role;

comment on table public.commission_rules is 'Tenant-scoped commission rules. Rules are resolved at POS transaction time and snapshotted into the commission ledger.';
comment on table public.commission_periods is 'Auditable commission settlement periods. Commissions and adjustments are attached once and transition pending → approved → paid.';
comment on table public.commission_adjustments is 'Append-only signed commission adjustments. POS refunds and reversals create negative entries.';
comment on table public.commission_audit_events is 'Immutable audit trail for commission rules, ledger, adjustments and settlement changes.';

notify pgrst, 'reload schema';
commit;
