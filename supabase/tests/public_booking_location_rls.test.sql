begin;

select plan(16);

select ok(
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.locations'::regclass),
  'RLS remains enabled on locations'
);
select ok(
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.location_services'::regclass),
  'RLS remains enabled on location_services'
);
select ok(
  has_column_privilege('anon', 'public.locations', 'id', 'SELECT')
    and has_column_privilege('anon', 'public.locations', 'parent_barbershop_id', 'SELECT')
    and has_column_privilege('anon', 'public.locations', 'active', 'SELECT')
    and has_column_privilege('anon', 'public.locations', 'public_visibility', 'SELECT')
    and has_column_privilege('anon', 'public.locations', 'booking_enabled', 'SELECT'),
  'anon receives only the location columns required by the public booking policy'
);
select ok(
  not has_column_privilege('anon', 'public.locations', 'address', 'SELECT')
    and not has_column_privilege('anon', 'public.locations', 'phone', 'SELECT')
    and not has_table_privilege('anon', 'public.locations', 'SELECT'),
  'anon cannot read private location fields or the whole locations table'
);
select ok(
  has_column_privilege('anon', 'public.location_services', 'barbershop_id', 'SELECT')
    and has_column_privilege('anon', 'public.location_services', 'service_id', 'SELECT')
    and has_column_privilege('anon', 'public.location_services', 'location_id', 'SELECT')
    and has_column_privilege('anon', 'public.location_services', 'active', 'SELECT'),
  'anon receives only the assignment columns required by the public booking policy'
);
select ok(
  not has_column_privilege('anon', 'public.location_services', 'display_order', 'SELECT')
    and not has_column_privilege('anon', 'public.location_services', 'created_at', 'SELECT')
    and not has_table_privilege('anon', 'public.location_services', 'SELECT'),
  'anon cannot read internal assignment metadata or the whole assignment table'
);
select ok(
  exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename = 'locations'
      and policyname = 'locations_public_booking_read'
      and cmd = 'SELECT'
      and roles @> array['anon']::name[]
  ),
  'locations public policy is SELECT-only and scoped to anon'
);
select ok(
  exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename = 'location_services'
      and policyname = 'location_services_public_booking_read'
      and cmd = 'SELECT'
      and roles @> array['anon']::name[]
  ),
  'location_services public policy is SELECT-only and scoped to anon'
);
select ok(
  (
    select qual ilike '%public_visibility%'
      and qual ilike '%booking_enabled%'
      and qual ilike '%public_profile_enabled%'
      and qual ilike '%slug%'
    from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename = 'locations'
      and policyname = 'locations_public_booking_read'
  ),
  'public location policy requires visible, bookable locations under a public shop'
);
select ok(
  (
    select qual ilike '%location_id%'
      and qual ilike '%barbershop_id%'
      and qual ilike '%active%'
    from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename = 'location_services'
      and policyname = 'location_services_public_booking_read'
  ),
  'public service assignments must be active and match their tenant location'
);

set local role anon;

select lives_ok(
  'select count(*) from public.services',
  'anon can evaluate the public services policy without location privilege errors'
);
select lives_ok(
  'select count(*) from public.locations',
  'anon can read only RLS-filtered public location rows'
);
select lives_ok(
  'select count(*) from public.location_services',
  'anon can read only RLS-filtered public service assignments'
);
select throws_ok(
  'select address from public.locations limit 1',
  '42501',
  'permission denied for table locations',
  'anon cannot select private location address'
);
select throws_ok(
  'select display_order from public.location_services limit 1',
  '42501',
  'permission denied for table location_services',
  'anon cannot select internal service assignment ordering'
);
reset role;

select ok(
  not exists (
    select 1
    from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename in ('services', 'locations', 'location_services')
      and coalesce(qual, '') ilike '%is_public_booking_service%'
  )
  and to_regprocedure('private.is_public_booking_service(uuid, uuid)') is null,
  'public booking policies use direct RLS and no SECURITY DEFINER bypass helper remains'
);

select * from finish();
rollback;
