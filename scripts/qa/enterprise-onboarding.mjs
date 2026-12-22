import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync(
  'supabase/migrations/20261213170000_enterprise_onboarding_progress.sql',
  'utf8',
);
const route = readFileSync('app/api/enterprise/onboarding/route.ts', 'utf8');
const page = readFileSync(
  'app/dashboard/enterprise/onboarding/page.tsx',
  'utf8',
);
const dashboard = readFileSync('app/dashboard/page.tsx', 'utf8');
const databaseTests = readFileSync(
  'supabase/tests/enterprise_onboarding.test.sql',
  'utf8',
);
const billing = readFileSync('services/billing/billing.service.ts', 'utf8');

assert.ok(
  migration.includes(
    'barbershop_id uuid primary key references public.barbershops(id)',
  ),
);
assert.ok(
  migration.includes(
    'alter table public.enterprise_onboarding_progress enable row level security',
  ),
);
assert.ok(
  migration.includes(
    'revoke all on table public.enterprise_onboarding_progress from public, anon, authenticated',
  ),
);
assert.ok(
  migration.includes(
    'grant select, insert, update on table public.enterprise_onboarding_progress to service_role',
  ),
);
assert.ok(migration.includes('completed_steps <@ array['));
assert.ok(
  migration.includes(
    "or pg_catalog.length(pg_catalog.btrim(coalesce(p_slug, ''))) not between 1 and 120",
  ),
);
assert.ok(
  migration.includes("!~ '^[a-z0-9-]+"),
  'Location slug validation must remain a valid SQL expression.',
);
assert.equal(
  migration.split(
    'create table if not exists public.enterprise_onboarding_progress',
  ).length - 1,
  1,
);
assert.equal(
  migration.split(
    'create or replace function public.create_location_from_template_atomic',
  ).length - 1,
  1,
);
assert.ok(migration.includes('create_location_from_template_atomic'));
assert.ok(migration.includes('professional_locations'));
assert.ok(migration.includes('location_services'));

assert.ok(
  route.includes("requireModuleContext('multi_location', 'team', request)"),
);
assert.ok(route.includes("tenant.plan !== 'enterprise'"));
assert.ok(route.includes('authorizeOnboarding'));
assert.ok(route.includes('REQUIRED_STEP_IDS'));
assert.ok(
  route.includes("'more_locations', 'external_integration', 'test_booking'"),
);
assert.ok(route.includes('REQUIRED_STEP_IDS.every'));

assert.ok(!route.includes('requireTenantAuthorization'));
assert.ok(route.includes(".eq('barbershop_id', tenant.barbershopId)"));
assert.ok(route.includes('maxBytes: 32 * 1024'));
assert.ok(route.includes('normalizeDraft'));
assert.ok(route.includes("completedSteps.includes('first_location')"));
assert.ok(route.includes("completedSteps.includes('external_integration')"));
assert.ok(route.includes("action !== 'copy_location'"));
assert.ok(route.includes('assertWithinLimit'));

for (const step of [
  'organization',
  'business_profile',
  'first_location',
  'more_locations',
  'professionals',
  'assignments',
  'services_hours',
  'team_permissions',
  'website_booking',
  'external_integration',
  'test_booking',
  'final_review',
]) {
  assert.ok(
    page.includes("'" + step + "'"),
    'Missing onboarding step: ' + step,
  );
}
assert.ok(page.includes('/api/enterprise/onboarding'));
assert.ok(page.includes('/api/enterprise/locations'));
assert.ok(page.includes('/api/enterprise/booking-integrations'));
assert.ok(page.includes('createDefaultWeeklySchedule'));
assert.ok(page.includes('copy_location'));
assert.ok(page.includes('lastVisitedStep'));
assert.ok(page.includes('REQUIRED_STEP_IDS'));
assert.ok(page.includes('requiredCount'));
assert.ok(page.includes('t.optional'));
assert.ok(
  dashboard.includes(
    "router.replace('/dashboard/enterprise/onboarding?welcome=1')",
  ),
);
assert.ok(dashboard.includes('silentra:enterprise-onboarding-opened:'));
assert.ok(dashboard.includes("window.localStorage.getItem(key) !== 'true'"));
assert.ok(dashboard.includes('enterpriseSetupTitle'));
assert.ok(billing.includes('input.plan === PLANS.ENTERPRISE'));
assert.ok(
  billing.includes("'/dashboard/enterprise/onboarding?checkout=success'"),
);

assert.ok(page.includes('test_booking'));
assert.ok(dashboard.includes('/dashboard/enterprise/onboarding'));

assert.ok(databaseTests.includes("has_table_privilege('authenticated'"));
assert.ok(databaseTests.includes('create_location_from_template_atomic'));

console.log('Enterprise onboarding contracts passed.');
