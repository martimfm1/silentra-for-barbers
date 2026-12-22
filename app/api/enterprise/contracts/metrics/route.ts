import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';

export const runtime = 'nodejs';

async function GET__unobserved(request: Request) {
  try {
    const { admin } = await requirePlatformAdmin();
    const [contractsResult, invoicesResult, adjustmentsResult, paymentsResult] =
      await Promise.all([
        admin
          .from('enterprise_contracts')
          .select(
            'status,payment_method,monthly_equivalent_cents,recurring_amount_cents,billing_interval,currency',
          ),
        admin
          .from('enterprise_contract_invoices')
          .select(
            'status,currency,source,total_cents,amount_due_cents,amount_paid_cents,amount_remaining_cents,discount_cents,tax_cents',
          ),
        admin
          .from('enterprise_contract_adjustments')
          .select('adjustment_type,currency,amount_cents'),
        admin
          .from('enterprise_contract_payments')
          .select(
            'payment_method,status,currency,amount_cents,amount_refunded_cents',
          ),
      ]);
    if (
      contractsResult.error ||
      invoicesResult.error ||
      adjustmentsResult.error ||
      paymentsResult.error
    ) {
      throw (
        contractsResult.error ??
        invoicesResult.error ??
        adjustmentsResult.error ??
        paymentsResult.error
      );
    }
    const contracts = contractsResult.data ?? [];
    const invoices = invoicesResult.data ?? [];
    const adjustments = adjustmentsResult.data ?? [];
    const payments = paymentsResult.data ?? [];
    const active = contracts.filter(
      (item) => item.status === 'active' || item.status === 'past_due',
    );
    const eurInvoices = invoices.filter(
      (item) => item.currency.toUpperCase() === 'EUR' && item.status !== 'void',
    );
    const eurAdjustments = adjustments.filter(
      (item) => item.currency.toUpperCase() === 'EUR',
    );
    const sum = (items: Array<Record<string, unknown>>, key: string) =>
      items.reduce((total, item) => total + Number(item[key] ?? 0), 0);
    const mrr = active.reduce(
      (total, item) => total + Number(item.monthly_equivalent_cents ?? 0),
      0,
    );
    const invoicedCents = sum(eurInvoices, 'total_cents');
    const creditsCents = sum(
      eurAdjustments.filter((item) =>
        ['credit', 'discount'].includes(item.adjustment_type),
      ),
      'amount_cents',
    );
    const adjustmentsCents = sum(
      eurAdjustments.filter((item) =>
        ['debit', 'tax_correction'].includes(item.adjustment_type),
      ),
      'amount_cents',
    );
    const refundsCents = sum(
      eurAdjustments.filter((item) => item.adjustment_type === 'refund'),
      'amount_cents',
    );
    const grossReceivedCents = payments
      .filter(
        (item) =>
          item.currency.toUpperCase() === 'EUR' &&
          ['succeeded', 'partially_refunded', 'refunded'].includes(item.status),
      )
      .reduce(
        (total, item) =>
          total +
          Math.max(
            0,
            Number(item.amount_cents ?? 0) -
              Number(item.amount_refunded_cents ?? 0),
          ),
        0,
      );
    const receivedCents = Math.max(0, grossReceivedCents - refundsCents);
    return NextResponse.json(
      {
        currency: 'EUR',
        contracts: {
          total: contracts.length,
          active: active.length,
          pendingPayment: contracts.filter(
            (item) => item.status === 'pending_payment',
          ).length,
          pastDue: contracts.filter((item) => item.status === 'past_due')
            .length,
          suspended: contracts.filter((item) => item.status === 'suspended')
            .length,
          cancelled: contracts.filter((item) => item.status === 'cancelled')
            .length,
        },
        mrrCents: mrr,
        arrCents: mrr * 12,
        invoicedCents,
        amountDueCents: sum(eurInvoices, 'amount_remaining_cents'),
        receivedCents,
        debtCents: Math.max(
          0,
          sum(eurInvoices, 'amount_remaining_cents') +
            adjustmentsCents -
            creditsCents,
        ),
        discountsCents:
          sum(eurInvoices, 'discount_cents') +
          sum(
            eurAdjustments.filter(
              (item) => item.adjustment_type === 'discount',
            ),
            'amount_cents',
          ),
        vatCents: sum(eurInvoices, 'tax_cents'),
        creditsCents,
        adjustmentsCents,
        refundsCents,
        manualContracts: contracts.length,
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(
      { error: 'Unable to load Enterprise billing metrics' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/enterprise/contracts/metrics',
  GET__unobserved,
);
