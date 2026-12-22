import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';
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
    let query = admin
      .from('commission_periods')
      .select('*,professionals(name),locations(name)')
      .eq('barbershop_id', barbershopId)
      .order('period_start', { ascending: false })
      .limit(200);
    if (!scope.isOwner && scope.hasLocations) {
      if (!scope.historicalLocationIds.length)
        return NextResponse.json({ periods: [] }, { headers: PRIVATE_HEADERS });
      query = query.in('location_id', scope.historicalLocationIds);
    }
    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json(
      { periods: data ?? [] },
      { headers: PRIVATE_HEADERS },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to load commission periods' },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, scope } =
      await requireCommissionContext(request, 'commission_periods');
    const parsed = await readJsonObject(request, {
      maxBytes: 4 * 1024,
      allowedKeys: ['periodStart', 'periodEnd', 'locationId', 'professionalId'],
    });
    if (!parsed.ok) return parsed.response;
    const { periodStart, periodEnd } = parsed.value;
    const locationId = parsed.value.locationId ?? null;
    const professionalId = parsed.value.professionalId ?? null;
    const isDateOnly = (value: unknown): value is string => {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
        return false;
      const parsed = new Date(value + 'T00:00:00.000Z');
      return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === value
      );
    };
    if (
      !isDateOnly(periodStart) ||
      !isDateOnly(periodEnd) ||
      periodEnd < periodStart ||
      (Date.parse(periodEnd) - Date.parse(periodStart)) / 86_400_000 > 366 ||
      (locationId !== null &&
        (typeof locationId !== 'string' || !UUID_PATTERN.test(locationId))) ||
      (professionalId !== null &&
        (typeof professionalId !== 'string' ||
          !UUID_PATTERN.test(professionalId)))
    )
      return NextResponse.json(
        { error: 'Invalid commission period details' },
        { status: 400, headers: PRIVATE_HEADERS },
      );

    if (scope.hasLocations && !scope.isOwner && !locationId) {
      return NextResponse.json(
        { error: 'Select a location you can access before closing a period' },
        { status: 403, headers: PRIVATE_HEADERS },
      );
    }
    if (locationId && !canReadCommissionLocation(scope, locationId)) {
      return NextResponse.json(
        { error: 'You do not have access to this location' },
        { status: 403, headers: PRIVATE_HEADERS },
      );
    }
    if (professionalId) {
      const { data: professional, error } = await admin
        .from('professionals')
        .select('id')
        .eq('id', professionalId)
        .eq('barbershop_id', barbershopId)
        .maybeSingle();
      if (error) throw error;
      if (!professional)
        return NextResponse.json(
          { error: 'Professional not found' },
          { status: 404, headers: PRIVATE_HEADERS },
        );
      if (locationId) {
        const { data: assignment, error: assignmentError } = await admin
          .from('professional_locations')
          .select('professional_id')
          .eq('barbershop_id', barbershopId)
          .eq('professional_id', professionalId)
          .eq('location_id', locationId)
          .maybeSingle();
        if (assignmentError) throw assignmentError;
        if (!assignment)
          return NextResponse.json(
            { error: 'Professional is not assigned to this location' },
            { status: 400, headers: PRIVATE_HEADERS },
          );
      }
    }

    const { data, error } = await admin.rpc('create_commission_period_atomic', {
      p_barbershop_id: barbershopId,
      p_created_by: userId,
      p_period_start: periodStart,
      p_period_end: periodEnd,
      p_location_id: locationId,
      p_professional_id: professionalId,
    });
    if (error) {
      if (
        /COMMISSION_PERIOD_ALREADY_EXISTS|duplicate key/i.test(error.message)
      ) {
        return NextResponse.json(
          { error: 'A period with this scope and date range already exists' },
          { status: 409, headers: PRIVATE_HEADERS },
        );
      }
      if (/COMMISSION_PERIOD_INVALID/i.test(error.message)) {
        return NextResponse.json(
          { error: 'Invalid period scope or dates' },
          { status: 400, headers: PRIVATE_HEADERS },
        );
      }
      throw error;
    }
    return NextResponse.json(
      { period: data },
      { status: 201, headers: PRIVATE_HEADERS },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to create commission period' },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}

export const GET = withApiObservability(
  '/api/enterprise/commissions/periods',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/commissions/periods',
  POST__unobserved,
);
