import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync(
  'supabase/migrations/20261206220000_pos_cash_sessions.sql',
  'utf8',
);
const reconciliationMigration = readFileSync(
  'supabase/migrations/20261208220000_pos_cash_reconciliation.sql',
  'utf8',
);
const route = readFileSync(
  'app/api/enterprise/pos/cash-sessions/route.ts',
  'utf8',
);
const saleRoute = readFileSync('app/api/enterprise/pos/route.ts', 'utf8');
const page = readFileSync('app/dashboard/pos/page.tsx', 'utf8');
const locationAuth = readFileSync(
  'services/modules/location-authorization.ts',
  'utf8',
);

assert.match(
  migration,
  /create table if not exists public\.pos_cash_sessions/i,
);
assert.match(
  migration,
  /create table if not exists public\.pos_cash_movements/i,
);
assert.match(migration, /pos_cash_sessions_one_open_register_uidx/i);
assert.match(migration, /pos_cash_sessions_tenant_idempotency_uidx/i);
assert.match(migration, /pos_cash_movements_tenant_idempotency_uidx/i);
assert.match(migration, /pos_transactions_tenant_idempotency_uidx/i);
assert.match(migration, /idempotency_fingerprint text/);
assert.match(migration, /v_request_fingerprint/);
assert.match(migration, /'created_by', p_created_by/);
assert.match(
  migration,
  /if jsonb_typeof\(p_items\) is distinct from 'array'[\s\S]*?jsonb_array_length\(p_items\) > 100/i,
);
assert.match(
  migration,
  /Idempotency key was already used for a different cash session or sale payload/i,
);
assert.match(
  migration,
  /create or replace function public\.open_pos_cash_session_atomic/i,
);
assert.match(
  migration,
  /Cash session idempotency key was already used for different opening details/i,
);
assert.match(
  migration,
  /create or replace function public\.record_pos_cash_movement_atomic/i,
);
assert.match(
  migration,
  /create or replace function public\.close_pos_cash_session_atomic/i,
);
assert.match(
  migration,
  /create or replace function public\.get_pos_cash_session_summary/i,
);
assert.match(
  migration,
  /get_pos_cash_session_summary[\s\S]*?as \$\$[\s\S]*?\$\$;/i,
);
assert.match(
  migration,
  /create_pos_transaction_with_cash_session_atomic[\s\S]*?as \$\$[\s\S]*?\$\$;/i,
);
assert.match(migration, /^as \$\$/m);
assert.doesNotMatch(migration, /^as \$$|^\$;$/m);
assert.match(migration, /movement_count bigint/i);
assert.match(route, /get_pos_cash_session_summary/);
assert.match(
  migration,
  /create or replace function public\.create_pos_transaction_with_cash_session_atomic/i,
);
assert.match(
  migration,
  /create or replace function public\.reverse_pos_transaction_with_cash_session_atomic/i,
);
assert.match(migration, /movement_type,\s*amount,\s*pos_transaction_id/i);
assert.match(migration, /cash_refund/i);
assert.match(migration, /reversal_reason text/);
assert.match(migration, /reversed_by uuid/);
assert.match(migration, /reversed_at timestamptz/);
assert.match(migration, /char_length\(trim\(p_reason\)\) < 3/);
assert.match(
  migration,
  /add column if not exists reversal_cash_session_id uuid/i,
);
assert.match(
  migration,
  /foreign key \(reversal_cash_session_id\)[\s\S]*?references public\.pos_cash_sessions/i,
);
assert.match(
  migration,
  /Reversal idempotency key was already used for a different transaction or cash session/i,
);
assert.match(migration, /Recheck after acquiring the transaction row lock/);
assert.match(
  migration,
  /Reversal idempotency key was already used for a different transaction, session, mode or reason/i,
);
assert.match(
  migration,
  /create_pos_transaction_with_cash_session_atomic\([\s\S]*?p_idempotency_key uuid\s*\)/i,
);
assert.match(
  migration,
  /reverse_pos_transaction_with_cash_session_atomic\([\s\S]*?p_idempotency_key uuid,\s*p_reason text\s*\)/i,
);
assert.match(
  migration,
  /v_transaction\.location_id is distinct from v_session\.location_id/i,
);
assert.match(
  migration,
  /before update or delete on public\.pos_cash_movements/i,
);
assert.match(migration, /cash movements are immutable/i);
assert.match(migration, /v_existing\.reason is distinct from v_reason/i);
assert.match(migration, /v_session\.closing_note is not distinct from v_note/i);
assert.match(
  migration,
  /inventory_products_location_id_fkey[\s\S]*?on delete restrict/i,
);
assert.match(
  migration,
  /pos_transactions_location_id_fkey[\s\S]*?on delete restrict/i,
);
assert.match(migration, /locations_prevent_open_pos_cash_deactivation/i);
assert.match(
  migration,
  /Location cannot be deactivated while a POS cash session is open/i,
);
assert.match(
  migration,
  /create or replace function public\.reverse_pos_transaction_with_cash_session_atomic[\s\S]*?as \$\$[\s\S]*?\$\$;/i,
);
assert.doesNotMatch(migration, /as \$\s*declare[\s\S]*?^\$;$/m);
assert.match(
  migration,
  /status is distinct from\s*\(case when p_mode = 'void' then 'void' else 'refunded' end\)/i,
);
assert.match(migration, /expected_cash = round\(v_expected_cash, 2\)/i);
assert.match(
  migration,
  /variance = round\(p_counted_cash - v_expected_cash, 2\)/i,
);
assert.match(
  migration,
  /A closing note is required when the cash variance is not zero/i,
);
assert.match(
  migration,
  /revoke all on table public\.pos_cash_sessions from public, anon, authenticated/i,
);
assert.match(
  migration,
  /grant execute on function public\.close_pos_cash_session_atomic[\s\S]*?to service_role/i,
);
assert.match(locationAuth, /location_members/);
assert.match(locationAuth, /scope\.locationIds\.includes\(locationId\)/);
assert.match(locationAuth, /if \(locationId === null\) return false/);
assert.match(locationAuth, /hasLocations/);
assert.match(locationAuth, /hasActiveLocations: activeLocationIds\.length > 0/);
assert.match(locationAuth, /historicalLocationIds/);
assert.match(locationAuth, /canAccessHistoricalLocation/);
assert.match(locationAuth, /historicalLocationIds/);
assert.match(route, /canAccessHistoricalLocation\(scope, locationId\)/);
assert.match(route, /canAccessLocation\(scope, locationId\)/);
assert.match(route, /canAccessHistoricalLocation/);
assert.doesNotMatch(locationAuth, /return scope\.isOwner \|\|/);

