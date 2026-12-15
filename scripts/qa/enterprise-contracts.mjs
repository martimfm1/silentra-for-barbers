import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(path, 'utf8');
const migration = await read('supabase/migrations/20261215040000_enterprise_contracts_billing.sql');
const contractsApi = await read('app/api/enterprise/contracts/route.ts');
const detailApi = await read('app/api/enterprise/contracts/[contractId]/route.ts');
const amendmentsApi = await read('app/api/enterprise/contracts/[contractId]/amendments/route.ts');
const actionsApi = await read('app/api/enterprise/contracts/[contractId]/actions/route.ts');
const resourcesApi = await read('app/api/enterprise/contracts/[contractId]/resources/route.ts');
const manualPaymentsApi = await read('app/api/enterprise/contracts/[contractId]/payments/route.ts');
const manualInvoicesApi = await read('app/api/enterprise/contracts/[contractId]/invoices/route.ts');
const adjustmentsApi = await read('app/api/enterprise/contracts/[contractId]/adjustments/route.ts');
const checkoutApi = await read('app/api/enterprise/contracts/[contractId]/checkout/route.ts');
const stripeService = await read('services/billing/enterprise-contract-stripe.service.ts');
const webhook = await read('app/api/stripe/webhook/route.ts');
const dashboard = await read('app/dashboard/enterprise/contracts/page.tsx');
const metrics = await read('app/api/enterprise/contracts/metrics/route.ts');

for (const table of [
  'enterprise_contracts','enterprise_contract_versions','enterprise_contract_amendments',
  'enterprise_contract_resources','enterprise_contract_invoices','enterprise_contract_payments',
  'enterprise_contract_adjustments','enterprise_contract_billing_operations',
  'enterprise_stripe_products','enterprise_stripe_prices',
]) assert.match(migration, new RegExp('create table if not exists public\\.' + table, 'i'));

assert.match(migration, /create_enterprise_contract_from_quote/i);
assert.match(migration, /append_enterprise_contract_amendment/i);
assert.match(migration, /set_enterprise_contract_resource/i);
assert.match(migration, /sync_enterprise_contract_subscription/i);
assert.match(migration, /record_enterprise_contract_invoice/i);
assert.match(migration, /record_enterprise_contract_refund/i);
assert.match(migration, /MANUAL_ENTERPRISE_PAYMENT_IMMUTABLE/i);
assert.match(migration, /stripe_refund_id text/i);
assert.match(migration, /quote_id uuid not null unique/i);
assert.match(migration, /stripe_subscription_id text unique/i);
assert.match(migration, /stripe_invoice_id text not null unique/i);
assert.match(migration, /enterprise_contract_invoices_source_check/i);
assert.match(migration, /stripe_payment_intent_id text not null unique/i);
assert.match(migration, /ENTERPRISE_CONTRACT_LEDGER_IMMUTABLE/i);
assert.match(migration, /for update/i);
assert.match(migration, /foreign key \(barbershop_id,professional_id\)[\s\S]*references public\.professionals/i);
assert.match(migration, /foreign key \(barbershop_id,location_id\)[\s\S]*references public\.locations/i);
assert.match(migration, /revoke all on function public\.create_enterprise_contract_from_quote[\s\S]*from public,anon,authenticated/i);
assert.match(migration, /alter table public\.enterprise_contracts enable row level security/i);

assert.match(contractsApi, /prepare_enterprise_quote_conversion/i);
assert.match(contractsApi, /create_enterprise_contract_from_quote/i);
assert.match(detailApi, /enterprise_contract_invoices/i);
assert.match(amendmentsApi, /calculateEnterprisePrice/);
assert.match(amendmentsApi, /append_enterprise_contract_amendment/i);
assert.match(amendmentsApi, /replaceExistingSubscription/i);
assert.match(amendmentsApi, /ENTERPRISE_STRIPE_LIVE_ENABLED/);
assert.match(actionsApi, /idempotency-key/i);
assert.match(resourcesApi, /set_enterprise_contract_resource/i);
assert.match(manualPaymentsApi, /payment_method: 'manual'/);
assert.match(manualPaymentsApi, /Idempotency-Key/i);
assert.match(manualInvoicesApi, /source: 'manual'/);
assert.match(manualInvoicesApi, /does not create or issue tax documents/i);
assert.match(adjustmentsApi, /idempotency_key/i);
assert.match(stripeService, /stripe\.products\.list/);
assert.match(stripeService, /stripe\.prices\.list/);
assert.match(stripeService, /idempotencyKey/);
assert.match(stripeService, /sync_enterprise_contract_subscription/i);
assert.match(stripeService, /record_enterprise_contract_invoice/i);
assert.match(stripeService, /record_enterprise_contract_refund/i);
assert.match(stripeService, /replaceExistingSubscription/i);
assert.match(checkoutApi, /ENTERPRISE_STRIPE_LIVE_ENABLED/);
assert.match(checkoutApi, /startsWith\('sk_live_'\)/);
assert.match(checkoutApi, /Idempotency-Key/i);
assert.match(checkoutApi, /enterprise_contract_billing_operations/);
assert.match(webhook, /EnterpriseContractStripeService\.syncSubscription/);
assert.match(webhook, /EnterpriseContractStripeService\.syncInvoice/);
assert.match(webhook, /EnterpriseContractStripeService\.syncRefund/);
assert.match(webhook, /isEnterpriseContract/);
assert.match(dashboard, /api\/enterprise\/contracts/);
assert.match(dashboard, /billable/i);
assert.match(dashboard, /includedInMinimum/i);
assert.match(metrics, /mrrCents/);
assert.match(metrics, /arrCents/);
assert.match(metrics, /vatCents/);
assert.match(metrics, /creditsCents/);
console.log('Enterprise contract and billing security contracts passed.');
