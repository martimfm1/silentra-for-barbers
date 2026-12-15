import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { moduleErrorResponse, requireModuleContext } from '@/services/modules/authorization';

export const runtime = 'nodejs';

async function GET__unobserved(request: Request, { params }: { params: Promise<{ contractId: string }> }) {
  try {
    const { contractId } = await params;
    const { admin, barbershopId, role } = await requireModuleContext('multi_location', 'team', request);
    if (role !== 'owner') return NextResponse.json({ error: 'Owner access required' }, { status: 403 });
    const { data: contract, error } = await admin.from('enterprise_contracts')
      .select('*').eq('id', contractId).eq('barbershop_id', barbershopId).maybeSingle();
    if (error) throw error;
    if (!contract) return NextResponse.json({ error: 'Contract not found' }, { status: 404 });

    const [version, amendments, events, resources, invoices, payments, adjustments] = await Promise.all([
      admin.from('enterprise_contract_versions').select('*').eq('id', contract.current_version_id).eq('contract_id', contractId).maybeSingle(),
      admin.from('enterprise_contract_amendments').select('*').eq('contract_id', contractId).eq('barbershop_id', barbershopId).order('created_at', { ascending: false }).limit(100),
      admin.from('enterprise_contract_events').select('*').eq('contract_id', contractId).eq('barbershop_id', barbershopId).order('created_at', { ascending: false }).limit(100),
      admin.from('enterprise_contract_resources').select('*').eq('contract_id', contractId).eq('barbershop_id', barbershopId).order('created_at', { ascending: false }).limit(500),
      admin.from('enterprise_contract_invoices').select('*').eq('contract_id', contractId).eq('barbershop_id', barbershopId).order('created_at', { ascending: false }).limit(100),
      admin.from('enterprise_contract_payments').select('*').eq('contract_id', contractId).eq('barbershop_id', barbershopId).order('created_at', { ascending: false }).limit(100),
      admin.from('enterprise_contract_adjustments').select('*').eq('contract_id', contractId).eq('barbershop_id', barbershopId).order('created_at', { ascending: false }).limit(100),
    ]);
    const failure = version.error ?? amendments.error ?? events.error ?? resources.error ?? invoices.error ?? payments.error ?? adjustments.error;
    if (failure) throw failure;
    const currentResources = resources.data ?? [];
    const summarizeResources = (type: 'professional' | 'location', minimum: number) => {
      const rows = currentResources.filter((r) => r.resource_type === type && !r.effective_until);
      const includedInMinimum = rows.filter((r) => r.included_in_minimum).length;
      const billableRows = rows.filter((r) => r.billable && r.status !== 'inactive');
      const additionalBillable = billableRows.filter((r) => !r.included_in_minimum).length;
      const billableQuantity = Math.max(minimum, includedInMinimum) + additionalBillable;
      return {
        active: rows.filter((r) => r.status === 'active').length,
        inactive: rows.filter((r) => r.status === 'inactive').length,
        temporarilyDisabled: rows.filter((r) => r.status === 'temporarily_disabled').length,
        billable: billableRows.length,
        includedInMinimum,
        additionalBillable,
        billableQuantity,
        billingReviewRequired: billableQuantity > minimum,
      };
    };
    const resourceSummary = {
      professionals: summarizeResources('professional', Number(contract.professionals_contracted)),
      locations: summarizeResources('location', Number(contract.locations_contracted)),
    };
    return NextResponse.json({
      contract, version: version.data, amendments: amendments.data ?? [], events: events.data ?? [],
      resources: currentResources, resourceSummary, invoices: invoices.data ?? [],
      payments: payments.data ?? [], adjustments: adjustments.data ?? [],
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json({ error: 'Unable to load Enterprise contract' }, { status: 500 });
  }
}

export const GET = withApiObservability('/api/enterprise/contracts/[contractId]', GET__unobserved);
