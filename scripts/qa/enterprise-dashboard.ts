import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  addDateOnlyDays,
  getInclusiveDateRangeDays,
  getPreviousDateRange,
  isValidDateOnly,
} from '../../lib/enterprise/dashboard-date';

const currentRange = { from: '2026-10-01', to: '2026-10-31' };
assert.equal(getInclusiveDateRangeDays(currentRange), 31);
assert.deepEqual(getPreviousDateRange(currentRange), {
  from: '2026-08-31',
  to: '2026-09-30',
});
assert.equal(addDateOnlyDays('2024-02-28', 1), '2024-02-29');
assert.equal(addDateOnlyDays('2024-02-29', 1), '2024-03-01');
assert.equal(isValidDateOnly('2024-02-29'), true);
assert.equal(isValidDateOnly('2026-02-29'), false);
assert.equal(isValidDateOnly('2026-13-01'), false);
assert.equal(getInclusiveDateRangeDays({ from: '2026-10-02', to: '2026-10-01' }), 0);

const migration = readFileSync(
  'supabase/migrations/20261212194000_enterprise_dashboard_aggregates.sql',
  'utf8',
);
const api = readFileSync('app/api/enterprise/dashboard/route.ts', 'utf8');
const page = readFileSync('app/dashboard/enterprise/page.tsx', 'utf8');
const sidebar = readFileSync('app/dashboard/_components/DashboardSidebar.tsx', 'utf8');
const locationSettings = readFileSync(
  'app/dashboard/settings/locations/page.tsx',
  'utf8',
);

// Database aggregation must be the only source of appointment analytics data.
assert.match(migration, /create or replace function public\.get_enterprise_dashboard_aggregates/i);
assert.match(migration, /appointment\.barbershop_id = p_barbershop_id/i);
assert.match(migration, /location\.parent_barbershop_id = p_barbershop_id/i);
assert.match(migration, /location\.id = any\(coalesce\(p_location_ids/i);
assert.match(migration, /appointment\.location_id = location\.id/i);
assert.match(migration, /at time zone location\.timezone/i);
assert.match(migration, /p_to - p_from > 365/i);
assert.match(migration, /p_previous_to - p_previous_from <> p_to - p_from/i);
assert.match(migration, /appointment\.status = 'completed'/i);
assert.match(migration, /transaction\.appointment_id is null/i);
assert.match(migration, /transaction\.status = 'completed'/i);
assert.match(migration, /coalesce\(pos\.transaction_count, 0\) > 0/i);
assert.match(migration, /appointment_attendance_records/i);
assert.match(migration, /revoke all on function public\.get_enterprise_dashboard_aggregates/i);
assert.match(migration, /to service_role/i);

// Session-derived tenant and location membership must gate every aggregate call.
assert.match(api, /requireModuleContext\(\s*'enterprise_reports',\s*'analytics'/);
assert.match(api, /resolveLocationAccessScope/);
assert.match(api, /permittedLocationIds\.includes/);
assert.match(api, /get_enterprise_dashboard_aggregates/);
assert.match(api, /p_barbershop_id:\s*context\.barbershopId/);
assert.match(api, /Cache-Control':\s*'private, no-store'/);
assert.doesNotMatch(api, /\.from\(['"]appointments['"]\)/);
assert.match(api, /\.eq\('barbershop_id', context\.barbershopId\)/);

// The global dashboard uses real API data, filterable date/location/team/service scopes,
// and preserves those filters when navigating to a single location.
assert.match(page, /fetch\('\/api\/enterprise\/dashboard\?/);
assert.match(page, /type="date"/);
assert.match(page, /locationIds/);
assert.match(page, /professionalId/);
assert.match(page, /serviceId/);
assert.match(page, /router\.replace/);
assert.match(page, /Ver apenas esta localização|View this location only/);
assert.match(page, /openLocationSettings/);
assert.match(page, /data\.overview\.revenue/);
assert.match(page, /data\.overview\.occupancyRate/);
assert.match(sidebar, /href: '\/dashboard\/enterprise'/);
assert.match(sidebar, /feature: 'enterprise_reports'/);
assert.match(locationSettings, /searchParams\.get\('locationId'\)/);
assert.match(locationSettings, /returnTo\?\.startsWith\('\/dashboard\/enterprise'\)/);

console.log('[ENTERPRISE_DASHBOARD_QA] Date ranges, comparison boundaries, tenant/location scoping, aggregation, filters and navigation contracts passed.');
