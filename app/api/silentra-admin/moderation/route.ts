import { NextResponse } from 'next/server';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import {
  readJsonObject,
  isBoundedString,
} from '@/lib/security/request-validation';
import { assertSameOrigin } from '@/services/billing/http';
import { withApiObservability } from '@/lib/observability/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const parsed = await readJsonObject(request, {
      maxBytes: 4 * 1024,
      allowedKeys: ['barbershopId', 'action', 'enabled', 'reason'],
    });
    if (!parsed.ok) return parsed.response;

    const barbershopId =
      typeof parsed.value.barbershopId === 'string'
        ? parsed.value.barbershopId.trim()
        : '';
    const action =
      typeof parsed.value.action === 'string' ? parsed.value.action : '';
    const enabled = parsed.value.enabled;
    const reason =
      typeof parsed.value.reason === 'string' ? parsed.value.reason.trim() : '';

    if (!UUID_RE.test(barbershopId)) {
      return NextResponse.json(
        { ok: false, error: 'Seleciona uma barbearia válida.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (!['directory_visibility', 'online_bookings'].includes(action)) {
      return NextResponse.json(
        { ok: false, error: 'Ação de moderação inválida.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (typeof enabled !== 'boolean') {
      return NextResponse.json(
        { ok: false, error: 'O novo estado não é válido.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (!isBoundedString(reason, { min: 8, max: 300 })) {
      return NextResponse.json(
        { ok: false, error: 'O motivo deve ter entre 8 e 300 caracteres.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const { data, error } = await admin.rpc(
      'platform_admin_set_barbershop_moderation',
      {
        p_barbershop_id: barbershopId,
        p_actor_user_id: user.id,
        p_action: action,
        p_enabled: enabled,
        p_reason: reason,
      },
    );
    if (error) {
      if (error.message.includes('BARBERSHOP_NOT_FOUND')) {
        return NextResponse.json(
          { ok: false, error: 'A barbearia já não existe.' },
          { status: 404, headers: { 'Cache-Control': 'no-store' } },
        );
      }
      if (
        error.message.includes('INVALID_MODERATION_ACTION') ||
        error.message.includes('INVALID_MODERATION_REASON')
      ) {
        return NextResponse.json(
          {
            ok: false,
            error: 'Os dados da ação de moderação não são válidos.',
          },
          { status: 400, headers: { 'Cache-Control': 'no-store' } },
        );
      }
      throw error;
    }

    return NextResponse.json(
      { ok: true, state: data },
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
    console.error('[SILENTRA_ADMIN_MODERATION_FAILED]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { ok: false, error: 'Não foi possível aplicar a ação de moderação.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const POST = withApiObservability(
  '/api/silentra-admin/moderation',
  POST__unobserved,
);
