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
const REASONS = [
  'manual_in',
  'manual_out',
  'waste',
  'damaged',
  'return',
] as const;

async function GET__unobserved(request: Request) {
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
    const locationId =
      new URL(request.url).searchParams.get('locationId')?.trim() || null;
    if (
      locationId &&
      (!UUID_PATTERN.test(locationId) || !canAccessLocation(scope, locationId))
    )
      return json({ error: 'Invalid or unauthorized location' }, 403);
    if (scope.hasLocations && !scope.isOwner && scope.locationIds.length === 0)
      return json({ movements: [] });
    let query = admin
      .from('inventory_movements')
      .select(
        'id,location_id,product_id,quantity,reason,reference_id,stock_after,unit_cost,notes,created_at,created_by,product:inventory_products!inventory_movements_product_id_fkey(name,sku),location:locations!inventory_movements_location_fkey(name)',
      )
      .eq('barbershop_id', barbershopId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(100);
    if (locationId) query = query.eq('location_id', locationId);
    else if (scope.hasLocations && !scope.isOwner)
      query = query.in('location_id', scope.locationIds);
    const { data, error } = await query;
    if (error) throw error;
    return json({ movements: data ?? [] });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to load inventory movements' }, 500);
  }
}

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
      maxBytes: 8 * 1024,
      allowedKeys: [
        'locationId',
        'productId',
        'quantity',
        'reason',
        'notes',
        'unitCost',
        'idempotencyKey',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    // Null is only accepted when the barbershop has no locations.
    const locationId =
      typeof body.locationId === 'string' ? body.locationId : null;
    const productId = typeof body.productId === 'string' ? body.productId : '';
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' ? body.idempotencyKey : '';
    const reason = typeof body.reason === 'string' ? body.reason : '';
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
    const quantity = body.quantity;
    const unitCost = body.unitCost;
    if (
      (locationId !== null && !UUID_PATTERN.test(locationId)) ||
      !UUID_PATTERN.test(productId) ||
      !UUID_PATTERN.test(idempotencyKey) ||
      !REASONS.includes(reason as (typeof REASONS)[number]) ||
      typeof quantity !== 'number' ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity > 100000 ||
      Math.round(quantity * 1000) !== quantity * 1000 ||
      notes.length > 500 ||
      (unitCost !== undefined &&
        unitCost !== null &&
        (typeof unitCost !== 'number' ||
          !Number.isFinite(unitCost) ||
          unitCost < 0))
    ) {
      return json({ error: 'Invalid stock movement details' }, 400);
    }
    if (!canAccessLocation(scope, locationId))
      return json({ error: 'You do not have access to this location' }, 403);
    const { data: product, error: productError } = await admin
      .from('inventory_products')
      .select('id,location_id,track_stock')
      .eq('id', productId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (productError) throw productError;
    if (!product || product.location_id !== locationId)
      return json({ error: 'Product does not belong to this location' }, 404);
    if (!product.track_stock)
      return json({ error: 'This product has stock tracking disabled' }, 409);
    const { data, error } = await admin.rpc(
      'record_inventory_stock_movement_atomic',
      {
        p_barbershop_id: barbershopId,
        p_user_id: userId,
        p_location_id: locationId,
        p_product_id: productId,
        p_quantity: quantity,
        p_reason: reason,
        p_idempotency_key: idempotencyKey,
        p_notes: notes || null,
        p_unit_cost: typeof unitCost === 'number' ? unitCost : null,
      },
    );
    if (error || !data) {
      const message = error?.message ?? 'Unable to record stock movement';
      if (/insufficient/i.test(message))
        return json({ error: message, code: 'INSUFFICIENT_STOCK' }, 409);
      if (/does not belong|not active/i.test(message))
        return json({ error: message }, 403);
      if (/invalid|idempotency|disabled/i.test(message))
        return json({ error: message }, 400);
      throw error ?? new Error(message);
    }
    return json({ movement: data }, 201);
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to record stock movement' }, 500);
  }
}

export const GET = withApiObservability(
  '/api/enterprise/inventory/movements',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/inventory/movements',
  POST__unobserved,
);
