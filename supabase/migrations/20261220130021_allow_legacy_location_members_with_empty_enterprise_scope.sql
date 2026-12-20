-- Keep legacy location memberships valid when a user already has an
-- Enterprise scope row but no Enterprise-specific location assignments.
-- Access remains limited to explicit active location_members rows joined to
-- active locations in the same organization; no organization-wide fallback.
-- Per-member grants intentionally override role defaults; explicit
-- enterprise_permission_overrides still take precedence over both.
-- Preserve explicit per-member module grants for Enterprise members.
-- Enterprise role permissions remain authoritative when explicitly set;
-- barbershop_member_permissions is used only when the role has no value for
-- the requested permission. Location-specific DENY overrides are still
-- enforced by hasRequestLocationAccess before module data is returned.
CREATE OR REPLACE FUNCTION public.get_module_access_context(
  p_user_id uuid,
  p_permission_keys text[] DEFAULT ARRAY[]::text[]
)
RETURNS TABLE(
  barbershop_id uuid,
  role text,
  plan text,
  permission_granted boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  select
    u.barbershop_id,
    case
      when lower(coalesce(u.role::text,''))='owner' then 'owner'
      when enterprise_scope.role_key='admin' and enterprise_scope.scope_type='global' then 'admin'
      when enterprise_scope.role_key='admin' then 'manager'
      when enterprise_scope.role_key='manager' then 'manager'
      when enterprise_scope.role_key='reception' then 'receptionist'
      when enterprise_scope.role_key='professional' then 'barber'
      else lower(coalesce(u.role::text,'barber'))
    end as role,
    case
      when u.barbershop_id is null then 'free'::text
      else coalesce(public.get_effective_billing_plan_for_barbershop(u.barbershop_id),'free'::text)
    end as plan,
    case
      when cardinality(coalesce(p_permission_keys, array[]::text[])) = 0 then true
      when lower(coalesce(u.role::text, '')) = 'owner' then true
      when u.id is null or u.barbershop_id is null then false
      when enterprise_scope.role_id is not null then
        (
          enterprise_scope.scope_type = 'global'
          or exists (
            select 1
            from public.enterprise_member_scope_locations assigned
            join public.locations location
              on location.id=assigned.location_id
             and location.parent_barbershop_id=assigned.barbershop_id
             and location.active=true
            where assigned.membership_scope_id=enterprise_scope.scope_id
              and assigned.barbershop_id=u.barbershop_id
          )
          or exists (
            select 1
            from public.location_members legacy_members
            join public.locations legacy_location
              on legacy_location.id=legacy_members.location_id
             and legacy_location.parent_barbershop_id=legacy_members.barbershop_id
             and legacy_location.active=true
            where legacy_members.barbershop_id=u.barbershop_id
              and legacy_members.user_id=u.id
              and legacy_members.active=true
          )
        )
        and exists (
          select 1
          from unnest(coalesce(p_permission_keys,array[]::text[])) requested(permission_key)
          cross join lateral (
            select case requested.permission_key
              when 'agenda' then 'appointments.read'
              when 'appointments' then 'appointments.read'
              when 'clients' then 'clients.read'
              when 'services' then 'services.manage'
              when 'analytics' then 'reports.read'
              when 'inventory' then 'inventory.manage'
              when 'pos' then 'pos.manage'
              when 'commissions' then 'commissions.manage'
              when 'team' then 'team.manage'
              when 'billing' then 'billing.manage'
              else requested.permission_key
            end as canonical_key
          ) mapped
          where coalesce(
            (
              select permission_override.allowed
              from public.enterprise_permission_overrides permission_override
              where permission_override.barbershop_id=u.barbershop_id
                and permission_override.user_id=u.id
                and permission_override.location_id is null
                and permission_override.permission in (requested.permission_key,mapped.canonical_key)
              order by (permission_override.permission=mapped.canonical_key) desc
              limit 1
            ),
            (member_grant.permissions ->> mapped.canonical_key)::boolean,
            (member_grant.permissions ->> requested.permission_key)::boolean,
            (enterprise_scope.permissions ->> mapped.canonical_key)::boolean,
            (enterprise_scope.permissions ->> requested.permission_key)::boolean,
            false
          ) is true
        )
      when member_grant.user_id is not null then exists (
        select 1
        from unnest(coalesce(p_permission_keys,array[]::text[])) requested(permission_key)
        where member_grant.permissions -> requested.permission_key = 'true'::jsonb
      )
      else exists (
        select 1
        from public.staff_permissions legacy_grant
        where legacy_grant.barbershop_id=u.barbershop_id
          and legacy_grant.user_id=u.id
          and legacy_grant.permission=any(coalesce(p_permission_keys,array[]::text[]))
          and legacy_grant.allowed is true
      )
    end as permission_granted
  from (values (p_user_id)) requested_user(user_id)
  left join public.users u on u.id=requested_user.user_id
  left join lateral (
    select member_scope.id as scope_id,member_scope.role_id,member_scope.scope_type,role_definition.role_key,role_definition.permissions
    from public.enterprise_member_scopes member_scope
    join public.enterprise_roles role_definition
      on role_definition.id=member_scope.role_id and role_definition.barbershop_id=member_scope.barbershop_id
    where member_scope.barbershop_id=u.barbershop_id and member_scope.user_id=u.id
    limit 1
  ) enterprise_scope on true
  left join lateral (
    select member.user_id,member.permissions
    from public.barbershop_member_permissions member
    where member.barbershop_id=u.barbershop_id and member.user_id=u.id
    limit 1
  ) member_grant on true;
$function$;
