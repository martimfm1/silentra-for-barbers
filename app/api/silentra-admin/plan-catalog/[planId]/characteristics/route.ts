import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function PUT__unobserved(
  request: Request,
  context: { params: Promise<{ planId: string }> },
) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const { planId } = await context.params;
    if (!UUID_RE.test(planId)) return json({ error: 'Identificador do plano inválido.' }, 400);

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body) || !Array.isArray(body.items))
      return json({ error: 'Lista de características inválida.' }, 400);
    if (body.items.length > 40) return json({ error: 'Podes adicionar até 40 características por plano.' }, 400);

    type CharacteristicInput = {
      label: string;
      description: string;
      feature_key: string | null;
      included: boolean;
      display_order: number;
    };
    const items: Array<CharacteristicInput | null> = body.items.map((item: unknown, index: number): CharacteristicInput | null => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
      const value = item as Record<string, unknown>;
      return {
        label: typeof value.label === 'string' ? value.label.trim() : '',
        description: typeof value.description === 'string' ? value.description.trim() : '',
        feature_key: typeof value.featureKey === 'string' && value.featureKey.trim()
          ? value.featureKey.trim()
          : null,
        included: value.included !== false,
        display_order: Number.isInteger(value.displayOrder) ? Number(value.displayOrder) : index * 10,
      };
    });
    if (items.some((item: CharacteristicInput | null) => !item || item.label.length < 2 || item.label.length > 120 || item.description.length > 500 || item.display_order < 0 || item.display_order > 10000))
      return json({ error: 'Revê os nomes, descrições e ordem das características.' }, 400);

    const { data, error } = await admin.rpc('platform_admin_replace_plan_characteristics', {
      p_plan_id: planId,
      p_items: items,
      p_actor_id: user.id,
    });
    if (error) {
      if (error.message.includes('PLAN_NOT_FOUND')) return json({ error: 'Plano não encontrado.' }, 404);
      if (error.message.includes('FEATURE_INVALID')) return json({ error: 'Uma das características técnicas já não está disponível.' }, 400);
      throw error;
    }
    return json({ ok: true, count: data });
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') return json({ error: 'Not found' }, 404);
    console.error('[SILENTRA_ADMIN_PLAN_CHARACTERISTICS]', error);
    return json({ error: 'Não foi possível guardar as características.' }, 500);
  }
}

export const PUT = withApiObservability(
  '/api/silentra-admin/plan-catalog/[planId]/characteristics',
  PUT__unobserved,
);
