import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requireModuleContext, moduleErrorResponse } from '@/services/modules/authorization';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function GET__unobserved(request: Request) {
  try {
    const tenant = await requireModuleContext('clients', 'clients', request);
    // Reviews do not yet carry a location key. Do not expose cross-location
    // records to a user whose access is explicitly restricted to locations.
    if (tenant.scopeType === 'locations') {
      return NextResponse.json(
        { error: 'As avaliações por localização ainda não estão disponíveis.' },
        { status: 403 },
      );
    }

    const url = new URL(request.url);
    const parsedLimit = Number(url.searchParams.get('limit') ?? 100);
    const parsedOffset = Number(url.searchParams.get('offset') ?? 0);
    const limit = Number.isFinite(parsedLimit)
      ? Math.min(Math.max(Math.trunc(parsedLimit), 1), 100)
      : 100;
    const offset = Number.isFinite(parsedOffset)
      ? Math.min(Math.max(Math.trunc(parsedOffset), 0), 100_000)
      : 0;
    const search = (url.searchParams.get('search') ?? '').trim().slice(0, 80)
      .replace(/[^a-zA-Z0-9À-ÿ\\s-]/g, ' ');
    const rating = Number(url.searchParams.get('rating') ?? 0);

    const { data: shops, error: shopsError } = await tenant.admin
      .from('shops')
      .select('id,rating,reviews_count')
      .eq('barbershop_id', tenant.barbershopId);
    if (shopsError) throw shopsError;

    const shopIds = (shops ?? []).map((shop) => shop.id);
    if (shopIds.length === 0) {
      return NextResponse.json({
        reviews: [],
        total: 0,
        limit,
        offset,
        stats: { average: 0, total: 0, distribution: [5, 4, 3, 2, 1].map((value) => ({ rating: value, count: 0 })) },
      }, { headers: { 'Cache-Control': 'no-store' } });
    }

    let pageQuery = tenant.admin
      .from('reviews')
      .select('id,barbershop_id,client_name,rating,comment,created_at', { count: 'exact' })
      .in('barbershop_id', shopIds)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);
    if (search) {
      pageQuery = pageQuery.or(`client_name.ilike.%${search}%,comment.ilike.%${search}%`);
    }
    if (Number.isInteger(rating) && rating >= 1 && rating <= 5) {
      pageQuery = pageQuery.eq('rating', rating);
    }

    const [pageResult, statsResult] = await Promise.all([
      pageQuery,
      tenant.admin.from('reviews').select('rating').in('barbershop_id', shopIds),
    ]);
    if (pageResult.error) throw pageResult.error;
    if (statsResult.error) throw statsResult.error;

    const allRatings = (statsResult.data ?? []).map((item) => Number(item.rating));
    const total = (shops ?? []).reduce(
      (sum, shop) => sum + Number(shop.reviews_count ?? 0),
      0,
    );
    const weightedRating = (shops ?? []).reduce(
      (sum, shop) =>
        sum + Number(shop.rating ?? 0) * Number(shop.reviews_count ?? 0),
      0,
    );
    const distribution = [5, 4, 3, 2, 1].map((value) => ({
      rating: value,
      count: allRatings.filter((item) => item === value).length,
    }));
    const average = total ? Number((weightedRating / total).toFixed(1)) : 0;

    return NextResponse.json({
      reviews: pageResult.data ?? [],
      total: pageResult.count ?? 0,
      limit,
      offset,
      stats: { average, total, distribution },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const authorization = moduleErrorResponse(error);
    if (authorization) return authorization;
    console.error('[DASHBOARD_REVIEWS_LOAD_FAILED]', error);
    return NextResponse.json(
      { error: 'Não foi possível carregar as avaliações.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability('/api/reviews', GET__unobserved);
