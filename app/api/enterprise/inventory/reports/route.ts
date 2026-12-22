import { withApiObservability } from '@/lib/observability/api';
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
    const rawLocationId = url.searchParams.get('locationId');
    const rawLocationIds = url.searchParams.get('locationIds');
    if (rawLocationId && rawLocationIds)
      return json({ error: 'Use locationId or locationIds, not both' }, 400);
    const locationId = rawLocationId?.trim() || null;
    const requestedLocationIds =
      rawLocationIds === null
        ? null
        : rawLocationIds
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean);
    if (
      (locationId &&
        (!UUID_PATTERN.test(locationId) ||
          !canAccessLocation(scope, locationId))) ||
      (requestedLocationIds &&
        (requestedLocationIds.length > 200 ||
          new Set(requestedLocationIds).size !== requestedLocationIds.length ||
          requestedLocationIds.some(
            (id) => !UUID_PATTERN.test(id) || !canAccessLocation(scope, id),
          )))
    )
      return json({ error: 'Invalid or unauthorized location' }, 403);
    const selectedLocationIds = locationId
      ? [locationId]
      : requestedLocationIds;
    if (
      scope.hasLocations &&
      !scope.isOwner &&
      scope.locationIds.length === 0
    ) {
      return json({
        summary: {
          onHand: 0,
          reserved: 0,
          available: 0,
          costValue: 0,
          retailValue: 0,
          lowStockCount: 0,
          lossQuantity: 0,
        },
        lowStockProducts: [],
        bestSellers: [],
        locationBreakdown: [],
      });
    }
    let productQuery = admin
      .from('inventory_products')
      .select(
        'id,location_id,name,sku,unit_price,cost_price,stock_quantity,reserved_stock_quantity,low_stock_threshold,track_stock,parent_product_id,variant_label,location:locations!inventory_products_location_id_fkey(name)',
      )
      .eq('barbershop_id', barbershopId)
      .eq('active', true)
      .limit(3000);
    if (selectedLocationIds)
      productQuery = productQuery.in('location_id', selectedLocationIds);
    else if (scope.hasLocations && !scope.isOwner)
      productQuery = productQuery.in('location_id', scope.locationIds);
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    let movementQuery = admin
      .from('inventory_movements')
      .select('product_id,location_id,quantity,reason,created_at')
      .eq('barbershop_id', barbershopId)
      .gte('created_at', since)
      .limit(10000);
    if (selectedLocationIds)
      movementQuery = movementQuery.in('location_id', selectedLocationIds);
    else if (scope.hasLocations && !scope.isOwner)
      movementQuery = movementQuery.in('location_id', scope.locationIds);
    const [
      { data: products, error: productError },
      { data: movements, error: movementError },
    ] = await Promise.all([productQuery, movementQuery]);
    if (productError) throw productError;
    if (movementError) throw movementError;
    const rows = products ?? [];
    const movementRows = movements ?? [];
    const tracked = rows.filter((product) => product.track_stock);
    const byLocation = new Map<
      string,
      {
        locationId: string;
        locationName: string;
        onHand: number;
        reserved: number;
        available: number;
        costValue: number;
      }
    >();
    const sold = new Map<string, number>();
    let lossQuantity = 0;
    for (const movement of movementRows) {
      if (movement.reason === 'sale' && Number(movement.quantity) < 0)
        sold.set(
          movement.product_id,
          (sold.get(movement.product_id) ?? 0) +
            Math.abs(Number(movement.quantity)),
        );
      if (
        ['waste', 'damaged'].includes(movement.reason) &&
        Number(movement.quantity) < 0
      )
        lossQuantity += Math.abs(Number(movement.quantity));
    }
    for (const product of tracked) {
      const onHand = Number(product.stock_quantity) || 0;
      const reserved = Number(product.reserved_stock_quantity) || 0;
      const available = Math.max(0, onHand - reserved);
      const location = product.location_id ?? 'legacy';
      const current = byLocation.get(location) ?? {
        locationId: location,
        locationName:
          product.location?.[0]?.name ?? 'Sem localização atribuída',
        onHand: 0,
        reserved: 0,
        available: 0,
        costValue: 0,
      };
      current.onHand += onHand;
      current.reserved += reserved;
      current.available += available;
      current.costValue += onHand * Number(product.cost_price ?? 0);
      byLocation.set(location, current);
    }
    const lowStockProducts = tracked
      .filter((product) => {
        const available = Math.max(
          0,
          Number(product.stock_quantity) -
            Number(product.reserved_stock_quantity),
        );
        return (
          Number(product.low_stock_threshold) > 0 &&
          available <= Number(product.low_stock_threshold)
        );
      })
      .sort(
        (a, b) =>
          Number(a.stock_quantity) -
          Number(a.reserved_stock_quantity) -
          (Number(b.stock_quantity) - Number(b.reserved_stock_quantity)),
      )
      .slice(0, 50);
    const bestSellers = tracked
      .map((product) => ({
        productId: product.id,
        name: product.name,
        sku: product.sku,
        quantitySold: sold.get(product.id) ?? 0,
      }))
      .filter((product) => product.quantitySold > 0)
      .sort((a, b) => b.quantitySold - a.quantitySold)
      .slice(0, 10);
    const onHand = tracked.reduce(
      (sum, p) => sum + Number(p.stock_quantity),
      0,
    );
    const reserved = tracked.reduce(
      (sum, p) => sum + Number(p.reserved_stock_quantity),
      0,
    );
    const costValue = tracked.reduce(
      (sum, p) => sum + Number(p.stock_quantity) * Number(p.cost_price ?? 0),
      0,
    );
    const retailValue = tracked.reduce(
      (sum, p) => sum + Number(p.stock_quantity) * Number(p.unit_price ?? 0),
      0,
    );
    return json({
      summary: {
        onHand,
        reserved,
        available: Math.max(0, onHand - reserved),
        costValue,
        retailValue,
        lowStockCount: lowStockProducts.length,
        lossQuantity,
      },
      lowStockProducts,
      bestSellers,
      locationBreakdown: [...byLocation.values()],
      period: { from: since, to: new Date().toISOString(), days: 30 },
    });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to generate inventory report' }, 500);
  }
}

export const GET = withApiObservability(
  '/api/enterprise/inventory/reports',
  GET__unobserved,
);
