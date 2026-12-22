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

function optionalUuid(value: string | null): string | null | undefined {
  if (value === null || value === '') return null;
  return UUID_PATTERN.test(value) ? value : undefined;
}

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
    const sourceLocationId = optionalUuid(
      url.searchParams.get('sourceLocationId'),
    );
    const destinationLocationId = optionalUuid(
      url.searchParams.get('destinationLocationId'),
    );

    if (
      sourceLocationId === undefined ||
      destinationLocationId === undefined ||
      Boolean(sourceLocationId) !== Boolean(destinationLocationId)
    ) {
      return json({ error: 'Invalid source or destination location' }, 400);
    }
    if (
      sourceLocationId &&
      destinationLocationId &&
      sourceLocationId === destinationLocationId
    ) {
      return json({ error: 'Choose two different locations' }, 400);
    }
    if (
      sourceLocationId &&
      destinationLocationId &&
      (!canAccessLocation(scope, sourceLocationId) ||
        !canAccessLocation(scope, destinationLocationId))
    ) {
      return json({ error: 'You do not have access to both locations' }, 403);
    }

    let locationsQuery = admin
      .from('locations')
      .select('id,name,slug,active')
      .eq('parent_barbershop_id', barbershopId)
      .eq('active', true)
      .order('name')
      .limit(100);
    if (!scope.isOwner) {
      if (scope.locationIds.length === 0) {
        return json({
          locations: [],
          sourceProducts: [],
          destinationProducts: [],
          transfers: [],
        });
      }
      locationsQuery = locationsQuery.in('id', scope.locationIds);
    }

    const [locationsResult, sourceProductsResult, destinationProductsResult] =
      await Promise.all([
        locationsQuery,
        sourceLocationId
          ? admin
              .from('inventory_products')
              .select(
                'id,name,sku,unit_price,stock_quantity,reserved_stock_quantity,track_stock,low_stock_threshold',
              )
              .eq('barbershop_id', barbershopId)
              .eq('location_id', sourceLocationId)
              .eq('active', true)
              .eq('track_stock', true)
              .not('sku', 'is', null)
              .order('name')
              .limit(500)
          : Promise.resolve({ data: [], error: null }),
        destinationLocationId
          ? admin
              .from('inventory_products')
              .select(
                'id,name,sku,unit_price,stock_quantity,reserved_stock_quantity,track_stock,low_stock_threshold',
              )
              .eq('barbershop_id', barbershopId)
              .eq('location_id', destinationLocationId)
              .eq('active', true)
              .eq('track_stock', true)
              .not('sku', 'is', null)
              .order('name')
              .limit(500)
          : Promise.resolve({ data: [], error: null }),
      ]);

    if (locationsResult.error) throw locationsResult.error;
    if (sourceProductsResult.error) throw sourceProductsResult.error;
    if (destinationProductsResult.error) throw destinationProductsResult.error;

    let transfersQuery = admin
      .from('inventory_stock_transfers')
      .select(
        'id,source_location_id,destination_location_id,source_product_id,destination_product_id,sku,product_name,quantity,reason,status,created_at,created_by,shipped_at,received_at,cancelled_at,source_location:locations!inventory_stock_transfers_source_location_fkey(id,name),destination_location:locations!inventory_stock_transfers_destination_location_fkey(id,name)',
      )
      .eq('barbershop_id', barbershopId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(50);

    if (sourceLocationId && destinationLocationId) {
      transfersQuery = transfersQuery
        .eq('source_location_id', sourceLocationId)
        .eq('destination_location_id', destinationLocationId);
    } else if (!scope.isOwner) {
      transfersQuery = transfersQuery
        .in('source_location_id', scope.locationIds)
        .in('destination_location_id', scope.locationIds);
    }

    const { data: transfers, error: transfersError } = await transfersQuery;
    if (transfersError) throw transfersError;

    return json({
      locations: locationsResult.data ?? [],
      sourceProducts: sourceProductsResult.data ?? [],
      destinationProducts: destinationProductsResult.data ?? [],
      transfers: transfers ?? [],
    });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to load inventory transfers' }, 500);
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
        'sourceLocationId',
        'destinationLocationId',
        'sourceProductId',
        'destinationProductId',
        'quantity',
        'reason',
        'idempotencyKey',
      ],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;
    const sourceLocationId =
      typeof body.sourceLocationId === 'string' ? body.sourceLocationId : '';
    const destinationLocationId =
      typeof body.destinationLocationId === 'string'
        ? body.destinationLocationId
        : '';
    const sourceProductId =
      typeof body.sourceProductId === 'string' ? body.sourceProductId : '';
    const destinationProductId =
      typeof body.destinationProductId === 'string'
        ? body.destinationProductId
        : '';
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' ? body.idempotencyKey : '';
    const quantity = body.quantity;
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

    if (
      !UUID_PATTERN.test(sourceLocationId) ||
      !UUID_PATTERN.test(destinationLocationId) ||
      !UUID_PATTERN.test(sourceProductId) ||
      !UUID_PATTERN.test(destinationProductId) ||
      !UUID_PATTERN.test(idempotencyKey) ||
      sourceLocationId === destinationLocationId ||
      sourceProductId === destinationProductId ||
      typeof quantity !== 'number' ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity > 100_000 ||
      Math.round(quantity * 1000) !== quantity * 1000 ||
      reason.length < 3 ||
      reason.length > 300
    ) {
      return json({ error: 'Invalid inventory transfer details' }, 400);
    }

    if (
      !canAccessLocation(scope, sourceLocationId) ||
      !canAccessLocation(scope, destinationLocationId)
    ) {
      return json({ error: 'You do not have access to both locations' }, 403);
    }

    const { data, error } = await admin.rpc('transfer_inventory_stock_atomic', {
      p_barbershop_id: barbershopId,
      p_user_id: userId,
      p_source_location_id: sourceLocationId,
      p_destination_location_id: destinationLocationId,
      p_source_product_id: sourceProductId,
      p_destination_product_id: destinationProductId,
      p_quantity: quantity,
      p_idempotency_key: idempotencyKey,
      p_reason: reason,
    });

    if (error || !data) {
      const message = error?.message ?? 'Unable to transfer inventory stock';
      if (/insufficient .*stock/i.test(message)) {
        return json({ error: message, code: 'INSUFFICIENT_SOURCE_STOCK' }, 409);
      }
      if (/same sku|different locations|inactive/i.test(message)) {
        return json({ error: message, code: 'TRANSFER_CONFLICT' }, 409);
      }
      if (/does not belong|does not have access/i.test(message)) {
        return json({ error: message }, 403);
      }
      if (/invalid|quantity|idempotency key/i.test(message)) {
        return json({ error: message }, 400);
      }
      throw error ?? new Error(message);
    }

    return json({ transfer: data }, 201);
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to create inventory transfer' }, 500);
  }
}

