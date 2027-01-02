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
      maxBytes: 8 * 1024,
      allowedKeys: [
        'locationId',
        'parentProductId',
        'name',
        'variantLabel',
        'sku',
        'barcode',
        'unitPrice',
        'costPrice',
        'lowStockThreshold',
        'trackStock',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    // Null is only accepted when the barbershop has no locations.
    const locationId =
      typeof body.locationId === 'string' ? body.locationId : null;
    const parentProductId =
      typeof body.parentProductId === 'string' ? body.parentProductId : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const variantLabel =
      typeof body.variantLabel === 'string' ? body.variantLabel.trim() : '';
    const sku = typeof body.sku === 'string' ? body.sku.trim() : '';
    const barcode = typeof body.barcode === 'string' ? body.barcode.trim() : '';
    const unitPrice = body.unitPrice;
    const costPrice = body.costPrice;
    const lowStockThreshold = body.lowStockThreshold;
    const trackStock = body.trackStock;
    if (
      (locationId !== null && !UUID_PATTERN.test(locationId)) ||
      !UUID_PATTERN.test(parentProductId) ||
      name.length < 1 ||
      name.length > 160 ||
      variantLabel.length < 1 ||
      variantLabel.length > 120 ||
      sku.length > 80 ||
      barcode.length > 80 ||
      typeof unitPrice !== 'number' ||
      !Number.isFinite(unitPrice) ||
      unitPrice < 0 ||
      (costPrice !== undefined &&
        costPrice !== null &&
        (typeof costPrice !== 'number' ||
          !Number.isFinite(costPrice) ||
          costPrice < 0)) ||
      typeof lowStockThreshold !== 'number' ||
      !Number.isFinite(lowStockThreshold) ||
      lowStockThreshold < 0 ||
      Math.round(lowStockThreshold * 1000) !== lowStockThreshold * 1000 ||
      typeof trackStock !== 'boolean'
    ) {
      return json({ error: 'Invalid product variant details' }, 400);
    }
    if (!canAccessLocation(scope, locationId))
      return json({ error: 'You do not have access to this location' }, 403);
    const { data, error } = await admin.rpc(
      'create_inventory_product_variant_atomic',
      {
        p_barbershop_id: barbershopId,
        p_user_id: userId,
        p_location_id: locationId,
        p_parent_product_id: parentProductId,
        p_name: name,
        p_variant_label: variantLabel,
        p_sku: sku || null,
        p_barcode: barcode || null,
        p_unit_price: unitPrice,
        p_cost_price: typeof costPrice === 'number' ? costPrice : null,
        p_low_stock_threshold: lowStockThreshold,
        p_track_stock: trackStock,
      },
    );
    if (error || !data) {
      const message = error?.message ?? 'Unable to create product variant';
      if (/parent product|location/i.test(message))
        return json({ error: message }, 403);
      if (/invalid|stock/i.test(message)) return json({ error: message }, 400);
      throw error ?? new Error(message);
    }
    return json({ variant: data }, 201);
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to create product variant' }, 500);
  }
}

export const POST = withApiObservability(
  '/api/enterprise/inventory/variants',
  POST__unobserved,
);
