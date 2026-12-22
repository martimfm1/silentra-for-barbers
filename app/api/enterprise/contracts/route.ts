import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function GET__unobserved(request: Request) {
  try {
    const { admin } = await requirePlatformAdmin();
    const barbershopId =
      new URL(request.url).searchParams.get('barbershopId') ?? '';
    if (barbershopId && !UUID.test(barbershopId))
      return NextResponse.json(
        { error: 'Valid barbershopId required' },
        { status: 400 },
      );
    let contractsQuery = admin
      .from('enterprise_contracts')
      .select(
        'id,barbershop_id,contract_number,quote_id,status,payment_method,billing_interval,base_amount_cents,recurring_amount_cents,monthly_equivalent_cents,one_time_amount_cents,discount_amount_cents,tax_amount_cents,total_amount_cents,special_conditions,extras_snapshot,discounts_snapshot,locations_contracted,professionals_contracted,starts_at,renews_at,ends_at,last_payment_status,updated_at,enterprise_contract_versions!enterprise_contracts_current_version_id_fkey(id,version_number,total_amount_cents,effective_at)',
      )
      .order('created_at', { ascending: false })
      .limit(200);
    if (barbershopId)
      contractsQuery = contractsQuery.eq('barbershop_id', barbershopId);
    const { data, error } = await contractsQuery;
    if (error) throw error;
    const shopIds = [...new Set((data ?? []).map((row) => row.barbershop_id))];
    const { data: shops, error: shopsError } = await admin
      .from('barbershops')
      .select('id,name,slug')
      .in(
        'id',
        shopIds.length ? shopIds : ['00000000-0000-0000-0000-000000000000'],
      );
    if (shopsError) throw shopsError;
    const shopMap = new Map((shops ?? []).map((shop) => [shop.id, shop]));
    const enriched = (data ?? []).map((row) => ({
      ...row,
      organization: shopMap.get(row.barbershop_id) ?? null,
    }));
    const { data: quotes, error: quotesError } = await admin
      .from('enterprise_quotes')
      .select(
        'id,barbershop_id,quote_number,status,accepted_version_id,updated_at',
      )
      .in('status', ['accepted', 'converted'])
      .order('updated_at', { ascending: false })
      .limit(100);
    if (quotesError) throw quotesError;
    const quoteShopIds = [
      ...new Set((quotes ?? []).map((row) => row.barbershop_id)),
    ];
    const { data: quoteShops, error: quoteShopsError } = await admin
      .from('barbershops')
      .select('id,name')
      .in(
        'id',
        quoteShopIds.length
          ? quoteShopIds
          : ['00000000-0000-0000-0000-000000000000'],
      );
    if (quoteShopsError) throw quoteShopsError;
    const quoteShopMap = new Map(
      (quoteShops ?? []).map((shop) => [shop.id, shop.name]),
    );
    const eligibleQuotes = (quotes ?? []).map((row) => ({
      ...row,
      organization_name: quoteShopMap.get(row.barbershop_id) ?? 'Organização',
    }));
    return NextResponse.json(
      { contracts: enriched, eligibleQuotes },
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
      { error: 'Unable to load Enterprise contracts' },
      { status: 500 },
    );
  }
}

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const parsed = await readJsonObject(request, {
      maxBytes: 4096,
      allowedKeys: ['quoteId', 'barbershopId', 'startsAt'],
    });
    if (!parsed.ok) return parsed.response;
    const quoteId =
      typeof parsed.value.quoteId === 'string' ? parsed.value.quoteId : '';
    const barbershopId =
      typeof parsed.value.barbershopId === 'string'
        ? parsed.value.barbershopId
        : '';
    const paymentMethod = 'manual';
    const startsAt =
      typeof parsed.value.startsAt === 'string'
        ? new Date(parsed.value.startsAt)
        : new Date();
    if (
      !UUID.test(quoteId) ||
      !UUID.test(barbershopId) ||
      Number.isNaN(startsAt.getTime())
    ) {
      return NextResponse.json(
        { error: 'Invalid contract details' },
        { status: 400 },
      );
    }
    const { data: prepared, error: prepareError } = await admin.rpc(
      'prepare_enterprise_quote_conversion',
      {
        p_quote_id: quoteId,
        p_barbershop_id: barbershopId,
        p_user_id: user.id,
      },
    );
    if (prepareError) throw prepareError;
    if (!prepared?.ok)
      return NextResponse.json(
        { error: prepared?.code ?? 'QUOTE_NOT_READY' },
        { status: 409 },
      );

    const { data, error } = await admin.rpc(
      'create_enterprise_contract_from_quote',
      {
        p_quote_id: quoteId,
        p_barbershop_id: barbershopId,
        p_user_id: user.id,
        p_payment_method: paymentMethod,
        p_starts_at: startsAt.toISOString(),
      },
    );
    if (error) throw error;
    if (!data?.ok)
      return NextResponse.json(
        { error: data?.code ?? 'CONTRACT_CREATION_FAILED' },
        { status: 409 },
      );
    const { data: contract, error: contractError } = await admin
      .from('enterprise_contracts')
      .select('*')
      .eq('id', data.contract_id)
      .eq('barbershop_id', barbershopId)
      .single();
    if (contractError) throw contractError;
    return NextResponse.json(
      { contract, created: data.created },
      {
        status: data.created ? 201 : 200,
        headers: { 'Cache-Control': 'private, no-store' },
      },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(
      { error: 'Unable to create Enterprise contract' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/enterprise/contracts',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/contracts',
  POST__unobserved,
);
