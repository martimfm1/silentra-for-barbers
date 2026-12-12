-- Enterprise website booking integrations.
-- Public identifiers are not credentials; allowed origins are enforced by the server.
begin;
create unique index if not exists shops_tenant_id_uidx on public.shops (barbershop_id, id);

create table if not exists public.booking_integrations (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  shop_id uuid not null,
  public_key uuid not null default gen_random_uuid(),
  name text not null,
  allowed_origins text[] not null default '{}',
  location_ids uuid[] not null default '{}',
  appearance jsonb not null default '{"mode":"auto","accentColor":"#10b981","borderRadius":"16px"}'::jsonb,
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint booking_integrations_public_key_uidx unique (public_key),
  constraint booking_integrations_shop_tenant_fkey foreign key (barbershop_id, shop_id) references public.shops(barbershop_id, id) on delete cascade,
  constraint booking_integrations_name_length check (char_length(name) between 1 and 100),
  constraint booking_integrations_origins_count check (cardinality(allowed_origins) between 1 and 20),
  constraint booking_integrations_locations_count check (cardinality(location_ids) <= 100),
  constraint booking_integrations_appearance_object check (jsonb_typeof(appearance) = 'object')
);
create index if not exists booking_integrations_tenant_idx on public.booking_integrations (barbershop_id, created_at desc);
alter table public.booking_integrations enable row level security;
revoke all on table public.booking_integrations from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.booking_integrations to service_role;
commit;
