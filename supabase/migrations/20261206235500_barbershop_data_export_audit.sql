-- Auditable, tenant-scoped business data exports.
-- The export itself is returned to the authenticated owner/admin; this table
-- stores metadata only and never stores exported PII or file contents.

create table if not exists public.barbershop_data_exports (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  actor_user_id uuid references public.users(id) on delete set null,
  export_format text not null check (export_format in ('json', 'csv')),
  resource text not null,
  record_count integer not null check (record_count >= 0),
  file_size_bytes bigint not null check (file_size_bytes >= 0),
  created_at timestamptz not null default now()
);

create index if not exists barbershop_data_exports_tenant_created_idx
  on public.barbershop_data_exports (barbershop_id, created_at desc);

alter table public.barbershop_data_exports enable row level security;

revoke all on table public.barbershop_data_exports from public, anon, authenticated;
grant select, insert on table public.barbershop_data_exports to service_role;

comment on table public.barbershop_data_exports is
  'Metadata-only audit trail for owner/admin barbershop data exports. Exported data and PII are never stored here.';

notify pgrst, 'reload schema';
