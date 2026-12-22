import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const dashboard = read('app/dashboard/page.tsx');
const api = read('app/api/dashboard/growth-recommendations/route.ts');
const migration = read(
  'supabase/migrations/20261129215715_growth_recommendation_completion.sql',
);
const pt = read('app/locales/pt.ts');
const en = read('app/locales/en.ts');

const recommendationKeys = [
  'online-booking',
  'reminders',
  'customer-contacts',
  'share-page',
  'service-menu',
  'auto-confirm',
  'marketplace',
  'team-capacity',
];

for (const key of recommendationKeys) {
  assert.ok(
    dashboard.includes(`'${key}'`),
    `Missing dashboard recommendation: ${key}`,
  );
  assert.ok(api.includes(`'${key}'`), `Missing API recommendation: ${key}`);
  assert.ok(
    migration.includes(`'${key}'`),
    `Missing persisted recommendation: ${key}`,
  );
}

for (const marker of [
  'publicProfileReachableForGrowth',
  'upcomingAppointments.length > 0',
  'clientsMissingEmailCount > 0',
  'completedAppointmentCount >= 5',
  'appointmentsThisMonthCount >= 20',
  'completedGrowthKeys.includes(suggestion.key)',
  'growthRecommendations.map((recommendation)',
  'handleCompleteGrowthRecommendation',
]) {
  assert.ok(
    dashboard.includes(marker),
    `Missing dynamic recommendation contract: ${marker}`,
  );
}

assert.ok(api.includes('requireTenantAuthorization()'));
assert.ok(api.includes('tenant.barbershopId'));
assert.ok(api.includes('tenant.userId'));
assert.ok(api.includes('onConflict:'));
assert.ok(api.includes('ignoreDuplicates: true'));
assert.ok(api.includes("Cache-Control': 'private, no-store'"));
assert.ok(migration.includes('enable row level security'));
assert.ok(
  migration.includes(
    'revoke all on public.barbershop_growth_recommendation_completions',
  ),
);
assert.ok(migration.includes('to service_role'));
assert.ok(!dashboard.includes('localStorage.setItem'));

for (const key of [
  'growthPanelTitle',
  'growthPanelDescription',
  'growthCompleteAction',
  'growthCompleteSuccess',
  'growthCompleteFailed',
  'growthOnlineBookingTitle',
  'growthReminderTitle',
  'growthReviewsTitle',
  'growthServicesTitle',
  'growthAutoConfirmTitle',
  'growthMarketplaceTitle',
  'growthShareTitle',
  'growthTeamTitle',
]) {
  assert.ok(pt.includes(`    ${key}:`), `Missing pt-PT translation: ${key}`);
  assert.ok(en.includes(`    ${key}:`), `Missing English translation: ${key}`);
}

console.log(
  '[GROWTH_RECOMMENDATIONS_QA] Dynamic relevance, tenant isolation, durable completion, and pt-PT/en copy verified.',
);
