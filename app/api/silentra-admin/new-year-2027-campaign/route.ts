import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';
import {
  isNewYear2027CampaignEnabled,
  setNewYear2027CampaignEnabled,
} from '@/services/billing/new-year-2027-campaign.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function GET__unobserved() {
  try {
    await requirePlatformAdmin();
    const enabled = await isNewYear2027CampaignEnabled();
    return NextResponse.json(
      { ok: true, campaign: { enabled, code: 'NEW2027' } },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
    }
    console.error('[NEW_YEAR_CAMPAIGN_GET]', error);
    return NextResponse.json(
      { ok: false, error: 'Não foi possível carregar a campanha.' },
      { status: 500 },
    );
  }
}

async function PATCH__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const body = (await request.json().catch(() => null)) as
      | { enabled?: unknown }
      | null;

    if (typeof body?.enabled !== 'boolean') {
      return NextResponse.json(
        { ok: false, error: 'Estado da campanha inválido.' },
        { status: 400 },
      );
    }

    const previous = await isNewYear2027CampaignEnabled();
    const campaign = await setNewYear2027CampaignEnabled(body.enabled, user.id);

    const { error: auditError } = await admin.from('audit_logs').insert({
      action: 'NEW_YEAR_2027_CAMPAIGN_TOGGLED',
      entity_type: 'platform_settings',
      entity_id: 'new_year_2027_campaign',
      metadata: {
        actor_user_id: user.id,
        previous_enabled: previous,
        enabled: campaign.enabled,
        code: 'NEW2027',
      },
      created_at: new Date().toISOString(),
    });

    if (auditError) {
      console.error('[NEW_YEAR_CAMPAIGN_AUDIT]', auditError.code);
    }

    return NextResponse.json(
      { ok: true, campaign: { ...campaign, code: 'NEW2027' } },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
    }
    console.error('[NEW_YEAR_CAMPAIGN_PATCH]', error);
    return NextResponse.json(
      { ok: false, error: 'Não foi possível alterar a campanha.' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/new-year-2027-campaign',
  GET__unobserved,
);
export const PATCH = withApiObservability(
  '/api/silentra-admin/new-year-2027-campaign',
  PATCH__unobserved,
);
