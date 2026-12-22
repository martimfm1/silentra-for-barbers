import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { withApiObservability } from '@/lib/observability/api';

export const dynamic = 'force-dynamic';

const CATEGORIES = [
  'feature',
  'improvement',
  'fix',
  'security',
  'announcement',
] as const;
const DEFAULT_LIMIT = 8;
const MAX_LIMIT = 12;

async function GET__unobserved(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const requestedLimit = Number.parseInt(
      params.get('limit') ?? String(DEFAULT_LIMIT),
      10,
    );
    const requestedOffset = Number.parseInt(params.get('offset') ?? '0', 10);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(MAX_LIMIT, Math.max(1, requestedLimit))
      : DEFAULT_LIMIT;
    const offset = Number.isFinite(requestedOffset)
      ? Math.min(100000, Math.max(0, requestedOffset))
      : 0;

    const category = params.get('category') ?? '';
    const yearValue = params.get('year') ?? '';
    const searchTerm = (params.get('q') ?? '')
      .slice(0, 100)
      .replace(/[^A-Za-zÀ-ÿ0-9\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);

    const database = createAdminClient();
    let query = database
      .from('platform_changelog_entries')
      .select(
        'id,slug,title_pt,title_en,excerpt_pt,excerpt_en,content_pt,content_en,category,featured,published_at',
        { count: 'exact' },
      )
      .eq('status', 'published')
      .lte('published_at', new Date().toISOString())
      .order('published_at', { ascending: false })
      .order('slug', { ascending: true })
      .limit(60);

    if (CATEGORIES.includes(category as (typeof CATEGORIES)[number])) {
      query = query.eq('category', category);
    }

    if (/^\d{4}$/.test(yearValue)) {
      const year = Number(yearValue);
      if (year >= 2000 && year <= new Date().getUTCFullYear()) {
        query = query
          .gte('published_at', new Date(Date.UTC(year, 0, 1)).toISOString())
          .lt('published_at', new Date(Date.UTC(year + 1, 0, 1)).toISOString());
      }
    }

    if (searchTerm) {
      const pattern = '%' + searchTerm + '%';
      query = query.or(
        [
          'title_pt.ilike.' + pattern,
          'title_en.ilike.' + pattern,
          'excerpt_pt.ilike.' + pattern,
          'excerpt_en.ilike.' + pattern,
        ].join(','),
      );
    }

    const { data, error, count } = await query.range(
      offset,
      offset + limit - 1,
    );
    if (error) throw error;

    return NextResponse.json(
      {
        entries: data ?? [],
        count: count ?? 0,
        offset,
        limit,
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
        },
      },
    );
  } catch (error) {
    console.error('[PUBLIC_CHANGELOG_GET]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { error: 'Não foi possível carregar as atualizações.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability('/api/changelog', GET__unobserved);
