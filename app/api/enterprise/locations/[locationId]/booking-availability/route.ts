import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';
import {
  canAccessLocation,
  resolveLocationAccessScope,
} from '@/services/modules/location-authorization';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';

const PRIVATE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
} as const;

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: PRIVATE_HEADERS });
}

async function authorizeLocation(request: Request, locationId: string) {
  const context = await requireModuleContext('multi_location', 'team', request);
  const scope = await resolveLocationAccessScope(
    context.admin,
    context.barbershopId,
    context.userId,
    context.role,
  );
  if (!canAccessLocation(scope, locationId)) {
    return { ok: false as const, status: 403 };
  }
  return { ok: true as const, ...context, scope };
}

async function GET__unobserved(
  request: Request,
  { params }: { params: Promise<{ locationId: string }> },
) {
  try {
    const { locationId } = await params;
    if (!UUID_PATTERN.test(locationId)) {
      return json({ error: 'Invalid location identifier' }, 400);
    }
    const access = await authorizeLocation(request, locationId);
    if (!access.ok)
      return json({ error: 'Location access denied' }, access.status);

    const { admin, barbershopId } = access;
    const [
      locationResult,
      servicesResult,
      professionalsResult,
      settingsResult,
      serviceAssignmentsResult,
      professionalAssignmentsResult,
    ] = await Promise.all([
      admin
        .from('locations')
        .select('id,name,slug,active')
        .eq('id', locationId)
        .eq('parent_barbershop_id', barbershopId)
        .eq('active', true)
        .maybeSingle(),
      admin
        .from('services')
        .select('id,name,price,duration,is_active')
        .eq('barbershop_id', barbershopId)
        .eq('is_active', true)
        .order('name')
        .limit(500),
      admin
        .from('professionals')
        .select('id,name,active')
        .eq('barbershop_id', barbershopId)
        .eq('active', true)
        .order('name')
        .limit(500),
      admin
        .from('location_booking_settings')
        .select('restrict_services,restrict_professionals,updated_at')
        .eq('barbershop_id', barbershopId)
        .eq('location_id', locationId)
        .maybeSingle(),
      admin
        .from('location_booking_services')
        .select('service_id')
        .eq('barbershop_id', barbershopId)
        .eq('location_id', locationId),
      admin
        .from('location_booking_professionals')
        .select('professional_id')
        .eq('barbershop_id', barbershopId)
        .eq('location_id', locationId),
    ]);

    if (locationResult.error) throw locationResult.error;
    if (!locationResult.data) return json({ error: 'Location not found' }, 404);
    if (
      servicesResult.error ||
      professionalsResult.error ||
      settingsResult.error ||
      serviceAssignmentsResult.error ||
      professionalAssignmentsResult.error
    ) {
      throw (
        servicesResult.error ??
        professionalsResult.error ??
        settingsResult.error ??
        serviceAssignmentsResult.error ??
        professionalAssignmentsResult.error
      );
    }

    return json({
      location: locationResult.data,
      services: servicesResult.data ?? [],
      professionals: professionalsResult.data ?? [],
      settings: {
        restrictServices: settingsResult.data?.restrict_services === true,
        restrictProfessionals:
          settingsResult.data?.restrict_professionals === true,
        updatedAt: settingsResult.data?.updated_at ?? null,
      },
      serviceIds: (serviceAssignmentsResult.data ?? [])
        .filter((item) =>
          (servicesResult.data ?? []).some(
            (service) => service.id === item.service_id,
          ),
        )
        .map((item) => item.service_id),
      professionalIds: (professionalAssignmentsResult.data ?? [])
        .filter((item) =>
          (professionalsResult.data ?? []).some(
            (professional) => professional.id === item.professional_id,
          ),
        )
        .map((item) => item.professional_id),
    });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to load location booking availability' }, 500);
  }
}

async function PUT__unobserved(
  request: Request,
  { params }: { params: Promise<{ locationId: string }> },
) {
  try {
    const { locationId } = await params;
    if (!UUID_PATTERN.test(locationId)) {
      return json({ error: 'Invalid location identifier' }, 400);
    }
    const access = await authorizeLocation(request, locationId);
    if (!access.ok)
      return json({ error: 'Location access denied' }, access.status);

    const bodyResult = await readJsonObject(request, {
      maxBytes: 32 * 1024,
      allowedKeys: [
        'restrictServices',
        'restrictProfessionals',
        'serviceIds',
        'professionalIds',
      ],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;
    if (
      typeof body.restrictServices !== 'boolean' ||
      typeof body.restrictProfessionals !== 'boolean' ||
      !Array.isArray(body.serviceIds) ||
      !Array.isArray(body.professionalIds) ||
      body.serviceIds.length > 500 ||
      body.professionalIds.length > 500 ||
      !body.serviceIds.every(
        (value) => typeof value === 'string' && UUID_PATTERN.test(value),
      ) ||
      !body.professionalIds.every(
        (value) => typeof value === 'string' && UUID_PATTERN.test(value),
      )
    ) {
      return json(
        { error: 'Invalid location booking availability settings' },
        400,
      );
    }

    const serviceIds = body.serviceIds as string[];
    const professionalIds = body.professionalIds as string[];
    if (
      new Set(serviceIds).size !== serviceIds.length ||
      new Set(professionalIds).size !== professionalIds.length
    ) {
      return json({ error: 'Duplicate assignments are not allowed' }, 400);
    }

    const { data, error } = await access.admin.rpc(
      'update_location_booking_availability_atomic',
      {
        p_barbershop_id: access.barbershopId,
        p_location_id: locationId,
        p_user_id: access.userId,
        p_restrict_services: body.restrictServices,
        p_service_ids: serviceIds,
        p_restrict_professionals: body.restrictProfessionals,
        p_professional_ids: professionalIds,
      },
    );
    if (error || !data) {
      const message =
        error?.message ?? 'Unable to save location booking settings';
      if (/does not belong|not active|location is not active/i.test(message)) {
        return json({ error: message }, 403);
      }
      if (/inactive or belong|duplicate|too many|invalid/i.test(message)) {
        return json({ error: message }, 400);
      }
      throw error ?? new Error(message);
    }

    return json({ settings: data });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to save location booking availability' }, 500);
  }
}

export const GET = withApiObservability(
  '/api/enterprise/locations/[locationId]/booking-availability',
  GET__unobserved,
);
export const PUT = withApiObservability(
  '/api/enterprise/locations/[locationId]/booking-availability',
  PUT__unobserved,
);
