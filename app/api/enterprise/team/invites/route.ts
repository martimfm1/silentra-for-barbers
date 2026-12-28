import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { sendEmail, isResendEmailConfigured } from '@/lib/email/transport';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';

const TEAM_ROLES = [
  'owner',
  'admin',
  'manager',
  'barber',
  'receptionist',
  'staff',
] as const;
type AuthorizedTenant = Extract<
  Awaited<ReturnType<typeof requireTenantAuthorization>>,
  { ok: true }
>;

async function canManageTeam(tenant: AuthorizedTenant) {
  if (tenant.role === 'owner') return true;
  const { data: scope } = await tenant.admin
    .from('enterprise_member_scopes')
    .select('role_id')
    .eq('barbershop_id', tenant.barbershopId)
    .eq('user_id', tenant.userId)
    .maybeSingle();
  if (!scope?.role_id) return false;
  const { data: role } = await tenant.admin
    .from('enterprise_roles')
    .select('permissions')
    .eq('id', scope.role_id)
    .eq('barbershop_id', tenant.barbershopId)
    .maybeSingle();
  const { data: override } = await tenant.admin
    .from('enterprise_permission_overrides')
    .select('allowed')
    .eq('barbershop_id', tenant.barbershopId)
    .eq('user_id', tenant.userId)
    .is('location_id', null)
    .eq('permission', 'team.manage')
    .maybeSingle();
  return override
    ? override.allowed === true
    : role?.permissions?.['team.manage'] === true;
}

async function createRequestClient(request: Request) {
  const authorization = request.headers.get('Authorization');
  if (authorization?.startsWith('Bearer ')) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseAnonKey)
      throw new Error('Supabase server configuration is incomplete.');
    return createSupabaseClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return createClient();
}

