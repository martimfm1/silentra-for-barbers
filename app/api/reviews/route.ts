import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import {
  requireModuleContext,
  moduleErrorResponse,
} from '@/services/modules/authorization';
import { assertSameOrigin } from '@/services/billing/http';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';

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
    const search = (url.searchParams.get('search') ?? '')
      .trim()
      .slice(0, 80)
      .replace(/[^a-zA-Z0-9À-ÿ\s-]/g, ' ');
    const rating = Number(url.searchParams.get('rating') ?? 0);

    const { data: shops, error: shopsError } = await tenant.admin
      .from('shops')
      .select('id,rating,reviews_count')
      .eq('barbershop_id', tenant.barbershopId);
    if (shopsError) throw shopsError;

    const shopIds = (shops ?? []).map((shop) => shop.id);
    if (shopIds.length === 0) {
      return NextResponse.json(
        {
          reviews: [],
          total: 0,
          limit,
          offset,
          stats: {
            average: 0,
            total: 0,
            distribution: [5, 4, 3, 2, 1].map((value) => ({
              rating: value,
              count: 0,
            })),
          },
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    let pageQuery = tenant.admin
      .from('reviews')
      .select(
        'id,barbershop_id,client_name,rating,comment,professional_id,appointment_id,owner_reply,owner_replied_at,moderation_status,created_at,professionals(name)',
        { count: 'exact' },
      )
      .in('barbershop_id', shopIds)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);
    if (search) {
      pageQuery = pageQuery.or(
        `client_name.ilike.%${search}%,comment.ilike.%${search}%`,
      );
    }
    if (Number.isInteger(rating) && rating >= 1 && rating <= 5) {
      pageQuery = pageQuery.eq('rating', rating);
    }

    const [pageResult, statsResult] = await Promise.all([
      pageQuery,
      tenant.admin
        .from('reviews')
        .select('rating')
        .in('barbershop_id', shopIds)
        .eq('moderation_status', 'published'),
    ]);
    if (pageResult.error) throw pageResult.error;
    if (statsResult.error) throw statsResult.error;

    const allRatings = (statsResult.data ?? []).map((item) =>
      Number(item.rating),
    );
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

    return NextResponse.json(
      {
        reviews: pageResult.data ?? [],
        total: pageResult.count ?? 0,
        limit,
        offset,
        stats: { average, total, distribution },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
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

async function PATCH__unobserved(request: Request) {
  try {
    try {
      assertSameOrigin(request);
    } catch {
      return NextResponse.json(
        { error: 'A origem do pedido não é válida.' },
        { status: 403 },
      );
    }

    const tenant = await requireModuleContext('clients', 'clients', request);
    if (tenant.scopeType === 'locations') {
      return NextResponse.json(
        {
          error:
            'A gestão de avaliações por localização ainda não está disponível.',
        },
        { status: 403 },
      );
    }

    const bodyResult = await readJsonObject(request, {
      maxBytes: 4 * 1024,
      allowedKeys: ['reviewId', 'reply', 'moderationStatus'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;

    if (
      typeof body.reviewId !== 'string' ||
      !UUID_PATTERN.test(body.reviewId)
    ) {
      return NextResponse.json(
        { error: 'Avaliação inválida.' },
        { status: 400 },
      );
    }

    const update: Record<string, unknown> = {};
    if (Object.prototype.hasOwnProperty.call(body, 'reply')) {
      if (body.reply !== null && typeof body.reply !== 'string') {
        return NextResponse.json(
          { error: 'A resposta não é válida.' },
          { status: 400 },
        );
      }
      const reply = typeof body.reply === 'string' ? body.reply.trim() : '';
      if (reply.length > 1500) {
        return NextResponse.json(
          { error: 'A resposta não pode exceder 1500 caracteres.' },
          { status: 400 },
        );
      }
      update.owner_reply = reply || null;
      update.owner_replied_at = reply ? new Date().toISOString() : null;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'moderationStatus')) {
      if (
        body.moderationStatus !== 'published' &&
        body.moderationStatus !== 'hidden'
      ) {
        return NextResponse.json(
          { error: 'Estado de moderação inválido.' },
          { status: 400 },
        );
      }
      update.moderation_status = body.moderationStatus;
    }

    if (Object.keys(update).length === 0) {
      return NextResponse.json(
        { error: 'Não existem alterações para guardar.' },
        { status: 400 },
      );
    }

    const { data: shops, error: shopsError } = await tenant.admin
      .from('shops')
      .select('id')
      .eq('barbershop_id', tenant.barbershopId);
    if (shopsError) throw shopsError;
    const shopIds = (shops ?? []).map((shop) => shop.id);
    if (shopIds.length === 0) {
      return NextResponse.json(
        { error: 'Avaliação não encontrada.' },
        { status: 404 },
      );
    }

    const { data, error } = await tenant.admin
      .from('reviews')
      .update(update)
      .eq('id', body.reviewId)
      .in('barbershop_id', shopIds)
      .select('id,owner_reply,owner_replied_at,moderation_status')
      .maybeSingle();
    if (error) throw error;
    if (!data)
      return NextResponse.json(
        { error: 'Avaliação não encontrada.' },
        { status: 404 },
      );

    return NextResponse.json(
      { success: true, review: data },
      {
        headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' },
      },
    );
  } catch (error) {
    const authorization = moduleErrorResponse(error);
    if (authorization) return authorization;
    console.error('[DASHBOARD_REVIEW_UPDATE_FAILED]', error);
    return NextResponse.json(
      { error: 'Não foi possível atualizar a avaliação.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const PATCH = withApiObservability('/api/reviews', PATCH__unobserved);
export const GET = withApiObservability('/api/reviews', GET__unobserved);
