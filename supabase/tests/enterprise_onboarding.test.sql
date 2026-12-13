begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

select has_table('public', 'enterprise_onboarding_progress', 'Enterprise onboarding progress is persisted.');
select ok((select relrowsecurity from pg_class where oid = 'public.enterprise_onboarding_progress'::regclass), 'Progress table has RLS enabled.');
select ok(not has_table_privilege('anon', 'public.enterprise_onboarding_progress', 'SELECT'), 'Anonymous users cannot read onboarding progress.');
select ok(not has_table_privilege('authenticated', 'public.enterprise_onboarding_progress', 'SELECT'), 'Authenticated users cannot bypass the tenant API to read progress.');
select ok(has_table_privilege('service_role', 'public.enterprise_onboarding_progress', 'SELECT'), 'The authorized server role can read onboarding progress.');
select ok(has_table_privilege('service_role', 'public.enterprise_onboarding_progress', 'INSERT'), 'The authorized server role can create onboarding progress.');
select ok(has_table_privilege('service_role', 'public.enterprise_onboarding_progress', 'UPDATE'), 'The authorized server role can update onboarding progress.');

select has_function('public', 'create_location_from_template_atomic', array['uuid','uuid','text','text'], 'Location template cloning RPC exists.');
select ok(has_function_privilege('service_role', 'public.create_location_from_template_atomic(uuid,uuid,text,text)', 'EXECUTE'), 'Only the server role is granted template cloning execution.');
select ok(not has_function_privilege('authenticated', 'public.create_location_from_template_atomic(uuid,uuid,text,text)', 'EXECUTE'), 'Authenticated clients cannot invoke template cloning directly.');
select ok(position('parent_barbershop_id = p_parent_barbershop_id' in pg_get_functiondef('public.create_location_from_template_atomic(uuid,uuid,text,text)'::regprocedure)) > 0, 'Template source is constrained to the requested organization.');
select ok(position('source.location_id = p_source_location_id' in pg_get_functiondef('public.create_location_from_template_atomic(uuid,uuid,text,text)'::regprocedure)) > 0, 'Only assignments from the selected source location are copied.');

select * from finish();
rollback;
