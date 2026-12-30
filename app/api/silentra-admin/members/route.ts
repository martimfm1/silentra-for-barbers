import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { readJsonObject } from '@/lib/security/request-validation';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function GET__unobserved(request: Request) {
  try {
    const { admin } = await requirePlatformAdmin();
    const barbershopId =
      new URL(request.url).searchParams.get('barbershopId')?.trim() ?? '';

    if (!UUID_RE.test(barbershopId)) {
      return NextResponse.json(
        { ok: false, error: 'barbershopId inválido.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    // Only return identifiers needed for access management, role and public
    // professional display state. Never expose email, phone or full account names.
    const [usersResult, professionalsResult] = await Promise.all([
      admin
        .from('users')
        .select('id,role')
        .eq('barbershop_id', barbershopId)
        .neq('role', 'client')
        .order('role', { ascending: true }),
      admin
        .from('professionals')
        .select('user_id,name,active')
        .eq('barbershop_id', barbershopId)
        .not('user_id', 'is', null),
    ]);

    if (usersResult.error) throw usersResult.error;
    if (professionalsResult.error) throw professionalsResult.error;

    const professionalByUserId = new Map<
      string,
      { name: string | null; active: boolean | null }
    >();
    for (const professional of professionalsResult.data ?? []) {
      if (professional.user_id) {
        professionalByUserId.set(professional.user_id, {
          name: professional.name,
          active: professional.active,
        });
      }
    }

    const members = (usersResult.data ?? []).map((member) => {
      const professional = professionalByUserId.get(member.id);
      return {
        id: member.id,
        role: member.role,
        display_name:
          professional?.name ??
          (member.role === 'owner' ? 'Proprietário' : 'Membro'),
        active: professional?.active ?? null,
      };
    });

    return NextResponse.json(
      { ok: true, members },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json(
        { ok: false, error: 'Not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    console.error('[SILENTRA_ADMIN_MEMBERS_READ]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { ok: false, error: 'Não foi possível carregar a equipa.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

async function DELETE__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const parsed = await readJsonObject(request, {
      maxBytes: 4 * 1024,
      allowedKeys: ['barbershopId', 'userId'],
    });
    if (!parsed.ok) return parsed.response;

    const barbershopId =
      typeof parsed.value.barbershopId === 'string'
        ? parsed.value.barbershopId.trim()
        : '';
    const targetUserId =
      typeof parsed.value.userId === 'string'
        ? parsed.value.userId.trim()
        : '';

    if (!UUID_RE.test(barbershopId) || !UUID_RE.test(targetUserId)) {
      return NextResponse.json(
        { ok: false, error: 'Seleciona uma barbearia e um membro válidos.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const { data, error } = await admin.rpc(
      'platform_admin_remove_barbershop_member',
      {
        p_barbershop_id: barbershopId,
        p_user_id: targetUserId,
        p_actor_user_id: user.id,
      },
    );
    if (error) {
      if (error.message.includes('TEAM_MEMBER_NOT_FOUND')) {
        return NextResponse.json(
          { ok: false, error: 'O membro não existe nesta barbearia.' },
          { status: 404, headers: { 'Cache-Control': 'no-store' } },
        );
      }
      if (error.message.includes('OWNER_ACCESS_IMMUTABLE')) {
        return NextResponse.json(
          { ok: false, error: 'O acesso do proprietário não pode ser revogado.' },
          { status: 403, headers: { 'Cache-Control': 'no-store' } },
        );
      }
      if (error.message.includes('INVALID_TEAM_MEMBER')) {
        return NextResponse.json(
          { ok: false, error: 'O membro selecionado não pode ser removido.' },
          { status: 400, headers: { 'Cache-Control': 'no-store' } },
        );
      }
      throw error;
    }

    return NextResponse.json(
      { ok: true, member: data },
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
    console.error('[SILENTRA_ADMIN_MEMBER_REMOVE]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { ok: false, error: 'Não foi possível revogar o acesso.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/members',
  GET__unobserved,
);
export const DELETE = withApiObservability(
  '/api/silentra-admin/members',
  DELETE__unobserved,
);
