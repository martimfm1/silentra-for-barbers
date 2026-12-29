begin;

create extension if not exists pgtap with schema extensions;

select plan(6);

select ok(
  to_regprocedure('private.is_public_booking_service(uuid, uuid)') is null,
  'the obsolete SECURITY DEFINER public-booking helper is removed'
);

select ok(
  exists (
    select 1
    from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename = 'services'
      and policyname = 'services_public_booking_read'
      and cmd = 'SELECT'
      and roles @> array['anon']::name[]
  ),
  'the public services policy remains SELECT-only and scoped to anon'
);

select ok(
  (
    select coalesce(qual, '') not ilike '%private.is_public_booking_service%'
      and coalesce(qual, '') ilike '%locations%'
      and coalesce(qual, '') ilike '%location_services%'
    from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename = 'services'
      and policyname = 'services_public_booking_read'
  ),
  'the services policy evaluates location visibility through direct RLS subqueries'
);

select ok(
  (
    select coalesce(qual, '') ilike '%public_profile_enabled%'
      and coalesce(qual, '') ilike '%shop.is_active%'
      and coalesce(qual, '') ilike '%shop.slug%'
    from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename = 'services'
      and policyname = 'services_public_booking_read'
  ),
  'the public services policy requires a published and active shop'
);

select ok(
  (
    select coalesce(qual, '') ilike '%is_active%'
      and coalesce(qual, '') ilike '%location.public_visibility%'
      and coalesce(qual, '') ilike '%location.booking_enabled%'
    from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename = 'services'
      and policyname = 'services_public_booking_read'
  ),
  'the public services policy requires active services and public bookable locations'
);

set local role anon;
select lives_ok(
  'select count(*) from public.services',
  'anonymous public booking can evaluate the direct services policy'
);
reset role;

select * from finish();
rollback;
