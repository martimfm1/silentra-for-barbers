begin;

create extension if not exists pgtap with schema extensions;

select plan(11);

select has_function(
  'private',
  'is_public_booking_service',
  array['uuid', 'uuid'],
  'The anonymous public-booking visibility helper exists.'
);
select ok(
  (select prosecdef from pg_proc where oid = 'private.is_public_booking_service(uuid, uuid)'::regprocedure),
  'The visibility helper is SECURITY DEFINER to read internal location tables safely.'
);
select ok(
  position('search_path=""' in coalesce(array_to_string((select proconfig from pg_proc where oid = 'private.is_public_booking_service(uuid, uuid)'::regprocedure), ','), '')) > 0,
  'The visibility helper pins an empty search_path.'
);
select ok(
  has_function_privilege('anon', 'private.is_public_booking_service(uuid, uuid)', 'EXECUTE'),
  'Anonymous booking requests can evaluate the visibility predicate.'
);
select ok(
  not has_function_privilege('authenticated', 'private.is_public_booking_service(uuid, uuid)', 'EXECUTE')
    and not has_function_privilege('service_role', 'private.is_public_booking_service(uuid, uuid)', 'EXECUTE'),
  'The helper is not exposed to authenticated or service roles.'
);
select ok(
  not has_table_privilege('anon', 'public.locations', 'SELECT')
    and not has_table_privilege('anon', 'public.location_services', 'SELECT'),
  'Anonymous clients retain no direct SELECT access to internal location tables.'
);
select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'services'
      and policyname = 'services_public_booking_read'
      and roles @> array['anon']::name[]
      and qual ilike '%private.is_public_booking_service%'
  ),
  'The public services policy delegates to the narrow helper.'
);
select ok(
  pg_get_functiondef('private.is_public_booking_service(uuid, uuid)'::regprocedure)
    ilike '%public_profile_enabled is true%'
    and pg_get_functiondef('private.is_public_booking_service(uuid, uuid)'::regprocedure)
    ilike '%shop.is_active is true%',
  'The helper requires a public and active shop profile.'
);
select ok(
  pg_get_functiondef('private.is_public_booking_service(uuid, uuid)'::regprocedure)
    ilike '%service.is_active is true%'
    and pg_get_functiondef('private.is_public_booking_service(uuid, uuid)'::regprocedure)
    ilike '%shop.slug is not null%',
  'The helper requires an active service and a published shop slug.'
);
select ok(
  pg_get_functiondef('private.is_public_booking_service(uuid, uuid)'::regprocedure)
    ilike '%location.public_visibility is true%'
    and pg_get_functiondef('private.is_public_booking_service(uuid, uuid)'::regprocedure)
    ilike '%location.booking_enabled is true%',
  'The helper restricts multi-location services to active public booking locations.'
);
select ok(
  pg_get_functiondef('private.is_public_booking_service(uuid, uuid)'::regprocedure)
    ilike '%not exists%'
    and pg_get_functiondef('private.is_public_booking_service(uuid, uuid)'::regprocedure)
    ilike '%public.location_services%',
  'Legacy tenants without active locations retain the public catalogue path.'
);

select * from finish();

rollback;
