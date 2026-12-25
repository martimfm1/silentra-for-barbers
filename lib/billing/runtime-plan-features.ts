import { createAdminClient } from '@/lib/supabase/admin';
import {
  getPlanFeatures,
  getPlanLimit,
  hasPlanFeature,
  type FeatureKey,
  type PlanLimitKey,
} from '@/lib/billing/plan-features';
import type { BillingPlan } from '@/types/stripe';

const LEGACY_FEATURE_KEYS: Record<string, FeatureKey> = {
  professionals: 'team_management',
  analytics: 'advanced_analytics',
};

function canonicalFeature(feature: FeatureKey): FeatureKey {
  return LEGACY_FEATURE_KEYS[feature] ?? feature;
}

export async function hasBarbershopPlanFeature(
  barbershopId: string | null,
  plan: BillingPlan,
  feature: FeatureKey,
): Promise<boolean> {
  if (!barbershopId) return hasPlanFeature(plan, feature);
  const { data, error } = await createAdminClient().rpc(
    'platform_plan_has_feature',
    { p_barbershop_id: barbershopId, p_feature_key: canonicalFeature(feature) },
  );
  if (error) {
    console.error('[PLAN_FEATURE_PROFILE_LOOKUP]', error.code ?? 'UNKNOWN');
    return hasPlanFeature(plan, feature);
  }
  return data === true;
}

export async function getBarbershopPlanFeatures(
  barbershopId: string | null,
  plan: BillingPlan,
): Promise<readonly FeatureKey[]> {
  if (!barbershopId) return getPlanFeatures(plan);
  const { data, error } = await createAdminClient()
    .from('platform_plan_profile_features')
    .select('feature_key')
    .eq('tier', plan)
    .eq('enabled', true);
  if (error) {
    console.error('[PLAN_FEATURES_PROFILE_LOOKUP]', error.code ?? 'UNKNOWN');
    return getPlanFeatures(plan);
  }
  return (data ?? []).map((row) => row.feature_key as FeatureKey);
}

export async function getBarbershopPlanLimit(
  barbershopId: string | null,
  plan: BillingPlan,
  limit: PlanLimitKey,
): Promise<number> {
  if (!barbershopId) return getPlanLimit(plan, limit);
  const { data, error } = await createAdminClient()
    .from('platform_plan_profile_limits')
    .select('limit_value')
    .eq('tier', plan)
    .eq('limit_key', limit)
    .maybeSingle();
  if (error) {
    console.error('[PLAN_LIMIT_PROFILE_LOOKUP]', error.code ?? 'UNKNOWN');
    return getPlanLimit(plan, limit);
  }
  if (!data) return getPlanLimit(plan, limit);
  return data.limit_value === null ? Number.POSITIVE_INFINITY : Number(data.limit_value);
}
