begin;

-- User membership updates performed during the verified tenant purge must not
-- emit new team-audit rows after the tenant's cascade has started. The purge
-- capability is transaction-local and is only set by the service-role-only
-- delete_barbershop_after_verification RPC after code verification.
create or replace function private.audit_enterprise_team_membership_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_shop uuid;
  v_operation text;
  v_details jsonb;
begin
  if current_setting('app.allow_tenant_purge', true) = 'on' then
    return new;
  end if;

  if old.barbershop_id is distinct from new.barbershop_id then
    v_shop := coalesce(new.barbershop_id, old.barbershop_id);
    v_operation := case
      when new.barbershop_id is null then 'member.removed'
      else 'member.organization.changed'
    end;
    v_details := jsonb_build_object(
      'previous_barbershop_id', old.barbershop_id,
      'new_barbershop_id', new.barbershop_id,
      'previous_role', old.role,
      'new_role', new.role
    );
    insert into public.enterprise_team_audit(
      barbershop_id, actor_id, target_user_id, operation, details
    )
    values (
      v_shop, auth.uid(), new.id, v_operation, v_details
    );
  elsif old.role is distinct from new.role then
    insert into public.enterprise_team_audit(
      barbershop_id, actor_id, target_user_id, operation, details
    )
    values (
      new.barbershop_id,
      auth.uid(),
      new.id,
      'member.legacy_role.changed',
      jsonb_build_object('previous_role', old.role, 'new_role', new.role)
    );
  end if;
  return new;
end;
$function$;

revoke all on function private.audit_enterprise_team_membership_change()
  from public, anon, authenticated;
grant execute on function private.audit_enterprise_team_membership_change()
  to service_role;

comment on function private.audit_enterprise_team_membership_change() is
  'Audits team membership changes; suppresses new audit rows only inside the verified transaction-local tenant purge.';

notify pgrst, 'reload schema';
commit;
