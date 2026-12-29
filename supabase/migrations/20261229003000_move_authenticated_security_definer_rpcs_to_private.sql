BEGIN;
-- Keep the existing RPC names/signatures stable, but move privileged bodies
-- into the non-exposed private schema. Public SQL wrappers run as INVOKER.
DO $migration$
DECLARE
  v_target_names text[] := ARRAY[
    'add_client_from_completed_appointment','complete_barbershop_onboarding',
    'create_barbershop_invite_v2','create_barbershop_onboarding',
    'create_barbershop_onboarding_with_defaults','create_barbershop_onboarding_with_weekly_schedule',
    'enterprise_accept_team_invite','enterprise_create_team_invite','enterprise_revoke_team_invite',
    'enterprise_set_member_access','enterprise_set_permission_override','get_my_barbershop_id',
    'is_admin','join_barbershop_with_invite','list_barbershop_members','remove_barbershop_member',
    'revoke_barbershop_invite','set_barbershop_avatar_url','set_barbershop_directory_visibility',
    'set_barbershop_weekly_schedule','set_manual_booking_auto_confirmation',
    'set_professional_weekly_schedule','update_barbershop_config',
    'update_barbershop_mbway_settings','update_barbershop_member'
  ];
  v_count integer;
  r record;
  v_impl_name text;
  v_public_declaration text;
  v_private_declaration text;
  v_impl_definition text;
  v_call_args text;
  v_call_sql text;
  v_volatility text;
  v_parallel text;
  v_strict text;
  v_private_signature text;
  v_public_signature text;
  v_wrapper_definition text;
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'RPC refactor must run as postgres; current role is %', current_user;
  END IF;
  CREATE SCHEMA IF NOT EXISTS private AUTHORIZATION postgres;
  SELECT count(*) INTO v_count
  FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname=ANY(v_target_names)
    AND p.prosecdef AND has_function_privilege('authenticated',p.oid,'EXECUTE');
  IF v_count <> cardinality(v_target_names) THEN
    RAISE EXCEPTION 'Expected % authenticated SECURITY DEFINER RPCs, found %', cardinality(v_target_names), v_count;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname=ANY(v_target_names)
      AND (NOT p.prosecdef
        OR NOT (coalesce(p.proconfig,ARRAY[]::text[]) @> ARRAY['search_path=""'])
        OR p.prokind <> 'f'
        OR (p.proargmodes IS NOT NULL AND EXISTS (SELECT 1 FROM unnest(p.proargmodes) AS mode WHERE mode NOT IN ('i','t'))))
  ) THEN
    RAISE EXCEPTION 'A target RPC has an unexpected security mode, search_path, or argument mode';
  END IF;

  REVOKE CREATE ON SCHEMA private FROM PUBLIC, anon, authenticated, service_role;
  REVOKE USAGE ON SCHEMA private FROM PUBLIC, anon;
  GRANT USAGE ON SCHEMA private TO authenticated, service_role;

  FOR r IN
    SELECT p.oid,p.proname,p.pronargs,p.proargtypes,p.provolatile,p.proparallel,p.proisstrict,p.proretset,
      pg_catalog.pg_get_functiondef(p.oid) AS definition,
      pg_catalog.pg_get_function_arguments(p.oid) AS full_arguments,
      pg_catalog.pg_get_function_result(p.oid) AS result_type
    FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname=ANY(v_target_names)
      AND p.prosecdef AND has_function_privilege('authenticated',p.oid,'EXECUTE')
    ORDER BY p.proname,p.oid
  LOOP
    v_impl_name := '_impl_' || r.proname;
    v_public_declaration := format('FUNCTION public.%I(',r.proname);
    v_private_declaration := format('FUNCTION private.%I(',v_impl_name);
    IF position(v_public_declaration IN r.definition)=0 THEN
      RAISE EXCEPTION 'Could not safely rewrite function declaration for %',r.proname;
    END IF;
    v_impl_definition := replace(r.definition,v_public_declaration,v_private_declaration);
    EXECUTE v_impl_definition;

    v_private_signature := format('private.%I(%s)',v_impl_name,pg_catalog.oidvectortypes(r.proargtypes));
    v_public_signature := format('public.%I(%s)',r.proname,pg_catalog.oidvectortypes(r.proargtypes));
    EXECUTE format('REVOKE ALL PRIVILEGES ON FUNCTION %s FROM PUBLIC, anon',v_private_signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role',v_private_signature);

    SELECT string_agg('$'||argument_number::text,', ' ORDER BY argument_number)
      INTO v_call_args FROM generate_series(1,r.pronargs) AS argument_number;
    IF r.proretset THEN
      v_call_sql := format('SELECT * FROM private.%I(%s)',v_impl_name,coalesce(v_call_args,''));
    ELSE
      v_call_sql := format('SELECT private.%I(%s)',v_impl_name,coalesce(v_call_args,''));
    END IF;
    v_volatility := CASE r.provolatile WHEN 'i' THEN 'IMMUTABLE' WHEN 's' THEN 'STABLE' ELSE 'VOLATILE' END;
    v_parallel := CASE r.proparallel WHEN 's' THEN 'PARALLEL SAFE' WHEN 'r' THEN 'PARALLEL RESTRICTED' ELSE 'PARALLEL UNSAFE' END;
    v_strict := CASE WHEN r.proisstrict THEN 'STRICT' ELSE 'CALLED ON NULL INPUT' END;
    v_wrapper_definition := format(
      'CREATE OR REPLACE FUNCTION public.%I(%s) RETURNS %s LANGUAGE sql %s %s %s SECURITY INVOKER SET search_path TO '''' AS %L',
      r.proname,r.full_arguments,r.result_type,v_volatility,v_parallel,v_strict,v_call_sql
    );
    EXECUTE v_wrapper_definition;
    EXECUTE format('REVOKE ALL PRIVILEGES ON FUNCTION %s FROM PUBLIC, anon',v_public_signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role',v_public_signature);
  END LOOP;
END;
$migration$;

DO $verification$
DECLARE
  v_public_definers integer;
  v_bad_private integer;
  v_bad_wrappers integer;
  v_private_count integer;
  v_wrapper_count integer;
  v_bad_signature_pairs integer;
BEGIN
  SELECT count(*) INTO v_public_definers
  FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname IN (
    'add_client_from_completed_appointment','complete_barbershop_onboarding','create_barbershop_invite_v2',
    'create_barbershop_onboarding','create_barbershop_onboarding_with_defaults',
    'create_barbershop_onboarding_with_weekly_schedule','enterprise_accept_team_invite',
    'enterprise_create_team_invite','enterprise_revoke_team_invite','enterprise_set_member_access',
    'enterprise_set_permission_override','get_my_barbershop_id','is_admin','join_barbershop_with_invite',
    'list_barbershop_members','remove_barbershop_member','revoke_barbershop_invite','set_barbershop_avatar_url',
    'set_barbershop_directory_visibility','set_barbershop_weekly_schedule','set_manual_booking_auto_confirmation',
    'set_professional_weekly_schedule','update_barbershop_config','update_barbershop_mbway_settings','update_barbershop_member'
  ) AND p.prosecdef;

  SELECT count(*) INTO v_private_count
  FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='private' AND p.proname LIKE '\_impl\_%' ESCAPE '\';

  SELECT count(*) INTO v_wrapper_count
  FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname IN (
    'add_client_from_completed_appointment','complete_barbershop_onboarding','create_barbershop_invite_v2',
    'create_barbershop_onboarding','create_barbershop_onboarding_with_defaults',
    'create_barbershop_onboarding_with_weekly_schedule','enterprise_accept_team_invite',
    'enterprise_create_team_invite','enterprise_revoke_team_invite','enterprise_set_member_access',
    'enterprise_set_permission_override','get_my_barbershop_id','is_admin','join_barbershop_with_invite',
    'list_barbershop_members','remove_barbershop_member','revoke_barbershop_invite','set_barbershop_avatar_url',
    'set_barbershop_directory_visibility','set_barbershop_weekly_schedule','set_manual_booking_auto_confirmation',
    'set_professional_weekly_schedule','update_barbershop_config','update_barbershop_mbway_settings','update_barbershop_member'
  );

  SELECT count(*) INTO v_bad_signature_pairs
  FROM pg_catalog.pg_proc public_fn
  JOIN pg_catalog.pg_namespace public_ns ON public_ns.oid=public_fn.pronamespace
  WHERE public_ns.nspname='public' AND public_fn.proname IN (
    'add_client_from_completed_appointment','complete_barbershop_onboarding','create_barbershop_invite_v2',
    'create_barbershop_onboarding','create_barbershop_onboarding_with_defaults',
    'create_barbershop_onboarding_with_weekly_schedule','enterprise_accept_team_invite',
    'enterprise_create_team_invite','enterprise_revoke_team_invite','enterprise_set_member_access',
    'enterprise_set_permission_override','get_my_barbershop_id','is_admin','join_barbershop_with_invite',
    'list_barbershop_members','remove_barbershop_member','revoke_barbershop_invite','set_barbershop_avatar_url',
    'set_barbershop_directory_visibility','set_barbershop_weekly_schedule','set_manual_booking_auto_confirmation',
    'set_professional_weekly_schedule','update_barbershop_config','update_barbershop_mbway_settings','update_barbershop_member'
  )
  AND NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc private_fn
    JOIN pg_catalog.pg_namespace private_ns ON private_ns.oid=private_fn.pronamespace
    WHERE private_ns.nspname='private'
      AND private_fn.proname='_impl_'||public_fn.proname
      AND private_fn.proargtypes=public_fn.proargtypes
      AND private_fn.prorettype=public_fn.prorettype
  );

  SELECT count(*) INTO v_bad_private
  FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='private' AND p.proname LIKE '\_impl\_%' ESCAPE '\'
    AND (NOT p.prosecdef OR NOT (coalesce(p.proconfig,ARRAY[]::text[]) @> ARRAY['search_path=""'])
      OR has_function_privilege('anon',p.oid,'EXECUTE')
      OR NOT has_function_privilege('authenticated',p.oid,'EXECUTE'));

  SELECT count(*) INTO v_bad_wrappers
  FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname IN (
    'add_client_from_completed_appointment','complete_barbershop_onboarding','create_barbershop_invite_v2',
    'create_barbershop_onboarding','create_barbershop_onboarding_with_defaults',
    'create_barbershop_onboarding_with_weekly_schedule','enterprise_accept_team_invite',
    'enterprise_create_team_invite','enterprise_revoke_team_invite','enterprise_set_member_access',
    'enterprise_set_permission_override','get_my_barbershop_id','is_admin','join_barbershop_with_invite',
    'list_barbershop_members','remove_barbershop_member','revoke_barbershop_invite','set_barbershop_avatar_url',
    'set_barbershop_directory_visibility','set_barbershop_weekly_schedule','set_manual_booking_auto_confirmation',
    'set_professional_weekly_schedule','update_barbershop_config','update_barbershop_mbway_settings','update_barbershop_member'
  ) AND (p.prosecdef OR NOT has_function_privilege('authenticated',p.oid,'EXECUTE')
    OR has_function_privilege('anon',p.oid,'EXECUTE')
    OR NOT (coalesce(p.proconfig,ARRAY[]::text[]) @> ARRAY['search_path=""']));

  IF v_private_count<>25 OR v_wrapper_count<>25 OR v_bad_signature_pairs<>0
     OR v_public_definers<>0 OR v_bad_private<>0 OR v_bad_wrappers<>0 THEN
    RAISE EXCEPTION 'RPC refactor verification failed: private_count=%, wrapper_count=%, signature_pair_errors=%, public_definers=%, private_impl_errors=%, wrapper_errors=%',
      v_private_count,v_wrapper_count,v_bad_signature_pairs,v_public_definers,v_bad_private,v_bad_wrappers;
  END IF;
  IF has_schema_privilege('anon','private','USAGE') OR has_schema_privilege('anon','private','CREATE')
     OR has_schema_privilege('authenticated','private','CREATE')
     OR has_schema_privilege('service_role','private','CREATE') THEN
    RAISE EXCEPTION 'Unexpected client or service-role privileges remain on private schema';
  END IF;
  IF NOT has_schema_privilege('authenticated','private','USAGE') THEN
    RAISE EXCEPTION 'Authenticated role lost USAGE on private schema';
  END IF;
END;
$verification$;
NOTIFY pgrst, 'reload schema';
COMMIT;
