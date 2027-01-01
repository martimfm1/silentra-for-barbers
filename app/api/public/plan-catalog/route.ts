import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { createAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function GET__unobserved() {
  try {
    const admin = createAdminClient();
    const { data: plans, error } = await admin
      .from('platform_plan_catalog')
      .select('id,slug,name,description,tier,pricing_mode,monthly_price_eur,yearly_price_eur,is_system,characteristics_configured,display_order')
      .eq('is_public', true)
      .eq('is_active', true)
      .is('archived_at', null)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (error) throw error;

    const [profileFeaturesResult, limitsResult] = await Promise.all([
      admin
        .from('platform_plan_profile_features')
        .select('tier,feature_key,enabled'),
      admin
        .from('platform_plan_profile_limits')
        .select('tier,limit_key,limit_value'),
    ]);
    if (profileFeaturesResult.error) throw profileFeaturesResult.error;
    if (limitsResult.error) throw limitsResult.error;

    const planIds = (plans ?? []).map((plan) => plan.id);
    const characteristicsResult = planIds.length
      ? await admin
          .from('platform_plan_characteristics')
          .select('id,plan_id,label,description,feature_key,included,display_order')
          .in('plan_id', planIds)
          .order('display_order', { ascending: true })
      : { data: [], error: null };
    if (characteristicsResult.error) throw characteristicsResult.error;

    const characteristics = characteristicsResult.data ?? [];
    const offers = (plans ?? []).map((plan) => {
      const rows = characteristics.filter((item) => item.plan_id === plan.id);
      return {
        ...plan,
        characteristicsConfigured: plan.characteristics_configured === true,
        characteristics: rows
          .filter((item) => item.included)
          .map(({ label, description, feature_key }) => ({
            label,
            description,
            featureKey: feature_key,
          })),
      };
    });

    return NextResponse.json(
      {
        ok: true,
        offers,
        capabilitiesConfigured: (profileFeaturesResult.data?.length ?? 0) > 0,
        profileFeatures: profileFeaturesResult.data ?? [],
        limits: limitsResult.data ?? [],
      },
      { headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' } },
    );
  } catch (error) {
    console.error('[PUBLIC_PLAN_CATALOG]', error);
    return NextResponse.json(
      { ok: false, offers: [] },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability('/api/public/plan-catalog', GET__unobserved);
