'use client';

import {
  getPlanShortName,
  planIncludes,
  type PaidPlan,
} from '@/lib/billing/plan-tiers';
import { Crown } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import {
  getMinimumPlanForFeature,
  type FeatureKey,
} from '@/lib/billing/plan-features';
import { cn } from '@/lib/utils';

type FeaturePlanBadgeProps = {
  className?: string;
} & (
  | { feature: FeatureKey; minimumPlan?: never }
  | { feature?: never; minimumPlan: PaidPlan }
);

export function FeaturePlanBadge({
  feature,
  minimumPlan: explicitMinimumPlan,
  className,
}: FeaturePlanBadgeProps) {
  const { locale } = useLanguage();
  const { plan, loading } = useFeatureAccess();
  const minimumPlan = feature
    ? getMinimumPlanForFeature(feature)
    : explicitMinimumPlan;

  if (!minimumPlan || loading) return null;

  // Show the badge only when the current subscription does not include the feature.
  if (planIncludes(plan, minimumPlan)) return null;

  const isEnterprise = minimumPlan === 'enterprise';
  const planLabel = getPlanShortName(minimumPlan, locale);
  const accessibleLabel =
    locale === 'en'
      ? `${planLabel} plan required`
      : `Requer o plano ${planLabel}`;

  return (
    <span
      role="note"
      title={accessibleLabel}
      aria-label={accessibleLabel}
      data-plan-badge={minimumPlan}
      className={cn(
        'inline-flex min-h-6 w-fit shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold leading-none tracking-normal normal-case',
        isEnterprise
          ? 'border-white/10 bg-[#202020] text-zinc-300 dark:text-zinc-200'
          : 'border-emerald-600/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
        className,
      )}
    >
      <Crown className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{planLabel}</span>
    </span>
  );
}
