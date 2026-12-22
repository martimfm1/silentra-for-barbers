import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(path, 'utf8');
const migration = await read(
  'supabase/migrations/20261220125857_enterprise_contracts_billing.sql',
);
const contractsApi = await read('app/api/enterprise/contracts/route.ts');
const detailApi = await read(
  'app/api/enterprise/contracts/[contractId]/route.ts',
);
const amendmentsApi = await read(
  'app/api/enterprise/contracts/[contractId]/amendments/route.ts',
);
const actionsApi = await read(
  'app/api/enterprise/contracts/[contractId]/actions/route.ts',
);
const resourcesApi = await read(
  'app/api/enterprise/contracts/[contractId]/resources/route.ts',
);
const paymentsApi = await read(
  'app/api/enterprise/contracts/[contractId]/payments/route.ts',
);
const invoicesApi = await read(
  'app/api/enterprise/contracts/[contractId]/invoices/route.ts',
);
const adjustmentsApi = await read(
  'app/api/enterprise/contracts/[contractId]/adjustments/route.ts',
);
const webhook = await read('app/api/stripe/webhook/route.ts');
const oldDashboard = await read('app/dashboard/enterprise/contracts/page.tsx');
const adminDashboard = await read(
  'app/silentra-admin/enterprise/contracts-console.tsx',
);
const adminPage = await read('app/silentra-admin/page.tsx');
const metrics = await read('app/api/enterprise/contracts/metrics/route.ts');

for (const table of [
  'enterprise_contracts',
  'enterprise_contract_versions',
  'enterprise_contract_amendments',
  'enterprise_contract_resources',
  'enterprise_contract_invoices',
  'enterprise_contract_payments',
  'enterprise_contract_adjustments',
])
  assert.ok(
    migration
      .toLowerCase()
      .includes('create table if not exists public.' + table),
  );

assert.match(migration, /create_enterprise_contract_from_quote/i);
assert.match(migration, /append_enterprise_contract_amendment/i);
assert.match(migration, /set_enterprise_contract_resource/i);
assert.match(migration, /payment_method = 'manual'/i);
assert.match(migration, /source='manual'/i);
assert.match(migration, /MANUAL_ENTERPRISE_PAYMENT_IMMUTABLE/i);
assert.match(migration, /ENTERPRISE_CONTRACT_LEDGER_IMMUTABLE/i);
assert.match(migration, /for update/i);
assert.ok(
  migration.includes(
    'revoke all on function public.create_enterprise_contract_from_quote',
  ),
);
assert.ok(migration.includes('from public,anon,authenticated'));
assert.ok(
  migration.includes(
    'alter table public.enterprise_contracts enable row level security',
  ),
);

for (const api of [
  contractsApi,
  detailApi,
  amendmentsApi,
  actionsApi,
  resourcesApi,
  paymentsApi,
  invoicesApi,
  adjustmentsApi,
  metrics,
]) {
  assert.match(api, /requirePlatformAdmin/);
  assert.doesNotMatch(api, /requireModuleContext|moduleErrorResponse/);
}
assert.match(contractsApi, /create_enterprise_contract_from_quote/i);
assert.match(contractsApi, /p_payment_method: paymentMethod/i);
assert.match(contractsApi, /const paymentMethod = 'manual'/);
assert.match(amendmentsApi, /calculateEnterprisePrice/);
assert.match(amendmentsApi, /append_enterprise_contract_amendment/i);
assert.doesNotMatch(amendmentsApi, /Stripe|stripe|replaceExistingSubscription/);
assert.match(actionsApi, /idempotency-key/i);
assert.match(resourcesApi, /set_enterprise_contract_resource/i);
assert.match(paymentsApi, /payment_method: 'manual'/);
assert.match(paymentsApi, /Idempotency-Key/i);
assert.match(invoicesApi, /source: 'manual'/);
assert.match(invoicesApi, /external_reference: reference/);
assert.match(adjustmentsApi, /idempotency_key/i);
assert.match(adjustmentsApi, /refund/);
for (const mutation of [
  contractsApi,
  amendmentsApi,
  actionsApi,
  resourcesApi,
  paymentsApi,
  invoicesApi,
  adjustmentsApi,
]) {
  assert.match(mutation, /assertSameOrigin\(request\)/);
}
assert.doesNotMatch(webhook, /EnterpriseContractStripeService/);
assert.match(adminDashboard, /Modo manual ativo/);
assert.match(adminDashboard, /Registar pagamento manual/);
assert.match(adminDashboard, /Registar fatura externa/);
assert.match(adminDashboard, /Reembolsos/);
assert.match(adminDashboard, /Histórico contratual imutável/);
assert.match(adminPage, /getPlatformAdminContext/);
assert.ok(oldDashboard.includes("redirect('/silentra-admin')"));
assert.match(metrics, /mrrCents/);
assert.match(metrics, /arrCents/);
assert.match(metrics, /vatCents/);
assert.match(metrics, /creditsCents/);
console.log(
  'Enterprise manual contracts and Silentra Admin security contracts passed.',
);
