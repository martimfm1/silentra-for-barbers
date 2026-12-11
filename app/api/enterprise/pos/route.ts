import { createHash } from 'node:crypto';
import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';
const METHODS = ['cash', 'card', 'transfer', 'other'] as const;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type ItemInput = {
  productId?: unknown;
  serviceId?: unknown;
  description?: unknown;
  quantity?: unknown;
  unitPrice?: unknown;
};

async function GET__unobserved() {
  try {
    const { admin, barbershopId } = await requireModuleContext('pos', 'pos');
    const { data, error } = await admin
      .from('pos_transactions')
      .select('id,barbershop_id,location_id,client_id,appointment_id,subtotal,discount,total,payment_method,status,created_by,created_at,pos_transaction_items(*)')
      .eq('barbershop_id', barbershopId)
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) throw error;
    return NextResponse.json({ transactions: data ?? [] });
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
    const { admin, barbershopId, userId } = await requireModuleContext(
      'pos',
      'pos',
    );
    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    const paymentMethod =
      typeof body?.paymentMethod === 'string' ? body.paymentMethod : '';
    const items = Array.isArray(body?.items)
      ? (body.items as ItemInput[])
      : [];
    const idempotencyKey = request.headers.get('idempotency-key')?.trim() ?? '';

    if (items.length > 100) {
      return NextResponse.json(
        { error: 'A POS sale can contain at most 100 items' },
        { status: 400 },
      );
    }

    if (!UUID_PATTERN.test(idempotencyKey)) {
      return NextResponse.json(
        { error: 'A valid Idempotency-Key header is required' },
        { status: 400 },
      );
    }

    if (
      !METHODS.includes(paymentMethod as (typeof METHODS)[number]) ||
      items.length === 0
    ) {
      return NextResponse.json(
        { error: 'Payment method and at least one item are required' },
        { status: 400 },
      );
    }

    const normalized = items.map((item) => ({
      productId: typeof item.productId === 'string' ? item.productId : null,
      serviceId: typeof item.serviceId === 'string' ? item.serviceId : null,
      description:
        typeof item.description === 'string'
          ? item.description.trim().slice(0, 200)
          : '',
      quantity: typeof item.quantity === 'number' ? item.quantity : NaN,
      unitPrice: typeof item.unitPrice === 'number' ? item.unitPrice : NaN,
    }));

    if (
      normalized.some(
        (item) =>
          !item.description ||
          (item.productId !== null && !UUID_PATTERN.test(item.productId)) ||
          (item.serviceId !== null && !UUID_PATTERN.test(item.serviceId)) ||
          !Number.isFinite(item.quantity) ||
          item.quantity <= 0 ||
          !Number.isFinite(item.unitPrice) ||
          item.unitPrice < 0 ||
          Boolean(item.productId) === Boolean(item.serviceId),
      )
    ) {
      return NextResponse.json({ error: 'Invalid POS item' }, { status: 400 });
    }

    const requestedDiscount =
      typeof body?.discount === 'number' && Number.isFinite(body.discount)
        ? Math.max(0, body.discount)
        : 0;
    const locationId =
      typeof body?.locationId === 'string' ? body.locationId : null;
    const clientId =
      typeof body?.clientId === 'string' ? body.clientId : null;
    const appointmentId =
      typeof body?.appointmentId === 'string' ? body.appointmentId : null;

    if ([locationId, clientId, appointmentId].some(
      (value) => value !== null && !UUID_PATTERN.test(value),
    )) {
      return NextResponse.json({ error: 'Invalid POS reference' }, { status: 400 });
    }

    const requestHash = createHash('sha256')
      .update(
        JSON.stringify({
          barbershopId,
          createdBy: userId,
          locationId,
          clientId,
          appointmentId,
          paymentMethod,
          discount: requestedDiscount,
          items: normalized,
        }),
      )
      .digest('hex');

    const { data: result, error } = await admin.rpc(
      'create_pos_transaction_idempotent_atomic',
      {
        p_barbershop_id: barbershopId,
        p_location_id: locationId,
        p_client_id: clientId,
        p_appointment_id: appointmentId,
        p_payment_method: paymentMethod,
        p_discount: requestedDiscount,
        p_created_by: userId,
        p_items: normalized,
        p_idempotency_key: idempotencyKey,
        p_request_hash: requestHash,
      },
    );
    const rpcResult = result as
      | { transaction?: Record<string, unknown>; replayed?: boolean }
      | null;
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
      if (/does not belong/i.test(message)) {
        return NextResponse.json({ error: message }, { status: 403 });
      }
      if (/IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST/i.test(message)) {
        return NextResponse.json(
          {
            error: 'This checkout key was already used for a different sale.',
            code: 'IDEMPOTENCY_KEY_CONFLICT',
          },
          { status: 409 },
        );
      }
      throw error ?? new Error(message);
    }

    const { data: createdItems, error: itemsError } = await admin
      .from('pos_transaction_items')
      .select('*')
      .eq('transaction_id', transaction.id);

    if (itemsError) throw itemsError;

    return NextResponse.json(
      { transaction: { ...transaction, items: createdItems ?? [] }, replayed },
      { status: replayed ? 200 : 201 },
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
