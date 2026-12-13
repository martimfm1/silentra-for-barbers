import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { assertSameOrigin } from '@/services/billing/http';
import { readJsonObject } from '@/lib/security/request-validation';
import { withApiObservability } from '@/lib/observability/api';

export const dynamic = 'force-dynamic';

async function resolveUser() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { supabase, user: null };
  return { supabase, user };
}

async function GET__unobserved() {
  const { supabase, user } = await resolveUser();
  if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const { data, error } = await supabase
    .from('user_changelog_preferences')
    .select('dismissed_campaign_id, dashboard_enabled')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    console.error('[CHANGELOG_PREFERENCES_GET]', error.message);
    return NextResponse.json({ error: 'Não foi possível carregar as preferências.' }, { status: 503 });
  }

  return NextResponse.json({
    dashboardEnabled: data?.dashboard_enabled === true,
    dismissedCampaignId: data?.dismissed_campaign_id ?? null,
  }, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

async function POST__unobserved(request: Request) {
  try { assertSameOrigin(request); } catch {
    return NextResponse.json({ error: 'Pedido inválido.' }, { status: 403 });
  }

  const { supabase, user } = await resolveUser();
  if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const bodyResult = await readJsonObject(request, {
    maxBytes: 1024,
    allowedKeys: ['campaignId', 'dashboardEnabled'],
  });
  if (!bodyResult.ok) return bodyResult.response;

  const campaignId = typeof bodyResult.value.campaignId === 'string' ? bodyResult.value.campaignId : null;
  const dashboardEnabled = bodyResult.value.dashboardEnabled;
  if (campaignId === null && typeof dashboardEnabled !== 'boolean') {
    return NextResponse.json({ error: 'Preferência inválida.' }, { status: 400 });
  }
  if (campaignId !== null && !/^[a-z0-9][a-z0-9-]{2,79}$/.test(campaignId)) {
    return NextResponse.json({ error: 'Campanha inválida.' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const update: Record<string, unknown> = { user_id: user.id, updated_at: now };
  if (campaignId !== null) {
    update.dismissed_campaign_id = campaignId;
    update.dismissed_at = now;
  }
  if (typeof dashboardEnabled === 'boolean') update.dashboard_enabled = dashboardEnabled;
  const { error } = await supabase.from('user_changelog_preferences').upsert(update, { onConflict: 'user_id' });

  if (error) {
    console.error('[CHANGELOG_PREFERENCES_POST]', error.message);
    return NextResponse.json({ error: 'Não foi possível guardar a preferência.' }, { status: 503 });
  }

  return NextResponse.json({
    ...(campaignId !== null ? { dismissedCampaignId: campaignId } : {}),
    ...(typeof dashboardEnabled === 'boolean' ? { dashboardEnabled } : {}),
  }, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

export const GET = withApiObservability('/api/dashboard/changelog-preferences', GET__unobserved);
export const POST = withApiObservability('/api/dashboard/changelog-preferences', POST__unobserved);
