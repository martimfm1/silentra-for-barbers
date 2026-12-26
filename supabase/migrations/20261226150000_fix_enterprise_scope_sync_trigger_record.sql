begin;

-- The same trigger function is attached to both enterprise_member_scopes and
-- enterprise_member_scope_locations. Their NEW/OLD records have different
-- column names, so resolve the scope ID from the triggering table explicitly.
create or replace function private.sync_enterprise_location_memberships()
returns trigger
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_scope_id uuid;
  v_shop uuid;
  v_user uuid;
  v_scope_type text;
  v_role_key text;
  v_location_role text;
begin
  if tg_table_name = 'enterprise_member_scopes' then
    if tg_op = 'DELETE' then
      v_scope_id := old.id;
    else
      v_scope_id := new.id;
    end if;
  else
    if tg_op = 'DELETE' then
      v_scope_id := old.membership_scope_id;
    else
      v_scope_id := new.membership_scope_id;
    end if;
  end if;

  select member_scope.barbershop_id,
         member_scope.user_id,
         member_scope.scope_type,
         role_definition.role_key
    into v_shop, v_user, v_scope_type, v_role_key
  from public.enterprise_member_scopes member_scope
  join public.enterprise_roles role_definition
    on role_definition.id = member_scope.role_id
   and role_definition.barbershop_id = member_scope.barbershop_id
  where member_scope.id = v_scope_id;

  if v_shop is null or v_user is null then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  v_location_role := case
    when v_role_key in ('admin', 'manager') then 'manager'
    else 'staff'
  end;

  delete from public.location_members
   where user_id = v_user
     and barbershop_id = v_shop;

  insert into public.location_members (
    location_id, user_id, role, barbershop_id, active
  )
  select location.id, v_user, v_location_role, v_shop, true
  from public.locations location
  where location.parent_barbershop_id = v_shop
    and location.active = true
    and (
      v_scope_type = 'global'
      or exists (
        select 1
        from public.enterprise_member_scope_locations assigned
        where assigned.membership_scope_id = v_scope_id
          and assigned.barbershop_id = v_shop
          and assigned.location_id = location.id
      )
    )
  on conflict (location_id, user_id) do update
    set role = excluded.role,
        barbershop_id = excluded.barbershop_id,
        active = true;

  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$function$;

revoke all on function private.sync_enterprise_location_memberships()
  from public, anon, authenticated;
grant execute on function private.sync_enterprise_location_memberships()
  to service_role;

notify pgrst, 'reload schema';

commit;
