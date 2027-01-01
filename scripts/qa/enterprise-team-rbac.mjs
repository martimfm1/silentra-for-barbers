import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const files = [
  'supabase/migrations/20261213150000_enterprise_team_rbac.sql',
  'supabase/migrations/20261213151000_enterprise_team_roles_and_invites.sql',
  'supabase/migrations/20261213152000_harden_enterprise_team_rbac_scope.sql',
  'supabase/migrations/20261213153000_harden_enterprise_invite_and_override.sql',
  'supabase/migrations/20261213154000_harden_team_scope_and_audit.sql',
  'supabase/migrations/20261213155000_migrate_legacy_staff_permission_grants.sql',
  'supabase/migrations/20261213160000_require_verified_email_for_enterprise_invites.sql',
  'supabase/migrations/20261213161000_integrate_enterprise_rbac_module_authorization.sql',
  'supabase/migrations/20261213162000_integrate_enterprise_rbac_location_rls.sql',
  'supabase/migrations/20261213163000_integrate_enterprise_rbac_tenant_rls.sql',
  'supabase/migrations/20261213164000_scope_client_and_team_reads_by_location.sql',
  'supabase/migrations/20261213165000_sync_enterprise_location_memberships.sql',
  'supabase/migrations/20261213166000_delegate_team_invites_to_scoped_managers.sql',
  'supabase/migrations/20261213167000_scope_client_spend_aggregation.sql',
  'supabase/migrations/20261213168000_scope_crm_client_lists_by_location.sql',
  'supabase/migrations/20261213169000_audit_enterprise_member_removal.sql',
  'supabase/migrations/20261220125722_harden_enterprise_team_rpcs_fail_closed.sql',
  'supabase/tests/enterprise_team_rbac.test.sql',
  'app/api/enterprise/team/access/route.ts',
  'app/api/enterprise/team/invites/route.ts',
  'app/api/enterprise/team/invites/accept/route.ts',
  'app/api/enterprise/team/roles/route.ts',
  'app/api/enterprise/permissions/route.ts',
  'app/dashboard/settings/team-access/page.tsx',
  'app/dashboard/settings/team-access/accept/page.tsx',
  'app/team-invite/accept/page.tsx',
  'app/dashboard/settings/settings-search.tsx',
  'app/api/crm/clients/route.ts',
  'app/api/crm/clients/[clientId]/route.ts',
  'app/api/crm/clients/[clientId]/insights/route.ts',
  'services/modules/tenant-authorization.ts',
  'services/modules/authorization.ts',
  'lib/security/tenant-guard.ts',
  'lib/auth/email-confirmation.ts',
  'app/api/team/members/route.ts',
];
const contentByFile = await Promise.all(
  files.map((file) => readFile(file, 'utf8')),
);
const verifiedPurgeAuditMigration = await readFile(
  'supabase/migrations/20261213231000_skip_team_audit_during_verified_tenant_purge.sql',
  'utf8',
);
const legacyInviteLocationMigration = await readFile(
  'supabase/migrations/20261220130018_assign_legacy_invites_to_default_location.sql',
  'utf8',
);
const legacyEmptyScopeMigration = await readFile(
  'supabase/migrations/20261220130021_allow_legacy_location_members_with_empty_enterprise_scope.sql',
  'utf8',
);
const deletionE2E = await readFile(
  'scripts/e2e/booking-tenant-isolation.mjs',
  'utf8',
);
const sql = [
  ...contentByFile.slice(0, 17),
  legacyInviteLocationMigration,
  legacyEmptyScopeMigration,
].join('\n');
const dbTests = contentByFile[17];
const [
  accessApi,
  inviteApi,
  acceptApi,
  rolesApi,
  legacyApi,
  ui,
  dashboardAcceptUi,
  publicInviteUi,
  settingsSearch,
  crmClientsApi,
  crmClientDetailApi,
  crmClientInsightsApi,
  tenantAuthorization,
  moduleAuthorization,
  tenantGuard,
  emailRedirect,
  memberRemovalApi,
] = contentByFile.slice(18);

