import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const settingsApi = readFileSync(
  'app/api/enterprise/report-delivery/route.ts',
  'utf8',
);
const cron = readFileSync(
  'app/api/cron/enterprise-periodic-reports/route.ts',
  'utf8',
);
const migration = readFileSync(
  'supabase/migrations/20261213211000_enterprise_periodic_report_email.sql',
  'utf8',
);
const ui = readFileSync(
  'components/dashboard/enterprise-report-delivery.tsx',
  'utf8',
);
const productMigration = readFileSync(
  'supabase/migrations/20261213212000_enterprise_product_sales_aggregates.sql',
  'utf8',
);
const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));

assert.match(
  settingsApi,
  /requireModuleContext\('enterprise_reports', 'analytics', request\)/,
);
assert.match(settingsApi, /canManage\(context\.role\)/);
assert.match(settingsApi, /resolveLocationAccessScope/);
assert.match(settingsApi, /settings\?\.location_ids \?\? accessibleIds/);
assert.match(
  settingsApi,
  /filter\(\(id: string\) => accessibleIds\.includes\(id\)\)/,
);
assert.match(settingsApi, /EMAIL_PATTERN/);
assert.match(
  settingsApi,
  /requestedIds\.some\(\(id\) => !allowedIds\.has\(id\)\)/,
);
assert.match(cron, /ENTERPRISE_REPORTS_CRON_SECRET/);
assert.match(cron, /get_effective_billing_plan_for_barbershop/);
assert.match(cron, /get_module_access_context/);
assert.match(cron, /p_permission_keys: \['analytics'\]/);
assert.match(cron, /actorAccess\.permission_granted !== true/);
assert.match(cron, /resolveLocationAccessScope/);
assert.match(cron, /claim_enterprise_report_email_delivery/);
assert.match(cron, /idempotencyKey\(recipientDeliveryId, recipient\)/);
assert.match(cron, /claim_enterprise_report_email_recipient/);
assert.match(cron, /enterprise_report_email_recipient_deliveries/);
assert.match(cron, /sendBrevoEmail/);
assert.match(cron, /claim_enterprise_report_email_recipient/);
assert.match(cron, /get_enterprise_product_sales_metrics/);
assert.match(cron, /commissionLocations/);
assert.match(cron, /occupancySection/);
assert.match(cron, /Daily occupancy trend|Evolução diária da ocupação/);
assert.match(
  cron,
  /previous comparable-period revenue|Receita do período comparável anterior/,
);
assert.match(cron, /unavailableSections/);
assert.match(cron, /POS product sales|Vendas POS de produtos/);
assert.match(cron, /Observed or calculated metrics based on recorded data/);
assert.match(migration, /enable row level security/i);
assert.match(
  migration,
  /revoke all on public\.enterprise_report_email_settings from public, anon, authenticated/i,
);
assert.ok(
  migration.includes(
    'grant execute on function public.claim_enterprise_report_email_delivery(uuid, text, date, date)',
  ),
);
assert.ok(migration.includes('to service_role;'));
assert.match(migration, /unique \(barbershop_id, frequency, period_start\)/i);
assert.match(ui, /automatic delivery|envio automático/i);
assert.match(ui, /locationIds/);
assert.ok(
  vercel.crons.some(
    (cron: { path: string }) =>
      cron.path === '/api/cron/enterprise-periodic-reports',
  ),
);
console.log(
  '[ENTERPRISE_REPORT_EMAIL_QA] Subscription permissions, location scope, idempotent email worker and scheduled trigger passed.',
);
