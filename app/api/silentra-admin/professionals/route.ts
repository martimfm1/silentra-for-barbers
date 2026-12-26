import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { readJsonObject, isBoundedString } from '@/lib/security/request-validation';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function PATCH__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const parsed = await readJsonObject(request, {
      maxBytes: 4 * 1024,
      allowedKeys: ['barbershopId', 'professionalId', 'name', 'active'],
    });
    if (!parsed.ok) return parsed.response;

    const barbershopId =
      typeof parsed.value.barbershopId === 'string'
        ? parsed.value.barbershopId.trim()
        : '';
    const professionalId =
      typeof parsed.value.professionalId === 'string'
        ? parsed.value.professionalId.trim()
        : '';
    const name =
      parsed.value.name === undefined
        ? null
        : typeof parsed.value.name === 'string'
          ? parsed.value.name.trim()
          : '';
    const active = parsed.value.active;

    if (!UUID_RE.test(barbershopId) || !UUID_RE.test(professionalId)) {
      return NextResponse.json(
        { ok: false, error: 'Seleciona uma barbearia e um profissional válidos.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (name !== null && !isBoundedString(name, { min: 2, max: 120 })) {
      return NextResponse.json(
        { ok: false, error: 'O nome deve ter entre 2 e 120 caracteres.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (active !== undefined && typeof active !== 'boolean') {
      return NextResponse.json(
        { ok: false, error: 'O estado do profissional é inválido.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (name === null && active === undefined) {
      return NextResponse.json(
        { ok: false, error: 'Indica uma alteração para guardar.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const { data, error } = await admin.rpc(
      'platform_admin_update_professional',
      {
        p_barbershop_id: barbershopId,
        p_professional_id: professionalId,
        p_actor_user_id: user.id,
        p_name: name,
        p_active: active ?? null,
      },
    );
    if (error) {
      if (error.message.includes('PROFESSIONAL_NOT_FOUND')) {
        return NextResponse.json(
          { ok: false, error: 'O profissional não existe nesta barbearia.' },
          { status: 404, headers: { 'Cache-Control': 'no-store' } },
        );
      }
      if (
        error.message.includes('INVALID_PROFESSIONAL_UPDATE') ||
        error.message.includes('INVALID_PROFESSIONAL_NAME')
      ) {
        return NextResponse.json(
          { ok: false, error: 'Os dados do profissional são inválidos.' },
          { status: 400, headers: { 'Cache-Control': 'no-store' } },
        );
      }
      throw error;
    }

    return NextResponse.json(
      { ok: true, professional: data },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json(
        { ok: false, error: 'Not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    const message = error instanceof Error ? error.message : '';
    if (
      message.includes('CSRF_VALIDATION_FAILED') ||
      (typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'CSRF_VALIDATION_FAILED')
    ) {
      return NextResponse.json(
        { ok: false, error: 'Pedido de origem não autorizado.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    console.error('[SILENTRA_ADMIN_PROFESSIONAL_UPDATE]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { ok: false, error: 'Não foi possível atualizar o profissional.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const PATCH = withApiObservability(
  '/api/silentra-admin/professionals',
  PATCH__unobserved,
);
