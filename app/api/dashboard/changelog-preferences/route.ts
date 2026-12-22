import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { assertSameOrigin } from '@/services/billing/http';
import { readJsonObject } from '@/lib/security/request-validation';
import { withApiObservability } from '@/lib/observability/api';

export const dynamic = 'force-dynamic';

async function resolveUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return { supabase, user: null };
  return { supabase, user };
}

async function GET__unobserved() {
  const { supabase, user } = await resolveUser();
  if (!user)
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const { data, error } = await supabase
    .from('user_changelog_preferences')
    .select('dismissed_campaign_id, dashboard_enabled')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    console.error('[CHANGELOG_PREFERENCES_GET]', error.message);
    return NextResponse.json(
      { error: 'Não foi possível carregar as preferências.' },
      { status: 503 },
    );
  }

  return NextResponse.json(
    {
      dashboardEnabled: data?.dashboard_enabled === true,
      dismissedCampaignId: data?.dismissed_campaign_id ?? null,
    },
    {
      headers: { 'Cache-Control': 'private, no-store' },
    },
  );
}

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
  } catch {
    return NextResponse.json({ error: 'Pedido inválido.' }, { status: 403 });
  }

  const { supabase, user } = await resolveUser();
  if (!user)
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const bodyResult = await readJsonObject(request, {
    maxBytes: 1024,
    allowedKeys: ['campaignId', 'dashboardEnabled'],
  });
  if (!bodyResult.ok) return bodyResult.response;

  const campaignId =
    typeof bodyResult.value.campaignId === 'string'
      ? bodyResult.value.campaignId
      : null;
  const dashboardEnabled = bodyResult.value.dashboardEnabled;
  if (campaignId === null && typeof dashboardEnabled !== 'boolean') {
    return NextResponse.json(
      { error: 'Preferência inválida.' },
      { status: 400 },
    );
  }
  if (campaignId !== null && !/^[a-z0-9][a-z0-9-]{2,79}$/.test(campaignId)) {
    return NextResponse.json({ error: 'Campanha inválida.' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const update: Record<string, unknown> = { updated_at: now };
  if (campaignId !== null) {
    update.dismissed_campaign_id = campaignId;
    update.dismissed_at = now;
  }
  if (typeof dashboardEnabled === 'boolean')
    update.dashboard_enabled = dashboardEnabled;

  // Update only the submitted columns so dismissing the banner never resets opt-in.
  const { data: updated, error: updateError } = await supabase
    .from('user_changelog_preferences')
    .update(update)
    .eq('user_id', user.id)
    .select('user_id')
    .maybeSingle();

  let error = updateError;
  if (!error && !updated) {
    const { error: insertError } = await supabase
      .from('user_changelog_preferences')
      .insert({
        user_id: user.id,
        dismissed_campaign_id: campaignId,
        dismissed_at: campaignId !== null ? now : null,
        dashboard_enabled:
          typeof dashboardEnabled === 'boolean' ? dashboardEnabled : false,
        updated_at: now,
      });
    error = insertError;
    // A concurrent first write may have inserted the row; retry as a scoped update.
    if (error?.code === '23505') {
      const { error: retryError } = await supabase
        .from('user_changelog_preferences')
        .update(update)
        .eq('user_id', user.id);
      error = retryError;
    }
  }

  if (error) {
    console.error('[CHANGELOG_PREFERENCES_POST]', error.message);
    return NextResponse.json(
      { error: 'Não foi possível guardar a preferência.' },
      { status: 503 },
    );
  }

  return NextResponse.json(
    {
      ...(campaignId !== null ? { dismissedCampaignId: campaignId } : {}),
      ...(typeof dashboardEnabled === 'boolean' ? { dashboardEnabled } : {}),
    },
    {
      headers: { 'Cache-Control': 'private, no-store' },
    },
  );
}

export const GET = withApiObservability(
  '/api/dashboard/changelog-preferences',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/dashboard/changelog-preferences',
  POST__unobserved,
);
