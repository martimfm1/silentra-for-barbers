import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { withApiObservability } from '@/lib/observability/api';

export const dynamic = 'force-dynamic';

async function GET__unobserved() {
  try {
    const database = createAdminClient();
    const { data, error } = await database
      .from('platform_changelog_entries')
      .select('slug,title_pt,title_en,excerpt_pt,excerpt_en,category,featured,published_at')
      .eq('status', 'published')
      .lte('published_at', new Date().toISOString())
      .order('featured', { ascending: false })
      .order('published_at', { ascending: false })
      .limit(60);
    if (error) throw error;
    return NextResponse.json({ entries: data ?? [] }, {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
    });
  } catch (error) {
    console.error('[PUBLIC_CHANGELOG_GET]', { error: error instanceof Error ? error.name : 'UNKNOWN' });
    return NextResponse.json({ error: 'Não foi possível carregar as atualizações.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}

export const GET = withApiObservability('/api/changelog', GET__unobserved);
