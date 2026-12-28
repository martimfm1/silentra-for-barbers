BEGIN;

CREATE OR REPLACE FUNCTION public.remove_barbershop_member(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_shop uuid;
  v_actor_role text;
  v_target_role text;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING errcode = '42501';
  END IF;

  SELECT u.barbershop_id, lower(coalesce(u.role::text, ''))
    INTO v_shop, v_actor_role
    FROM public.users AS u
   WHERE u.id = v_actor;

  IF v_shop IS NULL OR v_actor_role <> 'owner' THEN
    RAISE EXCEPTION 'team_permission_required' USING errcode = '42501';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_shop::text, 0)
  );

  SELECT lower(coalesce(u.role::text, ''))
    INTO v_target_role
    FROM public.users AS u
   WHERE u.id = p_user_id
     AND u.barbershop_id = v_shop
   FOR UPDATE;

  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'member_not_found' USING errcode = '22023';
  END IF;

  IF v_target_role = 'owner' THEN
    RAISE EXCEPTION 'owner_role_is_immutable' USING errcode = '42501';
  END IF;

  IF v_target_role = 'client' THEN
    RAISE EXCEPTION 'clients_are_not_team_members' USING errcode = '22023';
  END IF;

  INSERT INTO public.enterprise_team_audit(
    barbershop_id, actor_id, target_user_id, operation, details
  )
  VALUES (
    v_shop, v_actor, p_user_id, 'member.removed',
    jsonb_build_object('target_role', v_target_role)
  );

  DELETE FROM public.enterprise_member_scope_locations AS scope_location
   USING public.enterprise_member_scopes AS member_scope
   WHERE scope_location.membership_scope_id = member_scope.id
     AND member_scope.barbershop_id = v_shop
     AND member_scope.user_id = p_user_id;

  DELETE FROM public.enterprise_permission_overrides
   WHERE barbershop_id = v_shop
     AND user_id = p_user_id;

  DELETE FROM public.enterprise_member_scopes
   WHERE barbershop_id = v_shop
     AND user_id = p_user_id;

  DELETE FROM public.location_member_permissions
   WHERE barbershop_id = v_shop
     AND user_id = p_user_id;

  DELETE FROM public.location_members
   WHERE barbershop_id = v_shop
     AND user_id = p_user_id;

  UPDATE public.professionals AS professional
     SET active = false
   WHERE professional.barbershop_id = v_shop
     AND professional.user_id = p_user_id;

  DELETE FROM public.barbershop_member_permissions AS permissions
   WHERE permissions.user_id = p_user_id
     AND permissions.barbershop_id = v_shop;

  UPDATE public.users AS member
     SET barbershop_id = NULL,
         role = 'client'
   WHERE member.id = p_user_id
     AND member.barbershop_id = v_shop;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'member_membership_changed' USING errcode = '40001';
  END IF;
END;
$function$;

COMMIT;
