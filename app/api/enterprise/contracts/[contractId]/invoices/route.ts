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
        'reference',
        'subtotalCents',
        'discountCents',
        'taxCents',
        'totalCents',
        'amountPaidCents',
        'status',
        'dueAt',
        'periodStart',
        'periodEnd',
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
    const reference =
      typeof body.reference === 'string'
        ? body.reference.trim().slice(0, 160)
        : '';
    const subtotal = body.subtotalCents;
    const discount = body.discountCents ?? 0;
    const tax = body.taxCents ?? 0;
    const total = body.totalCents;
    const amountPaid = body.amountPaidCents ?? 0;
    const status = body.status ?? 'open';
    const requestKey = request.headers.get('idempotency-key')?.trim() || '';
    const validMoney = (value: unknown) =>
      typeof value === 'number' &&
      Number.isSafeInteger(value) &&
      value >= 0 &&
      value <= 100_000_000;
    const dueAt = typeof body.dueAt === 'string' ? new Date(body.dueAt) : null;
    const periodStart =
      typeof body.periodStart === 'string' ? new Date(body.periodStart) : null;
    const periodEnd =
      typeof body.periodEnd === 'string' ? new Date(body.periodEnd) : null;
    if (
      reference.length < 2 ||
      !validMoney(subtotal) ||
      !validMoney(discount) ||
      !validMoney(tax) ||
      !validMoney(total) ||
      !validMoney(amountPaid) ||
      Number(discount) > Number(subtotal) ||
      Number(amountPaid) > Number(total) ||
      Number(total) !== Number(subtotal) - Number(discount) + Number(tax) ||
      !['open', 'paid', 'void'].includes(String(status)) ||
      (status === 'paid' && Number(amountPaid) !== Number(total)) ||
      (status === 'void' && Number(amountPaid) !== 0) ||
      (status === 'open' && Number(amountPaid) === Number(total)) ||
      (dueAt && Number.isNaN(dueAt.getTime())) ||
      (periodStart && Number.isNaN(periodStart.getTime())) ||
      (periodEnd && Number.isNaN(periodEnd.getTime())) ||
      (periodStart && periodEnd && periodEnd <= periodStart) ||
      requestKey.length < 8 ||
      requestKey.length > 120
    ) {
      return NextResponse.json(
        {
          error: 'Invalid external invoice details or missing Idempotency-Key',
        },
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

    const invoicePayload = {
      contract_id: contractId,
      barbershop_id: barbershopId,
      external_reference: reference,
      source: 'manual',
      invoice_number: reference,
      status,
      currency: 'EUR',
      amount_due_cents: Number(total),
      amount_paid_cents: Number(amountPaid),
      amount_remaining_cents:
        status === 'void' ? 0 : Number(total) - Number(amountPaid),
      subtotal_cents: Number(subtotal),
      discount_cents: Number(discount),
      tax_cents: Number(tax),
      total_cents: Number(total),
      due_at: dueAt?.toISOString() ?? null,
      period_start: periodStart?.toISOString() ?? null,
      period_end: periodEnd?.toISOString() ?? null,
      paid_at: status === 'paid' ? new Date().toISOString() : null,
      idempotency_key: `manual-invoice:${contractId}:${requestKey}`,
    };
    const { data: invoice, error } = await admin
      .from('enterprise_contract_invoices')
      .upsert(invoicePayload, {
        onConflict: 'idempotency_key',
        ignoreDuplicates: true,
      })
      .select('*')
      .maybeSingle();
    if (error) throw error;
    let result = invoice;
    if (!result) {
      const existing = await admin
        .from('enterprise_contract_invoices')
        .select('*')
        .eq('idempotency_key', invoicePayload.idempotency_key)
        .eq('barbershop_id', barbershopId)
        .maybeSingle();
      if (existing.error) throw existing.error;
      result = existing.data;
    }
    if (!result) throw new Error('MANUAL_INVOICE_PERSISTENCE_FAILED');
    if (
      result.source !== 'manual' ||
      result.external_reference !== reference ||
      result.status !== status ||
      Number(result.subtotal_cents) !== Number(subtotal) ||
      Number(result.discount_cents) !== Number(discount) ||
      Number(result.tax_cents) !== Number(tax) ||
      Number(result.total_cents) !== Number(total) ||
      Number(result.amount_paid_cents) !== Number(amountPaid)
    ) {
      return NextResponse.json(
        {
          error:
            'Idempotency key was already used with different invoice details',
        },
        { status: 409 },
      );
    }
    if (Number(amountPaid) > 0) {
      const paymentKey = `manual-invoice-payment:${contractId}:${requestKey}`;
      const { data: payment, error: paymentError } = await admin
        .from('enterprise_contract_payments')
        .upsert(
          {
            contract_id: contractId,
            barbershop_id: barbershopId,
            status: 'succeeded',
            payment_method: 'manual',
            currency: 'EUR',
            amount_cents: Number(amountPaid),
            amount_refunded_cents: 0,
            reference,
            paid_at: new Date().toISOString(),
            idempotency_key: paymentKey,
          },
          { onConflict: 'idempotency_key', ignoreDuplicates: true },
        )
        .select('*')
        .maybeSingle();
      if (paymentError) throw paymentError;
      if (!payment) {
        const existingPayment = await admin
          .from('enterprise_contract_payments')
          .select('amount_cents,reference,payment_method')
          .eq('idempotency_key', paymentKey)
          .eq('barbershop_id', barbershopId)
          .maybeSingle();
        if (existingPayment.error) throw existingPayment.error;
        if (
          !existingPayment.data ||
          existingPayment.data.payment_method !== 'manual' ||
          Number(existingPayment.data.amount_cents) !== Number(amountPaid) ||
          existingPayment.data.reference !== reference
        ) {
          return NextResponse.json(
            {
              error:
                'Idempotency key was already used with different payment details',
            },
            { status: 409 },
          );
        }
      }
    }
    const { error: contractUpdateError } = await admin
      .from('enterprise_contracts')
      .update({
        last_invoice_id: reference,
        ...(Number(amountPaid) > 0 ? { last_payment_status: 'paid' } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', contractId)
      .eq('barbershop_id', barbershopId);
    if (contractUpdateError) throw contractUpdateError;
    if (invoice) {
      const { error: eventError } = await admin
        .from('enterprise_contract_events')
        .insert({
          contract_id: contractId,
          barbershop_id: barbershopId,
          actor_id: user.id,
          event_type: 'contract.manual_invoice.recorded',
          metadata: {
            invoice_id: result.id,
            reference,
            total_cents: total,
            status,
          },
        });
      if (eventError) throw eventError;
    }
    return NextResponse.json(
      { invoice: result, reused: !invoice },
      {
        status: invoice ? 201 : 200,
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
      { error: 'Unable to record external invoice' },
      { status: 500 },
    );
  }
}

export const POST = withApiObservability(
  '/api/enterprise/contracts/[contractId]/invoices',
  POST__unobserved,
);
