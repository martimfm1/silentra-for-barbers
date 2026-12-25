import { createAdminClient } from '@/lib/supabase/admin';
import {
  getPlanFeatures,
  getPlanLimit,
  hasPlanFeature,
  type FeatureKey,
  type PlanLimitKey,
} from '@/lib/billing/plan-features';
import type { BillingPlan } from '@/types/stripe';

export async function hasBarbershopPlanFeature(
  barbershopId: string | null,
  plan: BillingPlan,
  feature: FeatureKey,
): Promise<boolean> {
  if (!barbershopId) return hasPlanFeature(plan, feature);
  const { data, error } = await createAdminClient().rpc(
    'platform_plan_has_feature',
    { p_barbershop_id: barbershopId, p_feature_key: feature },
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
  const { data, error } = await createAdminClient().rpc(
    'platform_plan_get_limit',
    { p_barbershop_id: barbershopId, p_limit_key: limit },
  );
  if (error) {
    console.error('[PLAN_LIMIT_PROFILE_LOOKUP]', error.code ?? 'UNKNOWN');
    return getPlanLimit(plan, limit);
  }
  return data === null ? Number.POSITIVE_INFINITY : Number(data);
}
