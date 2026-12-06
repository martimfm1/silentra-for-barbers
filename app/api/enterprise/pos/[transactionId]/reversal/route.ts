import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import {
  canAccessLocation,
  resolveLocationAccessScope,
} from '@/services/modules/location-authorization';
import { readJsonObject } from '@/lib/security/request-validation';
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
      allowedKeys: ['mode'],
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
    if (!transaction || !canAccessLocation(scope, transaction.location_id)) {
      return NextResponse.json(
        { error: 'You do not have access to this transaction' },
        { status: 403 },
      );
    }

    const { data, error } = await admin.rpc('refund_pos_transaction_atomic', {
      p_transaction_id: transactionId,
      p_barbershop_id: barbershopId,
      p_user_id: userId,
      p_mode: mode,
    });

    if (error || !data) {
      const message = error?.message ?? 'Unable to reverse POS transaction';

      if (/does not belong/i.test(message)) {
        return NextResponse.json({ error: message }, { status: 403 });
      }

      if (/only completed transactions/i.test(message)) {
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
