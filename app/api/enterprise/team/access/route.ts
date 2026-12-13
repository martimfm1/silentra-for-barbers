import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { requireTenantAuthorization, type TenantRole } from '@/services/modules/tenant-authorization';

const TEAM_ROLES: readonly TenantRole[] = ['owner', 'admin', 'manager', 'barber', 'receptionist', 'staff'];
type AuthorizedTenant = Extract<Awaited<ReturnType<typeof requireTenantAuthorization>>, { ok: true }>;

async function createRequestClient(request: Request) {
  const authorization = request.headers.get('Authorization');
  if (authorization?.startsWith('Bearer ')) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseAnonKey) throw new Error('Supabase server configuration is incomplete.');
    return createSupabaseClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return createClient();
}

async function canManageEnterpriseTeam(tenant: AuthorizedTenant) {
  if (tenant.role === 'owner') return true;
  const { data: scope } = await tenant.admin
    .from('enterprise_member_scopes')
    .select('role_id,scope_type')
    .eq('barbershop_id', tenant.barbershopId)
    .eq('user_id', tenant.userId)
    .maybeSingle();
  if (!scope?.role_id || scope.scope_type !== 'global') return false;
  const { data: role } = await tenant.admin
    .from('enterprise_roles')
    .select('role_key,permissions')
    .eq('id', scope.role_id)
    .eq('barbershop_id', tenant.barbershopId)
    .maybeSingle();
  return role?.role_key === 'admin' && role.permissions?.['team.manage'] === true;
}

async function GET__unobserved(request: Request) {
  const tenant = await requireTenantAuthorization(request, TEAM_ROLES);
  if (!tenant.ok) return NextResponse.json({ error: 'Sem permissões para gerir acessos.' }, { status: tenant.status });
  if (!(await canManageEnterpriseTeam(tenant))) return NextResponse.json({ error: 'Sem permissões para gerir acessos.' }, { status: 403 });

  const [roles, scopes, scopeLocations, overrides, locations, audit, members, invites, actorScope] = await Promise.all([
    tenant.admin.from('enterprise_roles').select('id,role_key,name,description,permissions,is_system').eq('barbershop_id', tenant.barbershopId).order('is_system', { ascending: false }).order('name'),
    tenant.admin.from('enterprise_member_scopes').select('id,user_id,role_id,scope_type,created_at').eq('barbershop_id', tenant.barbershopId),
    tenant.admin.from('enterprise_member_scope_locations').select('membership_scope_id,location_id').eq('barbershop_id', tenant.barbershopId),
    tenant.admin.from('enterprise_permission_overrides').select('id,user_id,location_id,permission,allowed,updated_at').eq('barbershop_id', tenant.barbershopId),
    tenant.admin.from('locations').select('id,name,active').eq('parent_barbershop_id', tenant.barbershopId).eq('active', true).order('name'),
    tenant.admin.from('enterprise_team_audit').select('id,actor_id,target_user_id,invite_id,operation,details,created_at').eq('barbershop_id', tenant.barbershopId).order('created_at', { ascending: false }).limit(50),
    tenant.admin.from('users').select('id,name_complete,email,role').eq('barbershop_id', tenant.barbershopId).neq('role', 'client'),
    tenant.admin.from('enterprise_team_invites').select('id,email,role_id,scope_type,expires_at,accepted_at,revoked_at,created_at').eq('barbershop_id', tenant.barbershopId).order('created_at', { ascending: false }).limit(50),
    tenant.admin.from('enterprise_member_scopes').select('role_id').eq('barbershop_id', tenant.barbershopId).eq('user_id', tenant.userId).maybeSingle(),
  ]);
  const failed = [roles, scopes, scopeLocations, overrides, locations, audit, members, invites, actorScope].find((item) => item.error);
  if (failed?.error) return NextResponse.json({ error: 'Não foi possível carregar as permissões.' }, { status: 500 });

  const actorRole = actorScope.data?.role_id ? roles.data?.find((item) => item.id === actorScope.data?.role_id) : null;
  const auditOverride = overrides.data?.find((item) => item.user_id === tenant.userId && item.location_id === null && item.permission === 'team.audit');
  const canViewAudit = tenant.role === 'owner' || (actorScope.data?.scope_type === 'global' && (auditOverride ? auditOverride.allowed : actorRole?.permissions?.['team.audit'] === true));
  const assignableRoleIds = (roles.data ?? []).filter((candidate) =>
    candidate.role_key !== 'owner' &&
    (tenant.role === 'owner' || (
      candidate.role_key !== 'admin' &&
      Object.entries(candidate.permissions ?? {}).every(([permission, allowed]) =>
        allowed !== true || actorRole?.permissions?.[permission] === true
      )
    ))
  ).map((candidate) => candidate.id);
  return NextResponse.json({
    roles: roles.data ?? [],
    scopes: scopes.data ?? [],
    scopeLocations: scopeLocations.data ?? [],
    overrides: overrides.data ?? [],
    locations: locations.data ?? [],
    audit: canViewAudit ? (audit.data ?? []) : [],
    canViewAudit,
    members: members.data ?? [],
    invites: invites.data ?? [],
    canManageInvites: await canManageEnterpriseTeam(tenant),
    canManageRoles: tenant.role === 'owner',
    canManageGlobalAccess: tenant.role === 'owner',\n    assignableRoleIds,
  }, { headers: { 'Cache-Control': 'no-store' } });
}

