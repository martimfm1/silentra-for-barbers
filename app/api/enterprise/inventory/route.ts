import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
import {
  canAccessLocation,
  resolveLocationAccessScope,
} from '@/services/modules/location-authorization';

export const runtime = 'nodejs';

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
    const requestedLocationId = new URL(request.url).searchParams.get(
      'locationId',
    );
    if (requestedLocationId && !canAccessLocation(scope, requestedLocationId)) {
      return NextResponse.json(
        { error: 'You do not have access to this location' },
        { status: 403 },
      );
    }
    if (
      scope.hasLocations &&
      !scope.isOwner &&
      scope.locationIds.length === 0
    ) {
      return NextResponse.json(
        { products: [] },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    let query = admin
      .from('inventory_products')
      .select(
        '*,location:locations!inventory_products_location_id_fkey(id,name,slug)',
      )
      .eq('barbershop_id', barbershopId)
      .order('name');
    if (requestedLocationId)
      query = query.eq('location_id', requestedLocationId);
    else if (scope.hasLocations && !scope.isOwner)
      query = query.in('location_id', scope.locationIds);
    const locationsQuery = admin
      .from('locations')
      .select('id,name,slug,active')
      .eq('parent_barbershop_id', barbershopId)
      .eq('active', true)
      .order('name')
      .limit(100);
    const visibleLocationsQuery = scope.isOwner
      ? locationsQuery
      : locationsQuery.in('id', scope.locationIds);
    const [{ data, error }, { data: locations, error: locationsError }] =
      await Promise.all([query, visibleLocationsQuery]);
    if (error) throw error;
    if (locationsError) throw locationsError;
    return NextResponse.json(
      {
        products: data ?? [],
        locations: locations ?? [],
        selectedLocationId:
          requestedLocationId ??
          (scope.locationIds.length === 1 ? scope.locationIds[0] : null),
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to load inventory' },
      { status: 500 },
    );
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
    const bodyResult = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: [
        'locationId',
        'name',
        'sku',
        'unitPrice',
        'stockQuantity',
        'lowStockThreshold',
        'trackStock',
        'costPrice',
        'barcode',
      ],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (name.length < 1 || name.length > 160)
      return NextResponse.json(
        { error: 'Invalid product name' },
        { status: 400 },
      );
    if (
      (body.locationId !== undefined &&
        body.locationId !== null &&
        (typeof body.locationId !== 'string' || body.locationId.length > 80)) ||
      (body.sku !== undefined &&
        body.sku !== null &&
        (typeof body.sku !== 'string' || body.sku.length > 80))
    )
      return NextResponse.json(
        { error: 'Invalid inventory product fields' },
        { status: 400 },
      );
    const numeric = (value: unknown, fallback = 0) =>
      value === undefined
        ? fallback
        : typeof value === 'number' &&
            Number.isFinite(value) &&
            value >= 0 &&
            value <= 1_000_000_000
          ? value
          : NaN;
    const unitPrice = numeric(body.unitPrice);
    const stockQuantity = numeric(body.stockQuantity);
    const lowStockThreshold = numeric(body.lowStockThreshold);
    const trackStock = body.trackStock === undefined ? true : body.trackStock;
    const costPrice =
      body.costPrice === undefined ||
      body.costPrice === null ||
      body.costPrice === ''
        ? null
        : numeric(body.costPrice);
    const barcode =
      body.barcode === undefined || body.barcode === null ? null : body.barcode;
    if (
      typeof trackStock !== 'boolean' ||
      (barcode !== null &&
        (typeof barcode !== 'string' || barcode.trim().length > 80)) ||
      (costPrice !== null && !Number.isFinite(costPrice))
    ) {
      return NextResponse.json(
        { error: 'Invalid stock control or product reference fields' },
        { status: 400 },
      );
    }
    if (scope.hasLocations && stockQuantity !== 0) {
      return NextResponse.json(
        {
          error:
            'Create the product with zero stock and register opening stock through an audited adjustment.',
        },
        { status: 400 },
      );
    }
    if (
      !Number.isFinite(unitPrice) ||
      !Number.isFinite(stockQuantity) ||
      !Number.isFinite(lowStockThreshold)
    )
      return NextResponse.json(
        { error: 'Invalid inventory quantities or price' },
        { status: 400 },
      );
    const requestedLocationId =
      typeof body.locationId === 'string' && body.locationId.trim()
        ? body.locationId.trim()
        : null;
    const locationId =
      requestedLocationId ??
      (scope.locationIds.length === 1 ? scope.locationIds[0] : null);
    if (
      scope.hasLocations &&
      (!locationId || !canAccessLocation(scope, locationId))
    ) {
      return NextResponse.json(
        { error: 'Select a location you are authorized to manage' },
        { status: 403 },
      );
    }
    if (!scope.hasLocations && requestedLocationId) {
      return NextResponse.json(
        { error: 'This organization has no active locations' },
        { status: 400 },
      );
    }
    if (locationId) {
      const { data: location, error: locationError } = await admin
        .from('locations')
        .select('id')
        .eq('id', locationId)
        .eq('parent_barbershop_id', barbershopId)
        .maybeSingle();
      if (locationError) throw locationError;
      if (!location)
        return NextResponse.json(
          { error: 'Location not found' },
          { status: 404 },
        );
    }
    const { data, error } = await admin
      .from('inventory_products')
      .insert({
        barbershop_id: barbershopId,
        location_id: locationId,
        name,
        sku: typeof body.sku === 'string' ? body.sku.trim() || null : null,
        unit_price: unitPrice,
        stock_quantity: stockQuantity,
        low_stock_threshold: lowStockThreshold,
        track_stock: trackStock,
        cost_price: costPrice,
        barcode: typeof barcode === 'string' ? barcode.trim() || null : null,
      })
      .select('*')
      .single();
    if (error)
      return NextResponse.json(
        { error: 'Unable to create product' },
        { status: 500 },
      );
    return NextResponse.json({ product: data }, { status: 201 });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to create inventory product' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/enterprise/inventory',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/inventory',
  POST__unobserved,
);
