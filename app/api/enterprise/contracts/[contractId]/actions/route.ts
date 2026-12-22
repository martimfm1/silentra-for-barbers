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
      allowedKeys: ['barbershopId', 'action', 'reason', 'effectiveAt'],
    });
    if (!parsed.ok) return parsed.response;
    const action = parsed.value.action;
    const barbershopId =
      typeof parsed.value.barbershopId === 'string'
        ? parsed.value.barbershopId
        : '';
    if (!/^[0-9a-f-]{36}$/i.test(barbershopId))
      return NextResponse.json(
        { error: 'Valid barbershopId required' },
        { status: 400 },
      );
    const requestKey = request.headers.get('idempotency-key')?.trim() || '';
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        requestKey,
      )
    ) {
      return NextResponse.json(
        { error: 'A UUID Idempotency-Key header is required' },
        { status: 400 },
      );
    }
    if (
      !['suspend', 'reactivate', 'cancel', 'renew'].includes(String(action))
    ) {
      return NextResponse.json(
        { error: 'Unsupported contract action' },
        { status: 400 },
      );
    }
    const { data: contract, error: contractError } = await admin
      .from('enterprise_contracts')
      .select('*')
      .eq('id', contractId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (contractError) throw contractError;
    if (!contract)
      return NextResponse.json(
        { error: 'Contract not found' },
        { status: 404 },
      );
    if (['cancelled', 'expired'].includes(contract.status)) {
      return NextResponse.json(
        { error: 'Contract is closed' },
        { status: 409 },
      );
    }
    const { data: version, error: versionError } = await admin
      .from('enterprise_contract_versions')
      .select('snapshot,pricing_result')
      .eq('id', contract.current_version_id)
      .eq('contract_id', contractId)
      .maybeSingle();
    if (versionError) throw versionError;
    if (!version)
      return NextResponse.json(
        { error: 'Current contract version not found' },
        { status: 409 },
      );

    const effectiveAt =
      typeof parsed.value.effectiveAt === 'string'
        ? new Date(parsed.value.effectiveAt)
        : new Date();
    if (Number.isNaN(effectiveAt.getTime()))
      return NextResponse.json(
        { error: 'Invalid effective date' },
        { status: 400 },
      );
    const reason =
      typeof parsed.value.reason === 'string'
        ? parsed.value.reason.trim().slice(0, 2000)
        : '';
    const actionKey =
      action === 'suspend'
        ? 'suspension'
        : action === 'reactivate'
          ? 'reactivation'
          : action === 'cancel'
            ? 'cancellation'
            : 'renewal';

    const { data, error } = await admin.rpc(
      'append_enterprise_contract_amendment',
      {
        p_contract_id: contractId,
        p_barbershop_id: barbershopId,
        p_user_id: user.id,
        p_amendment_type: actionKey,
        p_snapshot: version.snapshot,
        p_pricing_result: version.pricing_result,
        p_effective_at: effectiveAt.toISOString(),
        p_financial_impact_cents: 0,
        p_reason: reason || `Contract ${action}`,
        p_version_id: requestKey,
      },
    );
    if (error) throw error;
    if (!data?.ok)
      return NextResponse.json(
        { error: data?.code ?? 'CONTRACT_ACTION_FAILED' },
        { status: 409 },
      );
    return NextResponse.json(
      {
        success: true,
        action,
        amendment: data,
        effectiveAt: effectiveAt.toISOString(),
      },
      {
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
      { error: 'Unable to apply contract action' },
      { status: 500 },
    );
  }
}

export const POST = withApiObservability(
  '/api/enterprise/contracts/[contractId]/actions',
  POST__unobserved,
);
