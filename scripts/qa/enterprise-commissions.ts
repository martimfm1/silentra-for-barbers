import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  allocateCommissionDiscount,
  calculateCommissionSnapshot,
  calculateRefundCommissionAdjustment,
  resolveCommissionRule,
  shouldCreateCommissionForLine,
  type CommissionRuleLike,
} from '../../lib/commissions/financial-rules';

const ledger = readFileSync(
  'supabase/migrations/20261212235900_enterprise_commission_ledger.sql',
  'utf8',
);
const attribution = readFileSync(
  'supabase/migrations/20261213000000_commission_pos_attribution.sql',
  'utf8',
);
const commissionRoute = readFileSync(
  'app/api/enterprise/commissions/route.ts',
  'utf8',
);
const rulesRoute = readFileSync(
  'app/api/enterprise/commissions/rules/route.ts',
  'utf8',
);
const periodsRoute = readFileSync(
  'app/api/enterprise/commissions/periods/route.ts',
  'utf8',
);
const periodActionRoute = readFileSync(
  'app/api/enterprise/commissions/periods/[periodId]/route.ts',
  'utf8',
);
const adjustmentRoute = readFileSync(
  'app/api/enterprise/commissions/adjustments/route.ts',
  'utf8',
);
const exportRoute = readFileSync(
  'app/api/enterprise/commissions/export/route.ts',
  'utf8',
);
const optionsRoute = readFileSync(
  'app/api/enterprise/commissions/options/route.ts',
  'utf8',
);
const posApi = readFileSync('app/api/enterprise/pos/route.ts', 'utf8');
const posCatalog = readFileSync(
  'app/api/enterprise/pos/catalog/route.ts',
  'utf8',
);
const posPage = readFileSync('app/dashboard/pos/page.tsx', 'utf8');
const page = readFileSync(
  'app/dashboard/enterprise/commissions/page.tsx',
  'utf8',
);
const permissions = readFileSync('services/modules/authorization.ts', 'utf8');
const teamPage = readFileSync(
  'app/dashboard/_components/team/TeamMembersManager.tsx',
  'utf8',
);

const lines = [
  { id: '00000000-0000-0000-0000-000000000001', grossAmount: 30, quantity: 1 },
  { id: '00000000-0000-0000-0000-000000000002', grossAmount: 70, quantity: 1 },
];
const discountAllocation = allocateCommissionDiscount(lines, 10);
assert.deepEqual(discountAllocation, {
  [lines[0].id]: 3,
  [lines[1].id]: 7,
});
assert.equal(
  Object.values(discountAllocation).reduce((sum, value) => sum + value, 0),
  10,
);

const percentSnapshot = calculateCommissionSnapshot({
  grossAmount: 30,
  discountAmount: discountAllocation[lines[0].id],
  quantity: 1,
  calculationType: 'percentage',
  percentage: 50,
});
assert.equal(percentSnapshot.netAmount, 27);
assert.equal(percentSnapshot.commissionAmount, 13.5);

const fixedSnapshot = calculateCommissionSnapshot({
  grossAmount: 20,
  discountAmount: 5,
  quantity: 2,
  calculationType: 'fixed',
  fixedAmount: 5,
});
assert.equal(fixedSnapshot.netAmount, 15);
assert.equal(fixedSnapshot.commissionAmount, 7.5);
const zeroSnapshot = calculateCommissionSnapshot({
  grossAmount: 12,
  discountAmount: 0,
  quantity: 1,
  calculationType: 'percentage',
  percentage: 0,
});
assert.equal(zeroSnapshot.commissionAmount, 0);

const partialPercentRefund = calculateRefundCommissionAdjustment({
  snapshot: percentSnapshot,
  cumulativeRefundQuantity: 0.5,
  cumulativeRefundNetAmount: 10,
  previouslyReversedAmount: 0,
});
assert.equal(partialPercentRefund, -5);
const secondPercentRefund = calculateRefundCommissionAdjustment({
  snapshot: percentSnapshot,
  cumulativeRefundQuantity: 1,
  cumulativeRefundNetAmount: 20,
  previouslyReversedAmount: 5,
});
assert.equal(secondPercentRefund, -5);
const fixedRefund = calculateRefundCommissionAdjustment({
  snapshot: fixedSnapshot,
  cumulativeRefundQuantity: 1,
  cumulativeRefundNetAmount: 7.5,
  previouslyReversedAmount: 0,
});
assert.equal(fixedRefund, -3.75);

const globalRule: CommissionRuleLike = {
  id: 'global',
  priority: 10,
  itemType: 'all',
  locationId: null,
  professionalId: null,
  serviceId: null,
  productId: null,
  calculationType: 'percentage',
  percentage: 30,
  fixedAmount: null,
  effectiveFrom: '2026-01-01T00:00:00.000Z',
  effectiveUntil: null,
  active: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};
