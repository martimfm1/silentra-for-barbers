import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });

async function GET__unobserved(request: Request) {
  try {
    const tenant = await requireTenantAuthorization(request, [
      'owner',
      'admin',
    ]);
    if (!tenant.ok)
      return json(
        { error: 'Sem permissões para consultar a área comercial.' },
        tenant.status,
      );

    const shopResult = await tenant.admin
      .from('barbershops')
      .select('id,name')
      .eq('id', tenant.barbershopId)
      .maybeSingle();
    if (shopResult.error) throw shopResult.error;
    if (!shopResult.data)
      return json({ error: 'Organização não encontrada.' }, 404);

    const contractSelect =
      'id,contract_number,status,payment_method,billing_interval,base_amount_cents,recurring_amount_cents,monthly_equivalent_cents,one_time_amount_cents,tax_amount_cents,total_amount_cents,locations_contracted,professionals_contracted,starts_at,renews_at,ends_at,last_payment_status,current_version_id,created_at';
    const { data: activeContracts, error: activeContractsError } =
      await tenant.admin
        .from('enterprise_contracts')
        .select(contractSelect)
        .eq('barbershop_id', tenant.barbershopId)
        .in('status', ['active', 'past_due', 'pending_payment', 'suspended'])
        .order('created_at', { ascending: false })
        .limit(1);
    if (activeContractsError) throw activeContractsError;
    let contract = activeContracts?.[0] ?? null;
    if (!contract) {
      const { data: latestContracts, error: latestContractsError } =
        await tenant.admin
          .from('enterprise_contracts')
          .select(contractSelect)
          .eq('barbershop_id', tenant.barbershopId)
          .order('created_at', { ascending: false })
          .limit(1);
      if (latestContractsError) throw latestContractsError;
      contract = latestContracts?.[0] ?? null;
    }
    if (!contract)
      return json({
        organization: { name: shopResult.data.name },
        contract: null,
        history: { invoices: [], payments: [], events: [] },
      });

    const nowIso = new Date().toISOString();
    const [
      versionResult,
      resourcesResult,
      invoicesResult,
      paymentsResult,
      eventsResult,
      amendmentsResult,
    ] = await Promise.all([
      contract.current_version_id
        ? tenant.admin
            .from('enterprise_contract_versions')
            .select(
              'id,version_number,pricing_result,billing_interval,created_at',
            )
            .eq('id', contract.current_version_id)
            .eq('contract_id', contract.id)
            .eq('barbershop_id', tenant.barbershopId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      tenant.admin
        .from('enterprise_contract_resources')
        .select(
          'id,resource_type,professional_id,location_id,status,billable,included_in_minimum,included_in_contract,effective_from,effective_until',
        )
        .eq('contract_id', contract.id)
        .eq('barbershop_id', tenant.barbershopId)
        .lte('effective_from', nowIso)
        .or(`effective_until.is.null,effective_until.gt.${nowIso}`)
        .order('effective_from', { ascending: false })
        .limit(500),
      tenant.admin
        .from('enterprise_contract_invoices')
        .select(
          'id,invoice_number,status,total_cents,amount_paid_cents,amount_remaining_cents,due_at,paid_at,created_at',
        )
        .eq('contract_id', contract.id)
        .eq('barbershop_id', tenant.barbershopId)
        .order('created_at', { ascending: false })
        .limit(24),
      tenant.admin
        .from('enterprise_contract_payments')
        .select(
          'id,status,amount_cents,amount_refunded_cents,paid_at,created_at',
        )
        .eq('contract_id', contract.id)
        .eq('barbershop_id', tenant.barbershopId)
        .order('created_at', { ascending: false })
        .limit(24),
      tenant.admin
        .from('enterprise_contract_events')
        .select('id,event_type,created_at')
        .eq('contract_id', contract.id)
        .eq('barbershop_id', tenant.barbershopId)
        .order('created_at', { ascending: false })
        .limit(30),
      tenant.admin
        .from('enterprise_contract_amendments')
        .select(
          'id,amendment_type,status,effective_at,financial_impact_cents,created_at',
        )
        .eq('contract_id', contract.id)
        .eq('barbershop_id', tenant.barbershopId)
        .order('created_at', { ascending: false })
        .limit(30),
    ]);
    const failed = [
      versionResult,
      resourcesResult,
      invoicesResult,
      paymentsResult,
      eventsResult,
      amendmentsResult,
    ].find((item) => item.error);
    if (failed?.error) throw failed.error;

    const resources = resourcesResult.data ?? [];
    const professionalIds = [
      ...new Set(
        resources
          .filter(
            (row) =>
              row.resource_type === 'professional' && row.professional_id,
          )
          .map((row) => row.professional_id as string),
      ),
    ];
    const locationIds = [
      ...new Set(
        resources
          .filter((row) => row.resource_type === 'location' && row.location_id)
          .map((row) => row.location_id as string),
      ),
    ];
    const [professionalsResult, locationsResult] = await Promise.all([
      professionalIds.length
        ? tenant.admin
            .from('professionals')
            .select('id,name')
            .eq('barbershop_id', tenant.barbershopId)
            .in('id', professionalIds)
        : Promise.resolve({ data: [], error: null }),
      locationIds.length
        ? tenant.admin
            .from('locations')
            .select('id,name')
            .eq('parent_barbershop_id', tenant.barbershopId)
            .in('id', locationIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (professionalsResult.error || locationsResult.error)
      throw professionalsResult.error ?? locationsResult.error;
    const professionalNames = new Map(
      (professionalsResult.data ?? []).map((row) => [row.id, row.name]),
    );
    const locationNames = new Map(
      (locationsResult.data ?? []).map((row) => [row.id, row.name]),
    );

    const summarizeBillable = (
      type: 'professional' | 'location',
      minimum: number,
    ) => {
      const rows = resources.filter((row) => row.resource_type === type);
      const included =
        type === 'professional'
          ? rows.filter((row) => row.included_in_minimum).length
          : rows.filter((row) => row.included_in_contract).length;
      const billableRows = rows.filter(
        (row) => row.billable && row.status !== 'inactive',
      );
      const additional = billableRows.filter((row) =>
        type === 'professional'
          ? !row.included_in_minimum
          : !row.included_in_contract,
      ).length;
      return Math.max(minimum, included) + additional;
    };
    const billableProfessionals = summarizeBillable(
      'professional',
      Number(contract.professionals_contracted),
    );
    const billableLocations = summarizeBillable(
      'location',
      Number(contract.locations_contracted),
    );

    const pricing = (versionResult.data?.pricing_result ?? {}) as {
      lines?: Array<{
        name?: string;
        category?: string;
        quantity?: number;
        interval?: string;
        totalCents?: number;
      }>;
    };
    const extras = (pricing.lines ?? [])
      .filter(
        (line) =>
          !['base', 'locations', 'professionals'].includes(
            String(line.category),
          ),
      )
      .map((line) => ({
        name: String(line.name ?? 'Extra'),
        quantity: Number(line.quantity ?? 0),
        interval: String(line.interval ?? contract.billing_interval),
        totalCents: Number(line.totalCents ?? 0),
      }));

    return json({
      organization: { name: shopResult.data.name },
      contract: {
        id: contract.id,
        contractNumber: contract.contract_number,
        status: contract.status,
        paymentMethod: contract.payment_method,
        billingInterval: contract.billing_interval,
        baseAmountCents: Number(contract.base_amount_cents),
        recurringAmountCents: Number(contract.recurring_amount_cents),
        monthlyEquivalentCents: Number(contract.monthly_equivalent_cents),
        oneTimeAmountCents: Number(contract.one_time_amount_cents),
        taxAmountCents: Number(contract.tax_amount_cents),
        totalAmountCents: Number(contract.total_amount_cents),
        locationsContracted: contract.locations_contracted,
        professionalsContracted: contract.professionals_contracted,
        billableLocations,
        billableProfessionals,
        startsAt: contract.starts_at,
        renewsAt: contract.renews_at,
        endsAt: contract.ends_at,
        lastPaymentStatus: contract.last_payment_status,
        versionNumber: versionResult.data?.version_number ?? null,
        extras,
        resources: resources.map((row) => ({
          type: row.resource_type,
          name:
            row.resource_type === 'professional'
              ? (professionalNames.get(row.professional_id ?? '') ??
                'Profissional')
              : (locationNames.get(row.location_id ?? '') ?? 'Localização'),
          status: row.status,
          billable: row.billable,
          included:
            row.resource_type === 'professional'
              ? row.included_in_minimum
              : row.included_in_contract,
        })),
      },
      history: {
        invoices: (invoicesResult.data ?? []).map((row) => ({
          id: row.id,
          number: row.invoice_number,
          status: row.status,
          totalCents: Number(row.total_cents),
          paidCents: Number(row.amount_paid_cents),
          remainingCents: Number(row.amount_remaining_cents),
          dueAt: row.due_at,
          paidAt: row.paid_at,
          createdAt: row.created_at,
        })),
        payments: (paymentsResult.data ?? []).map((row) => ({
          id: row.id,
          status: row.status,
          amountCents: Number(row.amount_cents),
          refundedCents: Number(row.amount_refunded_cents),
          paidAt: row.paid_at,
          createdAt: row.created_at,
        })),
        events: [
          ...(eventsResult.data ?? []).map((row) => ({
            id: String(row.id),
            type: row.event_type,
            date: row.created_at,
          })),
          ...(amendmentsResult.data ?? []).map((row) => ({
            id: row.id,
            type: row.amendment_type,
            status: row.status,
            date: row.effective_at ?? row.created_at,
            financialImpactCents: Number(row.financial_impact_cents ?? 0),
          })),
        ]
          .sort(
            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
          )
          .slice(0, 40),
      },
    });
  } catch {
    return json({ error: 'Não foi possível carregar a área comercial.' }, 500);
  }
}

export const GET = withApiObservability(
  '/api/enterprise/commercial-portal',
  GET__unobserved,
);