assert.match(
  route,
  /requireModuleContext\(\s*'pos',\s*'pos',\s*request,?\s*\)/,
);
assert.match(route, /readJsonObject\(request/);
assert.match(route, /open_pos_cash_session_atomic/);
assert.match(route, /record_pos_cash_movement_atomic/);
assert.match(route, /close_pos_cash_session_atomic/);
assert.match(route, /Cache-Control/);
assert.doesNotMatch(route, /\.from\('pos_cash_sessions'\)\s*\.insert/);
assert.doesNotMatch(route, /\.from\('pos_cash_movements'\)\s*\.insert/);

assert.match(
  saleRoute,
  /create_pos_transaction_with_cash_session(?:_and_payments)?_atomic/,
);
assert.match(saleRoute, /cashSessionId/);
assert.match(saleRoute, /idempotencyKey/);
const reversalRoute = readFileSync(
  'app/api/enterprise/pos/[transactionId]/reversal/route.ts',
  'utf8',
);
assert.match(reversalRoute, /reverse_pos_transaction_with_cash_session_atomic/);
assert.match(reversalRoute, /cashSessionId/);
assert.match(reversalRoute, /idempotencyKey/);
assert.match(reversalRoute, /reverse_pos_transaction_with_cash_session_atomic/);
assert.doesNotMatch(saleRoute, /create_pos_transaction_atomic/);

assert.match(page, /openCashSession/);
assert.match(page, /closeCashSession/);
assert.match(page, /Expected cash in drawer|Numerário esperado na gaveta/);
assert.match(page, /cashSession\.expected_cash/);
assert.match(page, /recordCashMovement/);
assert.match(page, /reversalReason/);
assert.match(page, /Nota de fecho \(obrigatória se houver diferença\)/);
assert.match(page, /Motivo obrigatório para reembolso\/anulação/);
assert.match(page, /cashSessionId: cashSession\.id/);
assert.match(page, /visibleTransactions/);
assert.match(page, /transaction\.location_id === \(locationId \|\| null\)/);
assert.equal(
  (
    page.match(
      /transaction\.status === 'void' \|\| transaction\.status === 'voided'/g,
    ) ?? []
  ).length,
  2,
);
assert.match(page, /cashSessionId: cashSession\.id/);
assert.match(page, /checkoutFingerprint/);
assert.match(page, /cashMovementIdempotencyRef/);
assert.match(page, /idempotencyKey/);
assert.match(
  page,
  /disabled=\{!cart\.length \|\| submitting \|\| !cashSession/,
);

// The operational workspace exposes separate, keyboard-accessible views for
// sales, cash management and transaction history.
assert.match(
  page,
  /const \[activeView, setActiveView\] = useState<'sale' \| 'cash' \| 'history'>\('sale'\)/,
);
assert.match(page, /aria-pressed=\{activeView === 'sale'\}/);
assert.match(page, /aria-pressed=\{activeView === 'cash'\}/);
assert.match(page, /aria-pressed=\{activeView === 'history'\}/);
assert.match(page, /\{activeView === 'cash' \? \(/);
assert.match(page, /\{activeView === 'sale' \? \(/);
assert.match(page, /\{activeView === 'history' \? \(/);
assert.match(page, /setActiveView\('cash'\)/);
assert.match(page, /role="status"[\s\S]*?aria-live="polite"/);

// Closed cash-session history is private, ordered and scoped to the selected
// location. Pagination is bounded and returns one look-ahead row.
assert.match(route, /const CASH_HISTORY_PAGE_SIZE = 20/);
assert.match(route, /historyOffsetRaw/);
assert.match(route, /historyOffset > 10_000/);
assert.match(route, /\.eq\('status', 'closed'\)/);
assert.match(route, /historyQuery\.eq\('location_id', locationId\)/);
assert.match(route, /historyQuery\.is\('location_id', null\)/);
assert.match(route, /\.order\('closed_at', \{ ascending: false \}\)/);
assert.match(route, /\.order\('id', \{ ascending: false \}\)/);
assert.match(
  route,
  /\.range\(historyOffset, historyOffset \+ CASH_HISTORY_PAGE_SIZE\)/,
);
assert.match(route, /historyHasMore/);
assert.match(route, /history: visibleHistory/);

assert.match(page, /type CashSessionHistoryEntry/);
assert.match(page, /setCashSessionHistory\(json\.history \?\? \[\]\)/);
assert.match(page, /loadMoreCashSessionHistory/);
assert.match(page, /historyOffset: String\(historyOffset\)/);
assert.match(page, /setCashHistoryHasMore\(Boolean\(json\.historyHasMore\)\)/);
assert.match(page, /Sessões anteriores|Previous sessions/);
assert.match(page, /Numerário esperado|Expected cash/);
assert.match(page, /Numerário contado|Counted cash/);
assert.match(page, /Carregar mais sessões|Load more sessions/);
assert.match(
  page,
  /Ainda não existem sessões de caixa fechadas|There are no closed cash sessions/,
);
assert.match(page, /locationIdRef\.current !== requestedLocationId/);
assert.match(page, /md:hidden[\s\S]*?md:block/);

// Closed-session reconciliation is read-only, scoped to the tenant and
// location, and combines gross tenders, item refunds and full reversals.
assert.match(
  reconciliationMigration,
  /create or replace function public\.get_pos_cash_session_reconciliation\(\s*p_barbershop_id uuid,\s*p_cash_session_id uuid\s*\)/i,
);
assert.match(
  reconciliationMigration,
  /security definer[\s\S]*?set search_path = public/i,
);
assert.match(
  reconciliationMigration,
  /Only closed cash sessions can be reconciled/i,
);
assert.match(reconciliationMigration, /public\.pos_transaction_payments/i);
assert.match(
  reconciliationMigration,
  /public\.pos_transaction_refund_payments/i,
);
assert.match(
  reconciliationMigration,
  /reversal_cash_session_id = p_cash_session_id/i,
);
assert.match(reconciliationMigration, /cashTenderVariance/i);
assert.match(reconciliationMigration, /paymentAllocationVariance/i);
assert.match(reconciliationMigration, /allocationVariance/i);
assert.match(reconciliationMigration, /movementsTruncated/i);
assert.match(reconciliationMigration, /limit 100/i);
assert.match(
  reconciliationMigration,
  /revoke all on function public\.get_pos_cash_session_reconciliation\(uuid, uuid\)[\s\S]*?from public, anon, authenticated, service_role/i,
);
assert.match(
  reconciliationMigration,
  /grant execute on function public\.get_pos_cash_session_reconciliation\(uuid, uuid\)[\s\S]*?to service_role/i,
);
assert.match(route, /historySessionId/);
assert.match(
  route,
  /canAccessHistoricalLocation\(scope, selectedSession\.location_id\)/,
);
assert.match(route, /selectedSession\.status !== 'closed'/);
assert.match(route, /get_pos_cash_session_reconciliation/);
assert.match(route, /return json\(\{ audit \}\)/);
assert.match(page, /toggleCashSessionAudit/);
assert.match(page, /renderCashSessionAudit/);
assert.match(page, /allocationVariance/);
assert.match(page, /cashTenderVariance/);
assert.match(page, /paymentAllocationVariance/);
assert.match(page, /Movimentos da gaveta|Drawer movements/);
assert.match(page, /movementsTruncated/);
assert.match(page, /aria-expanded=\{expandedCashSessionId === session\.id\}/);
assert.match(page, /Vendas brutas|Gross sales/);
assert.match(page, /Movimentos da gaveta|Drawer movements/);
assert.match(
  page,
  /useAnimeEnter<HTMLDivElement>\(\s*!billingLoading && allowed/,
);
assert.match(
  readFileSync('hooks/use-anime-enter.ts', 'utf8'),
  /useAnimeEnter<T extends HTMLElement>\(enabled = true\)[\s\S]*?\}, \[enabled, reducedMotion\]\)/,
);
assert.match(page, /function exportCashSessionAudit/);
assert.match(page, /Exportar CSV|Export CSV/);
assert.ok(page.includes('URL.createObjectURL'));
assert.ok(
  page.includes('protectedValue = /^[\\s]*[=+\\-@\\t\\r\\n]/.test(raw)'),
);
assert.ok(page.includes("const csv = `\\uFEFF${lines.join('\\r\\n')}`;"));
assert.ok(page.includes('pos_transaction_id?: string | null;'));

console.log(
  'POS cash sessions QA passed: lifecycle, immutable ledger, tender reconciliation, refund audit and CSV export.',
);

// Enterprise POS location context: the active location is always visible, stale
// location responses cannot overwrite the current workspace, and reports can
// request an authorized lightweight location list and filter their ledger.
const posPage = readFileSync('app/dashboard/pos/page.tsx', 'utf8');
const catalogRoute = readFileSync(
  'app/api/enterprise/pos/catalog/route.ts',
  'utf8',
);
const overviewPage = readFileSync(
  'app/dashboard/pos/overview/page.tsx',
  'utf8',
);
assert.match(posPage, /id="pos-active-location"/);
assert.match(posPage, /changeLocation\(event\.target\.value\)/);
assert.match(posPage, /cashSessionRequestRef/);
assert.match(posPage, /catalogRequestRef/);
assert.match(posPage, /The current sale will be cleared/);
assert.doesNotMatch(posPage, /id="pos-location"/);
assert.match(catalogRoute, /locationsOnly/);
assert.match(catalogRoute, /buildLocationsQuery/);
assert.match(overviewPage, /locationsOnly=true/);
assert.match(overviewPage, /id="pos-report-location"/);
assert.match(overviewPage, /All locations|Todas as localizações/);
assert.match(
  overviewPage,
  /\?locationId=\$\{encodeURIComponent\(locationId\)\}/,
);

assert.match(overviewPage, /pos_transaction_payments/);
assert.match(overviewPage, /aggregateItemSales\(completed, 'product'\)/);
assert.match(overviewPage, /aggregateItemSales\(completed, 'service'\)/);
assert.match(overviewPage, /Vendas por profissional|Sales by professional/);
assert.match(overviewPage, /appointments\?\.professionals\?\.name/);
assert.match(overviewPage, /Sem atribuição|Unassigned/);
assert.match(overviewPage, /Evolução da receita|Revenue over time/);
assert.match(
  saleRoute,
  /appointments\(professional_id,professionals\(name\)\)/,
);
assert.match(overviewPage, /netMethods/);

assert.match(overviewPage, /transactionRefundTotal/);
assert.match(overviewPage, /netTransactionTotal/);
assert.match(overviewPage, /pos_transaction_refund_items/);

const productManagementRoute = readFileSync(
  'app/api/marketplace/manage/products/route.ts',
  'utf8',
);
const productMutationRoute = readFileSync(
  'app/api/marketplace/manage/products/[productId]/route.ts',
  'utf8',
);
const inventoryRoute = readFileSync(
  'app/api/enterprise/inventory/route.ts',
  'utf8',
);
const productManagementPage = readFileSync(
  'app/dashboard/pos/produtos/page.tsx',
  'utf8',
);
const storePage = readFileSync('app/dashboard/pos/loja/page.tsx', 'utf8');
assert.match(productManagementRoute, /resolveLocationAccessScope/);
assert.match(
  productManagementRoute,
  /canAccessLocation\(scope, requestedLocationId\)/,
);
assert.match(productManagementRoute, /location_id: locationId/);
assert.match(
  productMutationRoute,
  /canAccessLocation\(scope, existing\.location_id\)/,
);
assert.match(inventoryRoute, /resolveLocationAccessScope/);
assert.match(inventoryRoute, /canAccessLocation\(scope, locationId\)/);
assert.match(productManagementPage, /selectedLocationId/);
assert.match(productManagementPage, /Stock location|Localização do stock/);
assert.match(storePage, /selectedLocationId/);
assert.match(storePage, /Stock location|Localização do stock/);

assert.match(
  productMutationRoute,
  /Só o administrador pode atribuir um produto legado/,
);
assert.doesNotMatch(productMutationRoute, /location_id: targetLocationId/);
assert.match(
  productManagementPage,
  /disabled=\{Boolean\(editing\?\.location_id\)\}/,
);
assert.match(storePage, /disabled=\{Boolean\(editing\?\.location_id\)\}/);

assert.match(overviewPage, /pos_transaction_refund_payments/);
assert.match(overviewPage, /refundedMethods/);
assert.match(overviewPage, /grossAmount - \(refundedMethods\.get\(method\)/);

assert.match(posPage, /loadTransactionsForLocation/);
assert.match(posPage, /transactionsLocationRef/);
assert.match(posPage, /transactionRequestRef/);
assert.match(posPage, /Loading transaction history/);

const stockAdjustmentRoute = readFileSync(
  'app/api/enterprise/inventory/adjustments/route.ts',
  'utf8',
);
const stockAdjustmentMigration = readFileSync(
  'supabase/migrations/20261212200000_enterprise_inventory_stock_adjustments.sql',
  'utf8',
);
const productManagementMutation = readFileSync(
  'app/api/marketplace/manage/products/[productId]/route.ts',
  'utf8',
);
const productManagementCreate = readFileSync(
  'app/api/marketplace/manage/products/route.ts',
  'utf8',
);
assert.match(stockAdjustmentRoute, /resolveLocationAccessScope/);
assert.match(stockAdjustmentRoute, /canAccessLocation\(scope, locationId\)/);
assert.match(stockAdjustmentRoute, /p_target_stock: targetStock/);
assert.match(
  stockAdjustmentMigration,
  /create function public\.adjust_inventory_stock_atomic/,
);
assert.match(stockAdjustmentMigration, /pg_advisory_xact_lock/);
assert.match(stockAdjustmentMigration, /inventory_movements/);
assert.match(
  stockAdjustmentMigration,
  /inventory_stock_adjustments_append_only/,
);
assert.match(
  stockAdjustmentMigration,
  /inventory_stock_adjustments_idempotency_uidx/,
);
assert.match(
  stockAdjustmentMigration,
  /foreign key \(barbershop_id, product_id, location_id\)/,
);
assert.match(
  productManagementMutation,
  /stock_quantity: existing\.stock_quantity/,
);
assert.match(
  productManagementCreate,
  /regista o stock inicial através de um ajuste auditável/,
);
assert.match(productManagementPage, /api\/enterprise\/inventory\/adjustments/);
assert.match(
  productManagementPage,
  /Stock adjustment reason|Motivo do ajuste de stock/,
);
assert.match(storePage, /api\/enterprise\/inventory\/adjustments/);

assert.match(stockAdjustmentRoute, /inventory_stock_adjustments_product_fkey/);
assert.match(stockAdjustmentRoute, /location_id/);
assert.match(stockAdjustmentRoute, /\.in\('location_id', scope\.locationIds\)/);
assert.match(stockAdjustmentRoute, /idempotencyKey/);
assert.match(stockAdjustmentMigration, /p_target_stock/);
assert.match(
  stockAdjustmentMigration,
  /v_stock_delta := v_stock_after - v_product\.stock_quantity/,
);
assert.match(
  stockAdjustmentMigration,
  /Inventory stock adjustment records are immutable/,
);
assert.match(
  productManagementPage,
  /Histórico de ajustes de stock|Stock adjustment history/,
);
assert.match(productManagementPage, /stockAdjustments\.slice\(0, 12\)\.map/);
assert.match(
  productManagementMutation,
  /stock_quantity: existing\.stock_quantity/,
);
assert.match(
  productManagementMutation,
  /Math\.abs\(product\.stock_quantity \* 1000/,
);
assert.match(inventoryRoute, /Create the product with zero stock/);

assert.match(
  productManagementMutation,
  /existing\.location_id === null && scope\.hasLocations && !scope\.isOwner/,
);
assert.match(productManagementPage, /editing\?\.location_id/);
assert.match(storePage, /editing\?\.location_id/);

assert.match(overviewPage, /locationBreakdown/);
assert.match(overviewPage, /Receita por localização|Revenue by location/);
assert.match(overviewPage, /location\.discounts/);
assert.match(overviewPage, /location\.revenue/);

assert.match(
  stockAdjustmentMigration,
  /quantity_delta numeric\(12,3\) not null,/,
);
assert.match(
  stockAdjustmentMigration,
  /v_assigning_location := v_product\.location_id is null/,
);
assert.match(stockAdjustmentMigration, /set location_id = p_location_id/);
assert.match(
  stockAdjustmentMigration,
  /if v_stock_delta = 0 and not v_assigning_location/,
);
assert.match(stockAdjustmentMigration, /if v_stock_delta <> 0 then/);
assert.match(
  stockAdjustmentRoute,
  /Only an organization administrator can assign an unassigned product/,
);
assert.match(productManagementPage, /Atribuição inicial de localização/);
assert.match(storePage, /Atribuição inicial de localização/);

const posItemLocationGuard = readFileSync(
  'supabase/migrations/20261212220000_pos_item_location_guard.sql',
  'utf8',
);
assert.match(
  posItemLocationGuard,
  /create or replace function public\.enforce_pos_transaction_item_location/,
);
assert.match(posItemLocationGuard, /v_transaction_location_id is null/);
assert.match(posItemLocationGuard, /v_product_location_id is not null/);
assert.match(
  posItemLocationGuard,
  /v_product_location_id is distinct from v_transaction_location_id/,
);
assert.match(
  posItemLocationGuard,
  /v_product_barbershop_id is distinct from v_transaction_barbershop_id/,
);
assert.match(
  posItemLocationGuard,
  /before insert or update of transaction_id, product_id, service_id/,
);
assert.match(posItemLocationGuard, /location_services/);
assert.match(posItemLocationGuard, /assignment\.active = true/);
assert.match(
  posItemLocationGuard,
  /POS service is not assigned to the sale location/,
);
assert.match(
  posItemLocationGuard,
  /service\.barbershop_id = v_transaction_barbershop_id/,
);
assert.match(posItemLocationGuard, /for share/);

const marketplacePublicCatalog = readFileSync(
  'app/api/marketplace/products/route.ts',
  'utf8',
);
const marketplaceProductCreate = readFileSync(
  'app/api/marketplace/manage/products/route.ts',
  'utf8',
);
const marketplaceProductPatch = readFileSync(
  'app/api/marketplace/manage/products/[productId]/route.ts',
  'utf8',
);
const marketplaceLocationGuard = readFileSync(
  'supabase/migrations/20261212230000_marketplace_location_stock_guard.sql',
  'utf8',
);
assert.equal(
  (marketplacePublicCatalog.match(/\.is\('location_id', null\)/g) ?? []).length,
  2,
);
assert.match(
  marketplaceProductCreate,
  /Marketplace online ainda não permite escolher a localização de expedição/,
);
assert.match(
  marketplaceProductPatch,
  /Marketplace online ainda não permite escolher a localização de expedição/,
);
assert.match(
  marketplaceLocationGuard,
  /create or replace function public\.enforce_marketplace_order_item_global_stock/,
);
assert.match(marketplaceLocationGuard, /v_product_location_id is not null/);
assert.match(
  marketplaceLocationGuard,
  /Location-assigned stock requires a branch-specific fulfilment flow/,
);
assert.match(
  marketplaceLocationGuard,
  /v_product_barbershop_id is distinct from v_order_barbershop_id/,
);
assert.match(
  marketplaceLocationGuard,
  /before insert or update of order_id, product_id/,
);
