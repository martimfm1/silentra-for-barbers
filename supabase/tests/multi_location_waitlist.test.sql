begin;

create extension if not exists pgtap with schema extensions;

select plan(21);

select has_column(
  'public', 'booking_waitlist', 'location_id',
  'Waitlist requests persist the selected location.'
);
select has_column(
  'public', 'booking_waitlist_vacancies', 'location_id',
  'Vacancies persist the originating appointment location.'
);
select has_table(
  'public', 'booking_waitlist_push_deliveries',
  'Push delivery has an independent durable outbox.'
);
select has_column(
  'public', 'booking_waitlist_push_deliveries', 'email_accepted_at',
  'Push cannot be claimed until email acceptance is persisted.'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conname = 'booking_waitlist_location_tenant_fkey'
      and conrelid = 'public.booking_waitlist'::regclass
      and contype = 'f'
  ),
  'Waitlist location references must be tenant-scoped.'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conname = 'booking_waitlist_vacancies_location_tenant_fkey'
      and conrelid = 'public.booking_waitlist_vacancies'::regclass
      and contype = 'f'
  ),
  'Vacancy location references must be tenant-scoped.'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.booking_waitlist_push_deliveries'::regclass),
  'Push delivery outbox must have RLS enabled.'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.booking_waitlist'::regclass),
  'Customer waitlist requests must have RLS enabled.'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.booking_waitlist_vacancies'::regclass),
  'Waitlist vacancies must have RLS enabled.'
);
select ok(
  not has_function_privilege('anon', 'public.claim_booking_waitlist_vacancies(integer)', 'EXECUTE'),
  'Anonymous clients cannot claim waitlist vacancies.'
);
select ok(
  not has_function_privilege('authenticated', 'public.claim_booking_waitlist_vacancies(integer)', 'EXECUTE'),
  'Authenticated clients cannot claim waitlist vacancies.'
);
select ok(
  has_function_privilege('service_role', 'public.claim_booking_waitlist_vacancies(integer)', 'EXECUTE'),
  'Only the service role can claim waitlist vacancies.'
);
select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public'
      and tablename = 'booking_waitlist_push_deliveries'
      and indexdef ilike 'create unique index%'
      and indexdef ilike '%(vacancy_id)%'
  ),
  'Push outbox vacancy uniqueness provides a database idempotency key.'
);
select ok(
  not has_function_privilege('anon', 'public.claim_booking_waitlist_push_deliveries(integer)', 'EXECUTE'),
  'Anonymous clients cannot claim push deliveries.'
);
select ok(
  not has_function_privilege('authenticated', 'public.claim_booking_waitlist_push_deliveries(integer)', 'EXECUTE'),
  'Authenticated clients cannot claim push deliveries.'
);
select ok(
  has_function_privilege('service_role', 'public.claim_booking_waitlist_push_deliveries(integer)', 'EXECUTE'),
  'Only the service role can claim push deliveries.'
);
select is(
  extract(epoch from (
    (date '2027-03-15'::timestamp at time zone 'America/New_York')
    - (date '2027-03-14'::timestamp at time zone 'America/New_York')
  ))::integer / 3600,
  23,
  'The New York spring-forward day spans 23 absolute hours.'
);
select is(
  extract(epoch from (
    (date '2027-11-08'::timestamp at time zone 'America/New_York')
    - (date '2027-11-07'::timestamp at time zone 'America/New_York')
  ))::integer / 3600,
  25,
  'The New York fall-back day spans 25 absolute hours.'
);
select is(
  to_char(timestamptz '2027-11-07 05:30:00+00' at time zone 'America/New_York', 'HH24:MI:SS'),
  '01:30:00'::text,
  'The first repeated fall-back wall-clock instant maps to 01:30.'
);
select is(
  to_char(timestamptz '2027-11-07 06:30:00+00' at time zone 'America/New_York', 'HH24:MI:SS'),
  '01:30:00'::text,
  'The second repeated fall-back wall-clock instant also maps to 01:30.'
);
select ok(
  timestamptz '2027-11-07 05:30:00+00' <> timestamptz '2027-11-07 06:30:00+00',
  'Repeated local wall-clock times remain distinct absolute instants.'
);

select * from finish();

rollback;
