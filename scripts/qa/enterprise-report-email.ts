import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const settingsApi = readFileSync('app/api/enterprise/report-delivery/route.ts', 'utf8');
const cron = readFileSync('app/api/cron/enterprise-periodic-reports/route.ts', 'utf8');
const migration = readFileSync('supabase/migrations/20261213211000_enterprise_periodic_report_email.sql', 'utf8');
const ui = readFileSync('components/dashboard/enterprise-report-delivery.tsx', 'utf8');
const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));

assert.match(settingsApi, /requireModuleContext\('enterprise_reports', 'analytics', request\)/);
assert.match(settingsApi, /canManage\(context\.role\)/);
assert.match(settingsApi, /resolveLocationAccessScope/);
assert.match(settingsApi, /EMAIL_PATTERN/);
assert.match(settingsApi, /requestedIds\.some\(\(id\) => !allowedIds\.has\(id\)\)/);
assert.match(cron, /ENTERPRISE_REPORTS_CRON_SECRET/);
assert.match(cron, /get_effective_billing_plan_for_barbershop/);
assert.match(cron, /resolveLocationAccessScope/);
assert.match(cron, /claim_enterprise_report_email_delivery/);
assert.match(cron, /idempotencyKey\(deliveryId, recipient\)/);
assert.match(cron, /sendBrevoEmail/);
assert.match(cron, /Observed or calculated metrics based on recorded data/);
assert.match(migration, /enable row level security/i);
assert.match(migration, /revoke all on public\.enterprise_report_email_settings from public, anon, authenticated/i);
assert.match(migration, /grant execute on function public\.claim_enterprise_report_email_delivery.*to service_role/is);
assert.match(migration, /unique \(barbershop_id, frequency, period_start\)/i);
assert.match(ui, /automatic delivery|envio automático/i);
assert.match(ui, /locationIds/);
assert.ok(vercel.crons.some((cron: { path: string }) => cron.path === '/api/cron/enterprise-periodic-reports'));
console.log('[ENTERPRISE_REPORT_EMAIL_QA] Subscription permissions, location scope, idempotent email worker and scheduled trigger passed.');
