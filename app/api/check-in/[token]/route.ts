import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { consumePublicRateLimit } from '@/lib/security/public-rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { normalizeText, UUID_PATTERN } from '@/lib/validation';
import {
  estimateWaitMinutes,
  type WaitEstimateEntry,
} from '@/lib/walk-ins/estimate-wait';

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;
const RATE_LIMIT = 5;
const RATE_WINDOW_SECONDS = 15 * 60;

type RouteContext = { params: Promise<{ token: string }> };

function unavailable() {
  return NextResponse.json(
    { error: 'O check-in desta barbearia não está disponível.' },
    { status: 404, headers: { 'Cache-Control': 'no-store' } },
  );
}

async function resolveCheckIn(token: string) {
  if (!TOKEN_PATTERN.test(token)) return null;
  const admin = createAdminClient();
  const { data: qr, error: qrError } = await admin
    .from('barbershop_checkin_qr')
    .select('barbershop_id, enabled')
    .eq('token', token)
    .maybeSingle();
  if (qrError || !qr || qr.enabled !== true) return null;

  const { data: barbershop, error: barbershopError } = await admin
    .from('barbershops')
    .select('id, name')
    .eq('id', qr.barbershop_id)
    .maybeSingle();
  if (barbershopError || !barbershop) return null;

  const { data: shop, error: shopError } = await admin
    .from('shops')
    .select('id, is_active')
    .eq('barbershop_id', barbershop.id)
    .eq('is_active', true)
    .maybeSingle();

  if (shopError || !shop) return null;
  return { admin, barbershop, shop };
}

