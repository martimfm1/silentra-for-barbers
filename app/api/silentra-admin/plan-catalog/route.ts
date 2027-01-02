import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TIERS = new Set(['free', 'pro', 'team', 'enterprise']);
const MODES = new Set(['free', 'manual', 'quote']);
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function price(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 100000
    ? Math.round(parsed * 100) / 100
    : Number.NaN;
}

async function GET__unobserved() {
  try {
    const { admin } = await requirePlatformAdmin();
    const [plans, characteristics, features, limits] = await Promise.all([
      admin
        .from('platform_plan_catalog')
        .select('*')
        .is('archived_at', null)
        .order('display_order', { ascending: true })
        .order('created_at', { ascending: true }),
      admin
        .from('platform_plan_characteristics')
        .select('*')
        .order('display_order', { ascending: true }),
      admin
        .from('platform_feature_catalog')
        .select('feature_key,label,category,minimum_tier,is_enforced,is_active,display_order')
        .eq('is_active', true)
        .order('display_order', { ascending: true }),
      admin
        .from('platform_plan_profile_limits')
        .select('tier,limit_key,limit_value'),
    ]);
    for (const result of [plans, characteristics, features, limits]) {
      if (result.error) throw result.error;
    }
    const capabilityRows = await admin
      .from('platform_plan_profile_features')
      .select('tier,feature_key,enabled');
    if (capabilityRows.error) throw capabilityRows.error;

    return json({
      ok: true,
      plans: plans.data ?? [],
      characteristics: characteristics.data ?? [],
      features: features.data ?? [],
      limits: limits.data ?? [],
      profileFeatures: capabilityRows.data ?? [],
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return json({ error: 'Not found' }, 404);
    console.error('[SILENTRA_ADMIN_PLAN_CATALOG_GET]', error);
    return json({ error: 'Não foi possível carregar o catálogo de planos.' }, 500);
  }
}

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const body = await request.json().catch(() => null);
    if (!isRecord(body))
      return json({ error: 'Dados do plano inválidos.' }, 400);

    const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const tier = typeof body.tier === 'string' ? body.tier : '';
    const pricingMode = typeof body.pricingMode === 'string' ? body.pricingMode : '';
    const monthly = price(body.monthlyPrice);
    const yearly = price(body.yearlyPrice);
    const displayOrder = Number.isInteger(body.displayOrder) ? Number(body.displayOrder) : 100;

    if (!slugPattern.test(slug) || slug.length > 50)
      return json({ error: 'O identificador deve usar letras minúsculas, números e hífen.' }, 400);
    if (name.length < 2 || name.length > 80)
      return json({ error: 'O nome deve ter entre 2 e 80 caracteres.' }, 400);
    if (description.length > 500)
      return json({ error: 'A descrição não pode exceder 500 caracteres.' }, 400);
    if (!TIERS.has(tier))
      return json({ error: 'Escolhe um perfil de acesso válido.' }, 400);
    if (!MODES.has(pricingMode))
      return json({ error: 'Escolhe um modelo de preço válido.' }, 400);
    if (Number.isNaN(monthly) || Number.isNaN(yearly))
      return json({ error: 'Os preços têm de ser valores positivos válidos.' }, 400);
    if (pricingMode === 'free' && (tier !== 'free' || monthly !== 0 || yearly !== 0))
      return json({ error: 'Um plano gratuito tem de usar o perfil Free e preço zero.' }, 400);
    if (pricingMode === 'manual' && (monthly === null || yearly === null))
      return json({ error: 'Indica o preço mensal e anual para a oferta manual.' }, 400);
    if (displayOrder < 0 || displayOrder > 10000)
      return json({ error: 'A ordem de apresentação é inválida.' }, 400);

    const { data: created, error } = await admin
      .from('platform_plan_catalog')
      .insert({
        slug,
        name,
        description,
        tier,
        pricing_mode: pricingMode,
        monthly_price_eur: monthly,
        yearly_price_eur: yearly,
        is_public: body.isPublic === true,
        is_active: body.isActive !== false,
        display_order: displayOrder,
        created_by: user.id,
        updated_by: user.id,
      })
      .select('*')
      .single();
    if (error) {
      if (error.code === '23505')
        return json({ error: 'Já existe uma oferta com esse identificador.' }, 409);
      throw error;
    }

    const { error: auditError } = await admin.from('audit_logs').insert({
      action: 'platform.plan_catalog.created',
      entity_type: 'platform_plan',
      entity_id: created.id,
      metadata: { slug, name, tier, pricing_mode: pricingMode },
      actor_id: user.id,
      actor_type: 'admin',
      actor_name: user.email ?? null,
    });
    if (auditError) console.error('[SILENTRA_ADMIN_PLAN_CATALOG_AUDIT]', auditError);

    return json({ ok: true, plan: created }, 201);
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return json({ error: 'Not found' }, 404);
    console.error('[SILENTRA_ADMIN_PLAN_CATALOG_POST]', error);
    return json({ error: 'Não foi possível criar o plano.' }, 500);
  }
}

export const GET = withApiObservability('/api/silentra-admin/plan-catalog', GET__unobserved);
export const POST = withApiObservability('/api/silentra-admin/plan-catalog', POST__unobserved);
