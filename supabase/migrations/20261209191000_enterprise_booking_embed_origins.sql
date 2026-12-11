-- Tenant-managed allowlist for the external Silentra booking embed.
-- The settings table is intentionally service-role-only; public pages never
-- expose the configured origins through the Data API.

create table if not exists public.barbershop_booking_embed_settings (
  barbershop_id uuid primary key
    references public.barbershops(id) on delete cascade,
  enabled boolean not null default false,
  allowed_origins text[] not null default '{}'::text[],
  updated_at timestamptz not null default now(),
  constraint barbershop_booking_embed_origins_count_check
    check (cardinality(allowed_origins) <= 20)
);

alter table public.barbershop_booking_embed_settings enable row level security;

revoke all on table public.barbershop_booking_embed_settings
  from public, anon, authenticated;
grant all on table public.barbershop_booking_embed_settings to service_role;

comment on table public.barbershop_booking_embed_settings is
  'Private Enterprise booking embed settings. Read and write only through trusted server routes using service_role.';
comment on column public.barbershop_booking_embed_settings.allowed_origins is
  'Exact HTTPS origins allowed to embed the tenant booking flow; no paths or wildcards.';
