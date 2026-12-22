import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';

const PERMISSIONS = new Set([
  'organization.read',
  'organization.manage',
  'locations.read',
  'locations.manage',
  'locations.list_assigned',
  'appointments.read',
  'appointments.create',
  'appointments.manage',
  'appointments.manage_own',
  'staff.read',
  'staff.manage',
  'services.read',
  'services.manage',
  'clients.read',
  'clients.manage',
  'reports.read',
  'pos.manage',
  'inventory.manage',
  'commissions.read',
  'commissions.manage',
  'team.read',
  'team.manage',
  'team.audit',
  'billing.read',
  'billing.manage',
]);

async function POST__unobserved(request: Request) {
  const tenant = await requireTenantAuthorization(request, ['owner']);
  if (!tenant.ok)
    return NextResponse.json(
      { error: 'Apenas o proprietário pode criar papéis.' },
      { status: tenant.status },
    );
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const description =
    typeof body?.description === 'string'
      ? body.description.trim().slice(0, 240)
      : null;
  const permissions =
    body?.permissions &&
    typeof body.permissions === 'object' &&
    !Array.isArray(body.permissions)
      ? (body.permissions as Record<string, unknown>)
      : null;
  if (
    name.length < 2 ||
    name.length > 80 ||
    !permissions ||
    Object.entries(permissions).some(
      ([key, value]) => !PERMISSIONS.has(key) || typeof value !== 'boolean',
    )
  ) {
    return NextResponse.json(
      { error: 'Nome ou matriz de permissões inválida.' },
      { status: 400 },
    );
  }
  const key =
    'custom_' +
    name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 25) +
    '_' +
    randomUUID().slice(0, 8);
  const { data, error } = await tenant.admin
    .from('enterprise_roles')
    .insert({
      barbershop_id: tenant.barbershopId,
      role_key: key,
      name,
      description,
      permissions,
      is_system: false,
      created_by: tenant.userId,
    })
    .select('id,role_key,name,description,permissions,is_system')
    .single();
  if (error)
    return NextResponse.json(
      { error: 'Não foi possível criar o papel.' },
      { status: 500 },
    );
  await tenant.admin.from('enterprise_team_audit').insert({
    barbershop_id: tenant.barbershopId,
    actor_id: tenant.userId,
    operation: 'role.created',
    details: { role_id: data.id, role_key: key, name },
  });
  return NextResponse.json({ role: data }, { status: 201 });
}
export const POST = withApiObservability(
  '/api/enterprise/team/roles',
  POST__unobserved,
);
