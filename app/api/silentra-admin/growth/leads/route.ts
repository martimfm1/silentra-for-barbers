import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STAGES = new Set([
  'new',
  'contacted',
  'demo',
  'trial',
  'converted',
  'lost',
]);
const CHANNEL_RE = /^[a-z0-9][a-z0-9._-]{0,59}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fail(message: string, status = 400) {
  return NextResponse.json(
    { ok: false, error: message },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}
async function GET__unobserved(request: Request) {
  try {
    const { admin } = await requirePlatformAdmin();
    const url = new URL(request.url);
    const stage = url.searchParams.get('stage');
    const limitRaw = Number(url.searchParams.get('limit') ?? 200);
    const limit = Number.isInteger(limitRaw)
      ? Math.max(1, Math.min(limitRaw, 250))
      : 200;
    if (stage && !STAGES.has(stage)) return fail('Estado inválido.');
    let query = admin
      .from('growth_leads')
      .select(
        'id,business_name,contact_name,email,phone,channel,campaign,stage,notes,converted_barbershop_id,created_at,updated_at',
      )
      .order('created_at', { ascending: false })
      .limit(limit);
    if (stage) query = query.eq('stage', stage);
    const [{ data, error }, { data: shops, error: shopsError }] =
      await Promise.all([
        query,
        admin
          .from('barbershops')
          .select('id,name')
          .order('name', { ascending: true })
          .limit(250),
      ]);
    if (error) throw error;
    if (shopsError) throw shopsError;
    return NextResponse.json(
      { ok: true, leads: data ?? [], barbershops: shops ?? [], limit },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return fail('Not found', 404);
    console.error(
      '[GROWTH_LEADS_GET_FAILED]',
      error instanceof Error ? error.message : 'UNKNOWN',
    );
    return fail('Não foi possível carregar os leads.', 500);
  }
}
async function POST__unobserved(request: Request) {
  try {
    const { admin, user } = await requirePlatformAdmin();
    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body || Array.isArray(body) || typeof body !== 'object')
      return fail('Pedido inválido.');
    const businessName =
      typeof body.businessName === 'string' ? body.businessName.trim() : '';
    const contactName =
      typeof body.contactName === 'string' ? body.contactName.trim() : '';
    const email =
      typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const channel =
      typeof body.channel === 'string'
        ? body.channel.trim().toLowerCase()
        : 'unknown';
    const campaign =
      typeof body.campaign === 'string' ? body.campaign.trim() : '';
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
    if (!businessName || businessName.length > 160)
      return fail('Indica o nome da barbearia (máximo 160 caracteres).');
    if (
      contactName.length > 120 ||
      email.length > 254 ||
      phone.length > 30 ||
      campaign.length > 120 ||
      notes.length > 2000
    )
      return fail('Um dos campos excede o limite permitido.');
    if (email && !EMAIL_RE.test(email)) return fail('Email inválido.');
    if (!CHANNEL_RE.test(channel)) return fail('Canal inválido.');
    const { data, error } = await admin
      .from('growth_leads')
      .insert({
        business_name: businessName,
        contact_name: contactName || null,
        email: email || null,
        phone: phone || null,
        channel,
        campaign: campaign || null,
        notes: notes || null,
        created_by: user.id,
      })
      .select(
        'id,business_name,contact_name,email,phone,channel,campaign,stage,notes,created_at,updated_at',
      )
      .single();
    if (error) throw error;
    return NextResponse.json(
      { ok: true, lead: data },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return fail('Not found', 404);
    console.error(
      '[GROWTH_LEADS_POST_FAILED]',
      error instanceof Error ? error.message : 'UNKNOWN',
    );
    return fail('Não foi possível criar o lead.', 500);
  }
}
async function PATCH__unobserved(request: Request) {
  try {
    const { admin } = await requirePlatformAdmin();
    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return fail('Pedido inválido.');
    const id = typeof body.id === 'string' ? body.id : '';
    const stage = typeof body.stage === 'string' ? body.stage : '';
    const hasShopLink = Object.prototype.hasOwnProperty.call(
      body,
      'barbershopId',
    );
    const barbershopId =
      typeof body.barbershopId === 'string' ? body.barbershopId : null;
    if (!/^[0-9a-f-]{36}$/i.test(id) || !STAGES.has(stage))
      return fail('Lead ou estado inválido.');
    if (
      hasShopLink &&
      barbershopId !== null &&
      !/^[0-9a-f-]{36}$/i.test(barbershopId)
    )
      return fail('Barbearia inválida.');
    if (hasShopLink && barbershopId) {
      const { data: shop, error: shopError } = await admin
        .from('barbershops')
        .select('id')
        .eq('id', barbershopId)
        .maybeSingle();
      if (shopError) throw shopError;
      if (!shop) return fail('Barbearia não encontrada.', 404);
    }
    const updates: Record<string, unknown> = {
      stage,
      updated_at: new Date().toISOString(),
    };
    if (hasShopLink) updates.converted_barbershop_id = barbershopId;
    const { data, error } = await admin
      .from('growth_leads')
      .update(updates)
      .eq('id', id)
      .select('id,stage,converted_barbershop_id,updated_at')
      .maybeSingle();
    if (error) throw error;
    if (!data) return fail('Lead não encontrado.', 404);
    return NextResponse.json(
      { ok: true, lead: data },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return fail('Not found', 404);
    console.error(
      '[GROWTH_LEADS_PATCH_FAILED]',
      error instanceof Error ? error.message : 'UNKNOWN',
    );
    return fail('Não foi possível atualizar o lead.', 500);
  }
}
export const GET = withApiObservability(
  '/api/silentra-admin/growth/leads',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/silentra-admin/growth/leads',
  POST__unobserved,
);
export const PATCH = withApiObservability(
  '/api/silentra-admin/growth/leads',
  PATCH__unobserved,
);
