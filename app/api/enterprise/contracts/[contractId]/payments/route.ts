import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { moduleErrorResponse, requireModuleContext } from '@/services/modules/authorization';

export const runtime = 'nodejs';

async function POST__unobserved(request: Request, { params }: { params: Promise<{ contractId: string }> }) {
  try {
    const { contractId } = await params;
    const { admin, barbershopId, userId, role } = await requireModuleContext('multi_location', 'team', request);
    if (role !== 'owner') return NextResponse.json({ error: 'Owner access required' }, { status: 403 });
    const parsed = await readJsonObject(request, {
      maxBytes: 4096,
      allowedKeys: ['amountCents', 'status', 'reference', 'paidAt'],
    });
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    const amount = body.amountCents;
    const status = body.status ?? 'succeeded';
    const reference = typeof body.reference === 'string' ? body.reference.trim().slice(0, 160) : '';
    const paidAt = typeof body.paidAt === 'string' ? new Date(body.paidAt) : new Date();
    const requestKey = request.headers.get('idempotency-key')?.trim() || '';
    if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0 || amount > 100_000_000 ||
      !['succeeded', 'pending', 'failed'].includes(String(status)) ||
      reference.length < 2 || Number.isNaN(paidAt.getTime()) ||
      requestKey.length < 8 || requestKey.length > 120) {
      return NextResponse.json({ error: 'Invalid manual payment details or missing Idempotency-Key' }, { status: 400 });
    }
    const { data: contract, error: contractError } = await admin.from('enterprise_contracts')
      .select('id,status').eq('id', contractId).eq('barbershop_id', barbershopId).maybeSingle();
    if (contractError) throw contractError;
    if (!contract) return NextResponse.json({ error: 'Contract not found' }, { status: 404 });
    if (['cancelled', 'expired'].includes(contract.status)) return NextResponse.json({ error: 'Contract is closed' }, { status: 409 });

    const idempotencyKey = `manual-payment:${contractId}:${requestKey}`;
    const { data: payment, error } = await admin.from('enterprise_contract_payments').upsert({
      contract_id: contractId,
      barbershop_id: barbershopId,
      stripe_payment_intent_id: null,
      stripe_invoice_id: null,
      status,
      payment_method: 'manual',
      currency: 'EUR',
      amount_cents: amount,
      amount_refunded_cents: 0,
      reference,
      paid_at: status === 'succeeded' ? paidAt.toISOString() : null,
      idempotency_key: idempotencyKey,
      last_synced_at: new Date().toISOString(),
    }, { onConflict: 'idempotency_key', ignoreDuplicates: true }).select('*').maybeSingle();
    if (error) throw error;
    let result = payment;
    if (!result) {
      const existing = await admin.from('enterprise_contract_payments').select('*')
        .eq('idempotency_key', idempotencyKey).eq('barbershop_id', barbershopId).maybeSingle();
      if (existing.error) throw existing.error;
      result = existing.data;
    }
    if (!result) throw new Error('MANUAL_PAYMENT_PERSISTENCE_FAILED');
    if (result.payment_method !== 'manual' || Number(result.amount_cents) !== amount ||
      result.status !== status || result.reference !== reference) {
      return NextResponse.json({ error: 'Idempotency key was already used with different payment details' }, { status: 409 });
    }
    if (payment) {
      const { error: contractUpdateError } = await admin.from('enterprise_contracts').update({
        last_payment_status: status === 'succeeded' ? 'paid' : status === 'failed' ? 'failed' : 'pending',
        updated_at: new Date().toISOString(),
      }).eq('id', contractId).eq('barbershop_id', barbershopId);
      if (contractUpdateError) throw contractUpdateError;
      const { error: eventError } = await admin.from('enterprise_contract_events').insert({
        contract_id: contractId, barbershop_id: barbershopId, actor_id: userId,
        event_type: 'contract.manual_payment.recorded',
        metadata: { payment_id: result.id, amount_cents: amount, status, reference },
      });
      if (eventError) throw eventError;
    }
    return NextResponse.json({ payment: result, reused: !payment }, {
      status: payment ? 201 : 200, headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json({ error: 'Unable to record manual contract payment' }, { status: 500 });
  }
}

export const POST = withApiObservability('/api/enterprise/contracts/[contractId]/payments', POST__unobserved);
