import type { PaidPlan } from '@/lib/billing/plan-tiers';

export type ManualBillingInterval = 'month' | 'year';

type ManualPrice = {
  plan: PaidPlan;
  interval: ManualBillingInterval;
  unitAmount: number;
  currency: 'EUR';
};

const ENV_PRICE_KEYS = {
  pro: {
    month: 'MANUAL_PRICE_PRO_MONTHLY_EUR',
    year: 'MANUAL_PRICE_PRO_YEARLY_EUR',
  },
  team: {
    month: 'MANUAL_PRICE_TEAM_MONTHLY_EUR',
    year: 'MANUAL_PRICE_TEAM_YEARLY_EUR',
  },
  enterprise: {
    month: 'MANUAL_PRICE_ENTERPRISE_MONTHLY_EUR',
    year: 'MANUAL_PRICE_ENTERPRISE_YEARLY_EUR',
  },
} as const;

const DEFAULT_MANUAL_MONTHLY_PRICES: Record<PaidPlan, number> = {
  pro: 9.9,
  team: 19.9,
  enterprise: 29.9,
};

/** Yearly prices with two months off. Other plans pay twelve months. */
const DEFAULT_MANUAL_YEARLY_PRICES: Partial<Record<PaidPlan, number>> = {
  pro: 99,
  team: 199,
};

function defaultManualPrice(
  plan: PaidPlan,
  interval: ManualBillingInterval,
): number {
  const monthly =
    resolveEnvironmentPrice(plan, 'month') ??
    DEFAULT_MANUAL_MONTHLY_PRICES[plan];

  // Annual manual billing is paid upfront and covers 12 months.
  return interval === 'year'
    ? (DEFAULT_MANUAL_YEARLY_PRICES[plan] ?? Number((monthly * 12).toFixed(2)))
    : monthly;
}

function resolveEnvironmentPrice(
  plan: PaidPlan,
  interval: ManualBillingInterval,
): number | null {
  const key =
    ENV_PRICE_KEYS[plan][
      interval as keyof (typeof ENV_PRICE_KEYS)[typeof plan]
    ];
  const raw = process.env[key];
  if (!raw?.trim()) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function getManualPrice(
  plan: PaidPlan,
  interval: ManualBillingInterval = 'month',
): ManualPrice | null {
  const configured = resolveEnvironmentPrice(plan, interval);
  const unitAmount = configured ?? defaultManualPrice(plan, interval);

  return {
    plan,
    interval,
    unitAmount,
    currency: 'EUR',
  };
}

export function getManualPrices(): ManualPrice[] {
  const result: ManualPrice[] = [];
  for (const plan of ['pro', 'team', 'enterprise'] as const) {
    for (const interval of ['month', 'year'] as const) {
      const price = getManualPrice(plan, interval);
      if (price) result.push(price);
    }
  }
  return result;
}

export function formatManualPrice(
  plan: PaidPlan,
  interval: ManualBillingInterval = 'month',
): string {
  const price = getManualPrice(plan, interval);
  if (!price) return 'Indisponível';
  return new Intl.NumberFormat('pt-PT', {
    style: 'currency',
    currency: price.currency,
    minimumFractionDigits: 2,
  }).format(price.unitAmount);
}
