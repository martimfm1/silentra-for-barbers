import { getCurrentUser } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export type TenantRole =
  'owner' | 'admin' | 'manager' | 'barber' | 'receptionist' | 'staff';

/**
 * Whether the barbershop has ever had locations, active or not. Lookup errors
 * answer yes, so the caller keeps requiring an explicit assignment.
 */
export async function hasAnyLocation(
  admin: ReturnType<typeof createAdminClient>,
  barbershopId: string,
): Promise<boolean> {
  const { data, error } = await admin
    .from('locations')
    .select('id')
    .eq('parent_barbershop_id', barbershopId)
    .limit(1);
  return Boolean(error) || (data ?? []).length > 0;
}

export async function hasRequestLocationAccess(
  request: Request,
  admin: ReturnType<typeof createAdminClient>,
  barbershopId: string,
  allowedLocationIds: string[],
  userId: string,
  permissionKeys: readonly string[] = [],
): Promise<boolean> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const isTeamManagementPath =
    pathname.startsWith('/api/enterprise/team/access') ||
    pathname.startsWith('/api/enterprise/team/invites');
  const isMetadataPath = pathname === '/api/modules/access';
  if (isTeamManagementPath || isMetadataPath) return true;

  const body = (await request
    .clone()
    .json()
    .catch(() => null)) as Record<string, unknown> | null;
  const bodyRecord = (body && typeof body === 'object' ? body : {}) as Record<
    string,
    unknown
  >;
  const locationId =
    url.searchParams.get('locationId') ??
    url.searchParams.get('location_id') ??
    (typeof bodyRecord.locationId === 'string'
      ? bodyRecord.locationId
      : null) ??
    (typeof bodyRecord.location_id === 'string'
      ? bodyRecord.location_id
      : null);
  const rawLocationIds = bodyRecord.locationIds ?? bodyRecord.location_ids;
  const locationIds = Array.isArray(rawLocationIds)
    ? rawLocationIds.filter(
        (value): value is string => typeof value === 'string',
      )
    : (
        url.searchParams.get('locationIds') ??
        url.searchParams.get('location_ids') ??
        ''
      )
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);

  if (locationId && !allowedLocationIds.includes(locationId)) return false;
  if (
    locationIds.length > 0 &&
    !locationIds.every((id) => allowedLocationIds.includes(id))
  )
    return false;
  const requestedLocationIds = new Set<string>();
  if (locationId) requestedLocationIds.add(locationId);
  for (const id of locationIds) requestedLocationIds.add(id);
  // A location-scoped member may omit locationId on collection endpoints
  // whose server-side query is already constrained by the complete allowed
  // location set. Use only those assigned IDs, never every tenant location.
  if (requestedLocationIds.size === 0) {
    for (const id of allowedLocationIds) requestedLocationIds.add(id);
  }

  const appointmentId =
    pathname.match(/\/api\/appointments\/([0-9a-f-]{36})(?:\/|$)/i)?.[1] ??
    url.searchParams.get('appointmentId') ??
    url.searchParams.get('appointment_id') ??
    (typeof bodyRecord.appointmentId === 'string'
      ? bodyRecord.appointmentId
      : null) ??
    (typeof bodyRecord.appointment_id === 'string'
      ? bodyRecord.appointment_id
      : null);
  if (appointmentId) {
    const { data: appointment, error } = await admin
      .from('appointments')
      .select('location_id')
      .eq('id', appointmentId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (
      error ||
      !appointment?.location_id ||
      !allowedLocationIds.includes(appointment.location_id)
    )
      return false;
    if (locationId && appointment.location_id !== locationId) return false;
    if (
      locationIds.length > 0 &&
      !locationIds.includes(appointment.location_id)
    )
      return false;
    requestedLocationIds.add(appointment.location_id);
  }

  const clientId = pathname.match(
    /\/api\/crm\/clients\/([0-9a-f-]{36})(?:\/|$)/i,
  )?.[1];
  if (clientId) {
    const clientLocationScope = locationId
      ? [locationId]
      : locationIds.length > 0
        ? locationIds
        : allowedLocationIds;
    if (clientLocationScope.length === 0) return false;
    const { data: clientAppointments, error } = await admin
      .from('appointments')
      .select('location_id')
      .eq('barbershop_id', barbershopId)
      .eq('client_id', clientId)
      .in('location_id', clientLocationScope);
    if (error || !clientAppointments?.length) return false;
    for (const appointment of clientAppointments)
      requestedLocationIds.add(appointment.location_id);
  }

  const professionalId =
    pathname.match(/\/api\/professionals\/([0-9a-f-]{36})(?:\/|$)/i)?.[1] ??
    url.searchParams.get('professionalId') ??
    url.searchParams.get('professional_id') ??
    (typeof bodyRecord.professionalId === 'string'
      ? bodyRecord.professionalId
      : null) ??
    (typeof bodyRecord.professional_id === 'string'
      ? bodyRecord.professional_id
      : null);
  if (professionalId) {
    const requestedLocations = locationId ? [locationId] : locationIds;
    if (requestedLocations.length === 0) return false;
    const { data: assignments, error } = await admin
      .from('professional_locations')
      .select('location_id')
      .eq('professional_id', professionalId);
    if (
      error ||
      !requestedLocations.every((requestedId) =>
        (assignments ?? []).some(
          (assignment) => assignment.location_id === requestedId,
        ),
      )
    )
      return false;
    for (const id of requestedLocations) requestedLocationIds.add(id);
  }

  if (requestedLocationIds.size === 0) return false;
  if (permissionKeys.length > 0) {
    const aliases: Record<string, string> = {
      agenda: 'appointments.read',
      appointments: 'appointments.read',
      clients: 'clients.read',
      services: 'services.manage',
      manage_professionals: 'staff.manage',
      team: 'team.manage',
      analytics: 'reports.read',
      inventory: 'inventory.manage',
      pos: 'pos.manage',
      commissions: 'commissions.manage',
    };
    const permissionNames = [
      ...new Set([
        ...permissionKeys,
        ...permissionKeys.map((key) => aliases[key] ?? key),
      ]),
    ];
    const { data: overrides, error: overrideError } = await admin
      .from('enterprise_permission_overrides')
      .select('location_id,permission,allowed')
      .eq('barbershop_id', barbershopId)
      .eq('user_id', userId)
      .in('location_id', [...requestedLocationIds])
      .in('permission', permissionNames);
    if (
      overrideError ||
      (overrides ?? []).some((override) => override.allowed === false)
    )
      return false;
  }
  return true;
}

