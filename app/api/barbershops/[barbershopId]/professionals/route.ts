import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { UUID_PATTERN } from '@/lib/validation';
import { getAccessPlanForRequest } from '@/services/billing/plan-access.guard';
import { getPlanLimit } from '@/lib/billing/plan-features';

export const runtime = 'nodejs';

const PROFESSIONAL_PERMISSION_ALIASES = [
  'team',
  'manage_professionals',
  'team_management',
  'manage_team',
  'professionals',
] as const;

async function canManageProfessionals(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  barbershopId: string,
  allowSelfProfile = false,
) {
  const { data: profile, error: profileError } = await admin
    .from('users')
    .select('id, barbershop_id, role')
    .eq('id', userId)
    .maybeSingle();
  if (
    profileError ||
    !profile?.barbershop_id ||
    profile.barbershop_id !== barbershopId
  )
    return {
      allowed: false as const,
      reason: 'BARBERSHOP_ACCESS_DENIED' as const,
    };
  const role = String(profile.role ?? '').toLowerCase();
  if (['admin', 'owner'].includes(role))
    return { allowed: true as const, role };

  const { data: grant, error: permissionError } = await admin
    .from('staff_permissions')
    .select('permission, allowed')
    .eq('barbershop_id', barbershopId)
    .eq('user_id', userId)
    .in('permission', [...PROFESSIONAL_PERMISSION_ALIASES])
    .eq('allowed', true)
    .limit(1)
    .maybeSingle();
  if (permissionError) {
    console.error(
      '[PROFESSIONAL_PERMISSION_LOOKUP]',
      permissionError.code ?? 'UNKNOWN',
    );
    return {
      allowed: false as const,
      reason: 'PROFESSIONAL_MANAGEMENT_DENIED' as const,
    };
  }
  if (grant?.allowed)
    return { allowed: true as const, role, permission: grant.permission };

  if (allowSelfProfile) {
    const { data: ownProfessional, error: ownProfessionalError } = await admin
      .from('professionals')
      .select('id')
      .eq('barbershop_id', barbershopId)
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle();

    if (ownProfessionalError) {
      console.error(
        '[PROFESSIONAL_SELF_LOOKUP]',
        ownProfessionalError.code ?? 'UNKNOWN',
      );
      return {
        allowed: false as const,
        reason: 'PROFESSIONAL_MANAGEMENT_DENIED' as const,
      };
    }

    if (ownProfessional)
      return { allowed: true as const, role, selfProfile: true as const };
  }

  return {
    allowed: false as const,
    reason: 'PROFESSIONAL_MANAGEMENT_DENIED' as const,
  };
}

