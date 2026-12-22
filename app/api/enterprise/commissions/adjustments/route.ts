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

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, scope } =
      await requireCommissionContext(request, 'commission_adjustments');
    const parsed = await readJsonObject(request, {
      maxBytes: 4 * 1024,
      allowedKeys: [
        'professionalId',
        'locationId',
        'commissionId',
        'amount',
        'reason',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const professionalId = parsed.value.professionalId;
    const locationId = parsed.value.locationId ?? null;
    const commissionId = parsed.value.commissionId ?? null;
    const amount = parsed.value.amount;
    const reason =
      typeof parsed.value.reason === 'string' ? parsed.value.reason.trim() : '';
    if (
      typeof professionalId !== 'string' ||
      !UUID_PATTERN.test(professionalId) ||
      (locationId !== null &&
        (typeof locationId !== 'string' || !UUID_PATTERN.test(locationId))) ||
      (commissionId !== null &&
        (typeof commissionId !== 'string' ||
          !UUID_PATTERN.test(commissionId))) ||
      typeof amount !== 'number' ||
      !Number.isFinite(amount) ||
      Math.abs(amount) < 0.01 ||
      Math.abs(amount) > 1_000_000 ||
      Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001 ||
      reason.length < 3 ||
      reason.length > 300
    )
      return NextResponse.json(
        { error: 'Invalid commission adjustment' },
        { status: 400, headers: PRIVATE_HEADERS },
      );

    if (scope.hasLocations && !scope.isOwner && !locationId) {
      return NextResponse.json(
        { error: 'A location is required for this adjustment' },
        { status: 403, headers: PRIVATE_HEADERS },
      );
    }
    if (locationId && !canReadCommissionLocation(scope, locationId)) {
      return NextResponse.json(
        { error: 'You do not have access to this location' },
        { status: 403, headers: PRIVATE_HEADERS },
      );
    }
    const { data: professional, error: professionalError } = await admin
      .from('professionals')
      .select('id')
      .eq('id', professionalId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (professionalError) throw professionalError;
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

    let linkedCommission = null;
    if (commissionId) {
      const { data, error } = await admin
        .from('commissions')
        .select('id,professional_id,location_id,transaction_id')
        .eq('id', commissionId)
        .eq('barbershop_id', barbershopId)
        .maybeSingle();
      if (error) throw error;
      if (
        !data ||
        data.professional_id !== professionalId ||
        data.location_id !== locationId
      ) {
        return NextResponse.json(
          {
            error:
              'Commission does not match the selected professional and location',
          },
          { status: 400, headers: PRIVATE_HEADERS },
        );
      }
      linkedCommission = data;
    }
    const { data, error } = await admin
      .from('commission_adjustments')
      .insert({
        barbershop_id: barbershopId,
        commission_id: linkedCommission?.id ?? null,
        transaction_id: linkedCommission?.transaction_id ?? null,
        professional_id: professionalId,
        location_id: locationId,
        adjustment_type: 'manual',
        amount,
        reason,
        status: 'pending',
        created_by: userId,
      })
      .select('*,professionals(name),locations(name)')
      .single();
    if (error) throw error;
    return NextResponse.json(
      { adjustment: data },
      { status: 201, headers: PRIVATE_HEADERS },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to create commission adjustment' },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}

export const POST = withApiObservability(
  '/api/enterprise/commissions/adjustments',
  POST__unobserved,
);
