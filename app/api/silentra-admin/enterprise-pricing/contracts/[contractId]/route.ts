import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });

async function GET__unobserved(
  _request: Request,
  { params }: { params: Promise<{ contractId: string }> },
) {
  try {
    const { admin } = await requirePlatformAdmin();
    const { contractId } = await params;
    if (!UUID.test(contractId))
      return json({ error: 'Contrato inválido.' }, 400);
    const { data: contract, error } = await admin
      .from('enterprise_contracts')
      .select('*')
      .eq('id', contractId)
      .maybeSingle();
    if (error) throw error;
    if (!contract) return json({ error: 'Contrato não encontrado.' }, 404);
    const [
      organization,
      versions,
      resources,
      amendments,
      events,
      invoices,
      payments,
      adjustments,
      availableProfessionals,
      availableLocations,
    ] = await Promise.all([
      admin
        .from('barbershops')
        .select('id,name,slug')
        .eq('id', contract.barbershop_id)
        .maybeSingle(),
      admin
        .from('enterprise_contract_versions')
        .select('*')
        .eq('contract_id', contractId)
        .eq('barbershop_id', contract.barbershop_id)
        .order('version_number', { ascending: false }),
      admin
        .from('enterprise_contract_resources')
        .select('*')
        .eq('contract_id', contractId)
        .eq('barbershop_id', contract.barbershop_id)
        .order('created_at', { ascending: false }),
      admin
        .from('enterprise_contract_amendments')
        .select('*')
        .eq('contract_id', contractId)
        .eq('barbershop_id', contract.barbershop_id)
        .order('created_at', { ascending: false }),
      admin
        .from('enterprise_contract_events')
        .select('*')
        .eq('contract_id', contractId)
        .eq('barbershop_id', contract.barbershop_id)
        .order('created_at', { ascending: false })
        .limit(100),
      admin
        .from('enterprise_contract_invoices')
        .select('*')
        .eq('contract_id', contractId)
        .eq('barbershop_id', contract.barbershop_id)
        .order('created_at', { ascending: false })
        .limit(100),
      admin
        .from('enterprise_contract_payments')
        .select('*')
        .eq('contract_id', contractId)
        .eq('barbershop_id', contract.barbershop_id)
        .order('created_at', { ascending: false })
        .limit(100),
      admin
        .from('enterprise_contract_adjustments')
        .select('*')
        .eq('contract_id', contractId)
        .eq('barbershop_id', contract.barbershop_id)
        .order('created_at', { ascending: false })
        .limit(100),
      admin
        .from('professionals')
        .select('id,name')
        .eq('barbershop_id', contract.barbershop_id)
        .eq('active', true)
        .order('name'),
      admin
        .from('locations')
        .select('id,name')
        .eq('parent_barbershop_id', contract.barbershop_id)
        .eq('active', true)
        .order('name'),
    ]);
    const failed = [
      organization,
      versions,
      resources,
      amendments,
      events,
      invoices,
      payments,
      adjustments,
      availableProfessionals,
      availableLocations,
    ].find((item) => item.error);
    if (failed?.error) throw failed.error;
    return json({
      contract,
      organization: organization.data,
      versions: versions.data ?? [],
      resources: resources.data ?? [],
      availableProfessionals: availableProfessionals.data ?? [],
      availableLocations: availableLocations.data ?? [],
      amendments: amendments.data ?? [],
      events: events.data ?? [],
      invoices: invoices.data ?? [],
      payments: payments.data ?? [],
      adjustments: adjustments.data ?? [],
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return json({ error: 'Not found' }, 404);
    return json(
      { error: 'Não foi possível carregar os detalhes do contrato.' },
      500,
    );
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/enterprise-pricing/contracts/[contractId]',
  GET__unobserved,
);