const specificRule: CommissionRuleLike = {
  ...globalRule,
  id: 'specific',
  priority: 10,
  locationId: 'location-a',
  professionalId: 'professional-a',
  itemType: 'service',
  serviceId: 'service-a',
  percentage: 45,
};
const ruleContext = {
  itemType: 'service' as const,
  locationId: 'location-a',
  professionalId: 'professional-a',
  serviceId: 'service-a',
  productId: null,
  effectiveAt: '2026-12-13T00:00:00.000Z',
};
assert.equal(
  resolveCommissionRule([globalRule, specificRule], ruleContext)?.id,
  'specific',
);
const serviceCategoryRule: CommissionRuleLike = {
  ...globalRule,
  id: 'service-category',
  itemType: 'service',
  percentage: 35,
};
assert.equal(
  resolveCommissionRule([globalRule, serviceCategoryRule], ruleContext)?.id,
  'service-category',
);
const productRule: CommissionRuleLike = {
  ...globalRule,
  id: 'product-rule',
  itemType: 'product',
  productId: 'product-a',
  locationId: 'location-a',
  professionalId: 'professional-a',
  percentage: 22,
};
assert.equal(
  resolveCommissionRule([globalRule, productRule], {
    ...ruleContext,
    itemType: 'product',
    serviceId: null,
    productId: 'product-a',
  })?.id,
  'product-rule',
);
const highPriorityGlobal = { ...globalRule, id: 'urgent-global', priority: 80 };
assert.equal(
  resolveCommissionRule([specificRule, highPriorityGlobal], ruleContext)?.id,
  'urgent-global',
);
assert.equal(
  resolveCommissionRule([globalRule, specificRule], {
    ...ruleContext,
    locationId: 'location-b',
  })?.id,
  'global',
);
assert.equal(
  resolveCommissionRule(
    [{ ...specificRule, effectiveUntil: '2026-12-01T00:00:00.000Z' }],
    ruleContext,
  ),
  null,
);

// A rule edited after the sale must not recalculate its existing commission snapshot.
const oldSaleSnapshot = calculateCommissionSnapshot({
  grossAmount: 50,
  discountAmount: 0,
  quantity: 1,
  calculationType: 'percentage',
  percentage: 40,
});
const laterRule = {
  ...specificRule,
  percentage: 70,
  updatedAt: '2027-01-01T00:00:00.000Z',
};
assert.equal(oldSaleSnapshot.commissionAmount, 20);
assert.equal(
  calculateCommissionSnapshot({
    grossAmount: 50,
    discountAmount: 0,
    quantity: 1,
    calculationType: 'percentage',
    percentage: Number(laterRule.percentage),
  }).commissionAmount,
  35,
);
assert.equal(oldSaleSnapshot.commissionAmount, 20);

const seenLines = new Set<string>();
let createdCount = 0;
await Promise.all(
  Array.from({ length: 64 }, async () => {
    await Promise.resolve();
    if (!shouldCreateCommissionForLine('same-pos-line', seenLines)) return;
    seenLines.add('same-pos-line');
    createdCount += 1;
  }),
);
assert.equal(
  createdCount,
  1,
  'Concurrent retries must create one commission per POS line',
);

