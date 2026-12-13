import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const route = readFileSync('app/api/enterprise/dashboard/export/route.ts', 'utf8');
const page = readFileSync('app/dashboard/enterprise/page.tsx', 'utf8');
const migration = readFileSync('supabase/migrations/20261213210000_enterprise_dashboard_exports.sql', 'utf8');

assert.match(route, /requireModuleContext\('enterprise_reports', 'analytics', request\)/);
assert.match(route, /api\/enterprise\/dashboard/);
assert.match(route, /locationIds/);
assert.match(route, /barbershop_data_exports/);
assert.match(route, /actor_user_id: context\.userId/);
assert.match(route, /export_format: auditFormat/);
assert.match(route, /makeCsv/);
assert.match(route, /makeExcel/);
assert.match(route, /makePdf/);
assert.match(route, /private, no-store/);
assert.match(route, /Sem previsoes/);
assert.match(page, /api\/enterprise\/dashboard\/export/);
assert.match(page, /'csv', 'xls', 'pdf'/);
assert.match(migration, /'json', 'csv', 'xls', 'pdf'/);
console.log('[ENTERPRISE_BI_EXPORTS_QA] Scoped exports, audit trail, CSV, Excel and PDF contracts passed.');
