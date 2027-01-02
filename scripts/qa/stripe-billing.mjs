import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');

const subscribe = read('app/api/billing/subscribe/route.ts');
const paymentModeRoute = read('app/api/silentra-admin/payment-mode/route.ts');
const stripeIntent = read('app/api/stripe/checkout-intent/route.ts');
const embeddedCheckout = read('app/api/stripe/embedded-checkout/route.ts');
const webhook = read('app/api/stripe/webhook/route.ts');
const portal = read('services/billing/barbershop-stripe.service.ts');
const prices = read('services/billing/stripe-price.service.ts');
const stripeServer = read('lib/stripe/server.ts');
const billingHub = read('components/billing/BillingHub.tsx');
const customCheckout = read('components/billing/custom-checkout.tsx');
const subscriptionRoute = read('app/api/stripe/subscription/route.ts');
const checkoutSuccessPage = read('app/checkout/success/page.tsx');
const checkoutErrorPage = read('app/checkout/error/page.tsx');
const embeddedCheckoutClient = read('components/billing/embedded-stripe-checkout.tsx');
const billingPage = read('app/dashboard/billing/page.tsx');
const checkoutPage = read('app/checkout/page.tsx');

assert.match(paymentModeRoute, /requirePlatformAdmin\(\)/);
assert.match(paymentModeRoute, /PaymentModeService\.setPaymentMode\(nextMode, user\.id\)/);
assert.match(paymentModeRoute, /PAYMENT_MODE_CHANGED/);
assert.match(subscribe, /PaymentModeService\.getPaymentMode\(\)/);
assert.match(subscribe, /existingPaymentMethod/);
assert.match(subscribe, /plan === PLANS\.ENTERPRISE/);
assert.match(subscribe, /Existing subscriptions never migrate when the global mode changes/);
assert.match(subscribe, /createCheckoutIntent\(/);

assert.match(stripeIntent, /if \(value === PLANS\.PRO \|\| value === PLANS\.TEAM\) return value/);
assert.match(stripeIntent, /StripePriceService\.resolveVerifiedPrice\(plan, interval\)/);
assert.match(embeddedCheckout, /intent\.plan === PLANS\.ENTERPRISE/);
assert.match(embeddedCheckout, /PaymentModeService\.getPaymentMode\(\)/);
assert.match(embeddedCheckout, /checkout\.sessions\.create\(/);
assert.match(embeddedCheckout, /mode: 'subscription'/);
assert.match(embeddedCheckout, /idempotencyKey:/);
assert.match(embeddedCheckout, /barbershop_id: tenant\.barbershopId/);
assert.match(embeddedCheckout, /allow_promotion_codes: allowPromotionCodes/);
assert.match(embeddedCheckout, /const checkoutAttemptId =/);
assert.match(embeddedCheckout, /checkoutAttemptId/);
assert.match(
  embeddedCheckout,
  /idempotencyKey: `checkout-elements:[^\n]*\$\{checkoutAttemptId\}/,
);
assert.ok(
  embeddedCheckout.includes(
    '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
  ) && embeddedCheckout.includes('CHECKOUT_INTENT_INVALID'),
  'Checkout attempts must use a validated UUID before reaching Stripe idempotency.',
);
assert.match(
  customCheckout,
  /const checkoutAttemptId = checkoutAttemptIdRef\.current/,
);
assert.match(
  customCheckout,
  /body: JSON\.stringify\(\{ checkoutToken, checkoutAttemptId \}\)/,
);
assert.match(
  embeddedCheckoutClient,
  /const checkoutAttemptId = crypto\.randomUUID\(\)/,
);
assert.match(
  embeddedCheckout,
  /allowPromotionCodes: session\.allow_promotion_codes === true/,
);
assert.match(
  embeddedCheckout,
  /\$\{allowPromotionCodes \? 'promotions' : 'no-promotions'\}/,
);
assert.match(customCheckout, /setAllowPromotionCodes\(body\.allowPromotionCodes === true\)/);
assert.match(customCheckout, /\{allowPromotionCodes \? \(/);
assert.match(
  customCheckout,
  /!allowPromotionCodes \|\|\s*checkoutState\.type !== 'success'/,
);
assert.match(customCheckout, /allowPromotionCodes=\{allowPromotionCodes\}/);
assert.ok(
  customCheckout.includes('sessionId: string') &&
    customCheckout.includes('/checkout/success?session_id=') &&
    customCheckout.includes("checkoutErrorUrl('confirmation_pending')") &&
    customCheckout.includes("errorType === 'validation_error'"),
  'Custom Checkout must route successful sessions to the session-aware success page and distinguish validation from payment outcomes.',
);
assert.ok(
  subscriptionRoute.includes('if (!complete || !paid || !subscriptionId)') &&
    subscriptionRoute.includes('checkoutStatus: session.status') &&
    subscriptionRoute.includes('status: 202'),
  'An incomplete or unpaid Checkout Session must never fall through to an older active subscription.',
);
assert.ok(
  checkoutSuccessPage.includes("subscriptionBody.checkoutStatus === 'expired'") &&
    checkoutSuccessPage.includes("redirectToCheckoutError('confirmation_pending')") &&
    checkoutSuccessPage.includes("params.get('legacy') === 'plan-change'") &&
    checkoutSuccessPage.includes('AccountShell'),
  'The success page must require a verified session (or an explicitly finalized legacy plan change), route pending sessions to error, and retain Silentra branding.',
);
assert.ok(
  billingPage.includes('/checkout/success?legacy=plan-change'),
  'Legacy plan-change success must use the explicitly finalized success state.',
);
assert.ok(
  checkoutErrorPage.includes("'payment_failed'") &&
    checkoutErrorPage.includes("'confirmation_pending'") &&
    checkoutErrorPage.includes('state.sessionId') &&
    checkoutErrorPage.includes('state.intent'),
  'The checkout error page must localize failure/pending states and provide safe session-aware recovery links.',
);
assert.ok(
  embeddedCheckoutClient.includes('/checkout/success?session_id=') &&
    !embeddedCheckoutClient.includes("router.push('/checkout/success')"),
  'Embedded Checkout must redirect with its exact session ID and must not claim success unconditionally.',
);

assert.match(prices, /!price\.active/);
assert.match(prices, /price\.type !== 'recurring'/);
assert.match(prices, /price\.currency\.toLowerCase\(\) !== 'eur'/);
assert.match(prices, /mappedPlan !== plan/);
assert.match(prices, /\[PLANS\.PRO\]: \{ month: 990, year: 9900 \}/);
assert.match(prices, /\[PLANS\.TEAM\]: \{ month: 1990, year: 19900 \}/);
assert.match(prices, /price\.unit_amount !== expectedAmount/);

assert.match(stripeServer, /getDeploymentEnvironment\(\)/);
assert.match(stripeServer, /deploymentEnvironment === 'preview' && isLiveSecret/);
assert.match(stripeServer, /deploymentEnvironment === 'production' && isTestSecret/);
assert.match(stripeServer, /publishableIsLive/);
assert.match(stripeServer, /publishableIsTest/);

assert.match(webhook, /constructEvent\(/);
assert.match(webhook, /claim_stripe_webhook_event/);
assert.match(webhook, /complete_stripe_webhook_event/);
assert.match(webhook, /fail_stripe_webhook_event/);
assert.match(webhook, /claimStatus === 'processing'[\s\S]*status: 409/);
assert.match(webhook, /processCheckoutSessionAsyncPaymentFailed/);
assert.match(webhook, /failure_reason: 'async_payment_failed'/);
// Tax ID collection is an existing checkout behavior and is intentionally
// outside this PR's payment-mode and Pro/Enterprise separation contract.
for (const event of [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.paid',
  'invoice.payment_failed',
]) {
  assert.ok(webhook.includes(event), `Missing Stripe webhook event: ${event}`);
}

const portalStart = portal.indexOf('static async createCustomerPortal(');
const portalEnd = portal.indexOf('static async cancelAtPeriodEnd(', portalStart);
assert.ok(portalStart >= 0 && portalEnd > portalStart);
const portalMethod = portal.slice(portalStart, portalEnd);
assert.match(portalMethod, /subscription\.payment_method !== 'STRIPE'/);
assert.match(portalMethod, /subscription\.stripe_subscription_id/);
assert.match(portalMethod, /subscription\.stripe_customer_id/);
assert.doesNotMatch(portalMethod, /getOrCreateCustomer/);

assert.match(billingHub, /subscription\?\.payment_method === 'STRIPE'/);
assert.match(billingHub, /\/api\/stripe\/customer-portal/);
assert.ok(
  billingPage.includes('/checkout/success?session_id=') &&
    billingPage.includes('/checkout/error?reason=confirmation_pending') &&
    /body\.success === true\s*&&\s*body\.stripeSubscriptionId/.test(billingPage),
  'Billing return redirects must verify the Stripe result before showing success.',
);
assert.ok(
  checkoutPage.includes('/checkout/success?session_id=') &&
    checkoutPage.includes('/checkout/error?reason=confirmation_pending'),
  'Legacy checkout return URLs must use the same verified success and error states.',
);

console.log('[STRIPE_BILLING_QA] admin-controlled mode, Pro-only checkout, price validation, webhook idempotency and Stripe-only portal passed.');
