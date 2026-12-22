import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const migration = read(
  'supabase/migrations/20261213010000_multi_location_smart_waitlist.sql',
);
const pushClaimTypeFix = read(
  'supabase/migrations/20261213180000_fix_waitlist_push_claim_text_return_types.sql',
);
const verifiedPurgeOptionalQueue = read(
  'supabase/migrations/20261213232000_guard_optional_notification_queue_in_verified_tenant_purge.sql',
);
const publicApi = read('app/api/shops/[id]/waitlist/route.ts');
const worker = read('app/api/cron/booking-waitlist-offers/route.ts');
const dashboardApi = read('app/api/dashboard/waitlist/route.ts');
const dashboardPage = read('app/dashboard/espera/page.tsx');
const drawer = read('app/barbershops/components/booking-drawer-canonical.tsx');
const e2e = read('scripts/e2e/booking-tenant-isolation.mjs');

assert.match(migration, /waitlist_enabled boolean not null default false/i);
assert.match(
  migration,
  /alter table public\.booking_waitlist[\s\S]*?add column if not exists location_id uuid/i,
);
assert.match(migration, /booking_waitlist_location_tenant_fkey/i);
assert.match(
  migration,
  /create table if not exists public\.booking_waitlist_push_deliveries/i,
);
assert.match(migration, /for update of d skip locked/i);
assert.match(migration, /fail_booking_waitlist_push_delivery/i);
assert.match(migration, /complete_booking_waitlist_push_delivery/i);
assert.match(worker, /claim_booking_waitlist_push_deliveries/);
assert.match(worker, /booking_waitlist_push_deliveries/);
assert.match(worker, /fail_booking_waitlist_push_delivery/);
assert.match(migration, /for update skip locked/i);
assert.match(migration, /attempts = vacancy\.attempts \+ 1/i);
assert.match(migration, /where delivery\.attempts >= 5/i);
assert.match(migration, /delivery\.attempts - 1/i);
assert.match(migration, /s\.name::text, p\.name::text, sh\.name::text/i);
assert.match(pushClaimTypeFix, /s\.name::text, p\.name::text, sh\.name::text/i);
assert.match(pushClaimTypeFix, /coalesce\(l\.name, ''\)::text/i);
assert.match(
  pushClaimTypeFix,
  /coalesce\(l\.timezone, 'Europe\/Lisbon'\)::text/i,
);
assert.match(e2e, /delete_barbershop_after_verification/);
assert.match(e2e, /createHmac\('sha256'/);
assert.match(
  verifiedPurgeOptionalQueue,
  /to_regclass\('public\.notification_queue'\) is not null/,
);
assert.match(
  verifiedPurgeOptionalQueue,
  /execute 'delete from public\.notification_queue where barbershop_id = \$1'/,
);
assert.doesNotMatch(e2e, /from\('barbershops'\)\.delete\(\)/);
assert.match(
  e2e,
  /from\('booking_waitlist_vacancies'\)[\s\S]*?from\('booking_waitlist'\)[\s\S]*?from\('locations'\)/,
);
assert.match(
  migration,
  /location_id is not distinct from v_vacancy\.location_id/i,
);
assert.match(
  migration,
  /other\.location_id is not distinct from v_vacancy\.location_id/i,
);
assert.match(
  migration,
  /a\.location_id is not distinct from v_vacancy\.location_id/i,
);
assert.match(
  migration,
  /b\.location_id is not distinct from v_vacancy\.location_id/i,
);
assert.match(migration, /slot_starts_at timestamptz/i);
assert.match(migration, /at time zone v_timezone/i);
assert.match(migration, /l\.waitlist_enabled = true/i);
assert.match(
  migration,
  /enabled_scope\.parent_barbershop_id = v\.barbershop_id/i,
);
assert.match(
  migration,
  /enabled_scope\.parent_barbershop_id = v_vacancy\.barbershop_id/i,
);
assert.match(migration, /count\(\*\)[\s\S]*?<= 1/i);
assert.match(migration, /location_services/i);
assert.match(migration, /professional_locations/i);
assert.match(
  migration,
  /drop function if exists public\.claim_booking_waitlist_vacancies/i,
);
assert.match(publicApi, /locationId/);
assert.match(publicApi, /isMultiLocation/);
assert.match(publicApi, /item\.waitlist_enabled === true/);
assert.match(drawer, /locationId: selectedLocationId/);
assert.doesNotMatch(
  drawer,
  /Location-specific waitlists are not available yet/,
);
assert.match(worker, /location_timezone/);
assert.match(worker, /searchParams\.set\('location'/);
assert.match(worker, /locationTimeZone/);
assert.match(worker, /sendWebPushToCustomerEmail/);
assert.match(worker, /BOOKING_WAITLIST_PUSH_DELIVERY/);
assert.match(dashboardApi, /locationId/);
assert.match(dashboardApi, /conversionRate/);
assert.match(dashboardApi, /averageWaitMinutes/);
assert.match(dashboardApi, /resolveLocationAccessScope/);
assert.match(dashboardApi, /canAccessLocation/);
assert.ok(dashboardPage.includes("fetch('/api/enterprise/locations'"));
assert.match(dashboardPage, /All locations|Todas as localizações/);
assert.match(dashboardPage, /averageWaitMinutes/);
assert.match(drawer, /waitlistAnyProfessional/);
assert.match(drawer, /waitlistTimeWindow/);

console.log('Multi-location waitlist static contracts passed.');
