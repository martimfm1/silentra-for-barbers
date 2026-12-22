import { createHash } from 'node:crypto';
import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';
import {
  calculatePaymentSplit,
  calculatePosTotals,
} from '@/lib/pos/financial-rules';
import {
  canAccessHistoricalLocation,
  canAccessLocation,
  resolveLocationAccessScope,
} from '@/services/modules/location-authorization';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';
const METHODS = ['cash', 'card', 'transfer', 'other', 'split'] as const;
const SPLIT_METHODS = ['cash', 'card', 'transfer', 'other'] as const;

type ItemInput = {
  productId?: unknown;
  serviceId?: unknown;
  description?: unknown;
  quantity?: unknown;
  unitPrice?: unknown;
  professionalId?: unknown;
};

type NormalizedItem = {
  productId: string | null;
  serviceId: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  professionalId: string | null;
};

function optionalUuid(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === '') return null;
  return typeof value === 'string' && UUID_PATTERN.test(value)
    ? value
    : undefined;
}

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'pos',
      'pos',
      request,
    );
    const locationScope = await resolveLocationAccessScope(
      admin,
      barbershopId,
      userId,
      role,
    );
    const requestedLocationId = optionalUuid(
      new URL(request.url).searchParams.get('locationId'),
    );
    if (requestedLocationId === undefined) {
      return NextResponse.json(
        { error: 'Location identifier is invalid' },
        { status: 400 },
      );
    }
    if (
      requestedLocationId !== null &&
      !canAccessHistoricalLocation(locationScope, requestedLocationId)
    ) {
      return NextResponse.json(
        { error: 'You do not have access to this location' },
        { status: 403 },
      );
    }

    let transactionsQuery = admin
      .from('pos_transactions')
      .select(
        '*,appointments(professional_id,professionals(name)),pos_transaction_items(*),pos_transaction_payments(*),pos_transaction_refunds(id,refund_total,reason,created_at,pos_transaction_refund_items(transaction_item_id,quantity,amount),pos_transaction_refund_payments(payment_method,amount))',
      )
      .eq('barbershop_id', barbershopId);

    if (requestedLocationId !== null) {
      transactionsQuery = transactionsQuery.eq(
        'location_id',
        requestedLocationId,
      );
    } else if (locationScope.hasLocations && !locationScope.isOwner) {
      if (locationScope.historicalLocationIds.length === 0) {
        return NextResponse.json(
          { transactions: [] },
          { headers: { 'Cache-Control': 'private, no-store' } },
        );
      }
      transactionsQuery = transactionsQuery.in(
        'location_id',
        locationScope.historicalLocationIds,
      );
    }

    const { data, error } = await transactionsQuery
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) throw error;
    return NextResponse.json(
      { transactions: data ?? [] },
      {
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to load POS transactions' },
      { status: 500 },
    );
  }
}

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'pos',
      'pos',
      request,
    );
    const locationScope = await resolveLocationAccessScope(
      admin,
      barbershopId,
      userId,
      role,
    );
    const bodyResult = await readJsonObject(request, {
      maxBytes: 64 * 1024,
      allowedKeys: [
        'paymentMethod',
        'items',
        'discount',
        'locationId',
        'clientId',
        'appointmentId',
        'cashSessionId',
        'idempotencyKey',
        'paymentAllocations',
      ],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;

    const paymentMethod =
      typeof body.paymentMethod === 'string' ? body.paymentMethod : '';
    if (!METHODS.includes(paymentMethod as (typeof METHODS)[number])) {
      return NextResponse.json(
        { error: 'Payment method is invalid' },
        { status: 400 },
      );
    }
    if (
      !Array.isArray(body.items) ||
      body.items.length === 0 ||
      body.items.length > 100
    ) {
      return NextResponse.json(
        { error: 'A sale must contain between 1 and 100 items' },
        { status: 400 },
      );
    }

    const clientId = optionalUuid(body.clientId);
    const locationId = optionalUuid(body.locationId);
    const appointmentId = optionalUuid(body.appointmentId);
    const cashSessionId = optionalUuid(body.cashSessionId);
    const idempotencyKey = optionalUuid(body.idempotencyKey);
    const headerIdempotencyKey =
      request.headers.get('idempotency-key')?.trim() ?? '';
    if (
      clientId === undefined ||
      locationId === undefined ||
      appointmentId === undefined ||
      !cashSessionId ||
      !idempotencyKey ||
      !UUID_PATTERN.test(idempotencyKey) ||
      !headerIdempotencyKey ||
      headerIdempotencyKey !== idempotencyKey
    ) {
      return NextResponse.json(
        { error: 'Client, location or appointment identifier is invalid' },
        { status: 400 },
      );
    }

    if (
      body.discount !== undefined &&
      body.discount !== null &&
      (typeof body.discount !== 'number' ||
        !Number.isFinite(body.discount) ||
        Math.abs(body.discount) > 1_000_000_000)
    ) {
      return NextResponse.json(
        { error: 'Discount must be a finite monetary amount' },
        { status: 400 },
      );
    }

    const normalized: NormalizedItem[] = [];
    for (const rawItem of body.items) {
      if (
        typeof rawItem !== 'object' ||
        rawItem === null ||
        Array.isArray(rawItem)
      ) {
        return NextResponse.json(
          { error: 'Invalid POS item' },
          { status: 400 },
        );
      }

      const item = rawItem as ItemInput;
      const allowedItemKeys = new Set([
        'productId',
        'serviceId',
        'description',
        'quantity',
        'unitPrice',
        'professionalId',
      ]);
      if (Object.keys(item).some((key) => !allowedItemKeys.has(key))) {
        return NextResponse.json(
          { error: 'POS item contains unsupported fields' },
          { status: 400 },
        );
      }

      const productId = optionalUuid(item.productId);
      const serviceId = optionalUuid(item.serviceId);
      const professionalId = optionalUuid(item.professionalId);
      const description =
        typeof item.description === 'string' ? item.description.trim() : '';
      const quantity = item.quantity;
      const unitPrice = item.unitPrice;

      if (
        productId === undefined ||
        serviceId === undefined ||
        professionalId === undefined ||
        Boolean(productId) === Boolean(serviceId) ||
        description.length < 1 ||
        description.length > 200 ||
        typeof quantity !== 'number' ||
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        quantity > 100_000 ||
        typeof unitPrice !== 'number' ||
        !Number.isFinite(unitPrice) ||
        unitPrice < 0 ||
        unitPrice > 1_000_000_000
      ) {
        return NextResponse.json(
          { error: 'Invalid POS item' },
          { status: 400 },
        );
      }

      normalized.push({
        productId,
        serviceId,
        professionalId,
        description,
        quantity,
        unitPrice,
      });
    }

    if (locationScope.hasLocations && locationId === null) {
      return NextResponse.json(
        { error: 'A location is required for a sale in this organization' },
        { status: 400 },
      );
    }
    if (!canAccessLocation(locationScope, locationId)) {
      return NextResponse.json(
        { error: 'You do not have access to this location' },
        { status: 403 },
      );
    }

    const requestedDiscount =
      typeof body.discount === 'number' ? Math.max(0, body.discount) : 0;

    let paymentAllocations: Array<{ method: string; amount: number }> | null =
      null;
    if (paymentMethod === 'split') {
      if (!Array.isArray(body.paymentAllocations)) {
        return NextResponse.json(
          { error: 'Split payments require allocation details' },
          { status: 400 },
        );
      }

      const submittedAllocations: Array<{
        method: (typeof SPLIT_METHODS)[number];
        amount: number;
      }> = [];
      for (const rawAllocation of body.paymentAllocations) {
        if (
          typeof rawAllocation !== 'object' ||
          rawAllocation === null ||
          Array.isArray(rawAllocation)
        ) {
          return NextResponse.json(
            { error: 'Invalid split payment allocation' },
            { status: 400 },
          );
        }
        const allocation = rawAllocation as Record<string, unknown>;
        if (
          Object.keys(allocation).some(
            (key) => !['method', 'amount'].includes(key),
          )
        ) {
          return NextResponse.json(
            { error: 'Split payment allocation contains unsupported fields' },
            { status: 400 },
          );
        }
        if (
          typeof allocation.method !== 'string' ||
          !SPLIT_METHODS.includes(
            allocation.method as (typeof SPLIT_METHODS)[number],
          ) ||
          typeof allocation.amount !== 'number' ||
          !Number.isFinite(allocation.amount)
        ) {
          return NextResponse.json(
            { error: 'Invalid split payment method or amount' },
            { status: 400 },
          );
        }
        submittedAllocations.push({
          method: allocation.method as (typeof SPLIT_METHODS)[number],
          amount: allocation.amount,
        });
      }

      try {
        const saleTotal = calculatePosTotals(
          normalized,
          requestedDiscount,
        ).total;
        paymentAllocations = calculatePaymentSplit(
          saleTotal,
          submittedAllocations,
        ).allocations.map(({ method, amount }) => ({ method, amount }));
      } catch (error) {
        return NextResponse.json(
          {
            error:
              error instanceof Error
                ? error.message
                : 'Invalid split payment allocations',
          },
          { status: 400 },
        );
      }
    } else if (body.paymentAllocations !== undefined) {
      return NextResponse.json(
        { error: 'Payment allocations are only accepted for split tender' },
        { status: 400 },
      );
    }
    const { data: result, error } = await admin.rpc(
      'create_pos_transaction_with_cash_session_and_payments_atomic',
      {
        p_barbershop_id: barbershopId,
        p_location_id: locationId,
        p_client_id: clientId,
        p_appointment_id: appointmentId,
        p_payment_method: paymentMethod,
        p_discount: requestedDiscount,
        p_created_by: userId,
        p_items: normalized,
        p_cash_session_id: cashSessionId,
        p_idempotency_key: idempotencyKey,
        p_payment_allocations: paymentAllocations,
      },
    );
    const rpcResult = result as {
      transaction?: Record<string, unknown>;
      replayed?: boolean;
    } | null;
    const transaction = rpcResult?.transaction;
    const replayed = rpcResult?.replayed === true;

    if (error || !transaction || typeof transaction.id !== 'string') {
      const message = error?.message ?? 'Unable to create POS transaction';
      if (/insufficient stock/i.test(message)) {
        return NextResponse.json(
          { error: message, code: 'INSUFFICIENT_STOCK' },
          { status: 409 },
        );
      }
      if (/price changed/i.test(message)) {
        return NextResponse.json(
          { error: message, code: 'PRICE_CHANGED' },
          { status: 409 },
        );
      }
      if (
        /does not belong|does not match the sale location|different location/i.test(
          message,
        )
      ) {
        return NextResponse.json({ error: message }, { status: 403 });
      }
      if (/cash session is already closed/i.test(message)) {
        return NextResponse.json(
          { error: message, code: 'CASH_SESSION_CLOSED' },
          { status: 409 },
        );
      }
      if (
        /split (payment|tender)|payment allocation|payment details/i.test(
          message,
        )
      ) {
        return NextResponse.json(
          { error: message, code: 'INVALID_PAYMENT_ALLOCATION' },
          { status: 400 },
        );
      }
      throw error ?? new Error(message);
    }

    const [
      { data: createdItems, error: itemsError },
      { data: paymentRows, error: paymentsError },
    ] = await Promise.all([
      admin
        .from('pos_transaction_items')
        .select('*')
        .eq('transaction_id', transaction.id),
      admin
        .from('pos_transaction_payments')
        .select('id,payment_method,amount,created_at')
        .eq('barbershop_id', barbershopId)
        .eq('transaction_id', transaction.id)
        .order('payment_method', { ascending: true }),
    ]);

    if (itemsError) throw itemsError;
    if (paymentsError) throw paymentsError;

    return NextResponse.json(
      {
        transaction: {
          ...transaction,
          items: createdItems ?? [],
          payments: paymentRows ?? [],
        },
      },
      {
        status: 201,
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to create POS transaction' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability('/api/enterprise/pos', GET__unobserved);
export const POST = withApiObservability(
  '/api/enterprise/pos',
  POST__unobserved,
);
