import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const route = readFileSync(
  'app/api/enterprise/dashboard/export/route.ts',
  'utf8',
);
const page = readFileSync('app/dashboard/enterprise/page.tsx', 'utf8');
const migration = readFileSync(
  'supabase/migrations/20261213210000_enterprise_dashboard_exports.sql',
  'utf8',
);
const auditScopeMigration = readFileSync(
  'supabase/migrations/20261213215000_enterprise_export_scope_audit.sql',
  'utf8',
);
const inventoryApi = readFileSync(
  'app/api/enterprise/inventory/reports/route.ts',
  'utf8',
);
const productMigration = readFileSync(
  'supabase/migrations/20261213212000_enterprise_product_sales_aggregates.sql',
  'utf8',
);
const professionalProductMigration = readFileSync(
  'supabase/migrations/20261213214000_enterprise_product_sales_professional_scope.sql',
  'utf8',
);
const professionalDiscountMigration = readFileSync(
  'supabase/migrations/20261213221000_enterprise_product_sales_professional_discount_scope.sql',
  'utf8',
);
const dashboardApi = readFileSync(
  'app/api/enterprise/dashboard/route.ts',
  'utf8',
);
const occupancyMigration = readFileSync(
  'supabase/migrations/20261213213000_enterprise_dashboard_occupancy_trends.sql',
  'utf8',
);

assert.match(
  route,
  /requireModuleContext\('enterprise_reports', 'analytics', request\)/,
);
assert.ok(route.includes('api/enterprise/dashboard'));
assert.ok(route.includes('api/enterprise/inventory/reports'));
assert.ok(route.includes('api/enterprise/commissions'));
assert.ok(route.includes('barbershop_data_exports'));
assert.ok(route.includes('scope: {'));
assert.ok(route.includes('locationIds: data.filters.locationIds'));
assert.ok(auditScopeMigration.includes('scope jsonb not null'));
assert.ok(auditScopeMigration.includes("jsonb_typeof(scope) = 'object'"));
assert.ok(route.includes('actor_user_id: context.userId'));
assert.ok(route.includes('export_format: auditFormat'));
assert.ok(
  route.includes('makeCsv') &&
    route.includes('makeExcel') &&
    route.includes('makePdf'),
);
assert.ok(route.includes('Produtos mais vendidos'));
assert.ok(route.includes('Vendas POS de produtos'));
assert.ok(route.includes('Produto POS por localização'));
assert.ok(route.includes('Comissões calculadas'));
assert.ok(route.includes('data.productSales?.available'));
assert.ok(route.includes('data.filters.professionalId'));
assert.ok(
  route.includes(
    "scopeQuery.set('professionalId', data.filters.professionalId)",
  ),
);
assert.ok(
  route.includes('Vendas líquidas de produtos') ||
    route.includes('Receita líquida de produtos'),
);
assert.ok(route.includes('Comissões por localização'));
assert.ok(route.includes('Comissões por profissional'));
assert.ok(productMigration.includes('pos_transaction_refund_items'));
assert.ok(productMigration.includes('discount_before_cents'));
assert.ok(productMigration.includes('net_revenue_cents'));
assert.ok(productMigration.includes('p_location_ids'));
assert.ok(professionalProductMigration.includes('p_professional_id uuid'));
assert.ok(
  professionalProductMigration.includes(
    'item.professional_id = p_professional_id',
  ),
);
assert.ok(
  professionalProductMigration.includes(
    'ENTERPRISE_PRODUCT_REPORT_INVALID_PROFESSIONAL_SCOPE',
  ),
);
assert.ok(professionalDiscountMigration.includes('item.professional_id,'));
assert.ok(
  professionalDiscountMigration.includes(
    'and (p_professional_id is null or line.professional_id = p_professional_id)',
  ),
);
const professionalSaleLinesStart =
  professionalDiscountMigration.indexOf('sale_lines as (');
const professionalDiscountLinesStart = professionalDiscountMigration.indexOf(
  'discounted_lines as (',
  professionalSaleLinesStart,
);
const professionalProductLinesStart = professionalDiscountMigration.indexOf(
  'product_lines as (',
  professionalDiscountLinesStart,
);
assert.ok(
  professionalSaleLinesStart >= 0 &&
    professionalDiscountLinesStart > professionalSaleLinesStart,
);
assert.ok(
  !professionalDiscountMigration
    .slice(professionalSaleLinesStart, professionalDiscountLinesStart)
    .includes('p_professional_id = item.professional_id'),
);
assert.ok(professionalProductLinesStart > professionalDiscountLinesStart);
assert.ok(professionalDiscountMigration.includes('join sale_lines line'));
assert.ok(dashboardApi.includes('p_professional_id: professionalId || null'));
assert.ok(page.includes('Produtos mais vendidos'));
assert.ok(page.includes('data.productSales.available'));
assert.ok(
  productMigration.includes("transaction.status in ('completed', 'refunded')"),
);
const saleLinesStart = productMigration.indexOf('sale_lines as (');
const saleLinesEnd = productMigration.indexOf(
  'discounted_lines as (',
  saleLinesStart,
);
assert.ok(saleLinesStart >= 0 && saleLinesEnd > saleLinesStart);
assert.ok(
  !productMigration
    .slice(saleLinesStart, saleLinesEnd)
    .includes('item.product_id is not null'),
);
assert.ok(productMigration.includes('where line.product_id is not null'));
assert.ok(productMigration.includes('item.transaction_id = transaction.id'));
assert.ok(productMigration.includes('where line.product_id is not null'));
assert.ok(productMigration.includes('gross_before_cents'));
assert.ok(productMigration.includes('discount_after_cents'));
assert.ok(
  productMigration.includes('pos_transactions_enterprise_product_sales_idx'),
);
assert.ok(
  productMigration.includes('pos_transaction_items_transaction_product_idx'),
);
assert.ok(
  productMigration.includes('pos_transaction_refund_items_tenant_item_idx'),
);
assert.ok(productMigration.includes('join sale_lines line'));
assert.ok(productMigration.includes('transaction.location_id is null'));
assert.ok(route.includes("typeof value === 'string'"));
assert.ok(route.includes("if (typeof value === 'string'"));
assert.ok(inventoryApi.includes('rawLocationIds'));
assert.ok(inventoryApi.includes('canAccessLocation(scope, id)'));
assert.ok(route.includes('private, no-store'));
assert.ok(route.includes('Sem previsoes'));
assert.ok(route.includes('Evolução mensal'));
assert.ok(route.includes('Evolução anual'));
assert.ok(route.includes('Ocupação diária'));
assert.ok(route.includes('Ocupação mensal ponderada'));
assert.ok(route.includes('Ocupação anual ponderada'));
assert.ok(occupancyMigration.includes("'occupancyTrend'"));
assert.ok(dashboardApi.includes('groupTrend(aggregate.trend, 7)'));
assert.ok(dashboardApi.includes('groupTrend(aggregate.trend, 4)'));
assert.ok(page.includes("trendGrouping === 'month'"));
assert.ok(page.includes("trendGrouping === 'year'"));
assert.ok(page.includes('/api/enterprise/dashboard/export'));
assert.ok(page.includes("'csv', 'xls', 'pdf'"));
assert.ok(migration.includes("'json', 'csv', 'xls', 'pdf'"));
console.log(
  '[ENTERPRISE_BI_EXPORTS_QA] Scoped exports, audit trail, CSV, Excel and PDF contracts passed.',
);
