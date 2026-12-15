import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { moduleErrorResponse, requireModuleContext } from '@/services/modules/authorization';

export const runtime = 'nodejs';

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, role } = await requireModuleContext('multi_location', 'team', request);
    if (role !== 'owner') return NextResponse.json({ error: 'Owner access required' }, { status: 403 });
    const [contractsResult, invoicesResult, adjustmentsResult, paymentsResult] = await Promise.all([
      admin.from('enterprise_contracts')
        .select('status,payment_method,monthly_equivalent_cents,recurring_amount_cents,billing_interval,currency')
        .eq('barbershop_id', barbershopId),
      admin.from('enterprise_contract_invoices')
        .select('status,currency,source,stripe_payment_intent_id,total_cents,amount_due_cents,amount_paid_cents,amount_remaining_cents,discount_cents,tax_cents')
        .eq('barbershop_id', barbershopId),
      admin.from('enterprise_contract_adjustments')
        .select('adjustment_type,currency,amount_cents')
        .eq('barbershop_id', barbershopId),
      admin.from('enterprise_contract_payments')
        .select('payment_method,status,currency,amount_cents,amount_refunded_cents')
        .eq('barbershop_id', barbershopId),
    ]);
    if (contractsResult.error || invoicesResult.error || adjustmentsResult.error || paymentsResult.error) {
      throw contractsResult.error ?? invoicesResult.error ?? adjustmentsResult.error ?? paymentsResult.error;
    }
    const contracts = contractsResult.data ?? [];
    const invoices = invoicesResult.data ?? [];
    const adjustments = adjustmentsResult.data ?? [];
    const payments = paymentsResult.data ?? [];
    const eurPayments = payments.filter((item) => item.currency.toUpperCase() === 'EUR');
    const active = contracts.filter((item) => item.status === 'active' || item.status === 'past_due');
    const eurInvoices = invoices.filter((item) => item.currency.toUpperCase() === 'EUR' && item.status !== 'void');
    const eurAdjustments = adjustments.filter((item) => item.currency.toUpperCase() === 'EUR');
    const sum = (items: Array<Record<string, unknown>>, key: string) =>
      items.reduce((total, item) => total + Number(item[key] ?? 0), 0);
    const mrr = active.reduce((total, item) => total + Number(item.monthly_equivalent_cents ?? 0), 0);
    const invoicedCents = sum(eurInvoices, 'total_cents');
    const receivedCents = eurPayments.filter((item) => ['succeeded','partially_refunded','refunded'].includes(item.status))
      .reduce((total, item) => total + Math.max(0, Number(item.amount_cents ?? 0) - Number(item.amount_refunded_cents ?? 0)), 0)
      + sum(eurInvoices.filter((item) => item.source === 'stripe' && !item.stripe_payment_intent_id), 'amount_paid_cents');
    const creditsCents = sum(eurAdjustments.filter((item) => ['credit','discount'].includes(item.adjustment_type)), 'amount_cents');
    const adjustmentsCents = sum(eurAdjustments.filter((item) => ['debit','tax_correction'].includes(item.adjustment_type)), 'amount_cents');
    const refundsCents = sum(eurAdjustments.filter((item) => item.adjustment_type === 'refund'), 'amount_cents');
    return NextResponse.json({
      currency: 'EUR',
      contracts: {
        total: contracts.length,
        active: active.length,
        pendingPayment: contracts.filter((item) => item.status === 'pending_payment').length,
        pastDue: contracts.filter((item) => item.status === 'past_due').length,
        suspended: contracts.filter((item) => item.status === 'suspended').length,
        cancelled: contracts.filter((item) => item.status === 'cancelled').length,
      },
      mrrCents: mrr,
      arrCents: mrr * 12,
      invoicedCents,
      amountDueCents: sum(eurInvoices, 'amount_remaining_cents'),
      receivedCents,
      debtCents: Math.max(0, invoicedCents - receivedCents - creditsCents + adjustmentsCents),
      discountsCents: sum(eurInvoices, 'discount_cents') + sum(eurAdjustments.filter((item) => item.adjustment_type === 'discount'), 'amount_cents'),
      vatCents: sum(eurInvoices, 'tax_cents'),
      creditsCents,
      adjustmentsCents,
      refundsCents,
      manualContracts: contracts.filter((item) => item.payment_method === 'manual').length,
      stripeContracts: contracts.filter((item) => item.payment_method === 'stripe').length,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json({ error: 'Unable to load Enterprise billing metrics' }, { status: 500 });
  }
}

export const GET = withApiObservability('/api/enterprise/contracts/metrics', GET__unobserved);
