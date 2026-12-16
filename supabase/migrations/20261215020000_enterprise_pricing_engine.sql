begin;

create schema if not exists private;

create table if not exists public.enterprise_pricing_catalogs (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 120),
  status text not null default 'active' check (status in ('active','inactive')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, barbershop_id)
);
create unique index if not exists enterprise_pricing_one_active_catalog_per_tenant
  on public.enterprise_pricing_catalogs(barbershop_id) where status = 'active';

create table if not exists public.enterprise_pricing_catalog_versions (
  id uuid primary key default gen_random_uuid(),
  catalog_id uuid not null references public.enterprise_pricing_catalogs(id) on delete cascade,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  currency text not null default 'EUR' check (currency = 'EUR'),
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  annual_discount_bps integer not null default 0 check (annual_discount_bps between 0 and 10000),
  minimum_recurring_cents bigint not null default 0 check (minimum_recurring_cents >= 0),
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (catalog_id, version_number),
  unique (id, barbershop_id),
  foreign key (catalog_id, barbershop_id)
    references public.enterprise_pricing_catalogs(id, barbershop_id) on delete cascade,
  check (valid_until is null or valid_until > valid_from),
  check ((status = 'draft' and published_at is null) or (status in ('published','archived') and published_at is not null))
);
create index if not exists enterprise_pricing_version_current_idx
  on public.enterprise_pricing_catalog_versions(barbershop_id, status, valid_from desc);

create table if not exists public.enterprise_pricing_components (
  id uuid primary key default gen_random_uuid(),
  catalog_version_id uuid not null,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  component_key text not null check (component_key ~ '^[a-z][a-z0-9_]{1,63}$'),
  name text not null check (char_length(trim(name)) between 2 and 120),
  description text,
  category text not null check (category in ('base','locations','professionals','websites','integrations','support','implementation','customizations')),
  interval text not null check (interval in ('month','year','one_time')),
  unit_amount_cents bigint not null check (unit_amount_cents between 0 and 100000000),
  included_quantity integer not null default 0 check (included_quantity between 0 and 500),
  min_quantity integer not null default 0 check (min_quantity between 0 and 500),
  max_quantity integer check (max_quantity between min_quantity and 500),
  tax_rate_bps integer not null default 0 check (tax_rate_bps between 0 and 100000),
  active boolean not null default true,
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  created_at timestamptz not null default now(),
  unique (catalog_version_id, component_key),
  unique (id, catalog_version_id, barbershop_id),
  foreign key (catalog_version_id, barbershop_id)
    references public.enterprise_pricing_catalog_versions(id, barbershop_id) on delete cascade,
  check (valid_until is null or valid_until > valid_from)
);
create index if not exists enterprise_pricing_components_lookup_idx
  on public.enterprise_pricing_components(barbershop_id, catalog_version_id, category, active);