for (const table of [
  'enterprise_roles',
  'enterprise_member_scopes',
  'enterprise_member_scope_locations',
  'enterprise_permission_overrides',
  'enterprise_team_invites',
  'enterprise_team_audit',
]) {
  assert.match(sql, new RegExp('create table if not exists public\\.' + table));
  assert.match(
    sql,
    new RegExp('alter table public\\.' + table + ' enable row level security'),
  );
}
assert.match(sql, /private\.enterprise_has_permission/);
assert.match(sql, /cannot_assign_unmanaged_location/);
assert.match(sql, /cannot_grant_unheld_permission/);
assert.match(sql, /cannot_grant_global_or_admin_access/);
assert.match(sql, /cannot_revoke_unmanaged_invite/);
assert.match(sql, /cannot_manage_member_outside_scope/);
assert.equal(
  (
    sql.match(
      /v_actor_role is distinct from 'owner' and v_actor_scope_id is null then raise exception 'team_management_required'/gi,
    ) ?? []
  ).length,
  2,
);
assert.match(legacyInviteLocationMigration, /location\.is_default = true/);
assert.match(
  legacyInviteLocationMigration,
  /on conflict \(location_id, user_id\) do update/,
);
assert.match(sql, /cannot_override_member_outside_scope/);
assert.match(sql, /get_client_completed_total_spent_scoped/);
assert.match(sql, /get_crm_clients_page_scoped/);
assert.match(sql, /member.removed/);
assert.match(
  verifiedPurgeAuditMigration,
  /current_setting\('app\.allow_tenant_purge', true\) = 'on'/,
);
assert.match(verifiedPurgeAuditMigration, /return new;/);
assert.match(deletionE2E, /delete_barbershop_after_verification/);
assert.match(deletionE2E, /createHmac\('sha256'/);
assert.match(sql, /enterprise_accept_team_invite/);
assert.match(sql, /email_confirmed_at is not null/);
assert.match(sql, /verified_email_required/);
assert.match(sql, /invite_invalid_expired_or_email_mismatch/);
assert.match(sql, /token_hash text not null unique/);
assert.match(sql, /get_module_access_context/);
assert.match(sql, /enterprise_scope\.role_key='admin'/);
assert.match(sql, /private\.has_location_permission/);
assert.match(sql, /private\.has_barbershop_permission/);
assert.match(sql, /client_has_location_permission/);
assert.match(sql, /sync_enterprise_location_memberships/);
assert.match(sql, /cleanup_enterprise_member_access/);
assert.match(dbTests, /select plan\(54\)/);
assert.match(dbTests, /users_read_self_or_authorized_tenant/);
assert.match(
  dbTests,
  /Authenticated public-booking visitors retain the original service visibility rules/,
);
assert.match(dbTests, /cannot_assign_unmanaged_location/);
assert.match(
  dbTests,
  /Location RLS checks the explicit Enterprise location assignments/,
);
assert.match(
  dbTests,
  /Local managers cannot modify members assigned to other locations/,
);
assert.match(
  dbTests,
  /Delegated permission overrides are limited to shared locations/,
);
assert.match(
  dbTests,
  /Location-scoped administrators are downgraded in legacy module route guards/,
);
assert.match(
  dbTests,
  /Every delegated team RPC fails closed without an Enterprise membership scope/,
);
assert.match(
  dbTests,
  /CRM client list aggregation rejects unassigned locations/,
);
assert.match(accessApi, /enterprise_set_member_access/);
assert.match(accessApi, /enterprise_set_permission_override/);
assert.match(inviteApi, /sendEmail/);
assert.match(inviteApi, /createHash\('sha256'\)/);
assert.match(inviteApi, /enterprise_create_team_invite/);
assert.match(acceptApi, /enterprise_accept_team_invite/);
assert.match(rolesApi, /is_system: false/);
assert.match(legacyApi, /enterprise_set_permission_override/);
assert.doesNotMatch(legacyApi, /\.upsert\(/);
assert.match(ui, /Matriz de permissões/);
assert.match(ui, /Criar papel personalizado/);
assert.match(ui, /Exceções individuais e por localização/);
assert.match(ui, /Convites recentes/);
assert.match(ui, /Remover membro/);
assert.match(dashboardAcceptUi, /Aceitar convite/);
assert.match(publicInviteUi, /localStorage/);
assert.match(publicInviteUi, /\/login\?tab=register/);
assert.match(settingsSearch, /settings-team-access-link/);
assert.match(crmClientsApi, /get_crm_clients_page_scoped/);
assert.match(crmClientDetailApi, /get_client_completed_total_spent_scoped/);
assert.match(crmClientInsightsApi, /scopeType === 'locations'/);
assert.match(tenantAuthorization, /hasRequestLocationAccess/);
assert.match(moduleAuthorization, /hasRequestLocationAccess/);
assert.match(moduleAuthorization, /from\('location_members'\)/);
assert.match(moduleAuthorization, /if \(locationIds.length === 0\)/);
assert.match(sql, /from public\.location_members legacy_members/);
assert.match(tenantGuard, /requireScopedTenantAuthorization/);
assert.match(emailRedirect, /team-invite\/accept/);
assert.match(memberRemovalApi, /remove_barbershop_member/);

console.log(
  '[ENTERPRISE_TEAM_RBAC_QA] scoped RBAC, invitations, audit and UI contracts passed.',
);

// Dashboard switcher: who may switch, and what the navigation leaves out.
const locationContext = await readFile(
  'app/api/dashboard/location-context/route.ts',
  'utf8',
);
assert.match(
  locationContext,
  /SWITCHING_ROLES: readonly TenantRole\[\] = \['owner', 'admin', 'manager'\]/,
);
assert.match(locationContext, /requireModuleContext\('multi_location'/);
assert.match(locationContext, /\.in\('id', access\.locationIds\)/);
assert.match(locationContext, /get_module_access_context/);
const ownerScope = await readFile(
  'supabase/migrations/20270101130000_owner_scope_for_client_location_filter.sql',
  'utf8',
);
assert.match(ownerScope, /owner_user\.barbershop_id=p_barbershop_id/);
assert.match(ownerScope, /cannot_access_unassigned_location/);
