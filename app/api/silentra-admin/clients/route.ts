import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import {
  isBoundedString,
  readJsonObject,
} from '@/lib/security/request-validation';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SEARCH_RE = /^[\p{L}\p{N}\s@+._-]{1,80}$/u;

async function GET__unobserved(request: Request) {
  try {
    const { admin } = await requirePlatformAdmin();
    const rawQuery = new URL(request.url).searchParams.get('q')?.trim() ?? '';
    if (rawQuery && !SEARCH_RE.test(rawQuery)) {
      return NextResponse.json(
        { ok: false, error: 'A pesquisa contém caracteres não suportados.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    let query = admin
      .from('users')
      .select('id,name_complete,email,num_phone,barbershop_id,created_at', { count: 'exact' })
      .eq('role', 'client')
      .order('created_at', { ascending: false })
      .limit(50);

    if (rawQuery) {
      query = UUID_RE.test(rawQuery)
        ? query.eq('id', rawQuery)
        : query.or(
            `name_complete.ilike.%${rawQuery}%,email.ilike.%${rawQuery}%,num_phone.ilike.%${rawQuery}%`,
          );
    }

    const { data, error, count } = await query;
    if (error) throw error;

    const shopIds = [...new Set((data ?? [])
      .map((client) => client.barbershop_id)
      .filter((id): id is string => Boolean(id)))];
    const shopsResult = shopIds.length
      ? await admin
          .from('barbershops')
          .select('id,name,slug')
          .in('id', shopIds)
      : { data: [], error: null };
    if (shopsResult.error) throw shopsResult.error;

    const shopsById = new Map(
      (shopsResult.data ?? []).map((shop) => [shop.id, shop]),
    );

    return NextResponse.json(
      {
        ok: true,
        total: count ?? 0,
        clients: (data ?? []).map((client) => ({
          ...client,
          barbershop: client.barbershop_id
            ? (shopsById.get(client.barbershop_id) ?? null)
            : null,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json(
        { ok: false, error: 'Not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    console.error('[SILENTRA_ADMIN_CLIENTS_LIST]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { ok: false, error: 'Não foi possível carregar os clientes.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

async function PATCH__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const parsed = await readJsonObject(request, {
      maxBytes: 4 * 1024,
      allowedKeys: ['userId', 'nameComplete', 'phone'],
    });
    if (!parsed.ok) return parsed.response;

    const userId =
      typeof parsed.value.userId === 'string' ? parsed.value.userId.trim() : '';
    const nameComplete =
      typeof parsed.value.nameComplete === 'string'
        ? parsed.value.nameComplete.trim()
        : '';
    const phone =
      parsed.value.phone === null || parsed.value.phone === ''
        ? null
        : typeof parsed.value.phone === 'string'
          ? parsed.value.phone.trim()
          : '';

    if (!UUID_RE.test(userId)) {
      return NextResponse.json(
        { ok: false, error: 'Seleciona um cliente válido.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (!isBoundedString(nameComplete, { min: 2, max: 150 })) {
      return NextResponse.json(
        { ok: false, error: 'O nome deve ter entre 2 e 150 caracteres.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (phone !== null && !isBoundedString(phone, { min: 3, max: 25 })) {
      return NextResponse.json(
        { ok: false, error: 'O telemóvel deve ter entre 3 e 25 caracteres.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const { data, error } = await admin.rpc(
      'platform_admin_update_client_profile',
      {
        p_user_id: userId,
        p_actor_user_id: user.id,
        p_name_complete: nameComplete,
        p_phone: phone,
      },
    );
    if (error) {
      if (error.message.includes('CLIENT_NOT_FOUND')) {
        return NextResponse.json(
          { ok: false, error: 'O cliente não existe ou deixou de ter este papel.' },
          { status: 404, headers: { 'Cache-Control': 'no-store' } },
        );
      }
      if (error.message.includes('INVALID_CLIENT_PROFILE')) {
        return NextResponse.json(
          { ok: false, error: 'Os dados do cliente são inválidos.' },
          { status: 400, headers: { 'Cache-Control': 'no-store' } },
        );
      }
      throw error;
    }

    return NextResponse.json(
      { ok: true, client: data },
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
    console.error('[SILENTRA_ADMIN_CLIENT_UPDATE]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { ok: false, error: 'Não foi possível atualizar o perfil do cliente.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/clients',
  GET__unobserved,
);
export const PATCH = withApiObservability(
  '/api/silentra-admin/clients',
  PATCH__unobserved,
);
