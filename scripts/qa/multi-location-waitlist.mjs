import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const migration = read('supabase/migrations/20261213010000_multi_location_smart_waitlist.sql');
const publicApi = read('app/api/shops/[id]/waitlist/route.ts');
const worker = read('app/api/cron/booking-waitlist-offers/route.ts');
const dashboardApi = read('app/api/dashboard/waitlist/route.ts');
const drawer = read('app/barbershops/components/booking-drawer-canonical.tsx');

assert.match(migration, /waitlist_enabled boolean not null default false/i);
assert.match(migration, /for update skip locked/i);
assert.match(migration, /location_id is not distinct from v_vacancy\.location_id/i);
assert.match(migration, /other\.location_id is not distinct from v_vacancy\.location_id/i);
assert.match(migration, /a\.location_id is not distinct from v_vacancy\.location_id/i);
assert.match(migration, /b\.location_id is not distinct from v_vacancy\.location_id/i);
assert.match(migration, /slot_starts_at timestamptz/i);
assert.match(migration, /at time zone v_timezone/i);
assert.match(migration, /l\.waitlist_enabled = true/i);
assert.match(migration, /location_services/i);
assert.match(migration, /professional_locations/i);
assert.match(migration, /drop function if exists public\.claim_booking_waitlist_vacancies/i);
assert.match(publicApi, /locationId/);
assert.match(publicApi, /isMultiLocation/);
assert.match(publicApi, /item\.waitlist_enabled === true/);
assert.match(drawer, /locationId: selectedLocationId/);
assert.doesNotMatch(drawer, /Location-specific waitlists are not available yet/);
assert.match(worker, /location_timezone/);
assert.match(worker, /searchParams\.set\('location'/);
assert.match(worker, /locationTimeZone/);
assert.match(dashboardApi, /locationId/);
assert.match(dashboardApi, /conversionRate/);
assert.match(dashboardApi, /averageWaitMinutes/);

console.log('Multi-location waitlist static contracts passed.');
