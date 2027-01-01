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
assert.equal(
  getInclusiveDateRangeDays({ from: '2026-10-02', to: '2026-10-01' }),
  0,
);

const indexes = readFileSync(
  'supabase/migrations/20261212194000_enterprise_dashboard_indexes.sql',
  'utf8',
);
const occupancyHelper = readFileSync(
  'supabase/migrations/20261212194001_enterprise_dashboard_occupancy_helpers.sql',
  'utf8',
);
const aggregates = readFileSync(
  'supabase/migrations/20261212194002_enterprise_dashboard_aggregates.sql',
  'utf8',
);
const locationBreakdownsMigration = readFileSync(
  'supabase/migrations/20261212194003_enterprise_dashboard_location_breakdowns.sql',
  'utf8',
);
const occupancyTrendMigration = readFileSync(
  'supabase/migrations/20261213213000_enterprise_dashboard_occupancy_trends.sql',
  'utf8',
);

const api = readFileSync('app/api/enterprise/dashboard/route.ts', 'utf8');
const page = readFileSync('app/dashboard/enterprise/page.tsx', 'utf8');
const sidebar = readFileSync(
  'app/dashboard/_components/dashboard-plan-navigation.ts',
  'utf8',
);
const locationSettings = readFileSync(
  'app/dashboard/settings/locations/page.tsx',
  'utf8',
);

// Database aggregation must be the only source of appointment analytics data.
assert.match(
  aggregates,
  /create or replace function public\.get_enterprise_dashboard_aggregates/i,
);
assert.match(aggregates, /appointment\.barbershop_id = p_barbershop_id/i);
assert.match(aggregates, /location\.parent_barbershop_id = p_barbershop_id/i);
assert.match(aggregates, /location\.id = any\(coalesce\(p_location_ids/i);
assert.match(aggregates, /appointment\.location_id = location\.id/i);
assert.match(aggregates, /at time zone location\.timezone/i);
assert.match(aggregates, /p_to - p_from > 365/i);
assert.match(aggregates, /p_previous_to - p_previous_from <> p_to - p_from/i);
assert.match(aggregates, /appointment\.status = 'completed'/i);
assert.match(aggregates, /transaction\.appointment_id is null/i);
assert.match(aggregates, /transaction\.status = 'completed'/i);
assert.match(aggregates, /coalesce\(pos\.transaction_count, 0\) > 0/i);
assert.match(aggregates, /appointment_attendance_records/i);
assert.match(
  aggregates,
  /revoke all on function public\.get_enterprise_dashboard_aggregates/i,
);
assert.match(aggregates, /to service_role/i);
assert.match(aggregates, /appointment\.status = 'completed'/i);
assert.match(aggregates, /count\(distinct appointment\.client_id\) filter/i);
assert.equal(
  (aggregates.match(/from location_windows as prior_location/g) ?? []).length,
  2,
);
assert.match(aggregates, /prior_visit\.location_id = prior_location\.id/i);
assert.match(aggregates, /previous_visit\.location_id = prior_location\.id/i);
assert.match(aggregates, /limit 20/i);
assert.match(indexes, /appointments_enterprise_dashboard_service_idx/i);
assert.match(indexes, /pos_transactions_enterprise_dashboard_appointment_idx/i);
assert.match(occupancyHelper, /range_agg/i);
assert.match(occupancyHelper, /int4multirange/i);
assert.match(
  occupancyHelper,
  /block\.location_id is null or block\.location_id = p_location_id/i,
);
assert.match(aggregates, /private\.enterprise_dashboard_unavailable_ranges/);
assert.match(
  aggregates,
  /work\.work_end - work\.work_start - unavailable\.minutes/i,
);
assert.match(
  aggregates,
  /clipped\.end_minute - clipped\.start_minute - unavailable\.minutes/i,
);
assert.match(aggregates, /transaction\.appointment_id in/i);
assert.match(
  locationBreakdownsMigration,
  /create or replace function public\.get_enterprise_dashboard_location_breakdowns/i,
);
assert.match(
  locationBreakdownsMigration,
  /location\.parent_barbershop_id = p_barbershop_id/i,
);
assert.match(
  locationBreakdownsMigration,
  /appointment\.barbershop_id = p_barbershop_id/i,
);
assert.match(locationBreakdownsMigration, /at time zone location\.timezone/i);
assert.match(locationBreakdownsMigration, /rank <= 5/i);
assert.match(locationBreakdownsMigration, /date_trunc\('week'/i);
assert.match(locationBreakdownsMigration, /transaction\.appointment_id in/i);
assert.match(
  locationBreakdownsMigration,
  /revoke all on function public\.get_enterprise_dashboard_location_breakdowns/i,
);
assert.match(locationBreakdownsMigration, /to service_role/i);
assert.match(occupancyTrendMigration, /capacity_by_professional_daily as/i);
assert.match(occupancyTrendMigration, /booked_by_professional_daily as/i);
assert.match(
  occupancyTrendMigration,
  /enterprise_dashboard_unavailable_ranges/i,
);
assert.match(occupancyTrendMigration, /appointment\.status <> 'cancelled'/i);
assert.match(occupancyTrendMigration, /'occupancyTrend'/i);
assert.match(occupancyTrendMigration, /occupancy_rate/i);
assert.match(occupancyTrendMigration, /from capacity_by_professional_daily/i);
assert.match(occupancyTrendMigration, /from booked_by_professional_daily/i);

// Session-derived tenant and location membership must gate every aggregate call.
assert.match(
  api,
  /requireModuleContext\(\s*'enterprise_reports',\s*'analytics'/,
);
assert.match(api, /resolveLocationAccessScope/);
assert.match(api, /permittedLocationIds\.includes/);
assert.match(api, /from\('professional_locations'\)/);
assert.match(api, /from\('location_services'\)/);
assert.match(api, /in\('location_id', selectedLocationIds\)/);
assert.match(api, /assignedProfessionalIds/);
assert.match(api, /assignedServiceIds/);
assert.match(api, /get_enterprise_dashboard_aggregates/);
assert.match(api, /get_enterprise_product_sales_metrics/);
assert.match(api, /p_professional_id: professionalId/);
assert.match(page, /Produtos mais vendidos|Top-selling products/);
assert.match(page, /productSales\.available/);
assert.match(page, /occupancyTrend/);
assert.match(page, /Ocupação mensal ponderada|Occupancy trend/);
assert.match(api, /get_enterprise_dashboard_location_breakdowns/);
assert.match(api, /locationBreakdowns,/);
assert.match(api, /requested\.length > 200/);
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
assert.match(page, /data\.locationBreakdowns\.services/);
assert.match(page, /data\.locationBreakdowns\.professionals/);
assert.match(page, /data\.locationBreakdowns\.trend/);
assert.match(page, /locationPage/);
assert.match(
  page,
  /data\.locations\.slice\(locationPage \* 12, \(locationPage \+ 1\) \* 12\)/,
);
assert.match(page, /Anterior|Previous/);
assert.match(page, /Seguinte|Next/);
assert.match(sidebar, /href: '\/dashboard\/enterprise'/);
assert.match(sidebar, /feature: 'enterprise_reports'/);
assert.match(locationSettings, /params\.get\('locationId'\)/);
assert.match(
  locationSettings,
  /returnTo\?\.startsWith\('\/dashboard\/enterprise'\)/,
);

console.log(
  '[ENTERPRISE_DASHBOARD_QA] Date ranges, comparison boundaries, tenant/location scoping, aggregation, filters and navigation contracts passed.',
);
