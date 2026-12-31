begin;

-- A newly registered professional has no barbershop yet. Changing the
-- pre-tenant client profile to owner must not write a team-audit row because
-- enterprise_team_audit.barbershop_id is intentionally NOT NULL.
-- Continue auditing all actual tenant membership and role changes.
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
    values (v_shop, auth.uid(), new.id, v_operation, v_details);
  elsif old.role is distinct from new.role
    and new.barbershop_id is not null then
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
  'Audits tenant team membership changes; skips pre-tenant role promotions and suppresses rows during verified tenant purge.';

notify pgrst, 'reload schema';
commit;
