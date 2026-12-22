import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync(
  'supabase/migrations/20261208210000_pos_item_refunds.sql',
  'utf8',
);
const route = readFileSync(
  'app/api/enterprise/pos/[transactionId]/refunds/route.ts',
  'utf8',
);
const reversalRoute = readFileSync(
  'app/api/enterprise/pos/[transactionId]/reversal/route.ts',
  'utf8',
);
const saleRoute = readFileSync('app/api/enterprise/pos/route.ts', 'utf8');
const page = readFileSync('app/dashboard/pos/page.tsx', 'utf8');
const rules = readFileSync('lib/pos/financial-rules.ts', 'utf8');
const financialTests = readFileSync(
  'scripts/qa/pos-financial-rules.ts',
  'utf8',
);

assert.match(
  migration,
  /create table if not exists public\.pos_transaction_refunds/i,
);
assert.match(
  migration,
  /create table if not exists public\.pos_transaction_refund_items/i,
);
assert.match(
  migration,
  /create table if not exists public\.pos_transaction_refund_payments/i,
);
assert.match(
  migration,
  /foreign key \(barbershop_id, transaction_id\)[\s\S]*?references public\.pos_transactions\(barbershop_id, id\)/i,
);
assert.match(
  migration,
  /foreign key \(transaction_id, transaction_item_id\)[\s\S]*?references public\.pos_transaction_items\(transaction_id, id\)/i,
);
assert.match(migration, /pos_transaction_refunds_tenant_idempotency_uidx/i);
assert.match(migration, /enable row level security/i);
assert.match(
  migration,
  /revoke all on table public\.pos_transaction_refunds, public\.pos_transaction_refund_items,[\s\S]*?from public, anon, authenticated/i,
);
assert.match(
  migration,
  /revoke all on table public\.pos_transaction_refunds[\s\S]*?from public, anon, authenticated, service_role/i,
);
assert.match(
  migration,
  /grant select on table public\.pos_transaction_refunds to service_role/i,
);
assert.match(
  migration,
  /revoke all on function public\.refund_pos_transaction_atomic\(uuid, uuid, uuid, text\)[\s\S]*?from public, anon, authenticated, service_role/i,
);

assert.match(migration, /POS refund records are immutable/i);
assert.match(
  migration,
  /create trigger pos_transaction_refund_items_append_only[\s\S]*?before update or delete/i,
);
assert.match(
  migration,
  /create or replace function public\.refund_pos_transaction_items_atomic/i,
);
assert.match(migration, /pg_advisory_xact_lock[\s\S]*?:item-refund:/i);
assert.match(migration, /for update/i);
assert.match(migration, /Refund item identifier must be a UUID/i);
assert.ok(
  migration.includes(
    "!~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then",
  ),
);
assert.ok(migration.includes("(v_submission->>'quantity')::numeric <= 0"));
assert.match(migration, /Refund quantity exceeds the remaining sold quantity/i);
assert.match(migration, /cumulative rounding/i);
assert.match(
  migration,
  /Refund payment allocations must exactly match the calculated item return amount/i,
);
assert.match(migration, /Refund method was not used for the original sale/i);
assert.match(
  migration,
  /Refund exceeds the remaining amount paid by this method/i,
);
assert.match(migration, /Cash refund exceeds the expected drawer balance/i);
assert.match(
  migration,
  /stock_quantity = stock_quantity \+ \(v_submission->>'quantity'\)::numeric/i,
);
assert.match(migration, /'return', v_refund_id/i);
assert.match(migration, /v_all_items_returned/i);
assert.match(migration, /item-level refunds; use the item refund workflow/i);
assert.match(
  migration,
  /refund_pos_transaction_items_atomic\(uuid, uuid, uuid, uuid, uuid, text, jsonb, jsonb\)/i,
);

assert.match(route, /requireModuleContext\([\s\S]*?'pos'[\s\S]*?'pos'/i);
assert.match(route, /resolveLocationAccessScope/);
assert.match(route, /canAccessHistoricalLocation/);
assert.match(route, /readJsonObject\(request/);
assert.match(
  route,
  /allowedKeys: \['cashSessionId', 'idempotencyKey', 'reason', 'items', 'payments'\]/,
);
assert.match(route, /refund_pos_transaction_items_atomic/);
assert.match(route, /p_items: items/);
assert.match(route, /p_payments: payments/);
assert.match(route, /private, no-store/);
assert.match(route, /REFUND_CONFLICT/);

assert.match(reversalRoute, /reverse_pos_transaction_with_cash_session_atomic/);
assert.match(reversalRoute, /item-level refunds/);
assert.match(saleRoute, /pos_transaction_refunds/);
assert.match(saleRoute, /pos_transaction_refund_items/);
assert.match(saleRoute, /pos_transaction_refund_payments/);

assert.match(rules, /export function calculateItemRefundPreview/);
assert.match(rules, /grossBeforeCents/);
assert.match(rules, /previousAmountCents/);
assert.match(financialTests, /firstItemReturn/);
assert.match(financialTests, /secondItemReturn/);
assert.match(financialTests, /remaining sold quantity/);

assert.match(page, /Devolver artigos|Return items/);
assert.match(page, /function renderTransactionRefundAudit/);
assert.match(page, /Ver auditoria das devoluções|View refund audit/);
assert.match(page, /Artigos devolvidos|Returned items/);
assert.match(page, /Devolução por método|Refund by method/);
assert.match(page, /zero-value return/);

assert.match(page, /calculateItemRefundPreview/);
assert.match(page, /partialRefundPaymentState\.valid/);
assert.match(page, /submitPartialRefund/);
assert.match(page, /pos_transaction_refunds/);
assert.match(page, /remainingQuantity/);
assert.match(page, /Máximo ainda reembolsável|Remaining refundable/);
assert.match(
  page,
  /cashSession\.location_id !== partialRefundTransaction\.location_id/,
);
assert.match(page, /!transaction\.pos_transaction_refunds\?\.length/);

console.log(
  'POS item refund contracts passed: immutable audit, item quantity caps, discount allocation, original tender limits, stock returns and cash drawer controls.',
);