async function GET__unobserved(request: Request) {
  const tenant = await requireTenantAuthorization(request, ['owner']);
  if (!tenant.ok)
    return NextResponse.json(
      { error: 'Sem permissões.' },
      { status: tenant.status },
    );
  const { data, error } = await tenant.admin
    .from('enterprise_team_invites')
    .select(
      'id,email,role_id,scope_type,location_ids,invited_by,expires_at,accepted_at,revoked_at,created_at',
    )
    .eq('barbershop_id', tenant.barbershopId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error)
    return NextResponse.json(
      { error: 'Não foi possível carregar os convites.' },
      { status: 500 },
    );
  return NextResponse.json(
    { invites: data ?? [] },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

async function POST__unobserved(request: Request) {
  const tenant = await requireTenantAuthorization(request, TEAM_ROLES);
  if (!tenant.ok)
    return NextResponse.json(
      { error: 'Sem permissões para convidar membros.' },
      { status: tenant.status },
    );
  if (!(await canManageTeam(tenant)))
    return NextResponse.json(
      { error: 'Sem permissões para convidar membros.' },
      { status: 403 },
    );
  const user = await getCurrentUser(request);
  if (!user)
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  if (!isResendEmailConfigured())
    return NextResponse.json(
      { error: 'O envio de convites por email não está configurado.' },
      { status: 503 },
    );
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const email =
    typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const roleId = typeof body?.roleId === 'string' ? body.roleId : '';
  const scopeType = body?.scopeType === 'global' ? 'global' : 'locations';
  const locationIds =
    scopeType === 'locations' && Array.isArray(body?.locationIds)
      ? [
          ...new Set(
            body.locationIds.filter(
              (id): id is string => typeof id === 'string',
            ),
          ),
        ]
      : [];
  const expiresInHours = [24, 72, 168, 336].includes(
    Number(body?.expiresInHours),
  )
    ? Number(body?.expiresInHours)
    : 168;
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !roleId ||
    (scopeType === 'locations' && !locationIds.length)
  )
    return NextResponse.json(
      { error: 'Email, papel e localizações são obrigatórios.' },
      { status: 400 },
    );
  const token = randomBytes(32).toString('hex');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const supabase = await createRequestClient(request);
  const { data: inviteId, error } = await supabase.rpc(
    'enterprise_create_team_invite',
    {
      p_email: email,
      p_token_hash: tokenHash,
      p_role_id: roleId,
      p_scope_type: scopeType,
      p_location_ids: locationIds,
      p_expires_in_hours: expiresInHours,
    },
  );
  if (error) {
    const seatLimitReached =
      error.message.includes('TEAM_SEAT_LIMIT_REACHED');
    const alreadyAssigned =
      error.message === 'member_already_assigned_to_an_organization';
    const duplicateInvite = error.code === '23505';

    return NextResponse.json(
      {
        error: seatLimitReached
          ? 'A tua equipa atingiu o limite de profissionais do plano atual. Faz upgrade do plano ou liberta uma vaga antes de enviares outro convite.'
          : alreadyAssigned
            ? 'Este email já pertence a outra organização.'
            : duplicateInvite
              ? 'Já existe um convite ativo para este email.'
              : 'Não foi possível criar o convite.',
      },
      { status: seatLimitReached || duplicateInvite ? 409 : 400 },
    );
  }
  const origin = new URL(request.url).origin;
  const inviteUrl = origin + '/team-invite/accept#' + encodeURIComponent(token);
  const { data: organization } = await tenant.admin
    .from('barbershops')
    .select('name')
    .eq('id', tenant.barbershopId)
    .maybeSingle();
  const sent = await sendEmail({
    to: email,
    subject: 'Convite para integrar a equipa — Silentra',
    htmlContent:
      '<h1>Foste convidado para uma equipa Silentra</h1><p>O proprietário de uma organização convidou-te para integrares a equipa.</p><p><a href="' +
      inviteUrl +
      '">Aceitar convite</a></p><p>Este convite expira em ' +
      expiresInHours +
      ' horas e só pode ser aceite com o email convidado.</p>',
    textContent: 'Aceita o convite da Silentra: ' + inviteUrl,
    templateId: 'enterprise-team-invitation',
    templateVariables: {
      INVITEE_NAME: email,
      ORGANIZATION_NAME: organization?.name || 'A tua organização',
      INVITER_NAME: user.user_metadata?.full_name || user.email || 'Administrador',
      ROLE_NAME: 'Membro da equipa',
      SCOPE_DESCRIPTION: scopeType === 'global' ? 'Acesso global à organização' : 'Acesso às localizações selecionadas',
      EXPIRY_HOURS: String(expiresInHours),
      INVITE_URL: inviteUrl,
    },
    senderPurpose: 'transactional',
  });
  if (!sent.success) {
    const rollback = await supabase.rpc('enterprise_revoke_team_invite', {
      p_invite_id: inviteId,
    });
    console.error(
      '[ENTERPRISE_INVITE_EMAIL_FAILED]',
      sent.errorCode,
      rollback.error?.code ?? null,
    );
    return NextResponse.json(
      { error: 'O convite não foi enviado. Tenta novamente.' },
      { status: 502 },
    );
  }
  return NextResponse.json(
    { success: true, inviteId, expiresInHours },
    { status: 201 },
  );
}

async function DELETE__unobserved(request: Request) {
  const tenant = await requireTenantAuthorization(request, TEAM_ROLES);
  if (!tenant.ok)
    return NextResponse.json(
      { error: 'Sem permissões para revogar convites.' },
      { status: tenant.status },
    );
  if (!(await canManageTeam(tenant)))
    return NextResponse.json(
      { error: 'Sem permissões para revogar convites.' },
      { status: 403 },
    );
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (typeof body?.inviteId !== 'string')
    return NextResponse.json({ error: 'Convite inválido.' }, { status: 400 });
  const supabase = await createRequestClient(request);
  const { error } = await supabase.rpc('enterprise_revoke_team_invite', {
    p_invite_id: body.inviteId,
  });
  if (error)
    return NextResponse.json(
      { error: 'Não foi possível revogar o convite.' },
      { status: 400 },
    );
  return NextResponse.json({ success: true });
}

export const GET = withApiObservability(
  '/api/enterprise/team/invites',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/team/invites',
  POST__unobserved,
);
export const DELETE = withApiObservability(
  '/api/enterprise/team/invites',
  DELETE__unobserved,
);
