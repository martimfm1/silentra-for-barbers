import { createAdminClient } from '@/lib/supabase/admin';
import {
  hasAnyLocation,
  hasRequestLocationAccess,
} from '@/services/modules/tenant-authorization';
import { getAccessPlanForRequest } from '@/services/billing/plan-access.guard';
import { hasBarbershopPlanFeature } from '@/lib/billing/runtime-plan-features';
import type { FeatureKey } from '@/lib/billing/plan-features';

export class ModuleAuthorizationError extends Error {
  constructor(
    public readonly code:
      | 'UNAUTHORIZED'
      | 'FORBIDDEN'
      | 'FEATURE_NOT_INCLUDED'
      | 'PERMISSION_DENIED',
  ) {
    super(code);
  }
}

/**
 * Module permission aliases map backend module names to the keys stored by the
 * Team & Permissions UI. Enterprise role permissions and explicit
 * per-member grants are both supported; legacy `staff_permissions` remains
 * the final fallback for older memberships.
 */
const PERMISSION_ALIASES: Record<string, readonly string[]> = {
  appointments: ['agenda', 'appointments'],
  agenda: ['agenda', 'appointments'],
  clients: ['clients'],
  services: ['services'],
  manage_professionals: [
    'team',
    'manage_professionals',
    'team_management',
    'manage_team',
    'professionals',
  ],
  team: ['team'],
  manage_messages: ['messages', 'manage_messages', 'send_messages'],
  messages: ['messages', 'manage_messages', 'send_messages'],
  marketing: ['marketing'],
  loyalty: ['loyalty'],
  automated_followups: ['automations', 'automated_followups'],
  automations: ['automations', 'automated_followups'],
  analytics: ['analytics', 'dashboard'],
  dashboard: ['dashboard'],
  qr: ['qr'],
  settings: ['settings'],
  billing: ['billing'],
  pos: ['pos'],
  inventory: ['inventory'],
  commissions: ['commissions'],
  commission_rules: ['commission_rules'],
  commission_periods: ['commission_periods'],
  commission_adjustments: ['commission_adjustments'],
  commission_approve: ['commission_approve'],
  commission_pay: ['commission_pay'],
};