create table if not exists public.enterprise_pricing_rules (
  id uuid primary key default gen_random_uuid(),
  catalog_version_id uuid not null,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  rule_key text not null check (rule_key ~ '^[a-z][a-z0-9_]{1,63}$'),
  rule_value jsonb not null default '{}'::jsonb check (jsonb_typeof(rule_value) = 'object'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (catalog_version_id, rule_key),
  foreign key (catalog_version_id, barbershop_id)
    references public.enterprise_pricing_catalog_versions(id, barbershop_id) on delete cascade
);

create table if not exists public.enterprise_pricing_discounts (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  catalog_version_id uuid not null,
  code text,
  name text not null check (char_length(trim(name)) between 2 and 120),
  discount_type text not null check (discount_type in ('percentage','fixed')),
  value bigint not null check (value >= 0),
  scope text not null default 'global' check (scope in ('global','component')),
  component_id uuid,
  priority integer not null default 100 check (priority between 0 and 10000),
  combinable boolean not null default false,
  max_discount_cents bigint check (max_discount_cents >= 0),
  minimum_subtotal_cents bigint not null default 0 check (minimum_subtotal_cents >= 0),
  valid_from timestamptz,
  valid_until timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (catalog_version_id, barbershop_id)
    references public.enterprise_pricing_catalog_versions(id, barbershop_id) on delete cascade,
  foreign key (component_id, catalog_version_id, barbershop_id)
    references public.enterprise_pricing_components(id, catalog_version_id, barbershop_id) on delete cascade,
  check ((scope = 'component') = (component_id is not null)),
  check (discount_type <> 'percentage' or value <= 10000),
  check (valid_until is null or valid_from is null or valid_until > valid_from),
  check (code is null or code = upper(trim(code)))
);
create unique index if not exists enterprise_pricing_discount_code_unique
  on public.enterprise_pricing_discounts(catalog_version_id, code) where code is not null;
create index if not exists enterprise_pricing_discounts_active_idx
  on public.enterprise_pricing_discounts(barbershop_id, catalog_version_id, active, priority);

create table if not exists public.enterprise_pricing_audit_logs (
  id bigint generated always as identity primary key,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  catalog_id uuid references public.enterprise_pricing_catalogs(id) on delete set null,
  catalog_version_id uuid references public.enterprise_pricing_catalog_versions(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('catalog.created','catalog.status.updated','version.created','version.published','component.created','discount.created','rule.created','version.settings.updated','simulation.created')),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now()
);
create index if not exists enterprise_pricing_audit_timeline_idx
  on public.enterprise_pricing_audit_logs(barbershop_id, created_at desc);

create or replace function private.prevent_published_pricing_mutation()
returns trigger language plpgsql set search_path = ''
as $$
declare v_version_id uuid;
begin
  if tg_table_name = 'enterprise_pricing_catalog_versions' then
    v_version_id := coalesce(old.id, new.id);
  else
    v_version_id := coalesce(old.catalog_version_id, new.catalog_version_id);
  end if;
  if exists (select 1 from public.enterprise_pricing_catalog_versions v
    where v.id = v_version_id and v.status = 'published') then
    raise exception 'PUBLISHED_PRICING_VERSION_IMMUTABLE' using errcode = '55000';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
drop trigger if exists enterprise_pricing_version_immutable on public.enterprise_pricing_catalog_versions;
create trigger enterprise_pricing_version_immutable
before update or delete on public.enterprise_pricing_catalog_versions
for each row execute function private.prevent_published_pricing_mutation();
drop trigger if exists enterprise_pricing_component_immutable on public.enterprise_pricing_components;
create trigger enterprise_pricing_component_immutable
before insert or update or delete on public.enterprise_pricing_components
for each row execute function private.prevent_published_pricing_mutation();
drop trigger if exists enterprise_pricing_rule_immutable on public.enterprise_pricing_rules;
create trigger enterprise_pricing_rule_immutable
before insert or update or delete on public.enterprise_pricing_rules
for each row execute function private.prevent_published_pricing_mutation();
drop trigger if exists enterprise_pricing_discount_immutable on public.enterprise_pricing_discounts;
create trigger enterprise_pricing_discount_immutable
before insert or update or delete on public.enterprise_pricing_discounts
for each row execute function private.prevent_published_pricing_mutation();

alter table public.enterprise_pricing_catalogs enable row level security;
alter table public.enterprise_pricing_catalog_versions enable row level security;
alter table public.enterprise_pricing_components enable row level security;
alter table public.enterprise_pricing_rules enable row level security;
alter table public.enterprise_pricing_discounts enable row level security;
alter table public.enterprise_pricing_audit_logs enable row level security;
revoke all on public.enterprise_pricing_catalogs, public.enterprise_pricing_catalog_versions,
  public.enterprise_pricing_components, public.enterprise_pricing_rules,
  public.enterprise_pricing_discounts, public.enterprise_pricing_audit_logs from anon, authenticated;
grant all on public.enterprise_pricing_catalogs, public.enterprise_pricing_catalog_versions,
  public.enterprise_pricing_components, public.enterprise_pricing_rules,
  public.enterprise_pricing_discounts, public.enterprise_pricing_audit_logs to service_role;

commit;
