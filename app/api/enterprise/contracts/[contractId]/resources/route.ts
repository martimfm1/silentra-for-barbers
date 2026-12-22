import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';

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
    const { data: contract, error: contractError } = await admin
      .from('enterprise_contracts')
      .select('professionals_contracted,locations_contracted')
      .eq('id', contractId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (contractError) throw contractError;
    if (!contract)
      return NextResponse.json(
        { error: 'Contract not found' },
        { status: 404 },
      );
    const { data: resources, error } = await admin
      .from('enterprise_contract_resources')
      .select('*')
      .eq('contract_id', contractId)
      .eq('barbershop_id', barbershopId)
      .order('effective_from', { ascending: false })
      .limit(500);
    if (error) throw error;
    const now = Date.now();
    const current = (resources ?? []).filter(
      (row) =>
        new Date(row.effective_from).getTime() <= now &&
        (!row.effective_until || new Date(row.effective_until).getTime() > now),
    );
    const summarize = (type: 'professional' | 'location', minimum: number) => {
      const rows = current.filter((row) => row.resource_type === type);
      const includedInMinimum =
        type === 'professional'
          ? rows.filter((row) => row.included_in_minimum).length
          : 0;
      const includedInContract =
        type === 'location'
          ? rows.filter((row) => row.included_in_contract).length
          : 0;
      const includedCount =
        type === 'professional' ? includedInMinimum : includedInContract;
      const billableRows = rows.filter(
        (row) => row.billable && row.status !== 'inactive',
      );
      const additionalBillable = billableRows.filter((row) =>
        type === 'professional'
          ? !row.included_in_minimum
          : !row.included_in_contract,
      ).length;
      const billableQuantity =
        Math.max(minimum, includedCount) + additionalBillable;
      return {
        active: rows.filter((row) => row.status === 'active').length,
        inactive: rows.filter((row) => row.status === 'inactive').length,
        temporarilyDisabled: rows.filter(
          (row) => row.status === 'temporarily_disabled',
        ).length,
        billable: billableRows.length,
        includedInMinimum,
        includedInContract,
        additionalBillable,
        billableQuantity,
        billingReviewRequired: billableQuantity > minimum,
      };
    };
    return NextResponse.json(
      {
        resources: resources ?? [],
        summary: {
          professionals: summarize(
            'professional',
            Number(contract.professionals_contracted),
          ),
          locations: summarize(
            'location',
            Number(contract.locations_contracted),
          ),
        },
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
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
      { error: 'Unable to load contract resources' },
      { status: 500 },
    );
  }
}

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
        'resourceType',
        'resourceId',
        'status',
        'billable',
        'includedInMinimum',
        'includedInContract',
        'effectiveFrom',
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
    const resourceType = body.resourceType;
    const resourceId =
      typeof body.resourceId === 'string' ? body.resourceId : '';
    const status = body.status ?? 'active';
    const billable = body.billable ?? true;
    const included = body.includedInMinimum ?? false;
    const includedInContract = body.includedInContract ?? false;
    const effectiveFrom =
      typeof body.effectiveFrom === 'string'
        ? new Date(body.effectiveFrom)
        : new Date();
    if (
      (resourceType !== 'professional' && resourceType !== 'location') ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        resourceId,
      ) ||
      !['active', 'inactive', 'temporarily_disabled'].includes(
        String(status),
      ) ||
      typeof billable !== 'boolean' ||
      typeof included !== 'boolean' ||
      typeof includedInContract !== 'boolean' ||
      Number.isNaN(effectiveFrom.getTime())
    ) {
      return NextResponse.json(
        { error: 'Invalid contract resource' },
        { status: 400 },
      );
    }
    const { data, error } = await admin.rpc(
      'set_enterprise_contract_resource',
      {
        p_contract_id: contractId,
        p_barbershop_id: barbershopId,
        p_user_id: user.id,
        p_resource_type: resourceType,
        p_resource_id: resourceId,
        p_status: status,
        p_billable: billable,
        p_included_in_minimum:
          resourceType === 'professional' ? included : false,
        p_included_in_contract:
          resourceType === 'location' ? includedInContract : false,
        p_effective_from: effectiveFrom.toISOString(),
      },
    );
    if (error) throw error;
    if (!data?.ok)
      return NextResponse.json(
        { error: data?.code ?? 'RESOURCE_UPDATE_FAILED' },
        { status: 409 },
      );
    return NextResponse.json(
      { resource: data.resource },
      { status: 201, headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(
      { error: 'Unable to update contract resource' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/enterprise/contracts/[contractId]/resources',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/contracts/[contractId]/resources',
  POST__unobserved,
);
