begin;

-- 1. Team invite codes -------------------------------------------------------
-- The accept function now follows the same rules as the function that creates
-- the codes: current code format, invite state, plan seats and the default
-- location of the new member. The public wrapper and its grants do not change.
CREATE OR REPLACE FUNCTION private._impl_join_barbershop_with_invite(p_code text)
RETURNS TABLE(barbershop_id uuid, role text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_input text;
  v_hash text;
  v_invite public.barbershop_invite_codes%rowtype;
  v_default_permissions jsonb := jsonb_build_object(
    'dashboard', true, 'agenda', true, 'clients', true, 'services', true,
    'team', false, 'messages', false, 'marketing', false, 'loyalty', false,
    'automations', false, 'analytics', false, 'qr', false, 'settings', false, 'billing', false
  );
  v_seat_count integer := 0;
  v_seat_limit integer := 1;
  v_pending_enterprise_invites integer := 0;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING errcode = '42501';
  END IF;

  v_input := upper(regexp_replace(trim(coalesce(p_code, '')), '[[:space:]]+', '', 'g'));

  IF v_input ~ '^BARB-[0-9A-HJ-NP-Z]{4}-[0-9A-HJ-NP-Z]{4}$'
    OR v_input ~ '^BARB-[0-9A-HJ-NP-Z]{4}-[0-9A-HJ-NP-Z]{4}-[0-9A-HJ-NP-Z]{4}$' THEN
    NULL;
  ELSIF v_input ~ '^SIL-[0-9A-F]{32}$' THEN
    NULL;
  ELSIF v_input ~ '^[0-9A-F]{10}$' THEN
    NULL;
  ELSE
    RAISE EXCEPTION 'invalid_code' USING errcode = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.users AS u
     WHERE u.id = v_user AND u.role = 'owner' AND u.barbershop_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'owner_already_has_barbershop' USING errcode = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.users AS u
     WHERE u.id = v_user AND u.barbershop_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'already_team_member' USING errcode = '22023';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.users AS u WHERE u.id = v_user) THEN
    RAISE EXCEPTION 'user_profile_not_found' USING errcode = 'P0002';
  END IF;

  v_hash := encode(extensions.digest(v_input, 'sha256'), 'hex');

  SELECT *
    INTO v_invite
    FROM public.barbershop_invite_codes
   WHERE code_hash = v_hash
     AND used_at IS NULL
     AND revoked_at IS NULL
     AND expires_at > pg_catalog.now()
   ORDER BY created_at DESC
   LIMIT 1
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_or_expired_code' USING errcode = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_invite.barbershop_id::text, 0)
  );

  v_seat_count := public.get_effective_team_seat_count(v_invite.barbershop_id);
  v_seat_limit := public.get_effective_team_limit(v_invite.barbershop_id);

  SELECT count(*)::integer
    INTO v_pending_enterprise_invites
    FROM public.enterprise_team_invites AS pending
   WHERE pending.barbershop_id = v_invite.barbershop_id
     AND pending.accepted_at IS NULL
     AND pending.revoked_at IS NULL
     AND pending.expires_at > pg_catalog.now();

  IF v_seat_count + v_pending_enterprise_invites >= v_seat_limit THEN
    RAISE EXCEPTION USING errcode = 'P0001', message = 'PROFESSIONAL_LIMIT_REACHED';
  END IF;

  PERFORM pg_catalog.set_config('app.silentra_invite_join', 'true', true);

  UPDATE public.users AS target_user
     SET barbershop_id = v_invite.barbershop_id,
         role = v_invite.role
   WHERE target_user.id = v_user
     AND target_user.barbershop_id IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'already_team_member' USING errcode = '42501';
  END IF;

  INSERT INTO public.barbershop_member_permissions(
    user_id, barbershop_id, permissions, updated_at
  )
  VALUES (v_user, v_invite.barbershop_id, v_default_permissions, pg_catalog.now())
  ON CONFLICT (user_id) DO UPDATE
    SET barbershop_id = EXCLUDED.barbershop_id,
        permissions = EXCLUDED.permissions,
        updated_at = EXCLUDED.updated_at;

  PERFORM public.sync_barber_professional(v_user, v_invite.barbershop_id, v_invite.role);

  INSERT INTO public.location_members(location_id, user_id, role, barbershop_id, active)
  SELECT location.id, v_user,
         CASE WHEN v_invite.role IN ('admin', 'manager') THEN 'manager' ELSE 'staff' END,
         v_invite.barbershop_id, true
    FROM public.locations AS location
   WHERE location.parent_barbershop_id = v_invite.barbershop_id
     AND location.active = true
     AND location.is_default = true
  ON CONFLICT (location_id, user_id) DO UPDATE
    SET role = EXCLUDED.role,
        barbershop_id = EXCLUDED.barbershop_id,
        active = true;

  UPDATE public.barbershop_invite_codes
     SET used_at = pg_catalog.now(),
         used_by = v_user
   WHERE id = v_invite.id;

  RETURN QUERY SELECT v_invite.barbershop_id, v_invite.role;
END;
$function$;

revoke all on function private._impl_join_barbershop_with_invite(text) from public, anon;
grant execute on function private._impl_join_barbershop_with_invite(text) to authenticated, service_role;

-- 2. Public profile ----------------------------------------------------------
-- The dashboard writes only the coordinates and the featured service with the
-- member's session. Every other column is written by server functions, the
-- review trigger or the copies made from public.barbershops.
revoke insert, update, delete on table public.shops from anon, authenticated;
grant update (lat, lng, popular_service_id) on table public.shops to authenticated;

