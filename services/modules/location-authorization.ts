import { createAdminClient } from '@/lib/supabase/admin';

type AdminClient = ReturnType<typeof createAdminClient>;

export type LocationAccessScope = {
  isOwner: boolean;
  hasActiveLocations: boolean;
  hasLocations: boolean;
  locationIds: string[];
  historicalLocationIds: string[];
};

/**
 * Resolve the locations a POS operator may use.
 *
 * Owners have organization-wide access. Other team members are restricted to
 * active locations explicitly assigned in location_members. When a tenant has
 * not created any active locations yet, the legacy organization-level drawer
 * remains available for compatibility.
 */
export async function resolveLocationAccessScope(
  admin: AdminClient,
  barbershopId: string,
  userId: string,
  role: string,
): Promise<LocationAccessScope> {
  const { data: allLocations, error: locationsError } = await admin
    .from('locations')
    .select('id,active')
    .eq('parent_barbershop_id', barbershopId);

  if (locationsError) throw locationsError;

  const hasLocations = (allLocations ?? []).length > 0;
  const activeLocationIds = (allLocations ?? [])
    .filter((location) => location.active)
    .map((location) => location.id);
  const isOwner = role.toLowerCase() === 'owner';

  if (isOwner) {
    return {
      isOwner: true,
      hasActiveLocations: activeLocationIds.length > 0,
      hasLocations,
      locationIds: activeLocationIds,
      historicalLocationIds: (allLocations ?? []).map((location) => location.id),
    };
  }

  if (!hasLocations) {
    return {
      isOwner: false,
      hasActiveLocations: false,
      hasLocations: false,
      locationIds: [],
      historicalLocationIds: [],
    };
  }

  if (activeLocationIds.length === 0) {
    return {
      isOwner: false,
      hasActiveLocations: false,
      hasLocations: true,
      locationIds: [],
      historicalLocationIds: memberships.map((membership) => membership.location_id),
    };
  }

  const { data: memberships, error: membershipsError } = await admin
    .from('location_members')
    .select('location_id')
    .eq('user_id', userId)
    .in('location_id', activeLocationIds);

  if (membershipsError) throw membershipsError;

  return {
    isOwner: false,
    hasActiveLocations: true,
    hasLocations: true,
    locationIds: [
      ...new Set(
        (memberships ?? [])
          .map((membership) => membership.location_id)
          .filter((id) => activeLocationIds.includes(id)),
      ),
    ],
    historicalLocationIds: [
      ...new Set((memberships ?? []).map((membership) => membership.location_id)),
    ],
  };
}

export function canAccessLocation(
  scope: LocationAccessScope,
  locationId: string | null,
): boolean {
  if (!scope.hasLocations) return locationId === null;
  if (locationId === null) return false;
  return scope.locationIds.includes(locationId);
}


/**
 * Historical access is separate from active operational access.
 * Members may inspect/close an already-open register and access their own
 * historical transactions after a location is deactivated, but cannot open
 * new sessions or create new sales there.
 */
export function canAccessHistoricalLocation(
  scope: LocationAccessScope,
  locationId: string | null,
): boolean {
  if (!scope.hasLocations) return locationId === null;
  if (locationId === null) return false;
  return scope.historicalLocationIds.includes(locationId);
}