async function POST__unobserved(
  request: Request,
  { params }: { params: Promise<{ barbershopId: string }> },
) {
  try {
    const user = await getCurrentUser(request);
    if (!user)
      return NextResponse.json(
        { error: 'Não autenticado.', code: 'UNAUTHORIZED' },
        { status: 401 },
      );
    const { barbershopId } = await params;
    if (!UUID_PATTERN.test(barbershopId))
      return NextResponse.json(
        { error: 'Identificador inválido.', code: 'INVALID_BARBERSHOP_ID' },
        { status: 400 },
      );
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object')
      return NextResponse.json(
        { error: 'Payload inválido.', code: 'INVALID_PAYLOAD' },
        { status: 400 },
      );
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 120)
      return NextResponse.json(
        {
          error:
            'O nome do barbeiro é obrigatório e deve ter no máximo 120 caracteres.',
          code: 'INVALID_NAME',
        },
        { status: 400 },
      );
    const commission = body.commission_percentage;
    if (
      commission !== undefined &&
      commission !== null &&
      (typeof commission !== 'number' ||
        !Number.isInteger(commission) ||
        commission < 0 ||
        commission > 100)
    )
      return NextResponse.json(
        {
          error: 'A comissão deve ser um número inteiro entre 0 e 100.',
          code: 'INVALID_COMMISSION',
        },
        { status: 400 },
      );
    if (body.active !== undefined && typeof body.active !== 'boolean')
      return NextResponse.json(
        { error: 'O campo active é inválido.', code: 'INVALID_ACTIVE' },
        { status: 400 },
      );

    const admin = createAdminClient();
    const authorization = await canManageProfessionals(
      admin,
      user.id,
      barbershopId,
    );
    if (!authorization.allowed)
      return NextResponse.json(
        {
          error:
            authorization.reason === 'BARBERSHOP_ACCESS_DENIED'
              ? 'Acesso negado a esta barbearia.'
              : 'Não tens permissão para gerir profissionais.',
          code: authorization.reason,
        },
        { status: 403 },
      );

    const access = await getAccessPlanForRequest(request);
    if (!access.ok || access.userId !== user.id)
      return NextResponse.json(
        { error: 'Não autenticado.', code: 'UNAUTHORIZED' },
        { status: 401 },
      );
    if (access.plan === 'free') {
      const { count, error: countError } = await admin
        .from('professionals')
        .select('id', { count: 'exact', head: true })
        .eq('barbershop_id', barbershopId);
      if (countError)
        return NextResponse.json(
          { error: 'Não foi possível verificar o perfil profissional.', code: 'QUOTA_CHECK_FAILED' },
          { status: 503 },
        );
      if (Number(count ?? 0) > 0)
        return NextResponse.json(
          { error: 'No plano Free só podes manter o teu perfil profissional.', code: 'PLAN_RESTRICTED' },
          { status: 403 },
        );
    }

    const { data, error } = await admin.rpc(
      'create_professional_with_plan_quota',
      {
        p_actor_user_id: user.id,
        p_barbershop_id: barbershopId,
        p_name: name,
        p_commission_percentage: commission ?? null,
        p_active: body.active ?? true,
      },
    );
    if (!error) return NextResponse.json({ data }, { status: 201 });

    switch (error.message) {
      case 'BARBERSHOP_ACCESS_DENIED':
        return NextResponse.json(
          {
            error: 'Acesso negado a esta barbearia.',
            code: 'BARBERSHOP_ACCESS_DENIED',
          },
          { status: 403 },
        );
      case 'PROFESSIONAL_MANAGEMENT_DENIED':
        console.warn(
          '[PROFESSIONAL_RPC_PERMISSION_STALE]',
          'compatibility path',
        );
        break;
      case 'PROFESSIONAL_LIMIT_REACHED':
        return NextResponse.json(
          {
            error: 'Atingiste o limite de profissionais do teu plano.',
            code: 'LIMIT_REACHED',
          },
          { status: 409 },
        );
      case 'INVALID_NAME':
      case 'INVALID_COMMISSION':
        return NextResponse.json(
          {
            error: 'Os dados do profissional são inválidos.',
            code: 'INVALID_INPUT',
          },
          { status: 400 },
        );
      default:
        console.error('[PROFESSIONAL_CREATE_ERROR]', error.code ?? 'UNKNOWN');
        return NextResponse.json(
          {
            error: 'Não foi possível criar o barbeiro.',
            code: 'CREATE_PROFESSIONAL_FAILED',
          },
          { status: 500 },
        );
    }

    const limit = getPlanLimit(access.plan, 'barbers');
    const { count, error: countError } = await admin
      .from('professionals')
      .select('id', { count: 'exact', head: true })
      .eq('barbershop_id', barbershopId);
    if (countError) {
      console.error(
        '[PROFESSIONAL_QUOTA_LOOKUP]',
        countError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        {
          error: 'Não foi possível verificar o limite da equipa.',
          code: 'QUOTA_CHECK_FAILED',
        },
        { status: 500 },
      );
    }
    if (Number(count ?? 0) >= limit)
      return NextResponse.json(
        {
          error: 'Atingiste o limite de profissionais do teu plano.',
          code: 'LIMIT_REACHED',
        },
        { status: 409 },
      );

    const commissionForPlan =
      access.plan === 'free' ? 100 : (commission ?? 100);
    const { data: professional, error: insertError } = await admin
      .from('professionals')
      .insert({
        barbershop_id: barbershopId,
        name,
        commission_percentage: commissionForPlan,
        active: body.active ?? true,
      })
      .select()
      .single();
    if (insertError || !professional) {
      console.error(
        '[PROFESSIONAL_COMPAT_INSERT]',
        insertError?.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        {
          error: 'Não foi possível criar o barbeiro.',
          code: 'CREATE_PROFESSIONAL_FAILED',
        },
        { status: 500 },
      );
    }
    return NextResponse.json({ data: professional }, { status: 201 });
  } catch (error) {
    console.error(
      '[PROFESSIONAL_CREATE_INTERNAL]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      { error: 'Erro interno.', code: 'INTERNAL_ERROR' },
      { status: 500 },
    );
  }
}

export const POST = withApiObservability(
  '/api/barbershops/[barbershopId]/professionals',
  POST__unobserved,
);

