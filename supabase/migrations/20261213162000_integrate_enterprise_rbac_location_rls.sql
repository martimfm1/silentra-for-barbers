begin;

create or replace function private.has_location_permission(
  p_location_id uuid,
  p_permission_aliases text[] default array[]::text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.locations location
    join public.users actor
      on actor.barbershop_id=location.parent_barbershop_id
     and actor.id=(select auth.uid())
    left join public.location_members membership
      on membership.location_id=location.id
     and membership.barbershop_id=location.parent_barbershop_id
     and membership.user_id=actor.id
     and membership.active=true
    left join public.location_member_permissions local_permissions
      on local_permissions.location_id=location.id
     and local_permissions.barbershop_id=location.parent_barbershop_id
     and local_permissions.user_id=actor.id
    left join lateral (
      select member_scope.id as scope_id,member_scope.scope_type,
        role_definition.role_key,role_definition.permissions
      from public.enterprise_member_scopes member_scope
      join public.enterprise_roles role_definition
        on role_definition.id=member_scope.role_id
       and role_definition.barbershop_id=member_scope.barbershop_id
      where member_scope.barbershop_id=location.parent_barbershop_id
        and member_scope.user_id=actor.id
      limit 1
    ) enterprise_scope on true
    where location.id=p_location_id
      and location.active=true
      and (
        lower(coalesce(actor.role::text,''))='owner'
        or (
          enterprise_scope.scope_id is not null
          and (
            enterprise_scope.scope_type='global'
            or exists (
              select 1
              from public.enterprise_member_scope_locations assigned
              where assigned.membership_scope_id=enterprise_scope.scope_id
                and assigned.barbershop_id=location.parent_barbershop_id
                and assigned.location_id=location.id
            )
          )
          and (
            coalesce(cardinality(p_permission_aliases),0)=0
            or exists (
              select 1
              from unnest(coalesce(p_permission_aliases,array[]::text[])) requested(permission_key)
              cross join lateral (
                select case requested.permission_key
                  when 'agenda' then 'appointments.read'
                  when 'appointments' then 'appointments.read'
                  when 'clients' then 'clients.read'
                  when 'services' then 'services.manage'
                  when 'manage_professionals' then 'staff.manage'
                  when 'team' then 'team.manage'
                  when 'analytics' then 'reports.read'
                  when 'inventory' then 'inventory.manage'
                  when 'pos' then 'pos.manage'
                  when 'commissions' then 'commissions.manage'
                  when 'billing' then 'billing.manage'
                  when 'settings' then 'organization.manage'
                  else requested.permission_key
                end as canonical_key
              ) mapped
              where coalesce(
                (
                  select permission_override.allowed
                  from public.enterprise_permission_overrides permission_override
                  where permission_override.barbershop_id=location.parent_barbershop_id
                    and permission_override.user_id=actor.id
                    and permission_override.location_id=location.id
                    and permission_override.permission in (requested.permission_key,mapped.canonical_key)
                  order by (permission_override.permission=mapped.canonical_key) desc
                  limit 1
                ),
                (
                  select organization_override.allowed
                  from public.enterprise_permission_overrides organization_override
                  where organization_override.barbershop_id=location.parent_barbershop_id
                    and organization_override.user_id=actor.id
                    and organization_override.location_id is null
                    and organization_override.permission in (requested.permission_key,mapped.canonical_key)
                  order by (organization_override.permission=mapped.canonical_key) desc
                  limit 1
                ),
                (local_permissions.permissions ->> requested.permission_key)::boolean,
                (enterprise_scope.permissions ->> mapped.canonical_key)::boolean,
                (enterprise_scope.permissions ->> requested.permission_key)::boolean,
                false
              ) is true
            )
          )
        )
        or (
          enterprise_scope.scope_id is null
          and (
            membership.role='owner'
            or (
              membership.id is not null
              and (
                coalesce(cardinality(p_permission_aliases),0)=0
                or (
                  local_permissions.id is not null
                  and exists (
                    select 1
                    from unnest(coalesce(p_permission_aliases,array[]::text[])) requested(permission_key)
                    where local_permissions.permissions ->> requested.permission_key='true'
                  )
                )
                or (
                  local_permissions.id is null
                  and private.has_barbershop_permission(location.parent_barbershop_id,p_permission_aliases)
                )
              )
            )
          )
        )
      )
  );
$function$;

revoke all on function private.has_location_permission(uuid,text[]) from public,anon;
grant execute on function private.has_location_permission(uuid,text[]) to authenticated,service_role;

notify pgrst,'reload schema';
commit;
