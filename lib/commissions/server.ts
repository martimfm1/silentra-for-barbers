import {
  canAccessHistoricalLocation,
  resolveLocationAccessScope,
} from '@/services/modules/location-authorization';
import { requireModuleContext } from '@/services/modules/authorization';

export async function requireCommissionContext(
  request: Request,
  permission = 'commissions',
) {
  const context = await requireModuleContext(
    'commissions',
    permission,
    request,
  );
  const scope = await resolveLocationAccessScope(
    context.admin,
    context.barbershopId,
    context.userId,
    context.role,
  );
  return { ...context, scope };
}

export function canReadCommissionLocation(
  scope: Awaited<ReturnType<typeof resolveLocationAccessScope>>,
  locationId: string | null,
) {
  if (locationId === null) return scope.isOwner || !scope.hasLocations;
  return canAccessHistoricalLocation(scope, locationId);
}

export function scopedCommissionLocations(
  scope: Awaited<ReturnType<typeof resolveLocationAccessScope>>,
  requested: string[],
): string[] | null {
  if (requested.length) {
    return [...new Set(requested)].filter((id) =>
      canAccessHistoricalLocation(scope, id),
    );
  }
  if (scope.isOwner || !scope.hasLocations) return null;
  return scope.historicalLocationIds;
}
