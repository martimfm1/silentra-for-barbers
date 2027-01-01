import { withApiObservability } from '@/lib/observability/api';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { isPaidPlan } from '@/lib/billing/plan-tiers';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';

const TEAM_VIEW_ROLES = ['owner', 'admin', 'manager'] as const;
const TEAM_MEMBER_ROLES = [
  'owner',
  'admin',
  'manager',
  'barber',
  'receptionist',
  'staff',
] as const;
// Team functions an owner can hold. `users.role` stays 'owner' either way.
const OWNER_TEAM_ROLES = new Set([
  'barber',
  'admin',
  'manager',
  'receptionist',
  'staff',
]);
const DEFAULT_PERMISSIONS: Record<string, boolean> = {
  dashboard: true,
  agenda: true,
  clients: true,
  services: false,
  team: false,
  messages: false,
  marketing: false,
  loyalty: false,
  automations: false,
  analytics: false,
  qr: false,
  settings: false,
  billing: false,
  pos: false,
  inventory: false,
  commissions: false,
  commission_rules: false,
  commission_periods: false,
  commission_adjustments: false,
  commission_approve: false,
  commission_pay: false,
};

async function createRequestClient(request: Request) {
  const authorization = request.headers.get('Authorization');
  if (authorization?.startsWith('Bearer ')) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('Supabase server configuration is incomplete.');
    }
    return createSupabaseClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return createClient();
}

function defaultPermissionsForRole(role: string) {
  if (role === 'barber') {
    return {
      ...DEFAULT_PERMISSIONS,
      agenda: true,
      clients: true,
      services: true,
    };
  }
  return { ...DEFAULT_PERMISSIONS };
}

