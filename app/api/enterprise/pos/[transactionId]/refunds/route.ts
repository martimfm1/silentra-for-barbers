import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import {
  canAccessHistoricalLocation,
  resolveLocationAccessScope,
} from '@/services/modules/location-authorization';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';

const REFUND_METHODS = ['cash', 'card', 'transfer', 'other'] as const;
type RefundMethod = (typeof REFUND_METHODS)[number];

type RouteContext = {
  params: Promise<{ transactionId: string }>;
};

const PRIVATE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
} as const;

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: PRIVATE_HEADERS });
}

async function POST__unobserved(request: Request, context: RouteContext) {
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
    const { transactionId } = await context.params;

    if (!UUID_PATTERN.test(transactionId)) {
      return json({ error: 'Invalid transaction identifier' }, 400);
    }

    const bodyResult = await readJsonObject(request, {
      maxBytes: 16 * 1024,
      allowedKeys: [
        'cashSessionId',
        'idempotencyKey',
        'reason',
        'items',
        'payments',
      ],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;

    const cashSessionId =
      typeof body.cashSessionId === 'string' &&
      UUID_PATTERN.test(body.cashSessionId)
        ? body.cashSessionId
        : null;
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' &&
      UUID_PATTERN.test(body.idempotencyKey)
        ? body.idempotencyKey
        : null;
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

    if (
      !cashSessionId ||
      !idempotencyKey ||
      reason.length < 3 ||
      reason.length > 300
    ) {
      return json(
        {
          error:
            'An open cash session, idempotency key and reason are required',
        },
        400,
      );
    }

    if (
      !Array.isArray(body.items) ||
      body.items.length < 1 ||
      body.items.length > 100
    ) {
      return json(
        { error: 'A refund must contain between 1 and 100 items' },
        400,
      );
    }

    const items: Array<{ transactionItemId: string; quantity: number }> = [];
    const seenItems = new Set<string>();
    for (const rawItem of body.items) {
      if (
        typeof rawItem !== 'object' ||
        rawItem === null ||
        Array.isArray(rawItem)
      ) {
        return json({ error: 'Invalid refund item' }, 400);
      }
      const item = rawItem as Record<string, unknown>;
      if (
        Object.keys(item).some(
          (key) => !['transactionItemId', 'quantity'].includes(key),
        )
      ) {
        return json({ error: 'Refund item contains unsupported fields' }, 400);
      }
      if (
        typeof item.transactionItemId !== 'string' ||
        !UUID_PATTERN.test(item.transactionItemId) ||
        typeof item.quantity !== 'number' ||
        !Number.isFinite(item.quantity) ||
        item.quantity <= 0 ||
        item.quantity > 100_000 ||
        Math.abs(item.quantity * 1000 - Math.round(item.quantity * 1000)) >
          0.000001
      ) {
        return json(
          { error: 'Refund item identifier or quantity is invalid' },
          400,
        );
      }
      if (seenItems.has(item.transactionItemId)) {
        return json(
          { error: 'A transaction item can only appear once per refund' },
          400,
        );
      }
      seenItems.add(item.transactionItemId);
      items.push({
        transactionItemId: item.transactionItemId,
        quantity: item.quantity,
      });
    }

    if (!Array.isArray(body.payments) || body.payments.length > 4) {
      return json(
        { error: 'Refund payments must contain at most four methods' },
        400,
      );
    }

    const payments: Array<{ method: RefundMethod; amount: number }> = [];
    const seenMethods = new Set<string>();
    for (const rawPayment of body.payments) {
      if (
        typeof rawPayment !== 'object' ||
        rawPayment === null ||
        Array.isArray(rawPayment)
      ) {
        return json({ error: 'Invalid refund payment' }, 400);
      }
      const payment = rawPayment as Record<string, unknown>;
      if (
        Object.keys(payment).some((key) => !['method', 'amount'].includes(key))
      ) {
        return json(
          { error: 'Refund payment contains unsupported fields' },
          400,
        );
      }
      if (
        typeof payment.method !== 'string' ||
        !REFUND_METHODS.includes(payment.method as RefundMethod) ||
        typeof payment.amount !== 'number' ||
        !Number.isFinite(payment.amount) ||
        payment.amount <= 0 ||
        payment.amount >= 10_000_000_000 ||
        Math.abs(payment.amount * 100 - Math.round(payment.amount * 100)) >
          0.000001
      ) {
        return json(
          { error: 'Refund payment method or amount is invalid' },
          400,
        );
      }
      if (seenMethods.has(payment.method)) {
        return json({ error: 'Refund payment methods must be distinct' }, 400);
      }
      seenMethods.add(payment.method);
      payments.push({
        method: payment.method as RefundMethod,
        amount: payment.amount,
      });
    }

    const { data: transaction, error: transactionError } = await admin
      .from('pos_transactions')
      .select('location_id,status')
      .eq('id', transactionId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (transactionError) throw transactionError;
    if (
      !transaction ||
      !canAccessHistoricalLocation(scope, transaction.location_id)
    ) {
      return json({ error: 'You do not have access to this transaction' }, 403);
    }

    const { data, error } = await admin.rpc(
      'refund_pos_transaction_items_atomic',
      {
        p_transaction_id: transactionId,
        p_barbershop_id: barbershopId,
        p_user_id: userId,
        p_cash_session_id: cashSessionId,
        p_idempotency_key: idempotencyKey,
        p_reason: reason,
        p_items: items,
        p_payments: payments,
      },
    );

    if (error || !data) {
      const message = error?.message ?? 'Unable to refund transaction items';
      if (
        /does not belong|not belong to this transaction|location does not match the transaction location/i.test(
          message,
        )
      ) {
        return json({ error: message }, 403);
      }
      if (/cash refund exceeds/i.test(message)) {
        return json({ error: message, code: 'CASH_BALANCE_INSUFFICIENT' }, 409);
      }
      if (/cash session is already closed/i.test(message)) {
        return json({ error: message, code: 'CASH_SESSION_CLOSED' }, 409);
      }
      if (
        /only completed transactions|quantity exceeds|remaining amount paid|exactly match|idempotency key was already used/i.test(
          message,
        )
      ) {
        return json({ error: message, code: 'REFUND_CONFLICT' }, 409);
      }
      if (
        /invalid item refund|refund item|refund payment|refund quantity|refund methods|refund must contain|method was not used for the original sale/i.test(
          message,
        )
      ) {
        return json({ error: message, code: 'INVALID_REFUND' }, 400);
      }
      throw error ?? new Error(message);
    }

    return json({ refund: data });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to refund transaction items' }, 500);
  }
}

export const POST = withApiObservability(
  '/api/enterprise/pos/[transactionId]/refunds',
  POST__unobserved,
);
