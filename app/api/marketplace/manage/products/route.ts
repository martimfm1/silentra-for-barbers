import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { UUID_PATTERN } from '@/lib/validation';
import {
  canAccessLocation,
  resolveLocationAccessScope,
} from '@/services/modules/location-authorization';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';

const BOOST_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

const parsePayload = (body: Record<string, unknown> | null) => ({
  name: typeof body?.name === 'string' ? body.name.trim() : '',
  description:
    typeof body?.description === 'string' ? body.description.trim() : null,
  category: typeof body?.category === 'string' ? body.category.trim() : null,
  image_url:
    typeof body?.imageUrl === 'string' && body.imageUrl.trim()
      ? body.imageUrl.trim()
      : null,
  sku: typeof body?.sku === 'string' ? body.sku.trim() : null,
  unit_price: Number(body?.unitPrice),
  stock_quantity: Number(body?.stockQuantity),
  low_stock_threshold: Number(body?.lowStockThreshold ?? 0),
  compare_at_price:
    body?.compareAtPrice === '' || body?.compareAtPrice == null
      ? null
      : Number(body.compareAtPrice),
  active: body?.active !== false,
  marketplace_visible: body?.marketplaceVisible === true,
  marketplace_featured: body?.marketplaceFeatured === true,
});

function validate(product: ReturnType<typeof parsePayload>) {
  const validImageUrl =
    product.image_url == null ||
    (product.image_url.length <= 2048 &&
      (() => {
        try {
          const url = new URL(product.image_url);
          return url.protocol === 'https:' || url.protocol === 'http:';
        } catch {
          return false;
        }
      })());

  return (
    product.name.length >= 1 &&
    product.name.length <= 160 &&
    (product.description == null || product.description.length <= 5000) &&
    (product.category == null || product.category.length <= 80) &&
    (product.sku == null || product.sku.length <= 80) &&
    validImageUrl &&
    Number.isFinite(product.unit_price) &&
    product.unit_price >= 0 &&
    Number.isFinite(product.stock_quantity) &&
    product.stock_quantity >= 0 &&
    Math.abs(
      product.stock_quantity * 1000 - Math.round(product.stock_quantity * 1000),
    ) < 0.000001 &&
    Number.isFinite(product.low_stock_threshold) &&
    product.low_stock_threshold >= 0 &&
    Math.abs(
      product.low_stock_threshold * 1000 -
        Math.round(product.low_stock_threshold * 1000),
    ) < 0.000001 &&
    (product.compare_at_price == null ||
      (Number.isFinite(product.compare_at_price) &&
        product.compare_at_price >= product.unit_price))
  );
}

function currentlyFeatured<
  T extends {
    marketplace_featured?: boolean | null;
    marketplace_featured_until?: string | null;
  },
