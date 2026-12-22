import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [
  customerRoute,
  adminRoute,
  billingHub,
  subscriptionHook,
  adminConsole,
  templates,
  paymentService,
  renewalMigration,
] = await Promise.all([
  readFile('app/api/billing/renew/route.ts', 'utf8'),
  readFile('app/api/silentra-admin/renewals/route.ts', 'utf8'),
  readFile('components/billing/BillingHub.tsx', 'utf8'),
  readFile('hooks/useSubscription.ts', 'utf8'),
  readFile('app/_silentra-admin/platform-admin-console.tsx', 'utf8'),
  readFile('services/billing/email-templates.ts', 'utf8'),
  readFile('services/billing/manual-payment.service.ts', 'utf8'),
  readFile(
    'supabase/migrations/20261109150000_allow_manual_renewal_after_expiry.sql',
    'utf8',
  ),
]);

assert.match(customerRoute, /BillingService\.assertBillingOwner/);
assert.match(customerRoute, /payment_method !== 'MANUAL'/);
assert.match(customerRoute, /requestType: 'RENEWAL'/);
assert.match(customerRoute, /current_period_end/);
assert.match(billingHub, /fetch\('\/api\/billing\/renew'/);
assert.match(billingHub, /Renovar agora/);
assert.match(billingHub, /manualRequest\?\.requestType === 'RENEWAL'/);
assert.match(
  subscriptionHook,
  /requestType: json\.manualRequest\.request_type/,
);

assert.match(adminRoute, /requirePlatformAdmin/);
assert.match(adminRoute, /requestType: 'RENEWAL'/);
assert.match(adminRoute, /assertSameOrigin/);
assert.match(adminConsole, /id: 'renewals'/);
assert.match(adminConsole, /\/api\/silentra-admin\/renewals/);
assert.match(adminConsole, /Criar renovação/);

assert.match(paymentService, /requestType: requestRow\.request_type/);
assert.match(paymentService, /requestType: row\.request_type/);
assert.match(templates, /Pedido de renovação antecipada/);
assert.match(templates, /A tua renovação está pronta/);
assert.match(templates, /Consultar faturação e estado do pedido/);
assert.match(templates, /O tempo restante do período anterior foi preservado/);
assert.match(renewalMigration, /v_start := v_subscription\.current_period_end/);

console.log('Early subscription renewal contracts passed.');
