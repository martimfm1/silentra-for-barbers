import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

function read(relative) {
  return fs.readFileSync(path.join(root, relative), 'utf8');
}

const requiredFiles = [
  'supabase/migrations/20261001190000_manual_payment_mode.sql',
  'supabase/migrations/20261003120000_harden_manual_payment_confirmation.sql',
  'supabase/migrations/20261109150000_allow_manual_renewal_after_expiry.sql',
  'services/billing/payment-mode.service.ts',
  'services/billing/manual-payment.service.ts',
  'lib/billing/manual-pricing.ts',
  'app/api/billing/subscribe/route.ts',
  'app/api/silentra-admin/payment-mode/route.ts',
  'app/api/silentra-admin/subscription-requests/route.ts',
  'app/api/silentra-admin/subscription-requests/[requestId]/route.ts',
  'app/api/cron/manual-subscriptions/route.ts',
  'supabase/migrations/20261006132715_manual_payment_documents.sql',
  'services/billing/manual-payment-document.ts',
  'services/billing/manual-payment-document.service.ts',
  'app/api/billing/documents/[documentId]/route.ts',
  'app/api/billing/history/route.ts',
];

for (const file of requiredFiles) {
  if (!fs.existsSync(path.join(root, file))) {
    throw new Error(`Missing required manual billing file: ${file}`);
  }
}

const migration = read(
  'supabase/migrations/20261001190000_manual_payment_mode.sql',
);
const confirmationMigration = read(
  'supabase/migrations/20261003120000_harden_manual_payment_confirmation.sql',
);
const renewalMigration = read(
  'supabase/migrations/20261109150000_allow_manual_renewal_after_expiry.sql',
);
const subscribe = read('app/api/billing/subscribe/route.ts');
const embedded = read('app/api/stripe/embedded-checkout/route.ts');
const modeService = read('services/billing/payment-mode.service.ts');
const stripeBillingService = read(
  'services/billing/barbershop-stripe.service.ts',
);
const manualService = read('services/billing/manual-payment.service.ts');
const pricingCard = read('components/billing/PricingCard.tsx');
const cron = read('app/api/cron/manual-subscriptions/route.ts');
const vercel = read('vercel.json');
const idleDispatchMigration = read(
  'supabase/migrations/20261218194851_gate_idle_worker_dispatch.sql',
);
const documentsMigration = read(
  'supabase/migrations/20261006132715_manual_payment_documents.sql',
);
const documentService = read(
  'services/billing/manual-payment-document.service.ts',
);
const paymentProofPdf = read('services/billing/manual-payment-document.ts');
const billingEmailTemplates = read('services/billing/email-templates.ts');
const billingHistory = read('app/api/billing/history/route.ts');
const billingHub = read('components/billing/BillingHub.tsx');
const resend = read('lib/email/resend.ts');
const manualPricing = read('lib/billing/manual-pricing.ts');
const subscribeRoute = read('app/api/billing/subscribe/route.ts');
const manualCheckoutRoute = read('app/api/billing/manual-checkout/route.ts');
const manualCheckoutPage = read('app/checkout/manual/page.tsx');
const stripeCheckoutIntent = read('app/api/stripe/checkout-intent/route.ts');
const manualCheckoutUi = read('components/billing/manual-checkout.tsx');
const pricingSection = read('components/hero/pricing-section.tsx');
const billingSummary = read('app/api/stripe/billing-summary/route.ts');
const pricingCardSource = read('components/billing/PricingCard.tsx');

