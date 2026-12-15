import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { moduleErrorResponse, requireModuleContext } from '@/services/modules/authorization';

export const runtime = 'nodejs';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, role } = await requireModuleContext('multi_location', 'team', request);
    if (role !== 'owner') return NextResponse.json({ error: 'Owner access required' }, { status: 403 });
    const { data, error } = await admin.from('enterprise_contracts')
      .select('id,contract_number,quote_id,status,payment_method,billing_interval,recurring_amount_cents,monthly_equivalent_cents,locations_contracted,professionals_contracted,starts_at,renews_at,ends_at,last_payment_status,stripe_status,stripe_subscription_id,updated_at,enterprise_contract_versions!enterprise_contracts_current_version_id_fkey(id,version_number,total_amount_cents,effective_at)')
      .eq('barbershop_id', barbershopId)
      .order('created_at', { ascending: false }).limit(100);
    if (error) throw error;
    return NextResponse.json({ contracts: data ?? [] }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json({ error: 'Unable to load Enterprise contracts' }, { status: 500 });
  }
}

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext('multi_location', 'team', request);
    if (role !== 'owner') return NextResponse.json({ error: 'Only the organization owner can create contracts' }, { status: 403 });
    const parsed = await readJsonObject(request, {
      maxBytes: 4096,
      allowedKeys: ['quoteId', 'paymentMethod', 'startsAt'],
    });
    if (!parsed.ok) return parsed.response;
    const quoteId = typeof parsed.value.quoteId === 'string' ? parsed.value.quoteId : '';
    const paymentMethod = parsed.value.paymentMethod === 'stripe' ? 'stripe' : parsed.value.paymentMethod === 'manual' ? 'manual' : '';
    const startsAt = typeof parsed.value.startsAt === 'string' ? new Date(parsed.value.startsAt) : new Date();
    if (!UUID.test(quoteId) || !paymentMethod || Number.isNaN(startsAt.getTime())) {
      return NextResponse.json({ error: 'Invalid contract details' }, { status: 400 });
    }
    const { data: prepared, error: prepareError } = await admin.rpc('prepare_enterprise_quote_conversion', {
      p_quote_id: quoteId,
      p_barbershop_id: barbershopId,
      p_user_id: userId,
    });
    if (prepareError) throw prepareError;
    if (!prepared?.ok) return NextResponse.json({ error: prepared?.code ?? 'QUOTE_NOT_READY' }, { status: 409 });

    const { data, error } = await admin.rpc('create_enterprise_contract_from_quote', {
      p_quote_id: quoteId,
      p_barbershop_id: barbershopId,
      p_user_id: userId,
      p_payment_method: paymentMethod,
      p_starts_at: startsAt.toISOString(),
    });
    if (error) throw error;
    if (!data?.ok) return NextResponse.json({ error: data?.code ?? 'CONTRACT_CREATION_FAILED' }, { status: 409 });
    const { data: contract, error: contractError } = await admin.from('enterprise_contracts')
      .select('*').eq('id', data.contract_id).eq('barbershop_id', barbershopId).single();
    if (contractError) throw contractError;
    return NextResponse.json({ contract, created: data.created }, {
      status: data.created ? 201 : 200,
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json({ error: 'Unable to create Enterprise contract' }, { status: 500 });
  }
}

export const GET = withApiObservability('/api/enterprise/contracts', GET__unobserved);
export const POST = withApiObservability('/api/enterprise/contracts', POST__unobserved);
