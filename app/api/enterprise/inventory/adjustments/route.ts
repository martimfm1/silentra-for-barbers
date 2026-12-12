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

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'pos',
      'pos',
      request,
    );
    const scope = await resolveLocationAccessScope(
      admin,
      barbershopId,
      userId,
      role,
    );
    const rawLocationId = new URL(request.url).searchParams.get('locationId');
    const locationId = rawLocationId?.trim() || null;

    if (locationId && !UUID_PATTERN.test(locationId)) {
      return json({ error: 'Invalid location ID' }, 400);
    }
    if (locationId && !canAccessLocation(scope, locationId)) {
      return json({ error: 'You do not have access to this location' }, 403);
    }
    if (scope.hasLocations && !scope.isOwner && scope.locationIds.length === 0) {
      return json({ adjustments: [] });
    }

    let query = admin
      .from('inventory_stock_adjustments')
      .select(
        'id,location_id,product_id,previous_stock,quantity_delta,stock_after,reason,created_at,created_by,product:inventory_products!inventory_stock_adjustments_product_fkey(name,sku),location:locations!inventory_stock_adjustments_location_fkey(id,name)',
      )
      .eq('barbershop_id', barbershopId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(100);

    if (locationId) query = query.eq('location_id', locationId);
    else if (scope.hasLocations && !scope.isOwner) {
      query = query.in('location_id', scope.locationIds);
    }

    const { data, error } = await query;
    if (error) throw error;
    return json({ adjustments: data ?? [] });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to load stock adjustments' }, 500);
  }
}

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'pos',
      'pos',
      request,
    );
    const scope = await resolveLocationAccessScope(
      admin,
      barbershopId,
      userId,
      role,
    );
    const bodyResult = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: [
        'locationId',
        'productId',
        'quantityDelta',
        'reason',
        'idempotencyKey',
      ],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;
    const locationId = typeof body.locationId === 'string' ? body.locationId : '';
    const productId = typeof body.productId === 'string' ? body.productId : '';
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' ? body.idempotencyKey : '';
    const quantityDelta = body.quantityDelta;
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

    if (
      !UUID_PATTERN.test(locationId) ||
      !UUID_PATTERN.test(productId) ||
      !UUID_PATTERN.test(idempotencyKey) ||
      typeof quantityDelta !== 'number' ||
      !Number.isFinite(quantityDelta) ||
      quantityDelta === 0 ||
      Math.abs(quantityDelta) > 100_000 ||
      Math.round(quantityDelta * 1000) !== quantityDelta * 1000 ||
      reason.length < 3 ||
      reason.length > 300
    ) {
      return json({ error: 'Invalid inventory adjustment details' }, 400);
    }
    if (!canAccessLocation(scope, locationId)) {
      return json({ error: 'You do not have access to this location' }, 403);
    }

    const { data, error } = await admin.rpc('adjust_inventory_stock_atomic', {
      p_barbershop_id: barbershopId,
      p_user_id: userId,
      p_location_id: locationId,
      p_product_id: productId,
      p_quantity_delta: quantityDelta,
      p_idempotency_key: idempotencyKey,
      p_reason: reason,
    });

    if (error || !data) {
      const message = error?.message ?? 'Unable to adjust inventory stock';
      if (/insufficient stock/i.test(message)) {
        return json({ error: message, code: 'INSUFFICIENT_STOCK' }, 409);
      }
      if (/does not belong|not active|does not have access/i.test(message)) {
        return json({ error: message }, 403);
      }
      if (/idempotency key was already used/i.test(message)) {
        return json({ error: message, code: 'IDEMPOTENCY_CONFLICT' }, 409);
      }
      if (/invalid|quantity/i.test(message)) {
        return json({ error: message }, 400);
      }
      throw error ?? new Error(message);
    }

    return json({ adjustment: data }, 201);
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to adjust inventory stock' }, 500);
  }
}

export const GET = withApiObservability(
  '/api/enterprise/inventory/adjustments',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/inventory/adjustments',
  POST__unobserved,
);
