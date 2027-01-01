import { PLANS, type BillingPlan } from '@/lib/stripe/constants';

export type PaidPlan = Exclude<BillingPlan, 'free'>;

/** Every plan, from the smallest to the largest. Each one includes the previous. */
export const PLAN_ORDER: readonly BillingPlan[] = [
  PLANS.FREE,
  PLANS.PRO,
  PLANS.TEAM,
  PLANS.ENTERPRISE,
];

export const PLAN_SHORT_NAMES: Record<BillingPlan, string> = {
  free: 'Free',
  pro: 'Pro',
  team: 'Equipa',
  enterprise: 'Enterprise',
};

const PLAN_SHORT_NAMES_EN: Record<BillingPlan, string> = {
  ...PLAN_SHORT_NAMES,
  team: 'Team',
};

export function getPlanShortName(
  plan: BillingPlan,
  locale: string = 'pt',
): string {
  return (locale === 'en' ? PLAN_SHORT_NAMES_EN : PLAN_SHORT_NAMES)[plan];
}

export function isPaidPlan(plan: unknown): plan is PaidPlan {
  return plan === PLANS.PRO || plan === PLANS.TEAM || plan === PLANS.ENTERPRISE;
}

/** Any value that is not a known paid plan resolves to Free. */
export function normalizePlan(value: unknown): BillingPlan {
  const plan = String(value ?? '').toLowerCase();
  return isPaidPlan(plan) ? plan : PLANS.FREE;
}

export function planIncludes(
  plan: BillingPlan | null | undefined,
  minimum: BillingPlan,
): boolean {
  return PLAN_ORDER.indexOf(plan ?? PLANS.FREE) >= PLAN_ORDER.indexOf(minimum);
}