async function GET__unobserved(_request: Request, context: RouteContext) {
  const { token } = await context.params;
  const resolved = await resolveCheckIn(token);
  if (!resolved) return unavailable();

  let servicesResult = await resolved.admin
    .from('services')
    .select('id, name, duration')
    .eq('barbershop_id', resolved.barbershop.id)
    .eq('is_active', true)
    .order('name');
  if (servicesResult.error?.code === '42703') {
    servicesResult = await resolved.admin
      .from('services')
      .select('id, name, duration')
      .eq('shop_id', resolved.shop.id)
      .eq('is_active', true)
      .order('name');
  }
  const professionalsResult = await resolved.admin
    .from('professionals')
    .select('id, name')
    .eq('barbershop_id', resolved.barbershop.id)
    .eq('active', true)
    .order('name');

  if (servicesResult.error || professionalsResult.error) {
    return NextResponse.json(
      { error: 'Não foi possível carregar os dados do check-in.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(
    {
      barbershopName: resolved.barbershop.name || 'Barbearia',
      services: servicesResult.data ?? [],
      professionals: professionalsResult.data ?? [],
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

async function POST__unobserved(request: Request, context: RouteContext) {
  const { token } = await context.params;
  const resolved = await resolveCheckIn(token);
  if (!resolved) return unavailable();

  const payload = await readJsonObject(request, {
    maxBytes: 4 * 1024,
    allowedKeys: [
      'serviceId',
      'professionalId',
      'customerName',
      'customerPhone',
      'customerEmail',
    ],
  });
  if (!payload.ok) return payload.response;

  const serviceId =
    typeof payload.value.serviceId === 'string' ? payload.value.serviceId : '';
  const professionalId =
    typeof payload.value.professionalId === 'string' &&
    payload.value.professionalId
      ? payload.value.professionalId
      : null;
  const customerName = normalizeText(payload.value.customerName, 120);
  const customerPhone =
    normalizeText(payload.value.customerPhone, 30)?.replace(/\D/g, '') ?? null;
  const customerEmail =
    normalizeText(payload.value.customerEmail, 254)?.toLowerCase() ?? null;

  if (
    !UUID_PATTERN.test(serviceId) ||
    (professionalId && !UUID_PATTERN.test(professionalId)) ||
    !customerName ||
    customerName.length < 2 ||
    !customerPhone ||
    customerPhone.replace(/\D/g, '').length < 7 ||
    (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail))
  ) {
    return NextResponse.json(
      {
        error:
          'Confirma o serviço e preenche o nome e o telefone corretamente.',
      },
      { status: 400 },
    );
  }

  const allowed = await consumePublicRateLimit(
    request,
    'walk-in-checkin',
    resolved.barbershop.id,
    RATE_LIMIT,
    RATE_WINDOW_SECONDS,
  );
  if (!allowed) {
    return NextResponse.json(
      { error: 'Demasiados pedidos. Tenta novamente mais tarde.' },
      { status: 429, headers: { 'Retry-After': String(RATE_WINDOW_SECONDS) } },
    );
  }

  let serviceQuery = await resolved.admin
    .from('services')
    .select('id')
    .eq('id', serviceId)
    .eq('barbershop_id', resolved.barbershop.id)
    .eq('is_active', true)
    .maybeSingle();
  if (serviceQuery.error?.code === '42703') {
    serviceQuery = await resolved.admin
      .from('services')
      .select('id')
      .eq('id', serviceId)
      .eq('shop_id', resolved.shop.id)
      .eq('is_active', true)
      .maybeSingle();
  }
  if (serviceQuery.error || !serviceQuery.data) {
    return NextResponse.json(
      { error: 'O serviço selecionado já não está disponível.' },
      { status: 400 },
    );
  }

  if (professionalId) {
    const { data: professional, error: professionalError } =
      await resolved.admin
        .from('professionals')
        .select('id')
        .eq('id', professionalId)
        .eq('barbershop_id', resolved.barbershop.id)
        .eq('active', true)
        .maybeSingle();
    if (professionalError || !professional) {
      return NextResponse.json(
        { error: 'O profissional selecionado já não está disponível.' },
        { status: 400 },
      );
    }
  }

  const duplicateSince = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const { data: duplicate, error: duplicateError } = await resolved.admin
    .from('walk_in_queue')
    .select('id')
    .eq('barbershop_id', resolved.barbershop.id)
    .eq('customer_phone', customerPhone)
    .in('status', ['waiting', 'called', 'in_service'])
    .gte('checked_in_at', duplicateSince)
    .maybeSingle();
  if (duplicateError) {
    return NextResponse.json(
      { error: 'Não foi possível validar o check-in.' },
      { status: 503 },
    );
  }
  if (duplicate) {
    return NextResponse.json(
      { error: 'Já existe um check-in ativo com este número de telefone.' },
      { status: 409 },
    );
  }

  const { data: entry, error: insertError } = await resolved.admin
    .from('walk_in_queue')
    .insert({
      barbershop_id: resolved.barbershop.id,
      shop_id: resolved.shop.id,
      service_id: serviceId,
      professional_id: professionalId,
      customer_name: customerName,
      customer_phone: customerPhone,
      customer_email: customerEmail,
      source: 'qr',
      status: 'waiting',
    })
    .select('id, checked_in_at')
    .single();

  if (insertError?.code === '23505') {
    return NextResponse.json(
      { error: 'Já existe um check-in ativo com este número de telefone.' },
      { status: 409 },
    );
  }
  if (insertError || !entry) {
    return NextResponse.json(
      { error: 'Não foi possível concluir o check-in. Tenta novamente.' },
      { status: 503 },
    );
  }

  let position = 1;
  let estimatedWaitMinutes: number | null = null;
  try {
    const { count } = await resolved.admin
      .from('walk_in_queue')
      .select('id', { count: 'exact', head: true })
      .eq('barbershop_id', resolved.barbershop.id)
      .in('status', ['waiting', 'called'])
      .lte('checked_in_at', entry.checked_in_at);
    position = Math.max(1, count ?? 1);
  } catch {
    // The check-in is already persisted; never turn a successful insert into a failed response.
  }

  try {
    const [
      { data: activeEntries, error: queueError },
      { data: qrConfig, error: qrConfigError },
    ] = await Promise.all([
      resolved.admin
        .from('walk_in_queue')
        .select('id, professional_id, status, started_at, services(duration)')
        .eq('barbershop_id', resolved.barbershop.id)
        .in('status', ['waiting', 'called', 'in_service'])
        .order('checked_in_at', { ascending: true })
        .limit(100),
      resolved.admin
        .from('barbershop_checkin_qr')
        .select('wait_time_adjustment_minutes')
        .eq('barbershop_id', resolved.barbershop.id)
        .maybeSingle(),
    ]);

    if (!queueError && !qrConfigError && activeEntries) {
      const currentIndex = activeEntries.findIndex(
        (item) => item.id === entry.id,
      );
      if (currentIndex >= 0) {
        estimatedWaitMinutes = estimateWaitMinutes(
          activeEntries as WaitEstimateEntry[],
          currentIndex,
          qrConfig?.wait_time_adjustment_minutes ?? 0,
        );
      }
    }
  } catch {
    // Estimates are optional. A transient lookup failure must not undo the customer's check-in.
  }

  return NextResponse.json(
    {
      success: true,
      reference: entry.id.slice(0, 8).toUpperCase(),
      position,
      estimatedWaitMinutes,
      checkedInAt: entry.checked_in_at,
    },
    { status: 201, headers: { 'Cache-Control': 'no-store' } },
  );
}

export const GET = withApiObservability(
  '/api/check-in/[token]',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/check-in/[token]',
  POST__unobserved,
);