async function PUT__unobserved(request: Request) {
  const tenant = await requireTenantAuthorization(request, TEAM_ROLES);
  if (!tenant.ok) return NextResponse.json({ error: 'Sem permissões para gerir acessos.' }, { status: tenant.status });
  if (!(await canManageEnterpriseTeam(tenant))) return NextResponse.json({ error: 'Sem permissões para gerir acessos.' }, { status: 403 });

  const user = await getCurrentUser(request);
  if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const supabase = await createRequestClient(request);

  if (body?.action === 'assign') {
    if (typeof body.userId !== 'string' || typeof body.roleId !== 'string' ||
      !['global', 'locations'].includes(String(body.scopeType)) ||
      (body.locationIds !== undefined && (!Array.isArray(body.locationIds) || body.locationIds.some((id) => typeof id !== 'string')))) {
      return NextResponse.json({ error: 'Dados de acesso inválidos.' }, { status: 400 });
    }
    const { error } = await supabase.rpc('enterprise_set_member_access', {
      p_user_id: body.userId,
      p_role_id: body.roleId,
      p_scope_type: body.scopeType,
      p_location_ids: body.scopeType === 'locations' ? [...new Set((body.locationIds as string[] | undefined) ?? [])] : [],
    });
    if (error) return NextResponse.json({ error: error.code === '42501' ? 'Não tens autorização para atribuir este acesso.' : 'Não foi possível atualizar o acesso.' }, { status: error.code === '42501' ? 403 : 400 });
    return NextResponse.json({ success: true });
  }

  if (body?.action === 'override') {
    if (typeof body.userId !== 'string' || typeof body.permission !== 'string' || typeof body.allowed !== 'boolean' ||
      (body.locationId !== null && body.locationId !== undefined && typeof body.locationId !== 'string')) {
      return NextResponse.json({ error: 'Exceção de permissão inválida.' }, { status: 400 });
    }
    const { error } = await supabase.rpc('enterprise_set_permission_override', {
      p_user_id: body.userId,
      p_permission: body.permission,
      p_allowed: body.allowed,
      p_location_id: (body.locationId as string | null | undefined) ?? null,
    });
    if (error) return NextResponse.json({ error: error.code === '42501' ? 'Não tens autorização para conceder esta permissão.' : 'Não foi possível guardar a exceção.' }, { status: error.code === '42501' ? 403 : 400 });
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: 'Ação desconhecida.' }, { status: 400 });
}

export const GET = withApiObservability('/api/enterprise/team/access', GET__unobserved);
export const PUT = withApiObservability('/api/enterprise/team/access', PUT__unobserved);