-- These copies used to run with the member's own write access. They exist in
-- production but not in every rebuilt database, so skip the missing ones.
do $copies$
declare
  v_function regprocedure;
begin
  foreach v_function in array array_remove(array[
    to_regprocedure('public.sync_barbershop_address_to_shops()'),
    to_regprocedure('public.sync_barbershop_details_to_shops()'),
    to_regprocedure('public.sync_barbershop_name_to_shops()'),
    to_regprocedure('public.sync_barbershop_phone_to_shops()')
  ], null)
  loop
    execute format('alter function %s security definer', v_function);
    execute format(
      'alter function %s set search_path to ''public'', ''pg_temp''',
      v_function
    );
    execute format(
      'revoke all on function %s from public, anon, authenticated',
      v_function
    );
  end loop;
end;
$copies$;

-- 3. Campaigns and client plans ----------------------------------------------
-- The app writes these tables only through its API, which checks the plan.
revoke insert, update, delete on table
  public.marketing_campaigns,
  public.client_plans,
  public.client_plan_payments
from anon, authenticated;

-- 4. Direct reads follow the member's permissions ----------------------------
create policy member_permission_guard_select on public.marketing_campaigns
  as restrictive for select to authenticated
  using (private.has_barbershop_permission(barbershop_id, array['marketing']));
create policy member_permission_guard_select on public.automation_rules
  as restrictive for select to authenticated
  using (private.has_barbershop_permission(barbershop_id, array['marketing']));
create policy member_permission_guard_select on public.automation_runs
  as restrictive for select to authenticated
  using (private.has_barbershop_permission(barbershop_id, array['marketing']));
create policy member_permission_guard_select on public.loyalty_accounts
  as restrictive for select to authenticated
  using (private.has_barbershop_permission(barbershop_id, array['loyalty']));
create policy member_permission_guard_select on public.loyalty_redemptions
  as restrictive for select to authenticated
  using (private.has_barbershop_permission(barbershop_id, array['loyalty']));
create policy member_permission_guard_select on public.advanced_report_configs
  as restrictive for select to authenticated
  using (private.has_barbershop_permission(barbershop_id, array['analytics']));
create policy member_permission_guard_select on public.marketplace_order_events
  as restrictive for select to authenticated
  using (private.has_barbershop_permission(barbershop_id, array['pos']));
create policy member_permission_guard_select on public.staff_permissions
  as restrictive for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_barbershop_permission(barbershop_id, array['team'])
  );

-- Client data also stays readable for members limited to some locations.
do $guards$
declare
  v_table text;
begin
  foreach v_table in array array[
    'client_notes', 'client_plans', 'client_plan_payments',
    'customer_segments', 'customer_tags', 'customer_tag_assignments'
  ]
  loop
    execute format(
      $policy$
        create policy member_permission_guard_select on public.%1$I
          as restrictive for select to authenticated
          using (
            private.has_barbershop_permission(barbershop_id, array['clients'])
            or exists (
              select 1
              from public.locations as location
              where location.parent_barbershop_id = %1$I.barbershop_id
                and private.has_location_permission(location.id, array['clients'])
            )
          )
      $policy$,
      v_table
    );
  end loop;
end;
$guards$;

-- 5. Two-step verification on the tables added after the original rule -------
do $mfa$
declare
  v_table text;
begin
  foreach v_table in array array[
    'appointment_groups', 'appointment_group_members',
    'appointment_service_items', 'inventory_purchases',
    'inventory_purchase_items', 'inventory_suppliers', 'location_services',
    'professional_locations', 'service_bundles'
  ]
  loop
    execute format(
      $policy$
        create policy mfa_assurance_required on public.%I
          as restrictive for all to authenticated
          using (private.current_session_meets_mfa_assurance())
          with check (private.current_session_meets_mfa_assurance())
      $policy$,
      v_table
    );
  end loop;
end;
$mfa$;

-- 6. Special-hour requests ---------------------------------------------------
-- Nothing ran this worker every 15 minutes. Same pattern as the other jobs: a
-- signed call, and only when there is a request to close. The conditions mirror
-- app/api/cron/expire-special-hour-requests/route.ts.
select cron.schedule(
  'silentra-special-hour-expiry',
  '*/15 * * * *',
  $command$
    with workload as (
      select exists (
        select 1
        from public.special_hour_requests as r
        where (r.status = 'pending' and r.expires_at <= now())
          or (
            r.status = 'accepted'
            and (
              r.confirmation_expires_at <= now()
              or (
                r.confirmation_expires_at is null
                and r.responded_at <= now() - interval '24 hours'
              )
            )
          )
      ) as ready
    ), signing as (
      select
        floor(extract(epoch from clock_timestamp()))::bigint::text as ts,
        (select decrypted_secret from vault.decrypted_secrets
          where name = 'silentra_booking_outbox_cron_secret' limit 1) as secret,
        (select decrypted_secret from vault.decrypted_secrets
          where name = 'silentra_booking_outbox_url' limit 1) as endpoint
    )
    select net.http_get(
      url := regexp_replace(
        signing.endpoint,
        '/api/cron/booking-automation-outbox/?$',
        '/api/cron/expire-special-hour-requests'
      ),
      headers := jsonb_build_object(
        'x-cron-timestamp', signing.ts,
        'x-cron-signature', encode(
          extensions.hmac(
            signing.ts || ':expire-special-hour-requests',
            signing.secret,
            'sha256'
          ),
          'hex'
        )
      ),
      timeout_milliseconds := 20000
    )
    from signing cross join workload
    where signing.secret is not null
      and signing.endpoint ~ '/api/cron/booking-automation-outbox/?$'
      and workload.ready;
  $command$
);

commit;
