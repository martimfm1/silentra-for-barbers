import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function GET__unobserved(request: Request) {
  try {
    const { admin } = await requirePlatformAdmin();
    const url = new URL(request.url);
    const organizationId = url.searchParams.get('organizationId')?.trim() ?? '';
    const from = url.searchParams.get('from')?.trim() ?? '';
    const to = url.searchParams.get('to')?.trim() ?? '';
    if (organizationId && !UUID.test(organizationId))
      return NextResponse.json(
        { error: 'Invalid organization filter' },
        { status: 400 },
      );
    const dateFrom =
      from && !Number.isNaN(Date.parse(from))
        ? new Date(from).toISOString()
        : null;
    const dateTo =
      to && !Number.isNaN(Date.parse(to)) ? new Date(to).toISOString() : null;
    if ((from && !dateFrom) || (to && !dateTo))
      return NextResponse.json(
        { error: 'Invalid date filter' },
        { status: 400 },
      );

    const scoped = <T extends { eq: (column: string, value: string) => T }>(
      query: T,
    ) => (organizationId ? query.eq('barbershop_id', organizationId) : query);
    const [
      shopsResult,
      catalogsResult,
      versionsResult,
      componentsResult,
      discountsResult,
      quotesResult,
      contractsResult,
      invoicesResult,
      paymentsResult,
      contractEventsResult,
      quoteEventsResult,
      amendmentsResult,
      adjustmentsResult,
      pricingAuditResult,
    ] = await Promise.all([
      admin
        .from('barbershops')
        .select('id,name,slug')
        .order('name')
        .limit(1000),
      scoped(
        admin
          .from('enterprise_pricing_catalogs')
          .select('id,barbershop_id,name,status,created_at,updated_at')
          .order('updated_at', { ascending: false })
          .limit(500),
      ),
      scoped(
        admin
          .from('enterprise_pricing_catalog_versions')
          .select(
            'id,barbershop_id,catalog_id,version_number,status,valid_from,valid_until,published_at,created_at',
          )
          .order('version_number', { ascending: false })
          .limit(1000),
      ),
      scoped(
        admin
          .from('enterprise_pricing_components')
          .select(
            'id,barbershop_id,catalog_version_id,component_key,name,category,interval,unit_amount_cents,included_quantity,min_quantity,max_quantity,tax_rate_bps,active',
          )
          .order('name')
          .limit(2000),
      ),
      scoped(
        admin
          .from('enterprise_pricing_discounts')
          .select(
            'id,barbershop_id,catalog_version_id,code,name,discount_type,value,scope,priority,active,valid_from,valid_until',
          )
          .order('priority')
          .limit(1000),
      ),
      scoped(
        admin
          .from('enterprise_quotes')
          .select(
            'id,barbershop_id,quote_number,status,recipient_name,recipient_email,valid_until,created_at,updated_at,current_version_id,accepted_version_id',
          )
          .order('created_at', { ascending: false })
          .limit(500),
      ),
      scoped(
        admin
          .from('enterprise_contracts')
          .select(
            'id,barbershop_id,contract_number,quote_id,status,billing_interval,recurring_amount_cents,monthly_equivalent_cents,total_amount_cents,discount_amount_cents,locations_contracted,professionals_contracted,starts_at,renews_at,ends_at,last_payment_status,created_at,updated_at',
          )
          .order('created_at', { ascending: false })
          .limit(500),
      ),
      scoped(
        admin
          .from('enterprise_contract_invoices')
          .select(
            'id,barbershop_id,contract_id,external_reference,invoice_number,status,amount_due_cents,amount_paid_cents,amount_remaining_cents,total_cents,created_at,due_at,paid_at',
          )
          .order('created_at', { ascending: false })
          .limit(1000),
      ),
      scoped(
        admin
          .from('enterprise_contract_payments')
          .select(
            'id,barbershop_id,contract_id,status,amount_cents,amount_refunded_cents,reference,paid_at,created_at',
          )
          .order('created_at', { ascending: false })
          .limit(1000),
      ),
      scoped(
        admin
          .from('enterprise_contract_events')
          .select(
            'id,barbershop_id,contract_id,event_type,actor_id,metadata,created_at',
          )
          .order('created_at', { ascending: false })
          .limit(500),
      ),
      scoped(
        admin
          .from('enterprise_quote_events')
          .select(
            'id,barbershop_id,quote_id,event_type,actor_type,actor_id,message,metadata,created_at',
          )
          .order('created_at', { ascending: false })
          .limit(500),
      ),
      scoped(
        admin
          .from('enterprise_contract_amendments')
          .select(
            'id,barbershop_id,contract_id,amendment_type,status,financial_impact_cents,reason,effective_at,created_at',
          )
          .order('created_at', { ascending: false })
          .limit(500),
      ),
      scoped(
        admin
          .from('enterprise_contract_adjustments')
          .select(
            'id,barbershop_id,contract_id,adjustment_type,amount_cents,reason,reference,effective_at,created_at',
          )
          .order('created_at', { ascending: false })
          .limit(500),
      ),
      scoped(
        admin
          .from('enterprise_pricing_audit_logs')
          .select(
            'id,barbershop_id,catalog_id,catalog_version_id,actor_id,action,details,created_at',
          )
          .order('created_at', { ascending: false })
          .limit(500),
      ),
    ]);
    const results = [
      shopsResult,
      catalogsResult,
      versionsResult,
      componentsResult,
      discountsResult,
      quotesResult,
      contractsResult,
      invoicesResult,
      paymentsResult,
      contractEventsResult,
      quoteEventsResult,
      amendmentsResult,
      adjustmentsResult,
      pricingAuditResult,
    ];
    const failed = results.find((result) => result.error);
    if (failed?.error) throw failed.error;
    const shops = shopsResult.data ?? [];
    const shopMap = new Map(shops.map((shop) => [shop.id, shop]));
    const inPeriod = <T extends { created_at?: string | null }>(rows: T[]) =>
      rows.filter((row) => {
        const time = row.created_at ? new Date(row.created_at).getTime() : 0;
        return (
          (!dateFrom || time >= new Date(dateFrom).getTime()) &&
          (!dateTo || time <= new Date(dateTo).getTime())
        );
      });
    const contracts = (contractsResult.data ?? []).map((row) => ({
      ...row,
      organization: shopMap.get(row.barbershop_id) ?? null,
    }));
    const quotes = (quotesResult.data ?? []).map((row) => ({
      ...row,
      organization: shopMap.get(row.barbershop_id) ?? null,
    }));
    const catalogs = (catalogsResult.data ?? []).map((row) => ({
      ...row,
      organization: shopMap.get(row.barbershop_id) ?? null,
    }));
    const invoices = inPeriod(invoicesResult.data ?? []).map((row) => ({
      ...row,
      organization: shopMap.get(row.barbershop_id) ?? null,
    }));
    const adjustments = inPeriod(adjustmentsResult.data ?? []).map((row) => ({
      ...row,
      organization: shopMap.get(row.barbershop_id) ?? null,
    }));
    const paymentRows = (paymentsResult.data ?? []).filter((row) => {
      const timestamp = row.paid_at ?? row.created_at;
      const time = timestamp ? new Date(timestamp).getTime() : 0;
      return (
        (!dateFrom || time >= new Date(dateFrom).getTime()) &&
        (!dateTo || time <= new Date(dateTo).getTime())
      );
    });
    const payments = paymentRows.map((row) => ({
      ...row,
      organization: shopMap.get(row.barbershop_id) ?? null,
    }));
    const active = contracts.filter((row) => row.status === 'active');
    const periodQuotes = inPeriod(quotesResult.data ?? []);
    const pendingQuotes = periodQuotes.filter((row) =>
      ['draft', 'pending_approval', 'sent', 'viewed', 'negotiating'].includes(
        row.status,
      ),
    );
    const receivedCents = payments
      .filter((row) => ['succeeded', 'partially_refunded'].includes(row.status))
      .reduce(
        (sum, row) =>
          sum +
          Math.max(
            0,
            Number(row.amount_cents) - Number(row.amount_refunded_cents),
          ),
        0,
      );
    const invoicedCents = invoices
      .filter((row) => row.status !== 'void')
      .reduce((sum, row) => sum + Number(row.total_cents), 0);
    const recurringMonthlyCents = active.reduce(
      (sum, row) => sum + Number(row.monthly_equivalent_cents),
      0,
    );
    const contractedRecurringCents = active.reduce(
      (sum, row) => sum + Number(row.recurring_amount_cents),
      0,
    );
    const discountCents = active.reduce(
      (sum, row) => sum + Number(row.discount_amount_cents),
      0,
    );
    const failedPayments = paymentRows.filter(
      (row) => row.status === 'failed',
    ).length;
    const now = Date.now();
    const upcomingRenewals = active.filter(
      (row) =>
        row.renews_at &&
        new Date(row.renews_at).getTime() >= now &&
        new Date(row.renews_at).getTime() <= now + 30 * 86400000,
    );
    const recentAudit = [
      ...(contractEventsResult.data ?? []).map((row) => ({
        ...row,
        entity: 'contract' as const,
        label: row.event_type,
      })),
      ...(quoteEventsResult.data ?? []).map((row) => ({
        ...row,
        entity: 'quote' as const,
        label: row.event_type,
      })),
      ...(amendmentsResult.data ?? []).map((row) => ({
        ...row,
        entity: 'amendment' as const,
        label: row.amendment_type,
      })),
      ...(adjustmentsResult.data ?? []).map((row) => ({
        ...row,
        entity: 'adjustment' as const,
        label: row.adjustment_type,
      })),
      ...(pricingAuditResult.data ?? []).map((row) => ({
        ...row,
        entity: 'catalog' as const,
        label: row.action,
        reason: JSON.stringify(row.details ?? {}),
      })),
    ]
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      )
      .slice(0, 250)
      .map((row) => ({
        ...row,
        organization: shopMap.get(row.barbershop_id) ?? null,
      }));
    return NextResponse.json(
      {
        generatedAt: new Date().toISOString(),
        filters: {
          organizationId: organizationId || null,
          from: dateFrom,
          to: dateTo,
        },
        organizations: shops,
        catalogs,
        versions: versionsResult.data ?? [],
        components: componentsResult.data ?? [],
        discounts: discountsResult.data ?? [],
        quotes,
        contracts,
        invoices,
        payments,
        adjustments,
        audit: recentAudit,
        metrics: {
          mrrCents: recurringMonthlyCents,
          arrCents: recurringMonthlyCents * 12,
          contractedRecurringCents,
          invoicedCents,
          receivedCents,
          averageTicketCents: active.length
            ? Math.round(
                active.reduce(
                  (sum, row) => sum + Number(row.monthly_equivalent_cents),
                  0,
                ) / active.length,
              )
            : 0,
          averageDiscountCents: active.length
            ? Math.round(discountCents / active.length)
            : 0,
          pendingQuotes: pendingQuotes.length,
          conversionRateBps: periodQuotes.length
            ? Math.round(
                (periodQuotes.filter((row) =>
                  ['accepted', 'converted'].includes(row.status),
                ).length *
                  10000) /
                  periodQuotes.length,
              )
            : 0,
          activeContracts: active.length,
          upcomingRenewals: upcomingRenewals.length,
          failedPayments,
          overdueInvoices: invoices.filter(
            (row) =>
              row.status === 'open' &&
              row.due_at &&
              new Date(row.due_at).getTime() < Date.now(),
          ).length,
        },
        limits: {
          organizations: shops.length,
          contracts: contracts.length,
          quotes: quotes.length,
          ledgerRows: invoices.length + payments.length,
        },
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(
      { error: 'Unable to load Enterprise commercial centre' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/enterprise-pricing/overview',
  GET__unobserved,
);
