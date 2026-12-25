'use client';

import { useMemo } from 'react';
import { useSubscription } from '@/hooks/useSubscription';
import {
  PLAN_FEATURES,
  type FeatureKey,
} from '@/lib/billing/plan-features';
import type { BillingPlan } from '@/types/stripe';

/**
 * Frontend feature access helper. Reuses useSubscription (server-resolved plan).
 * UI-only — the backend remains the source of truth for enforcement.
 */
export function useFeatureAccess() {
  const { plan, isPro, isBusiness, isTrial, loading, isAuthenticated, features: dynamicFeatures, featuresConfigured } =
    useSubscription();
  const resolvedPlan = plan as BillingPlan;

  const features = useMemo(
    () => featuresConfigured ? dynamicFeatures as FeatureKey[] : PLAN_FEATURES[resolvedPlan],
    [dynamicFeatures, featuresConfigured, resolvedPlan],
  );
  const featureSet = useMemo(() => new Set(features), [features]);
  const hasFeature = useMemo(
    () => (feature: FeatureKey): boolean => featureSet.has(feature),
    [featureSet],
  );

  return {
    plan: resolvedPlan,
    isPro,
    isBusiness,
    isTrial,
    loading,
    isAuthenticated,
    hasFeature,
    features,
  };
}