export type TenantAuthorizationResult =
  | {
      ok: true;
      userId: string;
      barbershopId: string;
      role: TenantRole;
      scopeType: 'global' | 'locations' | null;
      locationIds: string[];
      admin: ReturnType<typeof createAdminClient>;
    }
  | { ok: false; status: 401 | 403 };

/**
 * Server-side tenant boundary for internal routes. Enterprise role resolution
 * is performed server-side; location-scoped administrators are deliberately
 * represented as managers so they cannot pass legacy global-admin guards.
 */
export async function requireTenantAuthorization(
  request: Request | undefined,
  allowedRoles: readonly TenantRole[],
): Promise<TenantAuthorizationResult> {
  const user = await getCurrentUser(request);
  if (!user) return { ok: false, status: 401 };

  const admin = createAdminClient();
  const { data: profile, error } = await admin
    .from('users')
    .select('barbershop_id, role')
    .eq('id', user.id)
    .maybeSingle();

  if (error || !profile?.barbershop_id) {
    return { ok: false, status: 403 };
  }

  let role = String(profile.role ?? '').toLowerCase() as TenantRole;
  let scopeType: 'global' | 'locations' | null =
    role === 'owner' ? 'global' : null;
  let locationIds: string[] = [];

  if (role !== 'owner') {
    const { data: scope, error: scopeError } = await admin
      .from('enterprise_member_scopes')
      .select('id,role_id,scope_type')
      .eq('barbershop_id', profile.barbershop_id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (scopeError) return { ok: false, status: 403 };

    if (scope) {
      scopeType = scope.scope_type === 'global' ? 'global' : 'locations';
      const { data: enterpriseRole, error: roleError } = await admin
        .from('enterprise_roles')
        .select('role_key')
        .eq('id', scope.role_id)
        .eq('barbershop_id', profile.barbershop_id)
        .maybeSingle();

      if (roleError || !enterpriseRole?.role_key) {
        return { ok: false, status: 403 };
      }

      switch (enterpriseRole.role_key) {
        case 'admin':
          role = scopeType === 'global' ? 'admin' : 'manager';
          break;
        case 'manager':
          role = 'manager';
          break;
        case 'reception':
          role = 'receptionist';
          break;
        case 'professional':
          role = 'barber';
          break;
        default:
          // Custom roles retain their conservative base identity. Permission-
          // aware routes should use requireModuleContext / Enterprise RPC guards.
          role = String(profile.role ?? 'barber').toLowerCase() as TenantRole;
      }

      const locationQuery = admin
        .from('enterprise_member_scope_locations')
        .select('location_id')
        .eq('barbershop_id', profile.barbershop_id)
        .eq('membership_scope_id', scope.id);

      if (scopeType === 'global') {
        const { data: locations, error: locationsError } = await admin
          .from('locations')
          .select('id')
          .eq('parent_barbershop_id', profile.barbershop_id)
          .eq('active', true);
        if (locationsError) return { ok: false, status: 403 };
        locationIds = (locations ?? []).map((location) => location.id);
      } else {
        const { data: assignedLocations, error: locationsError } =
          await locationQuery;
        if (locationsError) return { ok: false, status: 403 };
        locationIds = (assignedLocations ?? []).map(
          (location) => location.location_id,
        );
      }

      // Older invitations can have a canonical scope row before their
      // Enterprise-specific location assignments were backfilled. Preserve
      // access only through explicit active legacy location memberships.
      if (scopeType === 'locations' && locationIds.length === 0) {
        const { data: legacyMemberships, error: legacyMembershipError } =
          await admin
            .from('location_members')
            .select('location_id')
            .eq('barbershop_id', profile.barbershop_id)
            .eq('user_id', user.id)
            .eq('active', true);
        if (legacyMembershipError) return { ok: false, status: 403 };
        const legacyLocationIds = [
          ...new Set((legacyMemberships ?? []).map((item) => item.location_id)),
        ];
        if (legacyLocationIds.length > 0) {
          const { data: activeLocations, error: activeLocationsError } =
            await admin
              .from('locations')
              .select('id')
              .eq('parent_barbershop_id', profile.barbershop_id)
              .eq('active', true)
              .in('id', legacyLocationIds);
          if (activeLocationsError) return { ok: false, status: 403 };
          locationIds = (activeLocations ?? []).map((location) => location.id);
        }
      }
    } else {
      // Legacy staff without an Enterprise scope remain restricted to
      // explicit active location_members assignments; never widen to all
      // locations in the organization.
      const { data: legacyMemberships, error: legacyMembershipError } =
        await admin
          .from('location_members')
          .select('location_id')
          .eq('barbershop_id', profile.barbershop_id)
          .eq('user_id', user.id)
          .eq('active', true);
      if (legacyMembershipError) return { ok: false, status: 403 };
      const legacyLocationIds = [
        ...new Set((legacyMemberships ?? []).map((item) => item.location_id)),
      ];
      if (legacyLocationIds.length === 0) {
        // Single-barbershop plans have no locations to be assigned to.
        if (await hasAnyLocation(admin, profile.barbershop_id))
          return { ok: false, status: 403 };
        scopeType = 'global';
      } else {
        const { data: activeLocations, error: activeLocationsError } =
          await admin
            .from('locations')
            .select('id')
            .eq('parent_barbershop_id', profile.barbershop_id)
            .eq('active', true)
            .in('id', legacyLocationIds);
        if (activeLocationsError) return { ok: false, status: 403 };
        locationIds = (activeLocations ?? []).map((location) => location.id);
        if (locationIds.length === 0) return { ok: false, status: 403 };
        scopeType = 'locations';
      }
    }
  } else {
    const { data: locations, error: locationsError } = await admin
      .from('locations')
      .select('id')
      .eq('parent_barbershop_id', profile.barbershop_id)
      .eq('active', true);
    if (locationsError) return { ok: false, status: 403 };
    locationIds = (locations ?? []).map((location) => location.id);
  }

  if (
    scopeType === 'locations' &&
    (!request ||
      !(await hasRequestLocationAccess(
        request,
        admin,
        profile.barbershop_id,
        locationIds,
        user.id,
      )))
  ) {
    return { ok: false, status: 403 };
  }

  if (!allowedRoles.includes(role)) return { ok: false, status: 403 };

  return {
    ok: true,
    userId: user.id,
    barbershopId: profile.barbershop_id,
    role,
    scopeType,
    locationIds,
    admin,
  };
}
