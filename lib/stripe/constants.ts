export const STRIPE_API_VERSION = '2026-12-16.endive' as const;

export const PLANS = {
  FREE: 'free',
  PRO: 'pro',
  TEAM: 'team',
  ENTERPRISE: 'enterprise',
} as const;

export type BillingPlan = (typeof PLANS)[keyof typeof PLANS];
export type CheckoutPlan = Exclude<BillingPlan, typeof PLANS.FREE>;
export type CheckoutInterval = 'month' | 'year';

const configuredPrices: Array<
  [BillingPlan, CheckoutInterval, string | undefined]
> = [
  [PLANS.PRO, 'month', process.env.STRIPE_PRICE_PRO_MONTHLY],
  [PLANS.PRO, 'year', process.env.STRIPE_PRICE_PRO_YEARLY],
  [PLANS.TEAM, 'month', process.env.STRIPE_PRICE_TEAM_MONTHLY],
  [PLANS.TEAM, 'year', process.env.STRIPE_PRICE_TEAM_YEARLY],
  [PLANS.ENTERPRISE, 'month', process.env.STRIPE_PRICE_ENTERPRISE_MONTHLY],
  [PLANS.ENTERPRISE, 'year', process.env.STRIPE_PRICE_ENTERPRISE_YEARLY],
] as const;

export const PRICE_ID_TO_PLAN = new Map<string, BillingPlan>();
for (const [plan, , priceId] of configuredPrices) {
  if (priceId) PRICE_ID_TO_PLAN.set(priceId, plan);
}

export function configuredPriceIdFor(
  plan: CheckoutPlan,
  interval: CheckoutInterval = 'month',
): string | undefined {
  return configuredPrices.find(
    ([configuredPlan, configuredInterval, priceId]) =>
      configuredPlan === plan && configuredInterval === interval && priceId,
  )?.[2];
}

export function intervalForPriceId(
  priceId: string | null | undefined,
): CheckoutInterval | null {
  if (!priceId) return null;
  return (
    configuredPrices.find(
      ([, , configuredPriceId]) => configuredPriceId === priceId,
    )?.[1] ?? null
  );
}

// TRIALPRO grants a 14-day Stripe subscription trial to eligible new Pro accounts.
export const TRIAL_PERIOD_DAYS = 14;
export const NEW_MEMBER_PRO_PROMOTION_CODE = 'TRIALPRO' as const;

export function planForPrice(priceId: string): BillingPlan | undefined {
  return PRICE_ID_TO_PLAN.get(priceId);
}
