import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  getNewYear2027CampaignStatus,
  isNewYear2027CampaignActive,
  NEW_YEAR_2027_PRO_CAMPAIGN,
} from '../../lib/billing/new-year-2027-campaign';

assert.equal(NEW_YEAR_2027_PRO_CAMPAIGN.promotionalMonthlyPrice, 4.95);
assert.equal(NEW_YEAR_2027_PRO_CAMPAIGN.regularMonthlyPrice, 9.9);
assert.equal(NEW_YEAR_2027_PRO_CAMPAIGN.promotionalCycles, 3);
// Europe/Lisbon boundaries: the promotion is inclusive through 15 January.
assert.equal(
  getNewYear2027CampaignStatus(new Date('2026-12-31T23:59:59.000Z')),
  'scheduled',
);
assert.equal(
  getNewYear2027CampaignStatus(new Date('2027-01-01T00:00:00.000Z')),
  'active',
);
assert.equal(
  getNewYear2027CampaignStatus(new Date('2027-01-15T23:59:59.000Z')),
  'active',
);
assert.equal(
  getNewYear2027CampaignStatus(new Date('2027-01-16T00:00:00.000Z')),
  'ended',
);

// Verify timezone conversion around midnight in mainland Portugal.
assert.equal(
  isNewYear2027CampaignActive(new Date('2027-01-01T00:30:00.000Z')),
  true,
);
assert.equal(
  isNewYear2027CampaignActive(new Date('2027-01-16T00:30:00.000Z')),
  false,
);

console.log('New Year 2027 campaign date-boundary checks passed.');

const read = (file: string) =>
  fs.readFileSync(path.join(process.cwd(), file), 'utf8');
const manualService = read('services/billing/manual-payment.service.ts');
const checkoutPage = read('app/checkout/manual/page.tsx');
const checkoutUi = read('components/billing/manual-checkout.tsx');
const pricingSection = read('components/hero/pricing-section.tsx');
const adminConsole = read('app/_silentra-admin/platform-admin-console.tsx');
const adminCommandCenter = read('app/_silentra-admin/command-center.tsx');
const campaignApi = read('app/api/silentra-admin/new-year-2027-campaign/route.ts');
const campaignSettings = read('services/billing/new-year-2027-campaign.service.ts');
const requiredCodeMigration = read('supabase/migrations/20261228160000_new_year_2027_required_promotion_code.sql');
const billingHub = read('components/billing/BillingHub.tsx');
const pricesApi = read('app/api/stripe/prices/route.ts');
const stripeCheckout = read('app/api/stripe/embedded-checkout/route.ts');
const stripeWebhook = read('app/api/stripe/webhook/route.ts');
const migration = read(
  'supabase/migrations/20261227120000_new_year_2027_manual_campaign.sql',
);
const campaignPricingMigration = read(
  'supabase/migrations/20261228202217_align_new_year_2027_discount_to_50_percent.sql',
);

assert.ok(
  campaignPricingMigration.includes('v_request.price <> 4.95') &&
    campaignPricingMigration.includes('v_request.discount_amount <> 4.95'),
  'Database campaign confirmation must validate the exact 50% promotional price.',
);
const billingEmails = read('services/billing/email-templates.ts');
const manualPromotionRoute = read('app/api/billing/manual-promotion/route.ts');

