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
    const url = new URL(request.url);
    const locationId = url.searchParams.get('locationId')?.trim() || null;
    if (
      locationId &&
      (!UUID_PATTERN.test(locationId) || !canAccessLocation(scope, locationId))
    )
      return json({ error: 'Invalid or unauthorized location' }, 403);
    if (scope.hasLocations && !scope.isOwner && scope.locationIds.length === 0)
      return json({ purchases: [] });
    let query = admin
      .from('inventory_purchases')
      .select(
        'id,location_id,supplier_id,invoice_reference,status,subtotal,received_at,created_at,supplier:inventory_suppliers(name),location:locations!inventory_purchases_location_fkey(name),items:inventory_purchase_items(product_name,sku,quantity,unit_cost,line_total)',
      )
      .eq('barbershop_id', barbershopId)
      .order('received_at', { ascending: false })
      .limit(100);
    if (locationId) query = query.eq('location_id', locationId);
    else if (scope.hasLocations && !scope.isOwner)
      query = query.in('location_id', scope.locationIds);
    const { data, error } = await query;
    if (error) throw error;
    return json({ purchases: data ?? [] });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to load purchases' }, 500);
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
      maxBytes: 24 * 1024,
      allowedKeys: [
        'locationId',
        'supplierId',
        'invoiceReference',
        'idempotencyKey',
        'items',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    // Null is only accepted when the barbershop has no locations.
    const locationId =
      typeof body.locationId === 'string' ? body.locationId : null;
    const supplierId =
      typeof body.supplierId === 'string' ? body.supplierId : '';
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' ? body.idempotencyKey : '';
    const invoiceReference =
      typeof body.invoiceReference === 'string'
        ? body.invoiceReference.trim()
        : '';
    if (
      (locationId !== null && !UUID_PATTERN.test(locationId)) ||
      !UUID_PATTERN.test(supplierId) ||
      !UUID_PATTERN.test(idempotencyKey) ||
      invoiceReference.length > 120 ||
      !Array.isArray(body.items) ||
      body.items.length < 1 ||
      body.items.length > 100
    ) {
      return json({ error: 'Invalid purchase details' }, 400);
    }
    if (!canAccessLocation(scope, locationId))
      return json({ error: 'You do not have access to this location' }, 403);
    const items: Array<{
      productId: string;
      quantity: number;
      unitCost: number;
    }> = [];
    for (const raw of body.items) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        return json({ error: 'Invalid purchase item' }, 400);
      const item = raw as Record<string, unknown>;
      if (
        Object.keys(item).some(
          (key) => !['productId', 'quantity', 'unitCost'].includes(key),
        )
      )
        return json({ error: 'Unsupported purchase item field' }, 400);
      if (
        typeof item.productId !== 'string' ||
        !UUID_PATTERN.test(item.productId) ||
        typeof item.quantity !== 'number' ||
        !Number.isFinite(item.quantity) ||
        item.quantity <= 0 ||
        item.quantity > 100000 ||
        Math.round(item.quantity * 1000) !== item.quantity * 1000 ||
        typeof item.unitCost !== 'number' ||
        !Number.isFinite(item.unitCost) ||
        item.unitCost < 0 ||
        item.unitCost > 9999999999.99
      ) {
        return json(
          { error: 'Invalid purchase quantity, product or unit cost' },
          400,
        );
      }
      items.push({
        productId: item.productId,
        quantity: item.quantity,
        unitCost: item.unitCost,
      });
    }
    const { data, error } = await admin.rpc(
      'receive_inventory_purchase_atomic',
      {
        p_barbershop_id: barbershopId,
        p_user_id: userId,
        p_location_id: locationId,
        p_supplier_id: supplierId,
        p_invoice_reference: invoiceReference || null,
        p_idempotency_key: idempotencyKey,
        p_items: items,
      },
    );
    if (error || !data) {
      const message = error?.message ?? 'Unable to receive purchase';
      if (/insufficient|stock/i.test(message))
        return json({ error: message }, 409);
      if (/does not belong|not active/i.test(message))
        return json({ error: message }, 403);
      if (/invalid|idempotency/i.test(message))
        return json({ error: message }, 400);
      throw error ?? new Error(message);
    }
    return json({ purchase: data }, 201);
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to receive purchase' }, 500);
  }
}

export const GET = withApiObservability(
  '/api/enterprise/inventory/purchases',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/inventory/purchases',
  POST__unobserved,
);
