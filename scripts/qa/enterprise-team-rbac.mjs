import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const files = [
  'supabase/migrations/20261213150000_enterprise_team_rbac.sql',
  'supabase/migrations/20261213151000_enterprise_team_roles_and_invites.sql',
  'supabase/migrations/20261213152000_harden_enterprise_team_rbac_scope.sql',
  'supabase/migrations/20261213153000_harden_enterprise_invite_and_override.sql',
  'supabase/migrations/20261213154000_harden_team_scope_and_audit.sql',
  'supabase/migrations/20261213155000_migrate_legacy_staff_permission_grants.sql',
  'supabase/migrations/20261213160000_require_verified_email_for_enterprise_invites.sql',\n  'supabase/tests/enterprise_team_rbac.test.sql',
  'app/api/enterprise/team/access/route.ts',
  'app/api/enterprise/team/invites/route.ts',
  'app/api/enterprise/team/invites/accept/route.ts',
  'app/api/enterprise/team/roles/route.ts',
  'app/api/enterprise/permissions/route.ts',
  'app/dashboard/settings/team-access/page.tsx',
  'app/dashboard/settings/team-access/accept/page.tsx',
  'app/dashboard/settings/settings-search.tsx',
];
const content = await Promise.all(files.map((file) => readFile(file, 'utf8')));
const sql = content.slice(0, 7).join('\n');
const [accessApi, inviteApi, acceptApi, rolesApi, legacyApi, ui, acceptUi, settingsSearch] = content.slice(7);

for (const table of [
  'enterprise_roles', 'enterprise_member_scopes', 'enterprise_member_scope_locations',
  'enterprise_permission_overrides', 'enterprise_team_invites', 'enterprise_team_audit',
]) {
  assert.match(sql, new RegExp('create table if not exists public\\.' + table));
  assert.match(sql, new RegExp('alter table public\\.' + table + ' enable row level security'));
}
assert.match(sql, /private\.enterprise_has_permission/);
assert.match(sql, /cannot_assign_unmanaged_location/);
assert.match(sql, /cannot_grant_unheld_permission/);
assert.match(sql, /enterprise_accept_team_invite/);
assert.match(sql, /email_confirmed_at is not null/);
assert.match(sql, /verified_email_required/);
assert.match(sql, /invite_invalid_expired_or_email_mismatch/);
assert.match(sql, /token_hash text not null unique/);
assert.match(dbTests, /select plan\\(28\\)/);
assert.match(dbTests, /cannot_assign_unmanaged_location/);\nassert.match(dbTests, /select plan\\(28\\)/);\nassert.match(dbTests, /cannot_assign_unmanaged_location/);
assert.match(sql, /enterprise_team_audit/);
assert.match(accessApi, /enterprise_set_member_access/);
assert.match(accessApi, /enterprise_set_permission_override/);
assert.match(inviteApi, /sendBrevoEmail/);
assert.match(inviteApi, /createHash\('sha256'\)/);
assert.match(inviteApi, /enterprise_create_team_invite/);
assert.match(acceptApi, /enterprise_accept_team_invite/);
assert.match(rolesApi, /is_system: false/);
assert.match(legacyApi, /enterprise_set_permission_override/);
assert.doesNotMatch(legacyApi, /\.upsert\(/);
assert.match(ui, /Matriz de permissões/);
assert.match(ui, /Criar papel personalizado/);
assert.match(ui, /Exceções individuais/);
assert.match(ui, /Convites recentes/);
assert.match(acceptUi, /Aceitar convite/);
assert.match(settingsSearch, /settings-team-access-link/);

console.log('[ENTERPRISE_TEAM_RBAC_QA] scoped RBAC, invitations, audit and UI contracts passed.');
