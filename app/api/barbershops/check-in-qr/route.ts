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

function response(
  token: string,
  enabled: boolean,
  waitTimeAdjustmentMinutes: number,
) {
  return NextResponse.json(
    {
      enabled,
      waitTimeAdjustmentMinutes,
      url: `${PUBLIC_ORIGIN}/check-in/${encodeURIComponent(token)}`,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

type AuthorizedTenant = Extract<
  Awaited<ReturnType<typeof requireTenantAuthorization>>,
  { ok: true }
>;

async function ensureQrRecord(
  tenant: Pick<AuthorizedTenant, 'admin' | 'barbershopId'>,
) {
  const { data: current, error } = await tenant.admin
    .from('barbershop_checkin_qr')
    .select('token, enabled, wait_time_adjustment_minutes')
    .eq('barbershop_id', tenant.barbershopId)
    .maybeSingle();
  if (error) throw new Error('CHECKIN_QR_READ_FAILED');
  if (current) return current;

  const { error: insertError } = await tenant.admin
    .from('barbershop_checkin_qr')
    .upsert(
      {
        barbershop_id: tenant.barbershopId,
        token: createToken(),
        enabled: false,
      },
      { onConflict: 'barbershop_id', ignoreDuplicates: true },
    );
  if (insertError) throw new Error('CHECKIN_QR_CREATE_FAILED');

  const { data: created, error: createdError } = await tenant.admin
    .from('barbershop_checkin_qr')
    .select('token, enabled, wait_time_adjustment_minutes')
    .eq('barbershop_id', tenant.barbershopId)
    .maybeSingle();
  if (createdError || !created) throw new Error('CHECKIN_QR_CREATE_FAILED');
  return created;
}

async function GET__unobserved(request: Request) {
  const tenant = await requireTenantAuthorization(request, MANAGE_ROLES);
  if (!tenant.ok) {
    return errorResponse(
      tenant.status === 401 ? 'Não autenticado.' : 'Sem permissão.',
      tenant.status,
    );
  }

  try {
    const current = await ensureQrRecord(tenant);
    return response(
      current.token,
      current.enabled === true,
      current.wait_time_adjustment_minutes ?? 0,
    );
  } catch {
    return errorResponse('Não foi possível carregar o QR de check-in.', 503);
  }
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
    allowedKeys: ['enabled', 'rotate', 'waitTimeAdjustmentMinutes'],
  });
  if (!payload.ok) return payload.response;
  if (
    (payload.value.enabled !== undefined &&
      typeof payload.value.enabled !== 'boolean') ||
    (payload.value.rotate !== undefined &&
      typeof payload.value.rotate !== 'boolean') ||
    (payload.value.waitTimeAdjustmentMinutes !== undefined &&
      (typeof payload.value.waitTimeAdjustmentMinutes !== 'number' ||
        !Number.isInteger(payload.value.waitTimeAdjustmentMinutes) ||
        payload.value.waitTimeAdjustmentMinutes < -180 ||
        payload.value.waitTimeAdjustmentMinutes > 180)) ||
    (payload.value.enabled === undefined &&
      payload.value.rotate !== true &&
      payload.value.waitTimeAdjustmentMinutes === undefined)
  ) {
    return errorResponse('Configuração de check-in inválida.', 400);
  }

  try {
    const current = await ensureQrRecord(tenant);
    const updates: {
      token?: string;
      enabled?: boolean;
      wait_time_adjustment_minutes?: number;
      updated_at: string;
    } = {
      updated_at: new Date().toISOString(),
    };
    if (typeof payload.value.enabled === 'boolean') {
      updates.enabled = payload.value.enabled;
    }
    if (typeof payload.value.waitTimeAdjustmentMinutes === 'number') {
      updates.wait_time_adjustment_minutes =
        payload.value.waitTimeAdjustmentMinutes;
    }
    if (payload.value.rotate === true) {
      updates.token = createToken();
    }

    const { data, error } = await tenant.admin
      .from('barbershop_checkin_qr')
      .update(updates)
      .eq('barbershop_id', tenant.barbershopId)
      .eq('token', current.token)
      .select('token, enabled, wait_time_adjustment_minutes')
      .maybeSingle();
    if (error)
      return errorResponse(
        'Não foi possível guardar a configuração do check-in.',
        503,
      );
    if (!data)
      return errorResponse(
        'O QR foi alterado por outro membro da equipa. Atualiza a página.',
        409,
      );

    return response(
      data.token,
      data.enabled === true,
      data.wait_time_adjustment_minutes ?? 0,
    );
  } catch {
    return errorResponse(
      'Não foi possível guardar a configuração do check-in.',
      503,
    );
  }
}

export const GET = withApiObservability(
  '/api/barbershops/check-in-qr',
  GET__unobserved,
);
export const PATCH = withApiObservability(
  '/api/barbershops/check-in-qr',
  PATCH__unobserved,
);
