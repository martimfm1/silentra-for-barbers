import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';

async function POST__unobserved(
  request: Request,
  { params }: { params: Promise<{ contractId: string }> },
) {
  try {
    assertSameOrigin(request);
    const { contractId } = await params;
    const { admin, user } = await requirePlatformAdmin();
    const parsed = await readJsonObject(request, {
      maxBytes: 4096,
      allowedKeys: [
        'barbershopId',
        'type',
        'amountCents',
        'reason',
        'reference',
        'effectiveAt',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    const barbershopId =
      typeof body.barbershopId === 'string' ? body.barbershopId : '';
    if (!/^[0-9a-f-]{36}$/i.test(barbershopId))
      return NextResponse.json(
        { error: 'Valid barbershopId required' },
        { status: 400 },
      );
    const type = body.type;
    const amount = body.amountCents;
    const reason =
      typeof body.reason === 'string' ? body.reason.trim().slice(0, 2000) : '';
    const reference =
      typeof body.reference === 'string'
        ? body.reference.trim().slice(0, 160)
        : null;
    const effectiveAt =
      typeof body.effectiveAt === 'string'
        ? new Date(body.effectiveAt)
        : new Date();
    const idempotencyKey = request.headers.get('idempotency-key')?.trim() || '';
    if (
      !['credit', 'debit', 'discount', 'tax_correction', 'refund'].includes(
        String(type),
      ) ||
      typeof amount !== 'number' ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      amount > 100_000_000 ||
      reason.length < 3 ||
      Number.isNaN(effectiveAt.getTime()) ||
      idempotencyKey.length < 8 ||
      idempotencyKey.length > 120
    ) {
      return NextResponse.json(
        { error: 'Invalid adjustment details or missing Idempotency-Key' },
        { status: 400 },
      );
    }
    const { data: contract, error: contractError } = await admin
      .from('enterprise_contracts')
      .select('id,status')
      .eq('id', contractId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (contractError) throw contractError;
    if (!contract)
      return NextResponse.json(
        { error: 'Contract not found' },
        { status: 404 },
      );
    if (['cancelled', 'expired'].includes(contract.status))
      return NextResponse.json(
        { error: 'Contract is closed' },
        { status: 409 },
      );

    const { data: adjustment, error } = await admin
      .from('enterprise_contract_adjustments')
      .upsert(
        {
          contract_id: contractId,
          barbershop_id: barbershopId,
          adjustment_type: type,
          amount_cents: amount,
          currency: 'EUR',
          reason,
          reference,
          effective_at: effectiveAt.toISOString(),
          created_by: user.id,
          idempotency_key: `manual-adjustment:${contractId}:${idempotencyKey}`,
        },
        { onConflict: 'idempotency_key', ignoreDuplicates: true },
      )
      .select('*')
      .maybeSingle();
    if (error) throw error;
    let result = adjustment;
    if (!result) {
      const existing = await admin
        .from('enterprise_contract_adjustments')
        .select('*')
        .eq(
          'idempotency_key',
          `manual-adjustment:${contractId}:${idempotencyKey}`,
        )
        .eq('barbershop_id', barbershopId)
        .maybeSingle();
      if (existing.error) throw existing.error;
      result = existing.data;
    }
    if (!result) throw new Error('ADJUSTMENT_PERSISTENCE_FAILED');
    if (
      result.adjustment_type !== type ||
      Number(result.amount_cents) !== amount ||
      result.reason !== reason ||
      (result.reference ?? null) !== reference
    ) {
      return NextResponse.json(
        {
          error:
            'Idempotency key was already used with different adjustment details',
        },
        { status: 409 },
      );
    }
    if (adjustment) {
      const { error: eventError } = await admin
        .from('enterprise_contract_events')
        .insert({
          contract_id: contractId,
          barbershop_id: barbershopId,
          event_type: 'contract.financial_adjustment',
          actor_id: user.id,
          metadata: {
            adjustment_id: result.id,
            type,
            amount_cents: amount,
            reference,
          },
        });
      if (eventError) throw eventError;
    }
    return NextResponse.json(
      { adjustment: result, reused: !adjustment },
      {
        status: adjustment ? 201 : 200,
        headers: { 'Cache-Control': 'private, no-store' },
      },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (error instanceof Error && error.name === 'BillingError')
      return NextResponse.json(
        { error: 'Invalid request origin' },
        { status: 403 },
      );
    return NextResponse.json(
      { error: 'Unable to record contract adjustment' },
      { status: 500 },
    );
  }
}

export const POST = withApiObservability(
  '/api/enterprise/contracts/[contractId]/adjustments',
  POST__unobserved,
);
