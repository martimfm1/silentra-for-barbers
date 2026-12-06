-- Private, consent-gated CRM haircut reference photos.
-- The bucket is intentionally inaccessible through public URLs. Application
-- routes issue 5-minute signed URLs only after validating the authenticated
-- staff member's tenant and the customer's active consent.

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'crm-client-reference-photos',
  'crm-client-reference-photos',
  false,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.client_reference_photo_consents (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  client_id uuid not null references public.users(id) on delete cascade,
  granted_by uuid not null references public.users(id) on delete restrict,
  consent_method text not null check (consent_method in ('verbal', 'written')),
  granted_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  withdrawn_by uuid references public.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint client_reference_photo_consent_withdrawal_actor
    check (withdrawn_at is null or withdrawn_by is not null),
  constraint client_reference_photo_consents_scope_unique
    unique (id, barbershop_id, client_id)
);

create unique index if not exists client_reference_photo_one_active_consent_idx
  on public.client_reference_photo_consents (barbershop_id, client_id)
  where withdrawn_at is null;

create table if not exists public.client_reference_photos (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  client_id uuid not null references public.users(id) on delete cascade,
  consent_id uuid not null,
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  file_size_bytes integer not null check (file_size_bytes between 1 and 2097152),
  created_by uuid not null references public.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint client_reference_photos_consent_scope_fk
    foreign key (consent_id, barbershop_id, client_id)
    references public.client_reference_photo_consents (id, barbershop_id, client_id)
    on delete restrict,
  constraint client_reference_photos_path_scope_check
    check (storage_path like barbershop_id::text || '/' || client_id::text || '/%')
);

create index if not exists client_reference_photos_tenant_client_created_idx
  on public.client_reference_photos (barbershop_id, client_id, created_at desc);

create index if not exists client_reference_photos_consent_idx
  on public.client_reference_photos (consent_id);

alter table public.client_reference_photo_consents enable row level security;
alter table public.client_reference_photos enable row level security;

-- No direct Data API access is granted to anon/authenticated. All reads and
-- mutations flow through tenant-authorized server routes using service_role.
revoke all on table public.client_reference_photo_consents from public, anon, authenticated;
revoke all on table public.client_reference_photos from public, anon, authenticated;
grant select, insert, update, delete on table public.client_reference_photo_consents to service_role;
grant select, insert, update, delete on table public.client_reference_photos to service_role;

create or replace function public.enforce_client_reference_photo_limits()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  tenant_bytes bigint;
  global_bytes bigint;
  client_photo_count integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('silentra:crm-reference-photos:global', 0)
  );

  select coalesce(sum(photo.file_size_bytes), 0)
  into tenant_bytes
  from public.client_reference_photos as photo
  where photo.barbershop_id = new.barbershop_id;

  select coalesce(sum(photo.file_size_bytes), 0)
  into global_bytes
  from public.client_reference_photos as photo;

  select count(*)::integer
  into client_photo_count
  from public.client_reference_photos as photo
  where photo.barbershop_id = new.barbershop_id
    and photo.client_id = new.client_id;

  if client_photo_count >= 4 then
    raise exception 'CRM_REFERENCE_PHOTO_LIMIT_CLIENT';
  end if;

  if tenant_bytes + new.file_size_bytes > 20 * 1024 * 1024 then
    raise exception 'CRM_REFERENCE_PHOTO_LIMIT_TENANT';
  end if;

  if global_bytes + new.file_size_bytes > 256 * 1024 * 1024 then
    raise exception 'CRM_REFERENCE_PHOTO_LIMIT_GLOBAL';
  end if;

  return new;
end;
$function$;

revoke all on function public.enforce_client_reference_photo_limits() from public, anon, authenticated;

drop trigger if exists client_reference_photos_enforce_limits
  on public.client_reference_photos;

create trigger client_reference_photos_enforce_limits
before insert on public.client_reference_photos
for each row
execute function public.enforce_client_reference_photo_limits();

comment on table public.client_reference_photo_consents is
  'Current and historical consent cycles for private CRM reference photos; withdrawal remains auditable.';
comment on table public.client_reference_photos is
  'Private customer reference images stored in the crm-client-reference-photos bucket; metadata is service-role-only.';

notify pgrst, 'reload schema';