async function PATCH__unobserved(
  request: Request,
  { params }: { params: Promise<{ barbershopId: string }> },
) {
  try {
    const user = await getCurrentUser(request);
    if (!user)
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    const { barbershopId } = await params;
    if (!UUID_PATTERN.test(barbershopId))
      return NextResponse.json(
        { error: 'Identificador inválido.' },
        { status: 400 },
      );
    const body = await request.json().catch(() => null);
    const professionalId =
      typeof body?.professionalId === 'string' ? body.professionalId : '';
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const commission = body?.commission_percentage;
    if (!UUID_PATTERN.test(professionalId) || !name || name.length > 120) {
      return NextResponse.json(
        { error: 'Dados do barbeiro inválidos.' },
        { status: 400 },
      );
    }
    if (
      commission !== undefined &&
      commission !== null &&
      (!Number.isInteger(commission) || commission < 0 || commission > 100)
    ) {
      return NextResponse.json(
        { error: 'A comissão deve estar entre 0 e 100.' },
        { status: 400 },
      );
    }
    if (body?.active !== undefined && typeof body.active !== 'boolean')
      return NextResponse.json({ error: 'Estado inválido.' }, { status: 400 });
    if (
      body?.buffer_minutes !== undefined &&
      body.buffer_minutes !== null &&
      (!Number.isInteger(body.buffer_minutes) ||
        body.buffer_minutes < 0 ||
        body.buffer_minutes > 120)
    ) {
      return NextResponse.json(
        { error: 'Tempo de preparação inválido.' },
        { status: 400 },
      );
    }
    const admin = createAdminClient();
    const authorization = await canManageProfessionals(
      admin,
      user.id,
      barbershopId,
      true,
    );
    if (!authorization.allowed)
      return NextResponse.json(
        { error: 'Não tens permissão para gerir profissionais.' },
        { status: 403 },
      );

    const access = await getAccessPlanForRequest(request);
    if (!access.ok || access.userId !== user.id)
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

    if (access.plan === 'free') {
      const [{ data: target }, { count: activeProfiles }] = await Promise.all([
        admin
          .from('professionals')
          .select('id, user_id')
          .eq('id', professionalId)
          .eq('barbershop_id', barbershopId)
          .maybeSingle(),
        admin
          .from('professionals')
          .select('id', { count: 'exact', head: true })
          .eq('barbershop_id', barbershopId)
          .eq('active', true),
      ]);
      const isLinkedSelf = target?.user_id === user.id;
      const isLegacyOwnerSelf =
        user.id === barbershopId &&
        target?.user_id == null &&
        activeProfiles === 1;
      if (!target || (!isLinkedSelf && !isLegacyOwnerSelf))
        return NextResponse.json(
          { error: 'No plano Free só podes editar o teu próprio perfil.', code: 'SELF_PROFILE_ONLY' },
          { status: 403 },
        );
    }

    const { data, error } = await admin
      .from('professionals')
      .update({
        name,
        ...(access.plan === 'free'
          ? { commission_percentage: 100 }
          : commission !== undefined
            ? { commission_percentage: commission }
            : {}),
        ...(access.plan !== 'free' && body.active !== undefined
          ? { active: body.active }
          : {}),
        ...(body.buffer_minutes !== undefined
          ? { buffer_minutes: body.buffer_minutes }
          : {}),
      })
      .eq('id', professionalId)
      .eq('barbershop_id', barbershopId)
      .select('*')
      .maybeSingle();
    if (error) {
      console.error('[PROFESSIONAL_UPDATE_ERROR]', error.code ?? 'UNKNOWN');
      return NextResponse.json(
        { error: 'Não foi possível guardar as alterações do barbeiro.' },
        { status: 500 },
      );
    }
    if (!data)
      return NextResponse.json(
        { error: 'Barbeiro não encontrado nesta barbearia.' },
        { status: 404 },
      );
    return NextResponse.json({ data });
  } catch {
    return NextResponse.json(
      { error: 'Erro interno ao guardar o barbeiro.' },
      { status: 500 },
    );
  }
}

async function DELETE__unobserved(
  request: Request,
  { params }: { params: Promise<{ barbershopId: string }> },
) {
  try {
    const user = await getCurrentUser(request);
    if (!user)
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    const { barbershopId } = await params;
    const access = await getAccessPlanForRequest(request);
    if (!access.ok || access.userId !== user.id)
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    if (access.plan === 'free')
      return NextResponse.json(
        { error: 'No plano Free, o perfil principal não pode ser removido.', code: 'PLAN_RESTRICTED' },
        { status: 403 },
      );
    if (!UUID_PATTERN.test(barbershopId))
      return NextResponse.json(
        { error: 'Identificador inválido.' },
        { status: 400 },
      );
    const body = await request.json().catch(() => null);
    const professionalId =
      typeof body?.professionalId === 'string' ? body.professionalId : '';
    if (!UUID_PATTERN.test(professionalId))
      return NextResponse.json(
        { error: 'Identificador do barbeiro inválido.' },
        { status: 400 },
      );
    const admin = createAdminClient();
    const authorization = await canManageProfessionals(
      admin,
      user.id,
      barbershopId,
    );
    if (!authorization.allowed)
      return NextResponse.json(
        { error: 'Não tens permissão para gerir profissionais.' },
        { status: 403 },
      );
    const { data, error } = await admin
      .from('professionals')
      .delete()
      .eq('id', professionalId)
      .eq('barbershop_id', barbershopId)
      .select('id')
      .maybeSingle();
    if (error) {
      console.error('[PROFESSIONAL_DELETE_ERROR]', error.code ?? 'UNKNOWN');
      return NextResponse.json(
        { error: 'Não foi possível remover o barbeiro.' },
        { status: 500 },
      );
    }
    if (!data)
      return NextResponse.json(
        { error: 'Barbeiro não encontrado nesta barbearia.' },
        { status: 404 },
      );
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: 'Erro interno ao remover o barbeiro.' },
      { status: 500 },
    );
  }
}

export const PATCH = withApiObservability(
  '/api/barbershops/[barbershopId]/professionals',
  PATCH__unobserved,
);
export const DELETE = withApiObservability(
  '/api/barbershops/[barbershopId]/professionals',
  DELETE__unobserved,
);
