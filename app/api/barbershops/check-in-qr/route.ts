import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';

const MANAGE_ROLES = ['owner', 'admin'] as const;
const PUBLIC_ORIGIN = (
  process.env.NEXT_PUBLIC_APP_URL?.trim() ||
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  'https://barbers.silentra.me'
).replace(/\/$/, '');

function errorResponse(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

function createToken() {
  return randomBytes(32).toString('base64url');
}

async function GET__unobserved(request: Request) {
  const tenant = await requireTenantAuthorization(request, MANAGE_ROLES);
  if (!tenant.ok) {
    return errorResponse(
      tenant.status === 401 ? 'Não autenticado.' : 'Sem permissão.',
      tenant.status,
    );
  }

  const { data: current, error } = await tenant.admin
    .from('barbershops')
    .select('id, checkin_qr_token, checkin_qr_enabled')
    .eq('id', tenant.barbershopId)
    .maybeSingle();
  if (error || !current) return errorResponse('Não foi possível carregar o QR de check-in.', 503);

  let token = current.checkin_qr_token;
  if (!token) {
    token = createToken();
    const { error: updateError } = await tenant.admin
      .from('barbershops')
      .update({ checkin_qr_token: token })
      .eq('id', tenant.barbershopId)
      .is('checkin_qr_token', null);
    if (updateError) return errorResponse('Não foi possível preparar o QR de check-in.', 503);

    const { data: refreshed, error: refreshError } = await tenant.admin
      .from('barbershops')
      .select('checkin_qr_token, checkin_qr_enabled')
      .eq('id', tenant.barbershopId)
      .maybeSingle();
    if (refreshError || !refreshed?.checkin_qr_token) {
      return errorResponse('Não foi possível confirmar o QR de check-in.', 503);
    }
    token = refreshed.checkin_qr_token;
    return NextResponse.json(
      {
        enabled: refreshed.checkin_qr_enabled === true,
        url: `${PUBLIC_ORIGIN}/check-in/${encodeURIComponent(token)}`,
        token,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(
    {
      enabled: current.checkin_qr_enabled === true,
      url: `${PUBLIC_ORIGIN}/check-in/${encodeURIComponent(token)}`,
      token,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

async function PATCH__unobserved(request: Request) {
  const tenant = await requireTenantAuthorization(request, MANAGE_ROLES);
  if (!tenant.ok) {
    return errorResponse(
      tenant.status === 401 ? 'Não autenticado.' : 'Sem permissão.',
      tenant.status,
    );
  }

  const payload = await readJsonObject(request, {
    maxBytes: 1024,
    allowedKeys: ['enabled', 'rotate'],
  });
  if (!payload.ok) return payload.response;
  if (
    (payload.value.enabled !== undefined && typeof payload.value.enabled !== 'boolean') ||
    (payload.value.rotate !== undefined && typeof payload.value.rotate !== 'boolean') ||
    (payload.value.enabled === undefined && payload.value.rotate !== true)
  ) {
    return errorResponse('Configuração de check-in inválida.', 400);
  }

  const updates: Record<string, unknown> = {};
  if (typeof payload.value.enabled === 'boolean') {
    updates.checkin_qr_enabled = payload.value.enabled;
  }
  if (payload.value.rotate === true) {
    updates.checkin_qr_token = createToken();
  }

  const { data, error } = await tenant.admin
    .from('barbershops')
    .update(updates)
    .eq('id', tenant.barbershopId)
    .select('checkin_qr_token, checkin_qr_enabled')
    .maybeSingle();
  if (error || !data?.checkin_qr_token) {
    return errorResponse('Não foi possível guardar a configuração do check-in.', 503);
  }

  return NextResponse.json(
    {
      enabled: data.checkin_qr_enabled === true,
      url: `${PUBLIC_ORIGIN}/check-in/${encodeURIComponent(data.checkin_qr_token)}`,
      token: data.checkin_qr_token,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export const GET = withApiObservability(GET__unobserved);
export const PATCH = withApiObservability(PATCH__unobserved);
