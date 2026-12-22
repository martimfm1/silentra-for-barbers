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

const MODES = ['refund', 'void'] as const;
type Mode = (typeof MODES)[number];

type RouteContext = {
  params: Promise<{ transactionId: string }>;
};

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

    if (!/^[0-9a-f-]{36}$/i.test(transactionId)) {
      return NextResponse.json(
        { error: 'Invalid transaction id' },
        { status: 400 },
      );
    }

    const bodyResult = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: ['mode', 'cashSessionId', 'idempotencyKey', 'reason'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    if (
      bodyResult.value.mode !== undefined &&
      typeof bodyResult.value.mode !== 'string'
    ) {
      return NextResponse.json(
        { error: 'Reversal mode must be a string' },
        { status: 400 },
      );
    }
    const mode =
      typeof bodyResult.value.mode === 'string'
        ? bodyResult.value.mode
        : 'refund';
    const cashSessionId =
      typeof bodyResult.value.cashSessionId === 'string' &&
      UUID_PATTERN.test(bodyResult.value.cashSessionId)
        ? bodyResult.value.cashSessionId
        : null;
    const idempotencyKey =
      typeof bodyResult.value.idempotencyKey === 'string' &&
      UUID_PATTERN.test(bodyResult.value.idempotencyKey)
        ? bodyResult.value.idempotencyKey
        : null;
    const reason =
      typeof bodyResult.value.reason === 'string'
        ? bodyResult.value.reason.trim()
        : '';
    if (
      !cashSessionId ||
      !idempotencyKey ||
      reason.length < 3 ||
      reason.length > 300
    ) {
      return NextResponse.json(
        {
          error:
            'An open cash session, idempotency key and reason are required',
        },
        { status: 400 },
      );
    }

    if (!MODES.includes(mode as Mode)) {
      return NextResponse.json(
        { error: 'Invalid reversal mode' },
        { status: 400 },
      );
    }

    const { data: transaction, error: transactionError } = await admin
      .from('pos_transactions')
      .select('location_id')
      .eq('id', transactionId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (transactionError) throw transactionError;
    if (
      !transaction ||
      !canAccessHistoricalLocation(scope, transaction.location_id)
    ) {
      return NextResponse.json(
        { error: 'You do not have access to this transaction' },
        { status: 403 },
      );
    }

    const { data, error } = await admin.rpc(
      'reverse_pos_transaction_with_cash_session_atomic',
      {
        p_transaction_id: transactionId,
        p_barbershop_id: barbershopId,
        p_user_id: userId,
        p_mode: mode,
        p_cash_session_id: cashSessionId,
        p_idempotency_key: idempotencyKey,
        p_reason: reason,
      },
    );

    if (error || !data) {
      const message = error?.message ?? 'Unable to reverse POS transaction';

      if (/does not belong/i.test(message)) {
        return NextResponse.json({ error: message }, { status: 403 });
      }

      if (/cash refund exceeds/i.test(message)) {
        return NextResponse.json(
          { error: message, code: 'CASH_BALANCE_INSUFFICIENT' },
          { status: 409 },
        );
      }

      if (/cash session is already closed/i.test(message)) {
        return NextResponse.json(
          { error: message, code: 'CASH_SESSION_CLOSED' },
          { status: 409 },
        );
      }

      if (/only completed transactions|item-level refunds/i.test(message)) {
        return NextResponse.json(
          { error: message, code: 'TRANSACTION_NOT_REVERSIBLE' },
          { status: 409 },
        );
      }

      throw error ?? new Error(message);
    }

    return NextResponse.json(
      { transaction: data },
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
      { error: 'Unable to reverse POS transaction' },
      { status: 500 },
    );
  }
}

export const POST = withApiObservability(
  '/api/enterprise/pos/[transactionId]/reversal',
  POST__unobserved,
);
