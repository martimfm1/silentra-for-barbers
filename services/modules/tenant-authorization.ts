import { getCurrentUser } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export type TenantRole =
  | 'owner'
  | 'admin'
  | 'manager'
  | 'barber'
  | 'receptionist'
  | 'staff';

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
  request: Request,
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
  let scopeType: 'global' | 'locations' | null = role === 'owner' ? 'global' : null;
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
        const { data: assignedLocations, error: locationsError } = await locationQuery;
        if (locationsError) return { ok: false, status: 403 };
        locationIds = (assignedLocations ?? []).map((location) => location.location_id);
      }
    } else if (role === 'admin' || role === 'manager') {
      // A privileged legacy profile without its seeded Enterprise scope must
      // fail closed rather than silently regain organization-wide access.
      return { ok: false, status: 403 };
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
