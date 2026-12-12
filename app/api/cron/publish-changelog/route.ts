import { NextResponse } from 'next/server';
import { hasValidCronSecret } from '@/lib/security/secret-comparison';
import { createAdminClient } from '@/lib/supabase/admin';
import { withApiObservability } from '@/lib/observability/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function GET__unobserved(request: Request) {
  if (!hasValidCronSecret(request, process.env.CRON_SECRET)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const database = createAdminClient();
    const now = new Date().toISOString();
    const { data, error } = await database.from('platform_changelog_entries')
      .update({ status: 'published', published_at: now, updated_at: now })
      .eq('status', 'scheduled')
      .lte('scheduled_at', now)
      .select('id');
    if (error) throw error;
    return NextResponse.json({ ok: true, published: data?.length ?? 0 }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[CHANGELOG_PUBLISH_CRON]', { error: error instanceof Error ? error.name : 'UNKNOWN' });
    return NextResponse.json({ ok: false, error: 'Não foi possível publicar as atualizações agendadas.' }, { status: 500 });
  }
}

export const GET = withApiObservability('/api/cron/publish-changelog', GET__unobserved);
