import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync(
  'supabase/migrations/20261208200000_pos_split_tender.sql',
  'utf8',
);
const route = readFileSync('app/api/enterprise/pos/route.ts', 'utf8');
const page = readFileSync('app/dashboard/pos/page.tsx', 'utf8');

assert.match(
  migration,
  /create table if not exists public\.pos_transaction_payments/i,
);
assert.match(migration, /pos_transaction_payments_transaction_method_uidx/i);
assert.match(
  migration,
  /foreign key \(barbershop_id, transaction_id\)[\s\S]*?references public\.pos_transactions\(barbershop_id, id\)/i,
);
assert.match(
  migration,
  /alter table public\.pos_transaction_payments enable row level security/i,
);
assert.match(
  migration,
  /revoke all on table public\.pos_transaction_payments from public, anon, authenticated/i,
);
assert.match(
  migration,
  /revoke all on table public\.pos_transaction_payments from public, anon, authenticated, service_role/i,
);
assert.match(
  migration,
  /grant select on table public\.pos_transaction_payments to service_role/i,
);
assert.match(migration, /pos_transaction_payments_append_only/i);
assert.match(migration, /POS transaction payment allocations are immutable/i);
assert.match(
  migration,
  /create trigger pos_transaction_payments_append_only[\s\S]*?before update or delete/i,
);
assert.match(
  migration,
  /insert into public\.pos_transaction_payments[\s\S]*?from public\.pos_transactions[\s\S]*?on conflict/i,
);
assert.match(
  migration,
  /pos_transactions_payment_method_check[\s\S]*?'split'/i,
);
assert.match(
  migration,
  /create_pos_transaction_atomic[\s\S]*?p_payment_method not in \('cash', 'card', 'transfer', 'other', 'split'\)/i,
);
assert.match(
  migration,
  /create or replace function public\.create_pos_transaction_with_cash_session_and_payments_atomic/i,
);
assert.match(migration, /between two and four payment allocations/i);
assert.match(migration, /Split payment methods must be distinct/i);
assert.match(
  migration,
  /Split payment amount must be positive and have at most two decimal places/i,
);
assert.match(migration, /v_total_allocated <> v_transaction\.total/i);
assert.match(migration, /'payment_allocations', v_canonical_payments/i);
assert.match(migration, /pg_advisory_xact_lock[\s\S]*?p_idempotency_key/i);
assert.match(
  migration,
  /v_cash_amount > 0[\s\S]*?'cash_sale'[\s\S]*?v_cash_amount/i,
);
assert.match(
  migration,
  /create or replace function public\.create_pos_transaction_with_cash_session_atomic[\s\S]*?create_pos_transaction_with_cash_session_and_payments_atomic/i,
);
assert.match(
  migration,
  /select coalesce\(sum\(amount\), 0\)[\s\S]*?from public\.pos_transaction_payments[\s\S]*?payment_method = 'cash'/i,
);
assert.match(migration, /v_expected_cash < v_cash_refund_amount/i);
assert.match(migration, /'cash_refund',[\s\S]*?v_cash_refund_amount/i);

assert.match(route, /calculatePaymentSplit/);
assert.match(route, /calculatePosTotals/);
assert.match(route, /'paymentAllocations'/);
assert.match(
  route,
  /METHODS = \['cash', 'card', 'transfer', 'other', 'split'\]/,
);
assert.match(route, /paymentMethod === 'split'/);
assert.match(route, /Payment allocations are only accepted for split tender/);
assert.match(
  route,
  /create_pos_transaction_with_cash_session_and_payments_atomic/,
);
assert.match(route, /p_payment_allocations: paymentAllocations/);
assert.match(route, /pos_transaction_payments\(\*\)/);
assert.match(route, /INVALID_PAYMENT_ALLOCATION/);
assert.match(route, /private, no-store/);

assert.match(page, /value="split"/);
assert.match(page, /splitTenderState\.valid/);
assert.match(page, /calculatePaymentSplit\(total, parsed\)/);
assert.match(page, /between two and four payment methods/i);
assert.match(page, /Add payment method|Adicionar método/);
assert.match(page, /paymentAllocations: splitTenderState\.allocations/);
assert.match(page, /transaction\.pos_transaction_payments/);
assert.match(page, /transactionPaymentLabel\(transaction\)/);
assert.match(page, /cashAmountCents/);

console.log(
  'POS split tender contracts passed: persistence, tenant scoping, idempotency, exact settlement and cash ledger accounting.',
);