assert.ok(
  manualService.includes('getNewYear2027CampaignOffer') &&
    manualService.includes('campaign_id: campaignId') &&
    manualService.includes('campaign_cycle: campaignCycle'),
  'Manual checkout must price and persist the campaign entitlement server-side.',
);
assert.ok(
  manualService.includes('new_year_2027_promotional_cycles_paid') &&
    manualService.includes('promotionalCycles'),
  'Manual renewals must stop the discount after three paid cycles.',
);
assert.ok(
  manualService.includes(".from('customers')") &&
    manualService.includes(".from('barbershop_billing_accounts')") &&
    manualService.includes('stripe_subscription_id') &&
    manualService.includes('hasExistingPaidPlanRecord') &&
    manualService.includes('hasExistingStripeSubscription') &&
    manualService.includes('hasPreviousCampaignEntitlement') &&
    manualService.includes('subscription?.some((record) => record.plan !== PLANS.FREE)') &&
    manualService.includes('history?.length') &&
    manualService.includes('billingAccount?.length') &&
    manualService.includes(".from('barbershop_plan_assignments')") &&
    manualService.includes('planAssignment?.length'),
  'Existing manual, legacy Stripe and billing-account history must be excluded from new-customer eligibility.',
);
assert.ok(
  migration.includes('previous_request.status in (\'PAID\', \'TRIAL\', \'EXPIRED\')') &&
    migration.includes('prior_subscription.user_id = v_request.user_id') &&
    migration.includes('legacy_customer.user_id') &&
    migration.includes('billing_account.billing_owner_user_id'),
  'Payment confirmation must independently recheck new-customer eligibility in the database.',
);
assert.ok(
  billingEmails.includes('Ciclo ${context.campaignCycle} de 3') &&
    manualService.includes('campaignCycle: row.campaign_cycle'),
  'Payment emails must disclose the campaign cycle and regular price.',
);
assert.ok(
  !checkoutPage.includes('getNewYear2027CampaignOffer') &&
    checkoutPage.includes('campaignCodeAvailable') &&
    checkoutPage.includes('quoteManualPrice(intent.plan, intent.interval)') &&
    checkoutUi.includes('campaignCodeAvailable') &&
    checkoutUi.includes('NEW2027') &&
    checkoutUi.includes('3 pagamentos') &&
    checkoutUi.includes('9,90 €/mês'),
  'Checkout must require NEW2027 and disclose the three promotional payments and regular renewal price.',
);
assert.ok(
  pricesApi.includes('isNewYear2027CampaignActive') &&
    pricesApi.includes("if (paymentMode === 'MANUAL')") &&
    pricesApi.includes('active: false') &&
    pricingSection.includes("paymentMode === 'MANUAL'") &&
    pricingSection.includes('NEW_YEAR_2027_PRO_CAMPAIGN.headline') &&
    pricingSection.includes('priceNote='),
  'The campaign must be advertised only in manual mode, with the approved headline and renewal terms.',
);
assert.ok(
  manualService.includes('promotionCode.trim().toUpperCase() !== NEW_YEAR_2027_PROMOTION_CODE') &&
    manualService.includes('isNewYear2027CampaignEnabled()') &&
    requiredCodeMigration.includes("upper(btrim(coalesce(promotion_code, ''))) = 'NEW2027'") &&
    requiredCodeMigration.includes('guard_new_year_2027_first_cycle_assignment'),
  'NEW2027 must be required, admin-controlled, and enforced by a database constraint.',
);
assert.ok(
  campaignApi.includes("'NEW2027'") &&
    campaignApi.includes('setNewYear2027CampaignEnabled') &&
    campaignSettings.includes("value: enabled ? 'enabled' : 'disabled'"),
  'The campaign activation setting must be persisted and restricted to platform admins.',
);
assert.ok(
  adminCommandCenter.includes("id: 'promotions'") &&
    /fetch\(\s*'\/api\/silentra-admin\/new-year-2027-campaign'/.test(adminCommandCenter) &&
    adminCommandCenter.includes('Ativar campanha'),
  'The real Silentra Admin command centre must expose the campaign activation control.',
);

assert.ok(
  stripeCheckout.includes("from('barbershop_billing_accounts')") &&
    stripeCheckout.includes("from('customers')") &&
    stripeCheckout.includes("from('barbershop_plan_assignments')") &&
    stripeCheckout.includes('Boolean(existing) ||') &&
    stripeCheckout.includes('getOrCreateCustomer(user.id)') &&
    read('services/billing/billing.service.ts').includes("from('customers')") &&
    read('services/billing/billing.service.ts').includes("from('barbershop_plan_assignments')"),
  'TRIALPRO eligibility must reject legacy customer, billing-account, paid-plan and Stripe history before creating a new Stripe customer.',
);

assert.ok(
  !stripeCheckout.includes('new-year-2027-pro') &&
    !stripeCheckout.includes('NEW_YEAR_2027_PRO_CAMPAIGN') &&
    !stripeCheckout.includes('coupons.create') &&
    stripeCheckout.includes('allow_promotion_codes:') &&
    stripeCheckout.includes('requestedPlan === PLANS.PRO') &&
    stripeCheckout.includes("intent.interval === 'month'"),
  'The New Year campaign must never create or apply a Stripe coupon.',
);
assert.ok(
  !stripeWebhook.includes('new-year-2027-pro') &&
    !stripeWebhook.includes('new_year_2027_promotional_cycles_paid'),
  'Stripe webhooks must not grant or advance the manual campaign entitlement.',
);
assert.ok(
  adminConsole.includes("campaign_id?: string | null") &&
    adminConsole.includes('request.campaign_cycle') &&
    adminConsole.includes('selectedRequest.campaign_cycle'),
  'Platform admins must be able to identify campaign requests and their cycle.',
);
assert.ok(
  billingHub.includes("subscription?.new_year_2027_campaign_id === 'new-year-2027-pro'") &&
    billingHub.includes('new_year_2027_promotional_cycles_paid') &&
    billingHub.includes("manualRequest?.campaignId === 'new-year-2027-pro'") &&
    read('hooks/useSubscription.ts').includes('campaignId: json.manualRequest.campaign_id'),
  'The billing dashboard must disclose the remaining promotional cycles and normal renewal price.',
);
assert.ok(
  migration.includes('new_year_2027_promotional_cycles_paid') &&
    migration.includes('NEW_YEAR_CAMPAIGN_CYCLE_INVALID') &&
    migration.includes('v_request.campaign_cycle'),
  'Database confirmation must atomically validate and advance paid campaign cycles.',
);

console.log('New Year 2027 manual campaign integration checks passed.');

assert.ok(
  requiredCodeMigration.includes("values ('new_year_2027_campaign', 'enabled'") &&
    manualPromotionRoute.includes('isNewYear2027CampaignEnabled()') &&
    manualPromotionRoute.includes('isNewYear2027CampaignActive()') &&
    manualPromotionRoute.includes('A oferta TRIALPRO de 14 dias regressa após terminar a campanha NEW2027.'),
  'The New Year campaign must be pre-activated and suppress TRIALPRO only while the campaign is enabled and within its date window.',
);
assert.ok(
  getNewYear2027CampaignStatus(new Date('2027-01-16T12:00:00.000Z')) === 'ended' &&
    manualPromotionRoute.includes('NEW_MEMBER_PRO_PROMOTION_CODE'),
  'After 15 January, the New Year offer must expire and the existing TRIALPRO flow must be available again.',
);
