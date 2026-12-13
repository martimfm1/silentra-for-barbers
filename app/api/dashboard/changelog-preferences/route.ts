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
    .select('dismissed_campaign_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    console.error('[CHANGELOG_PREFERENCES_GET]', error.message);
    return NextResponse.json({ error: 'Não foi possível carregar as preferências.' }, { status: 503 });
  }

  return NextResponse.json({ dismissedCampaignId: data?.dismissed_campaign_id ?? null }, {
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
    allowedKeys: ['campaignId'],
  });
  if (!bodyResult.ok) return bodyResult.response;

  const campaignId = typeof bodyResult.value.campaignId === 'string'
    ? bodyResult.value.campaignId
    : null;
  if (typeof campaignId !== 'string' || !/^[a-z0-9][a-z0-9-]{2,79}$/.test(campaignId)) {
    return NextResponse.json({ error: 'Campanha inválida.' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const { error } = await supabase
    .from('user_changelog_preferences')
    .upsert({
      user_id: user.id,
      dismissed_campaign_id: campaignId,
      dismissed_at: now,
      updated_at: now,
    }, { onConflict: 'user_id' });

  if (error) {
    console.error('[CHANGELOG_PREFERENCES_POST]', error.message);
    return NextResponse.json({ error: 'Não foi possível guardar a preferência.' }, { status: 503 });
  }

  return NextResponse.json({ dismissedCampaignId: campaignId }, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

export const GET = withApiObservability('/api/dashboard/changelog-preferences', GET__unobserved);
export const POST = withApiObservability('/api/dashboard/changelog-preferences', POST__unobserved);
