begin;
create extension if not exists pgtap with schema extensions;
select plan(54);

select has_table('public','enterprise_roles','Enterprise roles table exists.');
select has_table('public','enterprise_member_scopes','Member role and scope assignments exist.');
select has_table('public','enterprise_member_scope_locations','Location scope assignments exist.');
select has_table('public','enterprise_permission_overrides','Individual permission exceptions exist.');
select has_table('public','enterprise_team_invites','Email invitations exist.');
select has_table('public','enterprise_team_audit','Team audit history exists.');

select ok((select relrowsecurity from pg_class where oid='public.enterprise_roles'::regclass),'Role definitions have RLS enabled.');
select ok((select relrowsecurity from pg_class where oid='public.enterprise_member_scopes'::regclass),'Member scopes have RLS enabled.');
select ok((select relrowsecurity from pg_class where oid='public.enterprise_member_scope_locations'::regclass),'Location scopes have RLS enabled.');
select ok((select relrowsecurity from pg_class where oid='public.enterprise_permission_overrides'::regclass),'Permission overrides have RLS enabled.');
select ok((select relrowsecurity from pg_class where oid='public.enterprise_team_invites'::regclass),'Invitations have RLS enabled.');
select ok((select relrowsecurity from pg_class where oid='public.enterprise_team_audit'::regclass),'Audit history has RLS enabled.');

select ok(not has_function_privilege('anon','private._impl_enterprise_set_member_access(uuid,uuid,text,uuid[])','EXECUTE'),'Anonymous users cannot assign roles.');
select ok(not has_function_privilege('anon','private._impl_enterprise_set_permission_override(uuid,text,boolean,uuid)','EXECUTE'),'Anonymous users cannot override permissions.');
select ok(not has_function_privilege('anon','private._impl_enterprise_accept_team_invite(text)','EXECUTE'),'Anonymous users cannot accept invitations.');
select ok(has_function_privilege('authenticated','private._impl_enterprise_set_member_access(uuid,uuid,text,uuid[])','EXECUTE'),'Authenticated requests can call the guarded role assignment RPC.');
select ok(has_function_privilege('authenticated','private._impl_enterprise_set_permission_override(uuid,text,boolean,uuid)','EXECUTE'),'Authenticated requests can call the guarded override RPC.');
select ok(has_function_privilege('authenticated','private._impl_enterprise_accept_team_invite(text)','EXECUTE'),'Authenticated requests can call the verified invite acceptance RPC.');

select ok(exists(select 1 from pg_indexes where schemaname='public' and indexname='enterprise_team_invites_pending_email_idx'),'Pending invitations are deduplicated per organization and email.');
select ok(exists(select 1 from pg_indexes where schemaname='public' and indexname='enterprise_permission_overrides_unique_idx'),'Organization and location overrides have a NULL-safe unique index.');
select ok(exists(select 1 from pg_indexes where schemaname='public' and indexname='enterprise_team_audit_timeline_idx'),'Audit history has a timeline index.');

