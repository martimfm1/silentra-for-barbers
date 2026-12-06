begin;

create table if not exists public.marketing_sms_contact_preferences (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  client_id uuid references public.users(id) on delete set null,
  phone text not null,
  sms_consent_at timestamptz,
  sms_consent_source text,
  sms_unsubscribed_at timestamptz,
  sms_preference_updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint marketing_sms_contact_preferences_phone_check
    check (phone = trim(phone) and phone ~ '^\+?[0-9]{6,32}$'),
  constraint marketing_sms_contact_preferences_source_check
    check (sms_consent_source is null or sms_consent_source in ('public_booking', 'staff_recorded'))
);

create unique index if not exists marketing_sms_contact_preferences_shop_phone_uidx
  on public.marketing_sms_contact_preferences(barbershop_id, phone);

create index if not exists marketing_sms_contact_preferences_active_idx
  on public.marketing_sms_contact_preferences(barbershop_id, phone)
  where sms_consent_at is not null and sms_unsubscribed_at is null;

alter table public.marketing_sms_contact_preferences enable row level security;
revoke all on table public.marketing_sms_contact_preferences from public, anon, authenticated;
grant select, insert, update, delete
  on table public.marketing_sms_contact_preferences to service_role;

drop policy if exists mfa_assurance_required on public.marketing_sms_contact_preferences;
create policy mfa_assurance_required on public.marketing_sms_contact_preferences
  as restrictive for all to authenticated
  using (private.current_session_meets_mfa_assurance())
  with check (private.current_session_meets_mfa_assurance());

comment on table public.marketing_sms_contact_preferences is
  'Tenant-scoped explicit SMS marketing permissions and unsubscribe state. Existing contacts are not opted in automatically.';

commit;
),
  constraint marketing_sms_contact_preferences_source_check
    check (sms_consent_source is null or sms_consent_source in ('public_booking', 'staff_recorded'))
);

create unique index if not exists marketing_sms_contact_preferences_shop_phone_uidx
  on public.marketing_sms_contact_preferences(barbershop_id, phone);

create index if not exists marketing_sms_contact_preferences_active_idx
  on public.marketing_sms_contact_preferences(barbershop_id, phone)
  where sms_consent_at is not null and sms_unsubscribed_at is null;

alter table public.marketing_sms_contact_preferences enable row level security;
revoke all on table public.marketing_sms_contact_preferences from public, anon, authenticated;
grant select, insert, update, delete
  on table public.marketing_sms_contact_preferences to service_role;

comment on table public.marketing_sms_contact_preferences is
  'Tenant-scoped explicit SMS marketing permissions and unsubscribe state. Existing contacts are not opted in automatically.';

commit;
