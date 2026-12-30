begin;

create extension if not exists pgtap with schema extensions;

select plan(10);

select ok(
  exists (
    select 1
    from pg_catalog.pg_attribute attribute
    join pg_catalog.pg_class relation on relation.oid = attribute.attrelid
    join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
    join pg_catalog.pg_attrdef default_value
      on default_value.adrelid = relation.oid
     and default_value.adnum = attribute.attnum
    where namespace.nspname = 'public'
      and relation.relname = 'barbershops'
      and attribute.attname = 'allow_special_hour_requests'
      and attribute.attnotnull
      and pg_catalog.pg_get_expr(default_value.adbin, default_value.adrelid) ilike '%false%'
  ),
  'special-hour requests are disabled by default and cannot be null'
);

select ok(
  exists (
    select 1 from pg_catalog.pg_proc
    where oid = to_regprocedure('public.set_special_hour_requests_enabled(uuid, boolean)')
  ),
  'the owner/admin setting RPC exists'
);

select ok(
  not has_function_privilege('anon', 'public.set_special_hour_requests_enabled(uuid, boolean)', 'EXECUTE')
    and has_function_privilege('authenticated', 'public.set_special_hour_requests_enabled(uuid, boolean)', 'EXECUTE'),
  'only authenticated users can invoke the setting RPC'
);

select ok(
  exists (
    select 1
    from pg_catalog.pg_class relation
    join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relname = 'special_hour_requests'
      and relation.relrowsecurity
  ),
  'special-hour requests have row-level security enabled'
);

select ok(
  not has_table_privilege('anon', 'public.special_hour_requests', 'SELECT')
    and not has_table_privilege('authenticated', 'public.special_hour_requests', 'SELECT')
    and has_table_privilege('service_role', 'public.special_hour_requests', 'SELECT')
    and has_table_privilege('service_role', 'public.special_hour_requests', 'INSERT')
    and has_table_privilege('service_role', 'public.special_hour_requests', 'UPDATE'),
  'request rows are inaccessible to browser roles and mediated by the server'
);

select ok(
  exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.special_hour_requests'::regclass
      and conname = 'special_hour_requests_expiry_check'
  ),
  'the two-hour response deadline is enforced by a database constraint'
);

select ok(
  has_function_privilege('service_role', 'public.decide_special_hour_request_atomic(uuid, uuid, uuid, text)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.decide_special_hour_request_atomic(uuid, uuid, uuid, text)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.decide_special_hour_request_atomic(uuid, uuid, uuid, text)', 'EXECUTE'),
  'atomic accept/decline is restricted to the server role'
);

select ok(
  has_function_privilege('service_role', 'public.confirm_special_hour_request_atomic(text)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.confirm_special_hour_request_atomic(text)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.confirm_special_hour_request_atomic(text)', 'EXECUTE'),
  'atomic customer confirmation is restricted to the server role'
);

select ok(
  exists (
    select 1 from pg_catalog.pg_trigger
    where tgrelid = 'public.appointments'::regclass
      and tgname = 'appointments_prevent_accepted_special_hour_overlap'
      and not tgisinternal
  ),
  'normal appointment writes are guarded against accepted special-hour reservations'
);

select ok(
  exists (
    select 1 from pg_catalog.pg_index index
    join pg_catalog.pg_class relation on relation.oid = index.indexrelid
    where index.indrelid = 'public.special_hour_requests'::regclass
      and relation.relname = 'special_hour_requests_confirmation_token_hash_uidx'
      and index.indisunique
  ),
  'confirmation token hashes are unique'
);

select * from finish();
rollback;
