import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { isBoundedString, readJsonObject } from '@/lib/security/request-validation';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SERVICE_COLUMNS =
  'id,name,description,category,color,price,duration,buffer_minutes,is_active,popular';

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { ok: false, error },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

async function GET__unobserved(request: Request) {
  try {
    const { admin } = await requirePlatformAdmin();
    const barbershopId =
      new URL(request.url).searchParams.get('barbershopId')?.trim() ?? '';
    if (!UUID_RE.test(barbershopId))
      return jsonError('Barbearia inválida.', 400);

    const { data, error } = await admin
      .from('services')
      .select(SERVICE_COLUMNS)
      .eq('barbershop_id', barbershopId)
      .order('name', { ascending: true });
    if (error) throw error;

    return NextResponse.json(
      { ok: true, services: data ?? [] },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return jsonError('Not found', 404);
    console.error('[SILENTRA_ADMIN_SERVICES_READ]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return jsonError('Não foi possível carregar o catálogo de serviços.', 500);
  }
}

async function writeService(request: Request, isCreate: boolean) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const parsed = await readJsonObject(request, {
      maxBytes: 12 * 1024,
      allowedKeys: [
        'barbershopId',
        'serviceId',
        'name',
        'description',
        'category',
        'color',
        'price',
        'duration',
        'bufferMinutes',
        'isActive',
        'popular',
        'reason',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const value = parsed.value;

    const barbershopId =
      typeof value.barbershopId === 'string' ? value.barbershopId.trim() : '';
    const serviceId =
      typeof value.serviceId === 'string' ? value.serviceId.trim() : null;
    const name = typeof value.name === 'string' ? value.name.trim() : '';
    const description =
      value.description === null
        ? null
        : typeof value.description === 'string'
          ? value.description.trim()
          : '';
    const category =
      value.category === null
        ? null
        : typeof value.category === 'string'
          ? value.category.trim()
          : '';
    const color = typeof value.color === 'string' ? value.color.trim() : '';
    const price = value.price;
    const duration = value.duration;
    const bufferMinutes = value.bufferMinutes;
    const isActive = value.isActive;
    const popular = value.popular;
    const reason = typeof value.reason === 'string' ? value.reason.trim() : '';

    if (!UUID_RE.test(barbershopId))
      return jsonError('Barbearia inválida.', 400);
    if (isCreate && serviceId !== null)
      return jsonError('Não envies um serviço existente ao criar.', 400);
    if (!isCreate && (!serviceId || !UUID_RE.test(serviceId)))
      return jsonError('Serviço inválido.', 400);
    if (!isBoundedString(name, { min: 2, max: 255 }))
      return jsonError('O nome deve ter entre 2 e 255 caracteres.', 400);
    if (description !== null && description.length > 500)
      return jsonError('A descrição não pode ultrapassar 500 caracteres.', 400);
    if (category !== null && category.length > 80)
      return jsonError('A categoria não pode ultrapassar 80 caracteres.', 400);
    if (!/^#[0-9a-fA-F]{6}$/.test(color))
      return jsonError('Escolhe uma cor hexadecimal válida.', 400);
    if (typeof price !== 'number' || !Number.isFinite(price) || price < 0 || price > 99999.99)
      return jsonError('O preço tem de estar entre 0 € e 99 999,99 €.', 400);
    if (!Number.isInteger(duration) || (duration as number) < 1 || (duration as number) > 1440)
      return jsonError('A duração tem de estar entre 1 e 1440 minutos.', 400);
    if (!Number.isInteger(bufferMinutes) || (bufferMinutes as number) < 0 || (bufferMinutes as number) > 120)
      return jsonError('O intervalo após o serviço tem de estar entre 0 e 120 minutos.', 400);
    if (typeof isActive !== 'boolean' || typeof popular !== 'boolean')
      return jsonError('O estado do serviço não é válido.', 400);
    if (!isBoundedString(reason, { min: 8, max: 300 }))
      return jsonError('Indica um motivo com 8 a 300 caracteres.', 400);

    const { data, error } = await admin.rpc(
      'platform_admin_upsert_barbershop_service',
      {
        p_barbershop_id: barbershopId,
        p_service_id: serviceId,
        p_actor_user_id: user.id,
        p_name: name,
        p_description: description,
        p_category: category,
        p_color: color,
        p_price: price,
        p_duration: duration,
        p_buffer_minutes: bufferMinutes,
        p_is_active: isActive,
        p_popular: popular,
        p_reason: reason,
      },
    );
    if (error) {
      if (error.message.includes('SERVICE_NOT_FOUND'))
        return jsonError('Serviço não encontrado nesta barbearia.', 404);
      if (error.message.includes('INVALID_ADMIN_REASON'))
        return jsonError('Indica um motivo com 8 a 300 caracteres.', 400);
      console.error('[SILENTRA_ADMIN_SERVICE_WRITE]', {
        code: error.code,
        message: error.message,
      });
      return jsonError('Não foi possível guardar o serviço.', 400);
    }

    return NextResponse.json(
      { ok: true, service: data },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return jsonError('Not found', 404);
    const message = error instanceof Error ? error.message : '';
    if (message.includes('CSRF_VALIDATION_FAILED'))
      return jsonError('Pedido de origem não autorizado.', 403);
    console.error('[SILENTRA_ADMIN_SERVICE_WRITE]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return jsonError('Não foi possível guardar o serviço.', 500);
  }
}

async function POST__unobserved(request: Request) {
  return writeService(request, true);
}

async function PATCH__unobserved(request: Request) {
  return writeService(request, false);
}

export const GET = withApiObservability(
  '/api/silentra-admin/services',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/silentra-admin/services',
  POST__unobserved,
);
export const PATCH = withApiObservability(
  '/api/silentra-admin/services',
  PATCH__unobserved,
);