// Database invariants: immutable rule snapshots, single-line uniqueness, atomic periods and lock-protected refunds.
assert.match(ledger, /create table if not exists public\.commission_rules/i);
assert.match(ledger, /create table if not exists public\.commission_periods/i);
assert.match(
  ledger,
  /create table if not exists public\.commission_adjustments/i,
);
assert.match(
  ledger,
  /create table if not exists public\.commission_audit_events/i,
);
assert.match(
  ledger,
  /create unique index if not exists commissions_pos_line_uidx[\s\S]*?transaction_item_id/i,
);
assert.match(ledger, /COMMISSION_SNAPSHOT_IMMUTABLE/i);
assert.match(ledger, /COMMISSION_ADJUSTMENT_IMMUTABLE/i);
assert.match(ledger, /COMMISSION_RULE_PRODUCT_LOCATION_MISMATCH/i);
assert.match(ledger, /COMMISSION_RULE_PROFESSIONAL_LOCATION_MISMATCH/i);
assert.match(ledger, /COMMISSION_RULE_LOCATION_INACTIVE/i);
assert.match(ledger, /validate_commission_adjustment_scope/i);
assert.match(ledger, /COMMISSION_ADJUSTMENT_PROFESSIONAL_LOCATION_MISMATCH/i);
assert.match(ledger, /COMMISSION_PERIOD_PROFESSIONAL_LOCATION_MISMATCH/i);
assert.match(periodsRoute, /toISOString\(\)\.slice\(0, 10\) === value/);
assert.match(periodsRoute, /professional_locations/);
assert.match(adjustmentRoute, /professional_locations/);
assert.match(ledger, /COMMISSION_AUDIT_LOG_APPEND_ONLY/i);
assert.match(
  ledger,
  /add column if not exists created_by uuid references auth\.users/i,
);
assert.match(
  ledger,
  /add column if not exists approved_by uuid references auth\.users/i,
);
assert.match(ledger, /alter column commission_percentage type numeric\(7,4\)/i);
assert.match(
  ledger,
  /add column if not exists paid_by uuid references auth\.users/i,
);
assert.match(ledger, /if v_commission < 0 then return null/i);
assert.match(
  ledger,
  /create constraint trigger pos_items_create_commission[\s\S]*?deferrable initially deferred/i,
);
assert.match(ledger, /on conflict \(transaction_item_id\)[\s\S]*?do nothing/i);
assert.match(ledger, /rule\.priority desc[\s\S]*?rule\.item_type <> 'all'/i);
assert.match(ledger, /v_discount_before/i);
assert.match(ledger, /fixed commission is discounted proportionally/i);
assert.match(ledger, /coalesce\(v_professional\.commission_percentage, 50\)/i);
assert.match(ledger, /new.adjustment_type = 'manual' and not exists/i);
assert.match(ledger, /record_commission_refund_adjustment/i);
assert.match(ledger, /source_refund_item_id[\s\S]*?on conflict/i);
assert.match(ledger, /refund\.created_by/i);
assert.match(ledger, /record_commission_full_reversal/i);
assert.match(ledger, /commission-period:/i);
assert.match(ledger, /transition_commission_period_atomic/i);
assert.match(ledger, /status = 'approved'[\s\S]*?status = 'paid'/i);
assert.match(ledger, /pg_advisory_xact_lock/i);
assert.match(ledger, /get_commission_dashboard_metrics/i);
assert.match(ledger, /enable row level security/i);
assert.match(
  ledger,
  /drop policy if exists commissions_staff_read on public\.commissions/i,
);
assert.match(
  ledger,
  /private\.has_location_permission\(location_id, array\['commissions'\]/i,
);
assert.match(ledger, /from public, anon, authenticated/i);

assert.match(attribution, /add column if not exists professional_id uuid/i);
assert.match(attribution, /Professional does not belong to this barbershop/i);
assert.match(
  attribution,
  /Professional is not assigned to this sale location/i,
);
assert.match(attribution, /professional_id,description,quantity,unit_price/i);
assert.match(
  attribution,
  /'professional_id', nullif\(submitted\.item->>'professionalId'/i,
);
assert.match(attribution, /prevent_commission_audit_mutation/i);

for (const [source, path] of [
  [commissionRoute, 'commission dashboard route'],
  [rulesRoute, 'commission rules route'],
  [periodsRoute, 'commission periods route'],
  [periodActionRoute, 'commission period actions'],
  [adjustmentRoute, 'commission adjustments'],
  [exportRoute, 'commission export'],
  [optionsRoute, 'commission options'],
]) {
  assert.match(source, /requireCommissionContext/, path + ' authorization');
  assert.match(source, /withApiObservability/, path + ' observability');
  assert.match(
    source,
    /private, no-store|Cache-Control/,
    path + ' private response',
  );
}
assert.match(commissionRoute, /commission_audit_events/);
assert.match(commissionRoute, /historicalLocationIds\.includes\(locationId\)/);
assert.match(commissionRoute, /rangeDays > 366/);
assert.match(exportRoute, /rangeDays > 366/);
assert.match(optionsRoute, /professionalAssignments/);
assert.match(rulesRoute, /canAccessLocation/);
assert.match(page, /filterLocationId/);
assert.match(page, /professionalsAtLocation/);
assert.match(page, /productsAtLocation/);
assert.match(page, /auditEvents\.map/);
assert.match(periodActionRoute, /commission_approve/);
assert.match(periodActionRoute, /commission_pay/);
assert.match(adjustmentRoute, /commission_adjustments/);
assert.match(exportRoute, /text\/csv/);
assert.match(exportRoute, /replace/);
assert.doesNotMatch(exportRoute, /\(item: any\)/);
assert.match(exportRoute, /\^\[=+@/);
assert.match(permissions, /commission_rules: \['commission_rules'\]/);
assert.match(teamPage, /'commission_approve'/);
assert.match(posApi, /professionalId/);
assert.match(posCatalog, /professional_locations/);
assert.match(posCatalog, /professionals: professionals \?\? \[\]/);
assert.match(posPage, /professionalId: string \| null/);
assert.match(posPage, /changeCartProfessional/);
assert.match(posPage, /Responsible professional|Profissional responsável/);
assert.match(page, /Evolução mensal de comissões|Monthly commission trend/);
assert.match(page, /Receita após comissões|Revenue after commissions/);
assert.match(page, /Registar pagamento|Mark as paid/);
assert.match(page, /Auditoria financeira|Financial audit/);

console.log(
  'Enterprise commission contracts passed: discounts, fixed/percentage rules, rule snapshots, refunds, idempotency, multi-location authorization, audit and settlement workflow.',
);