async function GET__unobserved(request: Request) {
  const tenant = await requireTenantAuthorization(request, TEAM_VIEW_ROLES);
  if (!tenant.ok) {
    return NextResponse.json(
      {
        error:
          tenant.status === 401
            ? 'Nao autorizado'
            : 'Sem permissao para ver a equipa.',
      },
      { status: tenant.status },
    );
  }

  if (tenant.role !== 'owner') {
    const { data: grant } = await tenant.admin
      .from('barbershop_member_permissions')
      .select('permissions')
      .eq('barbershop_id', tenant.barbershopId)
      .eq('user_id', tenant.userId)
      .maybeSingle();
    if (!Boolean(grant?.permissions?.team)) {
      return NextResponse.json(
        { error: 'Sem permissao para ver a equipa.' },
        { status: 403 },
      );
    }
  }

  const [
    { data: members, error: membersError },
    { data: permissionRows, error: permissionsError },
    { data: inviteRows, error: invitesError },
    { data: professionals, error: professionalsError },
    { data: teamCount, error: teamCountError },
    { data: teamLimit, error: teamLimitError },
    { data: effectivePlan, error: effectivePlanError },
    { data: ownerRole, error: ownerRoleError },
  ] = await Promise.all([
    tenant.admin
      .from('users')
      .select('id, name_complete, email, num_phone, role')
      .eq('barbershop_id', tenant.barbershopId)
      .in('role', [...TEAM_MEMBER_ROLES]),
    tenant.admin
      .from('barbershop_member_permissions')
      .select('user_id, permissions')
      .eq('barbershop_id', tenant.barbershopId),
    tenant.admin
      .from('barbershop_invite_codes')
      .select('used_by, used_at')
      .eq('barbershop_id', tenant.barbershopId)
      .not('used_by', 'is', null),
    tenant.admin
      .from('professionals')
      .select('id, user_id, name, commission_percentage, active')
      .eq('barbershop_id', tenant.barbershopId),
    tenant.admin.rpc('get_effective_team_member_count', {
      p_barbershop_id: tenant.barbershopId,
    }),
    tenant.admin.rpc('get_effective_team_limit', {
      p_barbershop_id: tenant.barbershopId,
    }),
    tenant.admin.rpc('get_effective_billing_plan_for_barbershop', {
      p_barbershop_id: tenant.barbershopId,
    }),
    tenant.admin
      .from('barbershop_owner_roles')
      .select('user_id, role')
      .eq('barbershop_id', tenant.barbershopId)
      .maybeSingle(),
  ]);

  if (
    membersError ||
    permissionsError ||
    invitesError ||
    professionalsError ||
    teamCountError ||
    teamLimitError
  ) {
    console.error('[TEAM_MEMBERS_LIST_FAIL]', {
      members: membersError?.message,
      permissions: permissionsError?.message,
      invites: invitesError?.message,
      professionals: professionalsError?.message,
      teamCount: teamCountError?.message,
      teamLimit: teamLimitError?.message,
    });
    return NextResponse.json(
      { error: 'Nao foi possivel carregar os membros.' },
      { status: 500 },
    );
  }

  // Without the plan or the owner's function the team still loads; the function
  // just cannot be changed from here.
  const ownerRoleReadable = !effectivePlanError && !ownerRoleError;
  if (!ownerRoleReadable)
    console.error('[TEAM_OWNER_ROLE_LOOKUP_FAIL]', {
      effectivePlan: effectivePlanError?.message,
      ownerRole: ownerRoleError?.message,
    });

  const permissionsByUser = new Map(
    (permissionRows ?? []).map((row) => [row.user_id, row.permissions ?? {}]),
  );
  const inviteByUser = new Map<string, string>();
  for (const invite of inviteRows ?? []) {
    if (
      invite.used_by &&
      (!inviteByUser.has(invite.used_by) ||
        invite.used_at < inviteByUser.get(invite.used_by)!)
    ) {
      inviteByUser.set(invite.used_by, invite.used_at);
    }
  }

  const professionalByUser = new Map(
    (professionals ?? [])
      .filter((professional) => professional.user_id)
      .map((professional) => [professional.user_id!, professional]),
  );

  const orderedMembers = [...(members ?? [])].sort((a, b) => {
    if (a.role === 'owner' && b.role !== 'owner') return -1;
    if (a.role !== 'owner' && b.role === 'owner') return 1;
    return (a.name_complete || a.email || '').localeCompare(
      b.name_complete || b.email || '',
    );
  });

  const professionalActiveCount = (professionals ?? []).filter(
    (professional) => professional.active !== false,
  ).length;
  const professionalLimit = Number(teamLimit ?? 1);
  const paidPlan = isPaidPlan(effectivePlan);
  const teamRoleFor = (member: { id: string; role: string }) => {
    if (member.role !== 'owner') return member.role;
    // On Free the owner is always a barber, even if the paid plan has just
    // ended and the stored function has not been cleared yet.
    return paidPlan && ownerRole?.user_id === member.id
      ? ownerRole.role
      : 'barber';
  };
  const unlimited = professionalLimit >= 2147483647;

  return NextResponse.json(
    {
      barbershopId: tenant.barbershopId,
      // null means the plan could not be read, which is not the same as Free.
      plan: effectivePlanError ? null : (effectivePlan ?? 'free'),
      viewerIsOwner: ownerRoleReadable && tenant.role === 'owner',
      canChangeOwnerRole:
        ownerRoleReadable && tenant.role === 'owner' && paidPlan,
      members: orderedMembers.map((member) => ({
        user_id: member.id,
        name_complete: member.name_complete,
        email: member.email,
        num_phone: member.num_phone,
        role: member.role,
        team_role: teamRoleFor(member),
        joined_via_code: inviteByUser.has(member.id),
        joined_at: inviteByUser.get(member.id) ?? null,
        professional: professionalByUser.get(member.id) ?? null,
        permissions: {
          ...defaultPermissionsForRole(member.role),
          ...(permissionsByUser.get(member.id) ?? {}),
        },
      })),
      // `seats` is intentionally the barber/professional quota consumed by the
      // dashboard's team management UI. This is the same pool enforced when a
      // professional profile is created: inactive profiles do not use a seat.
      seats: {
        used: professionalActiveCount,
        limit: professionalLimit,
        unlimited,
      },
      // Keep the actual membership count available for permission/member views.
      teamSeats: {
        used: Number(teamCount ?? 0),
        limit: Number(teamLimit ?? 1),
        unlimited: Number(teamLimit ?? 1) >= 2147483647,
      },
      barberSeats: {
        used: professionalActiveCount,
        active: professionalActiveCount,
        limit: professionalLimit,
        unlimited,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

async function updateOwnerTeamRole(request: Request, role: string) {
  if (!OWNER_TEAM_ROLES.has(role))
    return NextResponse.json({ error: 'Função inválida.' }, { status: 400 });
  const tenant = await requireTenantAuthorization(request, ['owner']);
  if (!tenant.ok)
    return NextResponse.json(
      { error: 'Só o proprietário pode alterar a sua função na equipa.' },
      { status: tenant.status },
    );

  const { data, error } = await tenant.admin.rpc('set_barbershop_owner_role', {
    p_actor_user_id: tenant.userId,
    p_role: role,
  });
  if (!error) return NextResponse.json({ success: true, team_role: data });

  switch (error.message) {
    case 'OWNER_ROLE_REQUIRES_PAID_PLAN':
      return NextResponse.json(
        {
          error:
            'No plano Free, o proprietário é sempre barbeiro. Podes escolher outra função nos planos Pro, Equipa ou Enterprise.',
          code: 'OWNER_ROLE_REQUIRES_PAID_PLAN',
        },
        { status: 403 },
      );
    case 'PROFESSIONAL_LIMIT_REACHED':
      return NextResponse.json(
        {
          error:
            'Não há lugares de barbeiro livres. Remove um barbeiro da equipa ou muda de plano para voltares a ser barbeiro.',
          code: 'LIMIT_REACHED',
        },
        { status: 409 },
      );
    case 'OWNER_REQUIRED':
      return NextResponse.json(
        { error: 'Só o proprietário pode alterar a sua função na equipa.' },
        { status: 403 },
      );
    default:
      console.error('[OWNER_TEAM_ROLE_UPDATE_FAIL]', error.code ?? 'UNKNOWN');
      return NextResponse.json(
        { error: 'Não foi possível alterar a tua função.' },
        { status: 500 },
      );
  }
}

async function PATCH__unobserved(request: Request) {
  const supabase = await createRequestClient(request);
  const user = await getCurrentUser(request);
  if (!user)
    return NextResponse.json({ error: 'Nao autorizado' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  if (typeof body?.userId !== 'string' || typeof body?.role !== 'string')
    return NextResponse.json({ error: 'Dados invalidos.' }, { status: 400 });
  // Only an owner can update members, so a request about oneself is always the
  // owner choosing their own function in the team.
  if (body.userId === user.id) return updateOwnerTeamRole(request, body.role);
  const allowedRoles = new Set([
    'admin',
    'manager',
    'barber',
    'receptionist',
    'staff',
  ]);
  if (!allowedRoles.has(body.role))
    return NextResponse.json({ error: 'Funcao invalida.' }, { status: 400 });
  const permissions =
    body.permissions &&
    typeof body.permissions === 'object' &&
    !Array.isArray(body.permissions)
      ? body.permissions
      : {};
  const { error } = await supabase.rpc('update_barbershop_member', {
    p_user_id: body.userId,
    p_role: body.role,
    p_permissions: permissions,
  });
  if (error) {
    console.error('[TEAM_MEMBER_UPDATE_FAIL]', error);
    if (error.code === '42501')
      return NextResponse.json(
        { error: 'So o proprietario pode alterar funcoes e permissoes.' },
        { status: 403 },
      );
    if (error.message === 'TEAM_MEMBER_LIMIT_REACHED')
      return NextResponse.json(
        {
          error:
            'O plano da barbearia não tem lugares disponíveis para esta equipa.',
        },
        { status: 409 },
      );
    if (error.message === 'PROFESSIONAL_LIMIT_REACHED')
      return NextResponse.json(
        { error: 'Não existem lugares de barbeiro disponíveis neste plano.' },
        { status: 409 },
      );
    return NextResponse.json(
      {
        error:
          error.message === 'owner_role_is_immutable'
            ? 'A funcao do proprietario nao pode ser alterada.'
            : 'Nao foi possivel atualizar o membro.',
      },
      { status: 400 },
    );
  }
  return NextResponse.json({ success: true });
}

async function DELETE__unobserved(request: Request) {
  const supabase = await createRequestClient(request);
  const user = await getCurrentUser(request);
  if (!user)
    return NextResponse.json({ error: 'Nao autorizado' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  if (typeof body?.userId !== 'string')
    return NextResponse.json({ error: 'Dados invalidos.' }, { status: 400 });
  const { error } = await supabase.rpc('remove_barbershop_member', {
    p_user_id: body.userId,
  });
  if (error) {
    console.error('[TEAM_MEMBER_REMOVE_FAIL]', error);
    if (error.code === '42501')
      return NextResponse.json(
        { error: 'So o proprietario pode remover membros.' },
        { status: 403 },
      );
    return NextResponse.json(
      {
        error:
          error.message === 'owner_role_is_immutable'
            ? 'O proprietario nao pode ser removido.'
            : 'Nao foi possivel remover o membro.',
      },
      { status: 400 },
    );
  }
  return NextResponse.json({ success: true });
}

export const GET = withApiObservability('/api/team/members', GET__unobserved);
export const PATCH = withApiObservability(
  '/api/team/members',
  PATCH__unobserved,
);
export const DELETE = withApiObservability(
  '/api/team/members',
  DELETE__unobserved,
);
