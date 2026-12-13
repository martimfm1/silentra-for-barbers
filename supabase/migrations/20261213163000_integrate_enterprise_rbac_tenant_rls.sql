begin;

create or replace function private.has_barbershop_permission(
  p_barbershop_id uuid,
  p_permission_keys text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.users actor
    left join lateral (
      select member_scope.id as scope_id,member_scope.scope_type,
        role_definition.role_key,role_definition.permissions
      from public.enterprise_member_scopes member_scope
      join public.enterprise_roles role_definition
        on role_definition.id=member_scope.role_id
       and role_definition.barbershop_id=member_scope.barbershop_id
      where member_scope.barbershop_id=actor.barbershop_id
        and member_scope.user_id=actor.id
      limit 1
    ) enterprise_scope on true
    where actor.id=(select auth.uid())
      and actor.barbershop_id=p_barbershop_id
      and (
        lower(coalesce(actor.role::text,''))='owner'
        or (
          enterprise_scope.scope_id is not null
          and enterprise_scope.scope_type='global'
          and (
            coalesce(cardinality(p_permission_keys),0)=0
            or exists (
              select 1
              from unnest(coalesce(p_permission_keys,array[]::text[])) requested(permission_key)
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
                  where permission_override.barbershop_id=actor.barbershop_id
                    and permission_override.user_id=actor.id
                    and permission_override.location_id is null
                    and permission_override.permission in (requested.permission_key,mapped.canonical_key)
                  order by (permission_override.permission=mapped.canonical_key) desc
                  limit 1
                ),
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
            exists (
              select 1 from public.barbershop_member_permissions permissions
              where permissions.user_id=actor.id
                and permissions.barbershop_id=actor.barbershop_id
                and exists (
                  select 1 from unnest(coalesce(p_permission_keys,array[]::text[])) requested(permission_key)
                  where permissions.permissions ->> requested.permission_key='true'
                )
            )
            or (
              not exists (
                select 1 from public.barbershop_member_permissions permissions
                where permissions.user_id=actor.id and permissions.barbershop_id=actor.barbershop_id
              )
              and exists (
                select 1 from public.staff_permissions legacy
                where legacy.user_id=actor.id
                  and legacy.barbershop_id=actor.barbershop_id
                  and legacy.permission=any(coalesce(p_permission_keys,array[]::text[]))
                  and legacy.allowed=true
              )
            )
          )
        )
      )
  );
$function$;

revoke all on function private.has_barbershop_permission(uuid,text[]) from public,anon;
grant execute on function private.has_barbershop_permission(uuid,text[]) to authenticated,service_role;

notify pgrst,'reload schema';
commit;