export async function requireModuleContext(
  feature: FeatureKey,
  permission?: string,
  request?: Request,
) {
  const acceptedPermissions = permission
    ? (PERMISSION_ALIASES[permission] ?? [permission])
    : [];
  const access = await getAccessPlanForRequest(request, acceptedPermissions);
  if (!access.ok) throw new ModuleAuthorizationError('UNAUTHORIZED');

  if (!access.barbershopId) throw new ModuleAuthorizationError('FORBIDDEN');
  if (
    !(await hasBarbershopPlanFeature(access.barbershopId, access.plan, feature))
  )
    throw new ModuleAuthorizationError('FEATURE_NOT_INCLUDED');

  const role = String(access.role ?? 'barber').toLowerCase();

  // Owner is the tenant administrator. Other team members must have an
  // explicit canonical permission, falling back to legacy grants only when
  // no canonical permissions row exists.
  if (permission && role !== 'owner' && !access.permissionGranted)
    throw new ModuleAuthorizationError('PERMISSION_DENIED');

  const admin = createAdminClient();
  let scopeType: 'global' | 'locations' = 'global';
  let locationIds: string[] = [];
  if (role !== 'owner') {
    const { data: scope, error: scopeError } = await admin
      .from('enterprise_member_scopes')
      .select('id,scope_type')
      .eq('barbershop_id', access.barbershopId)
      .eq('user_id', access.userId)
      .maybeSingle();
    if (scopeError) throw new ModuleAuthorizationError('FORBIDDEN');

    if (scope) {
      scopeType = scope.scope_type === 'global' ? 'global' : 'locations';

      if (scopeType === 'global') {
        const { data: locations, error: locationsError } = await admin
          .from('locations')
          .select('id')
          .eq('parent_barbershop_id', access.barbershopId)
          .eq('active', true);
        if (locationsError) throw new ModuleAuthorizationError('FORBIDDEN');
        locationIds = (locations ?? []).map((location) => location.id);
      } else {
        const { data: assigned, error: locationsError } = await admin
          .from('enterprise_member_scope_locations')
          .select('location_id')
          .eq('barbershop_id', access.barbershopId)
          .eq('membership_scope_id', scope.id);
        if (locationsError) throw new ModuleAuthorizationError('FORBIDDEN');
        locationIds = (assigned ?? []).map((location) => location.location_id);

        // A scope row may predate Enterprise location-scope assignments.
        // Preserve only explicit active legacy location memberships; never
        // widen an empty scope to every organization location.
        if (locationIds.length === 0) {
          const { data: legacyMemberships, error: legacyMembershipError } =
            await admin
              .from('location_members')
              .select('location_id')
              .eq('barbershop_id', access.barbershopId)
              .eq('user_id', access.userId)
              .eq('active', true);
          if (legacyMembershipError)
            throw new ModuleAuthorizationError('FORBIDDEN');

          const legacyLocationIds = [
            ...new Set(
              (legacyMemberships ?? []).map((item) => item.location_id),
            ),
          ];
          if (legacyLocationIds.length > 0) {
            const { data: activeLocations, error: activeLocationsError } =
              await admin
                .from('locations')
                .select('id')
                .eq('parent_barbershop_id', access.barbershopId)
                .eq('active', true)
                .in('id', legacyLocationIds);
            if (activeLocationsError)
              throw new ModuleAuthorizationError('FORBIDDEN');
            locationIds = (activeLocations ?? []).map(
              (location) => location.id,
            );
          }
        }
      }
    } else {
      // Compatibility for staff invited before Enterprise RBAC was introduced.
      // Legacy permissions still come from get_module_access_context; location
      // access is restricted to explicit active location_members assignments.
      const { data: legacyMemberships, error: legacyMembershipError } =
        await admin
          .from('location_members')
          .select('location_id')
          .eq('barbershop_id', access.barbershopId)
          .eq('user_id', access.userId)
          .eq('active', true);
      if (legacyMembershipError)
        throw new ModuleAuthorizationError('FORBIDDEN');

      const legacyLocationIds = [
        ...new Set((legacyMemberships ?? []).map((item) => item.location_id)),
      ];
      if (legacyLocationIds.length === 0) {
        // Single-barbershop plans have no locations to be assigned to. The
        // permission check above still applies to this person.
        if (await hasAnyLocation(admin, access.barbershopId))
          throw new ModuleAuthorizationError('FORBIDDEN');
      } else {
        const { data: activeLocations, error: activeLocationsError } =
          await admin
            .from('locations')
            .select('id')
            .eq('parent_barbershop_id', access.barbershopId)
            .eq('active', true)
            .in('id', legacyLocationIds);
        if (activeLocationsError)
          throw new ModuleAuthorizationError('FORBIDDEN');

        locationIds = (activeLocations ?? []).map((location) => location.id);
        if (locationIds.length === 0)
          throw new ModuleAuthorizationError('FORBIDDEN');
        scopeType = 'locations';
      }
    }

    if (
      scopeType === 'locations' &&
      (!request ||
        !(await hasRequestLocationAccess(
          request,
          admin,
          access.barbershopId,
          locationIds,
          access.userId,
          permission ? [permission] : [],
        )))
    ) {
      throw new ModuleAuthorizationError('PERMISSION_DENIED');
    }
  } else {
    const { data: locations, error: locationsError } = await admin
      .from('locations')
      .select('id')
      .eq('parent_barbershop_id', access.barbershopId)
      .eq('active', true);
    if (locationsError) throw new ModuleAuthorizationError('FORBIDDEN');
    locationIds = (locations ?? []).map((location) => location.id);
  }

  return {
    userId: access.userId,
    barbershopId: access.barbershopId,
    role,
    scopeType,
    locationIds,
    plan: access.plan,
    admin,
  };
}
export function moduleErrorResponse(error: unknown) {
  if (!(error instanceof ModuleAuthorizationError)) return null;
  const status = error.code === 'UNAUTHORIZED' ? 401 : 403;
  return Response.json({ error: error.code }, { status });
}
