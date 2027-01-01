import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import type { NavigationPermission } from '@/app/dashboard/_components/dashboard-plan-navigation';
import {
  ModuleAuthorizationError,
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
import {
  requireTenantAuthorization,
  type TenantRole,
} from '@/services/modules/tenant-authorization';

type TenantAccess = Extract<
  Awaited<ReturnType<typeof requireTenantAuthorization>>,
  { ok: true }
>;

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TEAM_ROLES: readonly TenantRole[] = [
  'owner',
  'admin',
  'manager',
  'barber',
  'receptionist',
  'staff',
];
/** Roles that may move between barbershops. Everyone else stays where they are assigned. */
const SWITCHING_ROLES: readonly TenantRole[] = ['owner', 'admin', 'manager'];

/** Same keys the module routes accept for each area. */
const MODULE_AREAS: ReadonlyArray<[NavigationPermission, string[]]> = [
  ['analytics', ['analytics', 'dashboard']],
  ['clients', ['clients']],
  ['commissions', ['commissions']],
  ['inventory', ['inventory']],
  ['loyalty', ['loyalty']],
  ['marketing', ['marketing']],
  ['pos', ['pos']],
];

const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};

/**
 * Areas this person cannot open, so the navigation does not offer pages that
 * would only answer with a refusal. It hides links; it never grants access.
 */
async function getDeniedAreas(
  access: TenantAccess,
): Promise<NavigationPermission[]> {
  if (access.role === 'owner') return [];
  const [modules, member, legacy] = await Promise.all([
    Promise.all(
      MODULE_AREAS.map(async ([area, keys]) => {
        const { data, error } = await access.admin
          .rpc('get_module_access_context', {
            p_user_id: access.userId,
            p_permission_keys: keys,
          })
          .maybeSingle<{ permission_granted: boolean }>();
        if (error) throw error;
        return data?.permission_granted === true ? null : area;
      }),
    ),
    access.admin
      .from('barbershop_member_permissions')
      .select('permissions')
      .eq('barbershop_id', access.barbershopId)
      .eq('user_id', access.userId)
      .maybeSingle(),
    access.admin
      .from('staff_permissions')
      .select('permission')
      .eq('barbershop_id', access.barbershopId)
      .eq('user_id', access.userId)
      .in('permission', ['agenda', 'appointments'])
      .eq('allowed', true)
      .limit(1),
  ]);
  if (member.error) throw member.error;
  if (legacy.error) throw legacy.error;

  const grants = (member.data?.permissions ?? {}) as Record<string, unknown>;
  const agendaRequests =
    access.role === 'admin' ||
    (member.data
      ? grants.agenda === true || grants.appointments === true
      : (legacy.data ?? []).length > 0);
  const team =
    (access.role === 'admin' || access.role === 'manager') &&
    Boolean(grants.team);

  return [
    ...modules.filter((area): area is NavigationPermission => area !== null),
    ...(agendaRequests ? [] : (['agenda_requests'] as const)),
    ...(team ? [] : (['team'] as const)),
    ...(access.role === 'admin' ? [] : (['administration'] as const)),
    // Reviews have no barbershop yet, so the API refuses whoever is limited
    // to some barbershops.
    ...(access.scopeType === 'locations' || modules.includes('clients')
      ? (['reviews'] as const)
      : []),
  ];
}

/**
 * Barbershops the signed-in person can see, and whether they may switch.
 * This only feeds the dashboard switcher: every data route keeps checking
 * the requested location on its own.
 */
async function GET__unobserved(request: Request) {
  try {
    await requireModuleContext('multi_location', undefined, request).catch(
      (error) => {
        // Equipa has one barbershop, but its team still has permissions.
        if (
          error instanceof ModuleAuthorizationError &&
          error.code === 'FEATURE_NOT_INCLUDED'
        )
          return requireModuleContext('pos', undefined, request);
        throw error;
      },
    );
    const access = await requireTenantAuthorization(request, TEAM_ROLES);
    if (!access.ok) {
      return NextResponse.json(
        { error: 'Sem acesso a estas barbearias.' },
        { status: access.status, headers },
      );
    }

    const isAdmin = access.role === 'owner' || access.role === 'admin';
    // Hiding links is a courtesy: if it fails, the switcher still has to work.
    const deniedAreas = await getDeniedAreas(access).catch((error) => {
      console.warn(
        '[DASHBOARD_LOCATION_CONTEXT]',
        error instanceof Error ? error.message : 'ACCESS_LOOKUP_FAILED',
      );
      return [];
    });
    if (access.locationIds.length === 0) {
      return NextResponse.json(
        { locations: [], canSwitch: false, isAdmin, deniedAreas },
        { headers },
      );
    }

    const { data, error } = await access.admin
      .from('locations')
      .select('id,name,address,is_default')
      .eq('parent_barbershop_id', access.barbershopId)
      .eq('active', true)
      .in('id', access.locationIds)
      .order('is_default', { ascending: false })
      .order('name');
    if (error) throw error;

    const locations = data ?? [];
    return NextResponse.json(
      {
        locations,
        canSwitch:
          SWITCHING_ROLES.includes(access.role) && locations.length > 1,
        isAdmin,
        deniedAreas,
      },
      { headers },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    console.error(
      '[DASHBOARD_LOCATION_CONTEXT]',
      error instanceof Error ? error.message : 'UNKNOWN',
    );
    return NextResponse.json(
      { error: 'Não foi possível carregar as barbearias.' },
      { status: 500, headers },
    );
  }
}

export const GET = withApiObservability(
  '/api/dashboard/location-context',
  GET__unobserved,
);