async function PATCH__unobserved(request: Request) {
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
      maxBytes: 4 * 1024,
      allowedKeys: ['transferId', 'action'],
    });
    if (!parsed.ok) return parsed.response;
    const transferId =
      typeof parsed.value.transferId === 'string'
        ? parsed.value.transferId
        : '';
    const action =
      typeof parsed.value.action === 'string' ? parsed.value.action : '';
    if (
      !UUID_PATTERN.test(transferId) ||
      !['ship', 'receive', 'cancel'].includes(action)
    ) {
      return json({ error: 'Invalid inventory transfer action' }, 400);
    }
    const { data: transfer, error: transferError } = await admin
      .from('inventory_stock_transfers')
      .select('id,source_location_id,destination_location_id,status')
      .eq('id', transferId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (transferError) throw transferError;
    if (!transfer) return json({ error: 'Inventory transfer not found' }, 404);
    if (
      !canAccessLocation(scope, transfer.source_location_id) ||
      !canAccessLocation(scope, transfer.destination_location_id)
    ) {
      return json(
        { error: 'You do not have access to both transfer locations' },
        403,
      );
    }
    const { data, error } = await admin.rpc(
      'update_inventory_stock_transfer_atomic',
      {
        p_barbershop_id: barbershopId,
        p_user_id: userId,
        p_transfer_id: transferId,
        p_action: action,
      },
    );
    if (error || !data) {
      const message = error?.message ?? 'Unable to update inventory transfer';
      if (
        /only .* transfers|already|cannot be changed|invalid inventory transfer status/i.test(
          message,
        )
      ) {
        return json({ error: message, code: 'TRANSFER_CONFLICT' }, 409);
      }
      if (/does not belong|access/i.test(message))
        return json({ error: message }, 403);
      if (/invalid/i.test(message)) return json({ error: message }, 400);
      throw error ?? new Error(message);
    }
    return json({ transfer: data });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to update inventory transfer' }, 500);
  }
}

export const GET = withApiObservability(
  '/api/enterprise/inventory/transfers',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/inventory/transfers',
  POST__unobserved,
);
export const PATCH = withApiObservability(
  '/api/enterprise/inventory/transfers',
  PATCH__unobserved,
);
