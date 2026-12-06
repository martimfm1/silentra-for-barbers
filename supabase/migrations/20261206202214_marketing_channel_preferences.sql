begin;

-- Keep the existing per-shop email consent intact and add an independent
-- marketing SMS consent. SMS consent is tied to both the CRM customer and
-- the exact phone number that was authorised.
alter table public.marketing_contact_preferences
  add column if not exists sms_phone text,
  add column if not exists sms_consent_at timestamptz,
  add column if not exists sms_consent_source text,
  add column if not exists sms_unsubscribed_at timestamptz,
  add column if not exists sms_preference_updated_by uuid
    references auth.users(id) on delete set null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'marketing_contact_preferences_sms_source_check'
      and conrelid = 'public.marketing_contact_preferences'::regclass
  ) then
    alter table public.marketing_contact_preferences
      add constraint marketing_contact_preferences_sms_source_check
      check (sms_consent_source is null or char_length(sms_consent_source) <= 80);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'marketing_contact_preferences_sms_phone_check'
      and conrelid = 'public.marketing_contact_preferences'::regclass
  ) then
    alter table public.marketing_contact_preferences
      add constraint marketing_contact_preferences_sms_phone_check
      check (
        sms_phone is null
        or char_length(regexp_replace(sms_phone, '[^0-9]', '', 'g')) between 7 and 15
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'marketing_contact_preferences_sms_consent_check'
      and conrelid = 'public.marketing_contact_preferences'::regclass
  ) then
    alter table public.marketing_contact_preferences
      add constraint marketing_contact_preferences_sms_consent_check
      check (
        sms_consent_at is null
        or (sms_consent_source is not null and sms_phone is not null)
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'marketing_contact_preferences_sms_revocation_check'
      and conrelid = 'public.marketing_contact_preferences'::regclass
  ) then
    alter table public.marketing_contact_preferences
      add constraint marketing_contact_preferences_sms_revocation_check
      check (sms_unsubscribed_at is null or sms_consent_at is not null);
  end if;
end
$$;

create index if not exists marketing_contact_preferences_sms_eligible_idx
  on public.marketing_contact_preferences(barbershop_id, client_id, sms_phone)
  where sms_consent_at is not null and sms_unsubscribed_at is null;

comment on column public.marketing_contact_preferences.sms_phone is
  'Normalized phone number to which the customer explicitly consented for marketing SMS.';
comment on column public.marketing_contact_preferences.sms_consent_at is
  'Timestamp of the latest explicit customer consent for marketing SMS.';
comment on column public.marketing_contact_preferences.sms_unsubscribed_at is
  'Timestamp of the latest revocation of marketing SMS consent. Transactional booking messages are unaffected.';

-- Preserve the existing RLS posture: no browser-role access; API handlers use
-- the service role only after verifying the customer portal session.
alter table public.marketing_contact_preferences enable row level security;
revoke all on table public.marketing_contact_preferences from anon, authenticated;
grant select, insert, update, delete
  on table public.marketing_contact_preferences to service_role;

commit;
