import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const route = readFileSync('app/api/enterprise/dashboard/export/route.ts', 'utf8');
const page = readFileSync('app/dashboard/enterprise/page.tsx', 'utf8');
const migration = readFileSync('supabase/migrations/20261213210000_enterprise_dashboard_exports.sql', 'utf8');
const inventoryApi = readFileSync('app/api/enterprise/inventory/reports/route.ts', 'utf8');

assert.match(route, /requireModuleContext\('enterprise_reports', 'analytics', request\)/);
assert.ok(route.includes('api/enterprise/dashboard'));
assert.ok(route.includes('api/enterprise/inventory/reports'));
assert.ok(route.includes('api/enterprise/commissions'));
assert.ok(route.includes('barbershop_data_exports'));
assert.ok(route.includes('actor_user_id: context.userId'));
assert.ok(route.includes('export_format: auditFormat'));
assert.ok(route.includes('makeCsv') && route.includes('makeExcel') && route.includes('makePdf'));
assert.ok(route.includes('Produtos mais vendidos'));
assert.ok(route.includes('Comissões calculadas'));
assert.ok(route.includes("typeof value === 'string'"));
assert.ok(route.includes("if (typeof value === 'string'"));
assert.ok(inventoryApi.includes('rawLocationIds'));
assert.ok(inventoryApi.includes('canAccessLocation(scope, id)'));
assert.ok(route.includes('private, no-store'));
assert.ok(route.includes('Sem previsoes'));
assert.ok(page.includes('/api/enterprise/dashboard/export'));
assert.ok(page.includes("'csv', 'xls', 'pdf'"));
assert.ok(migration.includes("'json', 'csv', 'xls', 'pdf'"));
console.log('[ENTERPRISE_BI_EXPORTS_QA] Scoped exports, audit trail, CSV, Excel and PDF contracts passed.');
