import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';
import { NextResponse } from 'next/server';
import {
  canAccessLocation,
  resolveLocationAccessScope,
} from '@/services/modules/location-authorization';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
} as const;
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers });

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'inventory',
      'inventory',
      request,
    );
    const scope = await resolveLocationAccessScope(
      admin,
      barbershopId,
      userId,
      role,
    );
    const parsed = await readJsonObject(request, {
      maxBytes: 6 * 1024,
      allowedKeys: [
        'action',
        'locationId',
        'productId',
        'quantity',
        'referenceType',
        'referenceId',
        'reservationId',
        'idempotencyKey',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    const action = typeof body.action === 'string' ? body.action : '';
    if (action === 'reserve') {
      const locationId =
        typeof body.locationId === 'string' ? body.locationId : '';
      const productId =
        typeof body.productId === 'string' ? body.productId : '';
      const idempotencyKey =
        typeof body.idempotencyKey === 'string' ? body.idempotencyKey : '';
      const referenceType =
        typeof body.referenceType === 'string' ? body.referenceType : 'manual';
      const referenceId =
        body.referenceId === undefined || body.referenceId === null
          ? null
          : body.referenceId;
      if (
        !UUID_PATTERN.test(locationId) ||
        !UUID_PATTERN.test(productId) ||
        !UUID_PATTERN.test(idempotencyKey) ||
        !['manual', 'order', 'transfer', 'booking'].includes(referenceType) ||
        (referenceId !== null &&
          (typeof referenceId !== 'string' ||
            !UUID_PATTERN.test(referenceId))) ||
        typeof body.quantity !== 'number' ||
        !Number.isFinite(body.quantity) ||
        body.quantity <= 0 ||
        body.quantity > 100000 ||
        Math.round(body.quantity * 1000) !== body.quantity * 1000
      ) {
        return json({ error: 'Invalid reservation details' }, 400);
      }
      if (!canAccessLocation(scope, locationId))
        return json({ error: 'You do not have access to this location' }, 403);
      const { data, error } = await admin.rpc(
        'reserve_inventory_stock_atomic',
        {
          p_barbershop_id: barbershopId,
          p_user_id: userId,
          p_location_id: locationId,
          p_product_id: productId,
          p_quantity: body.quantity,
          p_reference_type: referenceType,
          p_reference_id: referenceId,
          p_idempotency_key: idempotencyKey,
        },
      );
      if (error || !data) {
        const message = error?.message ?? 'Unable to reserve inventory';
        if (/insufficient/i.test(message)) return json({ error: message }, 409);
        if (/does not belong|access/i.test(message))
          return json({ error: message }, 403);
        if (/invalid|disabled|idempotency/i.test(message))
          return json({ error: message }, 400);
        throw error ?? new Error(message);
      }
      return json({ reservation: data }, 201);
    }
    if (
      !['consume', 'release'].includes(action) ||
      typeof body.reservationId !== 'string' ||
      !UUID_PATTERN.test(body.reservationId)
    ) {
      return json({ error: 'Invalid reservation action' }, 400);
    }
    const { data: reservation, error: reservationError } = await admin
      .from('inventory_stock_reservations')
      .select('id,location_id')
      .eq('id', body.reservationId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (reservationError) throw reservationError;
    if (!reservation) return json({ error: 'Reservation not found' }, 404);
    if (!canAccessLocation(scope, reservation.location_id))
      return json({ error: 'You do not have access to this location' }, 403);
    const { data, error } = await admin.rpc(
      'update_inventory_stock_reservation_atomic',
      {
        p_barbershop_id: barbershopId,
        p_user_id: userId,
        p_reservation_id: body.reservationId,
        p_action: action,
      },
    );
    if (error || !data)
      throw error ?? new Error('Unable to update reservation');
    return json({ reservation: data });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to update stock reservation' }, 500);
  }
}

export const POST = withApiObservability(
  '/api/enterprise/inventory/reservations',
  POST__unobserved,
);
