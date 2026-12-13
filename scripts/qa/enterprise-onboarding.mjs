import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync('supabase/migrations/20261213170000_enterprise_onboarding_progress.sql', 'utf8');
const route = readFileSync('app/api/enterprise/onboarding/route.ts', 'utf8');
const page = readFileSync('app/dashboard/enterprise/onboarding/page.tsx', 'utf8');
const dashboard = readFileSync('app/dashboard/enterprise/page.tsx', 'utf8');
const databaseTests = readFileSync('supabase/tests/enterprise_onboarding.test.sql', 'utf8');

assert.match(migration, /barbershop_id uuid primary key references public\.barbershops\(id\)/);
assert.match(migration, /alter table public\.enterprise_onboarding_progress enable row level security/i);
assert.match(migration, /revoke all on table public\.enterprise_onboarding_progress from public, anon, authenticated/i);
assert.match(migration, /grant select, insert, update on table public\.enterprise_onboarding_progress to service_role/i);
assert.match(migration, /completed_steps <@ array\[/i);

assert.match(route, /requireTenantAuthorization\(request, \['owner', 'admin'\]\)/);
assert.match(route, /\.eq\('barbershop_id', tenant\.barbershopId\)/);
assert.match(route, /maxBytes: 32 \* 1024/);
assert.match(route, /normalizeDraft/);
assert.match(route, /completedSteps\.includes\('first_location'\)/);
assert.match(route, /completedSteps\.includes\('external_integration'\)/);

for (const step of [
  'organization', 'business_profile', 'first_location', 'more_locations',
  'professionals', 'assignments', 'services_hours', 'team_permissions',
  'website_booking', 'external_integration', 'test_booking', 'final_review',
]) {
  assert.ok(page.includes(`'${step}'`), `Missing onboarding step: ${step}`);
}
assert.match(page, /\/api\/enterprise\/onboarding/);
assert.match(page, /\/api\/enterprise\/locations/);
assert.match(page, /\/api\/enterprise\/booking-integrations/);
assert.match(page, /createDefaultWeeklySchedule/);
assert.match(page, /copy_location/);
assert.match(page, /copyTip/);
assert.match(page, /lastVisitedStep/);
assert.match(page, /test_booking/);
assert.match(dashboard, /\/dashboard\/enterprise\/onboarding/);

assert.match(migration, /!~ '\\^\\[a-z0-9-\\]\\{1,120\\}\\
assert.match(migration, /professional_locations/i);
assert.match(migration, /location_services/i);
assert.match(route, /action !== 'copy_location'/);
assert.match(route, /assertWithinLimit/);
assert.match(route, /requireModuleContext/);
assert.match(databaseTests, /has_table_privilege\('authenticated'/);
assert.match(databaseTests, /create_location_from_template_atomic/);

console.log('Enterprise onboarding contracts passed.');
 then/i);
assert.doesNotMatch(migration, /\\{1,120\\}\\s*\\ncommit;/i);
assert.match(route, /tenant\\.plan !== 'enterprise'/);
assert.match(route, /authorizeOnboarding/);
assert.match(migration, /create_location_from_template_atomic/i);
assert.match(migration, /professional_locations/i);
assert.match(migration, /location_services/i);
assert.match(route, /action !== 'copy_location'/);
assert.match(route, /assertWithinLimit/);
assert.match(route, /requireModuleContext/);
assert.match(databaseTests, /has_table_privilege\('authenticated'/);
assert.match(databaseTests, /create_location_from_template_atomic/);

console.log('Enterprise onboarding contracts passed.');
