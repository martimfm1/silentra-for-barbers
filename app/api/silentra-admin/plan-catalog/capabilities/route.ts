import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';

const TIERS = new Set(['free', 'pro', 'team', 'enterprise']);
const LIMITS = new Set(['barbers', 'locations']);

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function PUT__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return json({ error: 'Matriz de funcionalidades inválida.' }, 400);
    const input = body as {
      profiles?: unknown;
    };
    if (!Array.isArray(input.profiles) || input.profiles.length !== 3)
      return json({ error: 'Envia os três perfis de acesso.' }, 400);

    const catalog = await admin
      .from('platform_feature_catalog')
      .select('feature_key,is_enforced')
      .eq('is_active', true);
    if (catalog.error) throw catalog.error;
    const knownKeys = new Set((catalog.data ?? []).filter((item) => item.is_enforced).map((item) => item.feature_key));

    const featureRows: Array<Record<string, unknown>> = [];
    const limitRows: Array<Record<string, unknown>> = [];
    const seenTiers = new Set<string>();

    for (const profile of input.profiles) {
      if (!profile || typeof profile !== 'object' || Array.isArray(profile))
        return json({ error: 'Perfil inválido.' }, 400);
      const item = profile as Record<string, unknown>;
      const tier = typeof item.tier === 'string' ? item.tier : '';
      if (!TIERS.has(tier) || seenTiers.has(tier))
        return json({ error: 'Cada perfil deve aparecer uma única vez.' }, 400);
      seenTiers.add(tier);

      const features = item.features;
      const limits = item.limits;
      if (!features || typeof features !== 'object' || Array.isArray(features))
        return json({ error: 'Lista de características inválida.' }, 400);
      if (!limits || typeof limits !== 'object' || Array.isArray(limits))
        return json({ error: 'Limites inválidos.' }, 400);

      for (const [featureKey, enabled] of Object.entries(features as Record<string, unknown>)) {
        if (!knownKeys.has(featureKey) || typeof enabled !== 'boolean')
          return json({ error: 'Foi enviada uma característica desconhecida ou inválida.' }, 400);
        featureRows.push({
          tier,
          feature_key: featureKey,
          enabled,
          updated_by: user.id,
          updated_at: new Date().toISOString(),
        });
      }
      for (const limitKey of LIMITS) {
        const value = (limits as Record<string, unknown>)[limitKey];
        if (value !== null && (!Number.isInteger(value) || Number(value) < 0 || Number(value) > 100000))
          return json({ error: 'Os limites devem ser números inteiros não negativos ou ilimitados.' }, 400);
        limitRows.push({
          tier,
          limit_key: limitKey,
          limit_value: value,
          updated_by: user.id,
          updated_at: new Date().toISOString(),
        });
      }
    }

    if (seenTiers.size !== 3)
      return json({ error: 'Falta um perfil de acesso.' }, 400);

    const [featureSave, limitSave] = await Promise.all([
      admin.from('platform_plan_profile_features').upsert(featureRows, { onConflict: 'tier,feature_key' }),
      admin.from('platform_plan_profile_limits').upsert(limitRows, { onConflict: 'tier,limit_key' }),
    ]);
    if (featureSave.error) throw featureSave.error;
    if (limitSave.error) throw limitSave.error;

    const { error: auditError } = await admin.from('audit_logs').insert({
      action: 'platform.plan_capabilities.updated',
      entity_type: 'platform_plan_profile',
      entity_id: null,
      metadata: {
        tiers: [...seenTiers],
        feature_rows: featureRows.length,
        limit_rows: limitRows.length,
      },
      actor_id: user.id,
      actor_type: 'admin',
      actor_name: user.email ?? null,
    });
    if (auditError) console.error('[SILENTRA_ADMIN_CAPABILITY_AUDIT]', auditError);

    return json({ ok: true, featuresUpdated: featureRows.length, limitsUpdated: limitRows.length });
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') return json({ error: 'Not found' }, 404);
    console.error('[SILENTRA_ADMIN_PLAN_CAPABILITIES]', error);
    return json({ error: 'Não foi possível guardar as características.' }, 500);
  }
}

export const PUT = withApiObservability('/api/silentra-admin/plan-catalog/capabilities', PUT__unobserved);