const checks = [
  [
    'Default payment mode is MANUAL',
    modeService.includes("DEFAULT_PAYMENT_MODE: PaymentMode = 'MANUAL'"),
  ],
  [
    'Persistent payment_mode row exists',
    migration.includes("values ('payment_mode', 'MANUAL')"),
  ],
  [
    'Manual request history exists',
    migration.includes(
      'create table if not exists public.subscription_requests',
    ),
  ],
  [
    'Manual request is service-role controlled',
    migration.includes(
      'alter table public.subscription_requests enable row level security',
    ),
  ],
  [
    'Manual payment link is URL validated',
    manualService.includes("parsed.protocol !== 'https:'"),
  ],
  [
    'Manual price is server resolved',
    manualService.includes('getManualPrice(input.plan, interval)'),
  ],
  [
    'Manual Pro and Equipa annual prices include the two-month discount while Enterprise keeps its configured annual pricing',
    manualPricing.includes("interval === 'year'") &&
      manualPricing.includes('  pro: 99,') &&
      manualPricing.includes('  team: 199,') &&
      manualPricing.includes("year: 'MANUAL_PRICE_TEAM_YEARLY_EUR'") &&
      manualPricing.includes("year: 'MANUAL_PRICE_PRO_YEARLY_EUR'") &&
      manualPricing.includes("year: 'MANUAL_PRICE_ENTERPRISE_YEARLY_EUR'"),
  ],
  [
    'Manual annual checkout keeps the signed year interval from plan selection',
    subscribeRoute.includes('createCheckoutIntent(') &&
      subscribeRoute.includes('plan,\n        interval,') &&
      manualCheckoutRoute.includes('billingInterval: intent.interval'),
  ],
  [
    'Existing manual subscribers can select a different interval on the same plan',
    pricingCardSource.includes("subscription?.payment_method !== 'MANUAL'") &&
      pricingCardSource.includes(
        'currentBillingInterval === billingInterval',
      ) &&
      manualCheckoutRoute.includes(
        'getLatestActivatedRequestForSubscription',
      ) &&
      manualService.includes(".in('status', ['PAID', 'TRIAL'])") &&
      manualCheckoutRoute.includes(
        'currentPaidRequest.billing_interval === intent.interval',
      ),
  ],
  [
    'Manual interval changes are scheduled as renewals instead of replacing paid time',
    manualCheckoutRoute.includes("? 'CHANGE'") &&
      manualCheckoutRoute.includes(": 'RENEWAL'") &&
      renewalMigration.includes("v_request.request_type = 'RENEWAL'") &&
      renewalMigration.includes('v_start := v_subscription.current_period_end'),
  ],
  [
    'Manual annual activation grants a full year and preserves the request interval',
    renewalMigration.includes("when 'year' then v_start + interval '1 year'") &&
      renewalMigration.includes('billing_interval'),
  ],
  [
    'Manual annual pricing is visible and disclosed as paid upfront without automatic renewal',
    pricingSection.includes(
      'O valor anual é pago antecipadamente e garante 12 meses de acesso.',
    ) &&
      manualCheckoutUi.includes('cobre 12 meses') &&
      manualCheckoutUi.includes('Não existe renovação nem cobrança automática'),
  ],
  [
    'Billing summary exposes the manual annual interval for dashboard display',
    billingSummary.includes('getLatestActivatedRequestForSubscription') &&
      billingSummary.includes('manualRequest?.billing_interval ?? null') &&
      billingHub.includes('Faturação anual') &&
      billingHub.includes('Acesso até'),
  ],
  [
    'Manual mode never enters Stripe creation branch',
    (() => {
      const start = subscribe.indexOf('if (useManualFlow)');
      const end = subscribe.indexOf(
        '// The Stripe price is resolved and validated exclusively on the server.',
      );
      return (
        start >= 0 &&
        end > start &&
        !subscribe.slice(start, end).includes('getStripeClient')
      );
    })(),
  ],
  [
    'Enterprise always uses manual billing even when the global mode is Stripe',
    subscribe.includes('plan === PLANS.ENTERPRISE') &&
      subscribe.includes("existingPaymentMethod === 'STRIPE'") &&
      subscribe.includes('coordenar o fim da subscrição Stripe') &&
      manualCheckoutPage.includes(
        "mode !== 'MANUAL' && intent.plan !== 'enterprise'",
      ) &&
      manualCheckoutRoute.includes(
        "mode !== 'MANUAL' && plan !== PLANS.ENTERPRISE",
      ),
  ],
  [
    'Stripe self-service checkout accepts Pro and Equipa, never Enterprise',
    stripeCheckoutIntent.includes(
      'if (value === PLANS.PRO || value === PLANS.TEAM) return value',
    ) && embedded.includes('if (intent.plan === PLANS.ENTERPRISE)'),
  ],
  [
    'Stripe checkout is server blocked in manual mode',
    embedded.includes('PAYMENT_MODE_STRIPE_DISABLED'),
  ],
  [
    'Customer Portal requires an existing Stripe subscription and never creates a customer for manual billing',
    (() => {
      const start = stripeBillingService.indexOf(
        'static async createCustomerPortal(',
      );
      const end = stripeBillingService.indexOf(
        'static async cancelAtPeriodEnd(',
        start,
      );
      const method =
        start >= 0 && end > start ? stripeBillingService.slice(start, end) : '';
      return (
        method.includes("subscription.payment_method !== 'STRIPE'") &&
        method.includes('subscription.stripe_subscription_id') &&
        method.includes('subscription.stripe_customer_id') &&
        !method.includes('getOrCreateCustomer')
      );
    })(),
  ],
  [
    'Manual active subscriptions are isolated from Stripe',
    embedded.includes('existingIsManual'),
  ],
  [
    'PricingCard does not accept Stripe priceId',
    !pricingCard.includes('priceId'),
  ],
  ['Manual expiry cron exists', cron.includes('expire_manual_subscriptions')],
  [
    'Manual expiry is scheduled by Supabase Cron without an idle Vercel invocation',
    idleDispatchMigration.includes(
      'silentra-subscription-expiry-notifications',
    ) &&
      idleDispatchMigration.includes('public.expire_manual_subscriptions()') &&
      !vercel.includes('/api/cron/manual-subscriptions'),
  ],
  [
    'Legacy admin console redirects to the current command center and manual-payment operations remain visible',
    read('app/silentra-admin/console/page.tsx').includes(
      "redirect('/silentra-admin')",
    ) &&
      read('app/_silentra-admin/command-center.tsx').includes(
        'openPaymentRequests',
      ) &&
      read('app/_silentra-admin/command-center.tsx').includes(
        'manualRevenue30d',
      ),
  ],
  [
    'Admin email carries request deep link',
    manualService.includes('request_id') && manualService.includes('adminUrl'),
  ],
  [
    'Billing summary reads payment_method',
    read('app/api/stripe/billing-summary/route.ts').includes(
      'payment_method,',
    ) && read('app/api/stripe/billing-summary/route.ts').includes('updated_at'),
  ],
  [
    'Manual cancellation is server-side',
    read('services/billing/barbershop-stripe.service.ts').includes(
      'MANUAL_SUBSCRIPTION_CANCELLATION_REQUESTED',
    ),
  ],
  [
    'Manual cancellation API keeps CSRF protection',
    read(
      'app/api/silentra-admin/subscription-requests/[requestId]/route.ts',
    ).includes('assertSameOrigin'),
  ],
  [
    'Manual confirmation RPC hardening is tracked',
    confirmationMigration.includes('USER_SUBSCRIPTION_TENANT_CONFLICT') &&
      confirmationMigration.includes("notify pgrst, 'reload schema'"),
  ],
  [
    'Expired manual subscriptions can be renewed without relaxing plan changes',
    renewalMigration.includes("v_request.request_type = 'RENEWAL'") &&
      renewalMigration.includes("v_request.request_type = 'CHANGE'") &&
      renewalMigration.includes("v_subscription.payment_method <> 'MANUAL'") &&
      renewalMigration.includes(
        "v_subscription.plan = 'free'::public.subscription_plan",
      ),
  ],
  [
    'Manual payment documents are idempotent',
    documentsMigration.includes('manual_request_id uuid not null unique') &&
      documentsMigration.includes('create_manual_payment_document'),
  ],
  [
    'Manual receipt PDF contains a clear confirmation state and document reference',
    paymentProofPdf.includes('PAGAMENTO CONFIRMADO') &&
      paymentProofPdf.includes('document.document_number') &&
      paymentProofPdf.includes('formatDate(document.issued_at)') &&
      paymentProofPdf.includes('Europe/Lisbon'),
  ],
  [
    'Manual receipt PDF displays customer and barbershop billing details',
    paymentProofPdf.includes('Dados do cliente') &&
      paymentProofPdf.includes('Barbearia: ') &&
      paymentProofPdf.includes('NIF / ID fiscal: ') &&
      paymentProofPdf.includes('customer_address_line1'),
  ],
  [
    'Manual receipt does not infer or present a VAT rate or exemption',
    !paymentProofPdf.includes('Impostos / IVA') &&
      paymentProofPdf.includes('não substitui a fatura ou o recibo fiscal'),
  ],
  [
    'Manual receipt email summarizes the confirmed payment',
    billingEmailTemplates.includes(
      "['Barbearia', context.barbershopName || '—']",
    ) &&
      billingEmailTemplates.includes(
        "['Método', 'Pagamento manual validado pela Silentra']",
      ) &&
      billingEmailTemplates.includes(
        "['Total confirmado', money(context.price, context.currency)]",
      ),
  ],
  [
    'Manual receipt PDF generation exists',
    documentService.includes('generateManualPaymentReceiptPdf'),
  ],
  [
    'Manual receipt email has PDF attachment',
    documentService.includes('attachments:') &&
      /attachments:\s*input\.attachments\.map/.test(resend),
  ],
  [
    'Manual receipt resend endpoint exists',
    read('app/api/billing/documents/[documentId]/route.ts').includes(
      'ManualPaymentDocumentService.sendReceipt',
    ),
  ],
  [
    'Billing history authenticates the barbershop owner',
    billingHistory.includes('getCurrentUser(request)') &&
      billingHistory.includes('barbershop.created_by !== user.id'),
  ],
  [
    'Billing history exposes localized status codes and Stripe hosted invoice links',
    billingHistory.includes("status_code: 'paid'") &&
      billingHistory.includes("status_code: invoice.status ?? 'issued'") &&
      billingHistory.includes(
        'hosted_invoice_url: invoice.hosted_invoice_url ?? null',
      ),
  ],
  [
    'Billing history UI shows document number and supports Stripe hosted invoice fallback',
    billingHub.includes('invoice.document_number') &&
      billingHub.includes('invoice.hosted_invoice_url') &&
      billingHub.includes("t('billingHub.downloadProof')") &&
      billingHub.includes("t('billingHub.viewInvoice')"),
  ],
  [
    'Billing history combines Stripe invoices and manual documents',
    billingHistory.includes("from('billing_documents')") &&
      billingHistory.includes('stripe.invoices.list') &&
      billingHub.includes("fetch('/api/billing/history'") &&
      billingHub.includes("t('billingHub.manualReceipt')") &&
      billingHub.includes("fetch('/api/billing/history'"),
  ],
  [
    'Billing history scopes manual documents to the owner and barbershop',
    billingHistory.includes(".eq('barbershop_id', barbershopId)") &&
      billingHistory.includes(".eq('user_id', user.id)") &&
      billingHistory.includes('/api/billing/documents/'),
  ],
  [
    'Billing history does not create Stripe customers when read',
    !billingHistory.includes('getOrCreateCustomer') &&
      billingHistory.includes('stripeCustomerId'),
  ],
];

for (const [name, passed] of checks) {
  console.log(`${passed ? 'PASS' : 'FAIL'} ${name}`);
  if (!passed) process.exitCode = 1;
}

if (process.exitCode) {
  throw new Error(
    `Manual payment contract checks failed: ${checks
      .filter(([, passed]) => !passed)
      .map(([name]) => name)
      .join(', ')}`,
  );
}

console.log(`Manual payment contract checks passed: ${checks.length} checks.`);