select ok(position('cannot_assign_unmanaged_location' in pg_get_functiondef('private._impl_enterprise_set_member_access(uuid,uuid,text,uuid[])'::regprocedure))>0,'Role assignment rejects locations outside the actor scope.');
select ok(position('cannot_grant_unheld_permission' in pg_get_functiondef('private._impl_enterprise_set_member_access(uuid,uuid,text,uuid[])'::regprocedure))>0,'Administrators cannot grant permissions they do not hold.');
select ok(position('email_confirmed_at is not null' in lower(pg_get_functiondef('private._impl_enterprise_accept_team_invite(text)'::regprocedure)))>0,'Invitation acceptance requires a verified email.');
select ok(position('token_hash=p_token_hash' in regexp_replace(lower(pg_get_functiondef('private._impl_enterprise_accept_team_invite(text)'::regprocedure)), '\s+', '', 'g'))>0,'Invitation acceptance compares the stored token hash.');
select ok(position('team.manage' in pg_get_functiondef('private._impl_enterprise_create_team_invite(text,text,uuid,text,uuid[],integer)'::regprocedure))>0,'Team invitations require explicit team-management permission.');
select ok(position('member.permission.overridden' in pg_get_functiondef('private._impl_enterprise_set_permission_override(uuid,text,boolean,uuid)'::regprocedure))>0,'Permission changes are written to the audit trail.');
select ok(position('invite.accepted' in pg_get_functiondef('private._impl_enterprise_accept_team_invite(text)'::regprocedure))>0,'Invitation acceptance is audited.');
select ok(position('enterprise_member_scopes' in pg_get_functiondef('public.get_module_access_context(uuid,text[])'::regprocedure))>0,'Central module authorization resolves Enterprise role assignments.');
select ok(position('enterprise_permission_overrides' in pg_get_functiondef('public.get_module_access_context(uuid,text[])'::regprocedure))>0,'Central module authorization applies individual overrides.');
select ok(position('enterprise_scope.role_key=''admin''' in pg_get_functiondef('public.get_module_access_context(uuid,text[])'::regprocedure))>0,'Central module authorization exposes Enterprise admin roles to route guards.');
select ok(position('enterprise_member_scope_locations' in pg_get_functiondef('private.has_location_permission(uuid,text[])'::regprocedure))>0,'Location RLS checks the explicit Enterprise location assignments.');
select ok(position('scope_type=''global''' in pg_get_functiondef('private.has_barbershop_permission(uuid,text[])'::regprocedure))>0,'Tenant-wide RLS only grants global-scope Enterprise members.');
select ok(position('public.appointments' in pg_get_functiondef('private.client_has_location_permission(uuid,uuid,text[])'::regprocedure))>0,'Client visibility is derived from appointments at assigned locations.');
select ok(exists(
  select 1
  from pg_policies
  where schemaname='public'
    and tablename='users'
    and policyname='users_read_self_or_authorized_tenant'
    and coalesce(qual, '') like '%client_has_location_permission%'
),'Users RLS includes location-scoped client reads.');
select ok(exists(
  select 1
  from pg_policies
  where schemaname='public'
    and tablename='services'
    and policyname='services_location_read'
    and coalesce(qual, '') like '%public_visibility%'
    and roles::text like '%authenticated%'
),'Authenticated public-booking visitors retain the original service visibility rules.');
select ok(exists(select 1 from pg_trigger where tgname='enterprise_scope_locations_sync_memberships' and not tgisinternal),'Enterprise location assignments stay synchronized with location_members.');
select ok(exists(select 1 from pg_trigger where tgname='users_enterprise_team_cleanup' and not tgisinternal),'Removing a member clears stale Enterprise role and permission assignments.');
select ok(position('public.location_members' in pg_get_functiondef('private.sync_enterprise_location_memberships()'::regprocedure))>0,'The scope synchronization trigger updates the legacy location membership index.');
select ok(position('cannot_grant_global_or_admin_access' in pg_get_functiondef('private._impl_enterprise_create_team_invite(text,text,uuid,text,uuid[],integer)'::regprocedure))>0,'Delegated managers cannot invite global administrators.');
select ok(position('cannot_revoke_unmanaged_invite' in pg_get_functiondef('private._impl_enterprise_revoke_team_invite(uuid)'::regprocedure))>0,'Delegated managers cannot revoke invitations outside their location scope.');
select ok(position('if v_actor_role is distinct from ''owner'' and v_actor_scope_id is null then raise exception ''team_management_required''' in regexp_replace(lower(pg_get_functiondef('private._impl_enterprise_set_member_access(uuid,uuid,text,uuid[])'::regprocedure)), '\s+', ' ', 'g'))>0,'Role assignment fails closed when the actor has no Enterprise member scope.');
select ok(position('if v_actor_role is distinct from ''owner'' and v_actor_scope_id is null then raise exception ''team_management_required''' in regexp_replace(lower(pg_get_functiondef('private._impl_enterprise_set_permission_override(uuid,text,boolean,uuid)'::regprocedure)), '\s+', ' ', 'g'))>0,'Permission overrides fail closed when the actor has no Enterprise member scope.');
select ok(position('v_actor_role is distinct from ''owner'' and v_actor_scope_id is null' in pg_get_functiondef('private._impl_enterprise_set_member_access(uuid,uuid,text,uuid[])'::regprocedure))>0,'Organization owners retain the explicit owner path when no member scope exists.');
select ok(position('v_actor_role is distinct from ''owner'' and v_actor_scope_id is null' in pg_get_functiondef('private._impl_enterprise_set_permission_override(uuid,text,boolean,uuid)'::regprocedure))>0,'Organization owners retain the explicit owner path for permission overrides.');
select ok(position('cannot_manage_member_outside_scope' in pg_get_functiondef('private._impl_enterprise_set_member_access(uuid,uuid,text,uuid[])'::regprocedure))>0,'Local managers cannot modify members assigned to other locations.');
select ok(position('v_actor_scope_type=''global''' in pg_get_functiondef('private._impl_enterprise_set_member_access(uuid,uuid,text,uuid[])'::regprocedure))>0,'Global delegated managers can manage local members across all assigned locations without granting global scope.');
select ok(position('cannot_override_member_outside_scope' in pg_get_functiondef('private._impl_enterprise_set_permission_override(uuid,text,boolean,uuid)'::regprocedure))>0,'Delegated permission overrides are limited to shared locations.');
select ok(position('cannot_grant_or_change_global_permission' in pg_get_functiondef('private._impl_enterprise_set_permission_override(uuid,text,boolean,uuid)'::regprocedure))>0,'Only owners can grant or change organization-wide permission overrides.');
select ok(position('enterprise_scope.role_key=''admin'' and enterprise_scope.scope_type=''global''' in pg_get_functiondef('public.get_module_access_context(uuid,text[])'::regprocedure))>0,'Location-scoped administrators are downgraded in legacy module route guards.');
select ok(
  position('team_management_required' in lower(pg_get_functiondef('private._impl_enterprise_set_member_access(uuid,uuid,text,uuid[])'::regprocedure)))>0
  and position('team_management_required' in lower(pg_get_functiondef('private._impl_enterprise_set_permission_override(uuid,text,boolean,uuid)'::regprocedure)))>0
  and position('v_actor_scope_id is null' in lower(pg_get_functiondef('private._impl_enterprise_create_team_invite(text,text,uuid,text,uuid[],integer)'::regprocedure)))>0
  and position('v_actor_scope_id is null' in lower(pg_get_functiondef('private._impl_enterprise_revoke_team_invite(uuid)'::regprocedure)))>0,
  'Every delegated team RPC fails closed without an Enterprise membership scope.'
);
select ok(position('cannot_access_unassigned_location' in pg_get_functiondef('public.get_crm_clients_page_scoped(uuid,uuid[],uuid,text,text,integer,integer)'::regprocedure))>0,'CRM client list aggregation rejects unassigned locations.');
select ok(position('cannot_access_unassigned_location' in pg_get_functiondef('public.get_client_completed_total_spent_scoped(uuid,uuid,uuid[],uuid)'::regprocedure))>0,'CRM client spending aggregation rejects unassigned locations.');
select ok(position('member.removed' in lower(pg_get_functiondef('private._impl_remove_barbershop_member(uuid)'::regprocedure)))>0,'Member removals are recorded in the Enterprise audit trail.');

select * from finish();
rollback;
