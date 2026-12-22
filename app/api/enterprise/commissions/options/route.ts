import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { moduleErrorResponse } from '@/services/modules/authorization';
import {
  requireCommissionContext,
  canReadCommissionLocation,
} from '@/lib/commissions/server';

export const runtime = 'nodejs';
const PRIVATE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, scope } =
      await requireCommissionContext(request);
    const [
      locationsResult,
      professionalsResult,
      servicesResult,
      productsResult,
      professionalAssignmentsResult,
    ] = await Promise.all([
      admin
        .from('locations')
        .select('id,name,timezone')
        .eq('parent_barbershop_id', barbershopId)
        .eq('active', true)
        .order('name'),
      admin
        .from('professionals')
        .select('id,name')
        .eq('barbershop_id', barbershopId)
        .eq('active', true)
        .order('name'),
      admin
        .from('services')
        .select('id,name,price')
        .eq('barbershop_id', barbershopId)
        .eq('is_active', true)
        .order('name'),
      admin
        .from('inventory_products')
        .select('id,name,sku,unit_price,location_id')
        .eq('barbershop_id', barbershopId)
        .eq('active', true)
        .order('name')
        .limit(500),
      scope.hasLocations
        ? admin
            .from('professional_locations')
            .select('professional_id,location_id')
            .eq('barbershop_id', barbershopId)
            .eq('active', true)
            .limit(5000)
        : Promise.resolve({
            data: [] as Array<{ professional_id: string; location_id: string }>,
            error: null,
          }),
    ]);
    if (locationsResult.error) throw locationsResult.error;
    if (professionalsResult.error) throw professionalsResult.error;
    if (servicesResult.error) throw servicesResult.error;
    if (productsResult.error) throw productsResult.error;
    if (professionalAssignmentsResult.error)
      throw professionalAssignmentsResult.error;
    const visibleLocations = (locationsResult.data ?? []).filter((item) =>
      canReadCommissionLocation(scope, item.id),
    );
    const visibleIds = new Set(visibleLocations.map((item) => item.id));
    const professionalAssignments = (
      professionalAssignmentsResult.data ?? []
    ).filter((assignment) => visibleIds.has(assignment.location_id));
    const assignedProfessionalIds = new Set(
      professionalAssignments.map((assignment) => assignment.professional_id),
    );
    const professionals = (professionalsResult.data ?? []).filter((item) => {
      if (!scope.hasLocations || scope.isOwner) return true;
      return assignedProfessionalIds.has(item.id);
    });
    const products = (productsResult.data ?? []).filter((item) => {
      if (!scope.hasLocations || scope.isOwner) return true;
      return item.location_id === null || visibleIds.has(item.location_id);
    });
    return NextResponse.json(
      {
        locations: visibleLocations,
        professionals,
        services: servicesResult.data ?? [],
        products,
        professionalAssignments,
        canManageGlobalRules: scope.isOwner || !scope.hasLocations,
      },
      { headers: PRIVATE_HEADERS },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to load commission options' },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}
export const GET = withApiObservability(
  '/api/enterprise/commissions/options',
  GET__unobserved,
);
