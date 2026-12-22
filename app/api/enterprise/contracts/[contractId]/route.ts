import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';

export const runtime = 'nodejs';

async function GET__unobserved(
  request: Request,
  { params }: { params: Promise<{ contractId: string }> },
) {
  try {
    const { contractId } = await params;
    const { admin } = await requirePlatformAdmin();
    const barbershopId =
      new URL(request.url).searchParams.get('barbershopId') ?? '';
    if (!/^[0-9a-f-]{36}$/i.test(barbershopId))
      return NextResponse.json(
        { error: 'Valid barbershopId required' },
        { status: 400 },
      );
    const { data: contract, error } = await admin
      .from('enterprise_contracts')
      .select('*')
      .eq('id', contractId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (error) throw error;
    if (!contract)
      return NextResponse.json(
        { error: 'Contract not found' },
        { status: 404 },
      );

    const [
      version,
      versions,
      amendments,
      events,
      resources,
      invoices,
      payments,
      adjustments,
    ] = await Promise.all([
      admin
        .from('enterprise_contract_versions')
        .select('*')
        .eq('id', contract.current_version_id)
        .eq('contract_id', contractId)
        .maybeSingle(),
      admin
        .from('enterprise_contract_versions')
        .select('*')
        .eq('contract_id', contractId)
        .eq('barbershop_id', barbershopId)
        .order('version_number', { ascending: false })
        .limit(100),
      admin
        .from('enterprise_contract_amendments')
        .select('*')
        .eq('contract_id', contractId)
        .eq('barbershop_id', barbershopId)
        .order('created_at', { ascending: false })
        .limit(100),
      admin
        .from('enterprise_contract_events')
        .select('*')
        .eq('contract_id', contractId)
        .eq('barbershop_id', barbershopId)
        .order('created_at', { ascending: false })
        .limit(100),
      admin
        .from('enterprise_contract_resources')
        .select('*')
        .eq('contract_id', contractId)
        .eq('barbershop_id', barbershopId)
        .order('created_at', { ascending: false })
        .limit(500),
      admin
        .from('enterprise_contract_invoices')
        .select('*')
        .eq('contract_id', contractId)
        .eq('barbershop_id', barbershopId)
        .order('created_at', { ascending: false })
        .limit(100),
      admin
        .from('enterprise_contract_payments')
        .select('*')
        .eq('contract_id', contractId)
        .eq('barbershop_id', barbershopId)
        .order('created_at', { ascending: false })
        .limit(100),
      admin
        .from('enterprise_contract_adjustments')
        .select('*')
        .eq('contract_id', contractId)
        .eq('barbershop_id', barbershopId)
        .order('created_at', { ascending: false })
        .limit(100),
    ]);
    const failure =
      version.error ??
      versions.error ??
      amendments.error ??
      events.error ??
      resources.error ??
      invoices.error ??
      payments.error ??
      adjustments.error;
    if (failure) throw failure;
    const now = Date.now();
    const currentResources = (resources.data ?? []).filter(
      (row) =>
        new Date(row.effective_from).getTime() <= now &&
        (!row.effective_until || new Date(row.effective_until).getTime() > now),
    );
    const summarizeResources = (
      type: 'professional' | 'location',
      minimum: number,
    ) => {
      const rows = currentResources.filter((r) => r.resource_type === type);
      const includedInMinimum =
        type === 'professional'
          ? rows.filter((r) => r.included_in_minimum).length
          : 0;
      const includedInContract =
        type === 'location'
          ? rows.filter((r) => r.included_in_contract).length
          : 0;
      const includedCount =
        type === 'professional' ? includedInMinimum : includedInContract;
      const billableRows = rows.filter(
        (r) => r.billable && r.status !== 'inactive',
      );
      const additionalBillable = billableRows.filter((r) =>
        type === 'professional'
          ? !r.included_in_minimum
          : !r.included_in_contract,
      ).length;
      const billableQuantity =
        Math.max(minimum, includedCount) + additionalBillable;
      return {
        active: rows.filter((r) => r.status === 'active').length,
        inactive: rows.filter((r) => r.status === 'inactive').length,
        temporarilyDisabled: rows.filter(
          (r) => r.status === 'temporarily_disabled',
        ).length,
        billable: billableRows.length,
        includedInMinimum,
        includedInContract,
        additionalBillable,
        billableQuantity,
        billingReviewRequired: billableQuantity > minimum,
      };
    };
    const resourceSummary = {
      professionals: summarizeResources(
        'professional',
        Number(contract.professionals_contracted),
      ),
      locations: summarizeResources(
        'location',
        Number(contract.locations_contracted),
      ),
    };
    return NextResponse.json(
      {
        contract,
        version: version.data,
        versions: versions.data ?? [],
        amendments: amendments.data ?? [],
        events: events.data ?? [],
        resources: resources.data ?? [],
        resourceSummary,
        invoices: invoices.data ?? [],
        payments: payments.data ?? [],
        adjustments: adjustments.data ?? [],
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(
      { error: 'Unable to load Enterprise contract' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/enterprise/contracts/[contractId]',
  GET__unobserved,
);