>(product: T) {
  return (
    product.marketplace_featured === true &&
    typeof product.marketplace_featured_until === 'string' &&
    Date.parse(product.marketplace_featured_until) > Date.now()
  );
}

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'pos',
      'pos',
      request,
    );
    const scope = await resolveLocationAccessScope(
      admin,
      barbershopId,
      userId,
      role,
    );
    const requestedLocationId = new URL(request.url).searchParams.get(
      'locationId',
    );
    if (requestedLocationId && !UUID_PATTERN.test(requestedLocationId)) {
      return NextResponse.json(
        { error: 'Localização inválida.' },
        { status: 400 },
      );
    }
    if (requestedLocationId && !canAccessLocation(scope, requestedLocationId)) {
      return NextResponse.json(
        { error: 'Sem acesso a esta localização.' },
        { status: 403 },
      );
    }
    if (
      scope.hasLocations &&
      !scope.isOwner &&
      scope.locationIds.length === 0
    ) {
      return NextResponse.json(
        { products: [], locations: [], plan: 'free' },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    let locationsQuery = admin
      .from('locations')
      .select('id,name,slug')
      .eq('parent_barbershop_id', barbershopId)
      .eq('active', true)
      .order('name')
      .limit(100);
    if (!scope.isOwner)
      locationsQuery = locationsQuery.in('id', scope.locationIds);
    const [
      { data: locations, error: locationsError },
      { data: planData, error: planError },
    ] = await Promise.all([
      locationsQuery,
      admin.rpc('get_effective_billing_plan_for_barbershop', {
        p_barbershop_id: barbershopId,
      }),
    ]);
    if (locationsError) throw locationsError;
    let productsQuery = admin
      .from('inventory_products')
      .select('*')
      .eq('barbershop_id', barbershopId)
      .order('updated_at', { ascending: false });
    if (requestedLocationId)
      productsQuery = productsQuery.eq('location_id', requestedLocationId);
    else if (scope.hasLocations && !scope.isOwner)
      productsQuery = productsQuery.in('location_id', scope.locationIds);
    const { data, error } = await productsQuery;
    if (error) throw error;
    if (planError) {
      console.error('[MARKETPLACE_MANAGE_PLAN_LOOKUP_FAILED]', {
        code: planError.code ?? 'UNKNOWN',
      });
      return NextResponse.json(
        { error: 'Não foi possível verificar o plano da barbearia.' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const plan = typeof planData === 'string' ? planData : 'free';
    const products = (data ?? []).map((item) => ({
      ...item,
      marketplace_featured: plan === 'enterprise' && currentlyFeatured(item),
    }));

    return NextResponse.json(
      {
        products,
        locations: locations ?? [],
        selectedLocationId: requestedLocationId,
        plan,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    console.error('[MARKETPLACE_MANAGE_PRODUCTS_LIST_FAILED]', {
      reason: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { error: 'Não foi possível carregar os produtos.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'pos',
      'pos',
      request,
    );
    const scope = await resolveLocationAccessScope(
      admin,
      barbershopId,
      userId,
      role,
    );
    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    const product = parsePayload(body);
    const requestedLocationId =
      typeof body?.locationId === 'string' && body.locationId.trim()
        ? body.locationId.trim()
        : null;
    const locationId =
      requestedLocationId ??
      (scope.locationIds.length === 1 ? scope.locationIds[0] : null);
    if (
      scope.hasLocations &&
      (!locationId || !canAccessLocation(scope, locationId))
    ) {
      return NextResponse.json(
        { error: 'Seleciona uma localização à qual tenhas acesso.' },
        { status: 403 },
      );
    }
    if (!scope.hasLocations && requestedLocationId) {
      return NextResponse.json(
        { error: 'Esta organização não tem localizações ativas.' },
        { status: 400 },
      );
    }
    if (scope.hasLocations && locationId && product.marketplace_visible) {
      return NextResponse.json(
        {
          error:
            'O Marketplace online ainda não permite escolher a localização de expedição. Publica apenas produtos sem localização atribuída.',
        },
        { status: 409 },
      );
    }
    if (scope.hasLocations && product.stock_quantity !== 0) {
      return NextResponse.json(
        {
          error:
            'Cria o produto com stock zero e regista o stock inicial através de um ajuste auditável.',
        },
        { status: 400 },
      );
    }
    const productData = { ...product, location_id: locationId };

    if (!validate(product)) {
      return NextResponse.json(
        { error: 'Verifica os dados do produto.' },
        { status: 400 },
      );
    }
    if (product.marketplace_featured && !product.marketplace_visible) {
      return NextResponse.json(
        { error: 'Publica o produto antes de ativar o destaque.' },
        { status: 400 },
      );
    }
    if (
      product.marketplace_featured &&
      (!product.active || product.stock_quantity <= 0)
    ) {
      return NextResponse.json(
        { error: 'O destaque requer um produto ativo com stock disponível.' },
        { status: 400 },
      );
    }

    const { data: planData, error: planError } = await admin.rpc(
      'get_effective_billing_plan_for_barbershop',
      { p_barbershop_id: barbershopId },
    );
    if (planError) {
      console.error('[MARKETPLACE_MANAGE_PLAN_LOOKUP_FAILED]', {
        code: planError.code ?? 'UNKNOWN',
      });
      return NextResponse.json(
        { error: 'Não foi possível verificar o plano da barbearia.' },
        { status: 503 },
      );
    }

    const plan = typeof planData === 'string' ? planData : 'free';
    if (product.marketplace_featured && plan !== 'enterprise') {
      return NextResponse.json(
        {
          error:
            'O destaque de 3 dias está disponível apenas no plano Enterprise.',
        },
        { status: 403 },
      );
    }

    const now = new Date();
    const publishedAt = product.marketplace_visible ? now.toISOString() : null;
    const featuredUntil = product.marketplace_featured
      ? new Date(now.getTime() + BOOST_WINDOW_MS).toISOString()
      : null;

    const { data, error } = await admin
      .from('inventory_products')
      .insert({
        ...productData,
        barbershop_id: barbershopId,
        marketplace_published_at: publishedAt,
        marketplace_featured_until: featuredUntil,
      })
      .select('*')
      .single();
    if (error) throw error;

    return NextResponse.json(
      { product: { ...data, marketplace_featured: currentlyFeatured(data) } },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    console.error('[MARKETPLACE_MANAGE_PRODUCT_CREATE_FAILED]', {
      reason: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { error: 'Não foi possível criar o produto.' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/marketplace/manage/products',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/marketplace/manage/products',
  POST__unobserved,
);
