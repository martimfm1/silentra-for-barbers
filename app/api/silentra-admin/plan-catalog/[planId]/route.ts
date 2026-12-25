import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TIERS = new Set(['free', 'pro', 'enterprise']);
const MODES = new Set(['free', 'manual', 'quote']);

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function price(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 100000
    ? Math.round(parsed * 100) / 100
    : Number.NaN;
}

async function PATCH__unobserved(request: Request, context: { params: Promise<{ planId: string }> }) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const { planId } = await context.params;
    if (!UUID_RE.test(planId)) return json({ error: 'Identificador inválido.' }, 400);

    const body = await request.json().catch(() => null);
    if (!isRecord(body)) return json({ error: 'Dados do plano inválidos.' }, 400);
    const updates: Record<string, unknown> = { updated_by: user.id, updated_at: new Date().toISOString() };
    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 80)
        return json({ error: 'O nome deve ter entre 2 e 80 caracteres.' }, 400);
      updates.name = body.name.trim();
    }
    if (body.description !== undefined) {
      if (typeof body.description !== 'string' || body.description.trim().length > 500)
        return json({ error: 'A descrição não pode exceder 500 caracteres.' }, 400);
      updates.description = body.description.trim();
    }
    if (body.tier !== undefined) {
      if (typeof body.tier !== 'string' || !TIERS.has(body.tier))
        return json({ error: 'Perfil de acesso inválido.' }, 400);
      updates.tier = body.tier;
    }
    if (body.pricingMode !== undefined) {
      if (typeof body.pricingMode !== 'string' || !MODES.has(body.pricingMode))
        return json({ error: 'Modelo de preço inválido.' }, 400);
      updates.pricing_mode = body.pricingMode;
    }
    for (const [source, target] of [['monthlyPrice','monthly_price_eur'],['yearlyPrice','yearly_price_eur']] as const) {
      if (body[source] !== undefined) {
        const parsed = price(body[source]);
        if (Number.isNaN(parsed)) return json({ error: 'Preço inválido.' }, 400);
        updates[target] = parsed;
      }
    }
    for (const [source, target] of [['isPublic','is_public'],['isActive','is_active']] as const) {
      if (body[source] !== undefined) {
        if (typeof body[source] !== 'boolean') return json({ error: 'Estado inválido.' }, 400);
        updates[target] = body[source];
      }
    }
    if (body.displayOrder !== undefined) {
      if (!Number.isInteger(body.displayOrder) || Number(body.displayOrder) < 0 || Number(body.displayOrder) > 10000)
        return json({ error: 'Ordem inválida.' }, 400);
      updates.display_order = Number(body.displayOrder);
    }
    const mode = String(updates.pricing_mode ?? 'manual');
    const tier = String(updates.tier ?? 'free');
    const monthly = updates.monthly_price_eur as number | null | undefined;
    const yearly = updates.yearly_price_eur as number | null | undefined;
    if (mode === 'free' && tier !== 'free')
      return json({ error: 'Uma oferta gratuita tem de usar o perfil Free.' }, 400);
    if (mode === 'manual' && (monthly === null || monthly === undefined || yearly === null || yearly === undefined))
      return json({ error: 'Uma oferta manual precisa de preços mensal e anual.' }, 400);

    const { data: current, error: currentError } = await admin
      .from('platform_plan_catalog').select('id,slug,is_system,tier,pricing_mode,monthly_price_eur,yearly_price_eur').eq('id', planId).is('archived_at', null).maybeSingle();
    if (currentError) throw currentError;
    if (!current) return json({ error: 'Plano não encontrado.' }, 404);
    const nextTier = String(updates.tier ?? current.tier);
    const nextMode = String(updates.pricing_mode ?? current.pricing_mode);
    const nextMonthly = updates.monthly_price_eur !== undefined
      ? updates.monthly_price_eur
      : current.monthly_price_eur;
    const nextYearly = updates.yearly_price_eur !== undefined
      ? updates.yearly_price_eur
      : current.yearly_price_eur;

    if (current.is_system && body.tier !== undefined && body.tier !== current.tier)
      return json({ error: 'O perfil de acesso dos planos base não pode ser alterado.' }, 409);
    if (nextMode === 'free') {
      if (nextTier !== 'free')
        return json({ error: 'Uma oferta gratuita tem de usar o perfil Free.' }, 400);
      updates.monthly_price_eur = 0;
      updates.yearly_price_eur = 0;
    }
    if (nextMode === 'manual' && (nextMonthly === null || nextMonthly === undefined || nextYearly === null || nextYearly === undefined))
      return json({ error: 'Uma oferta manual precisa de preços mensal e anual.' }, 400);

    const { data, error } = await admin
      .from('platform_plan_catalog')
      .update(updates)
      .eq('id', planId)
      .select('*')
      .single();
    if (error) throw error;

    const { error: auditError } = await admin.from('audit_logs').insert({
      action: 'platform.plan_catalog.updated',
      entity_type: 'platform_plan',
      entity_id: planId,
      metadata: { slug: data.slug, fields: Object.keys(updates) },
      actor_id: user.id,
      actor_type: 'admin',
      actor_name: user.email ?? null,
    });
    if (auditError) console.error('[SILENTRA_ADMIN_PLAN_CATALOG_AUDIT]', auditError);
    return json({ ok: true, plan: data });
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') return json({ error: 'Not found' }, 404);
    console.error('[SILENTRA_ADMIN_PLAN_CATALOG_PATCH]', error);
    return json({ error: 'Não foi possível atualizar o plano.' }, 500);
  }
}

async function DELETE__unobserved(request: Request, context: { params: Promise<{ planId: string }> }) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const { planId } = await context.params;
    if (!UUID_RE.test(planId)) return json({ error: 'Identificador inválido.' }, 400);

    const { data: plan, error: planError } = await admin
      .from('platform_plan_catalog').select('id,slug,name,is_system').eq('id', planId).is('archived_at', null).maybeSingle();
    if (planError) throw planError;
    if (!plan) return json({ error: 'Plano não encontrado.' }, 404);
    if (plan.is_system) {
      return json({ error: 'Os três perfis base não podem ser apagados. Podes ocultá-los da página pública.' }, 409);
    }

    const now = new Date().toISOString();
    const { error } = await admin
      .from('platform_plan_catalog')
      .update({ is_active: false, is_public: false, archived_at: now, updated_at: now, updated_by: user.id })
      .eq('id', planId);
    if (error) throw error;

    const { error: auditError } = await admin.from('audit_logs').insert({
      action: 'platform.plan_catalog.archived',
      entity_type: 'platform_plan',
      entity_id: planId,
      metadata: { slug: plan.slug, name: plan.name },
      actor_id: user.id,
      actor_type: 'admin',
      actor_name: user.email ?? null,
    });
    if (auditError) console.error('[SILENTRA_ADMIN_PLAN_CATALOG_AUDIT]', auditError);
    return json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') return json({ error: 'Not found' }, 404);
    console.error('[SILENTRA_ADMIN_PLAN_CATALOG_DELETE]', error);
    return json({ error: 'Não foi possível arquivar o plano.' }, 500);
  }
}

export const PATCH = withApiObservability('/api/silentra-admin/plan-catalog/[planId]', PATCH__unobserved);
export const DELETE = withApiObservability('/api/silentra-admin/plan-catalog/[planId]', DELETE__unobserved);
