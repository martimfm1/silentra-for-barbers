import { NextResponse } from 'next/server';
import { hasValidCronSecret } from '@/lib/security/secret-comparison';
import { createAdminClient } from '@/lib/supabase/admin';
import { withApiObservability } from '@/lib/observability/api';
import { withSentryCronMonitor } from '@/lib/observability/sentry-cron';
import { notifyPublishedChangelog } from '@/services/changelog/publish-notifications';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function GET__unobserved(request: Request) {
  if (!hasValidCronSecret(request, process.env.CRON_SECRET)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized' },
      { status: 401 },
    );
  }
  try {
    const database = createAdminClient();
    const now = new Date().toISOString();
    const { data, error } = await database
      .from('platform_changelog_entries')
      .update({ status: 'published', published_at: now, updated_at: now })
      .eq('status', 'scheduled')
      .lte('scheduled_at', now)
      .select('id,slug,title_pt,excerpt_pt,category,featured');
    if (error) throw error;
    let notificationsSent = 0;
    for (const entry of data ?? []) {
      try {
        notificationsSent += await notifyPublishedChangelog(database, entry);
      } catch (notificationError) {
        console.error('[CHANGELOG_ANNOUNCEMENT_FAILED]', {
          error:
            notificationError instanceof Error
              ? notificationError.name
              : 'UNKNOWN',
        });
      }
    }
    return NextResponse.json(
      { ok: true, published: data?.length ?? 0, notificationsSent },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error('[CHANGELOG_PUBLISH_CRON]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      {
        ok: false,
        error: 'Não foi possível publicar as atualizações agendadas.',
      },
      { status: 500 },
    );
  }
}

async function GET__monitored(request: Request) {
  if (!hasValidCronSecret(request, process.env.CRON_SECRET)) {
    return GET__unobserved(request);
  }

  return withSentryCronMonitor(
    'silentra-for-barbers-publish-changelog',
    '0 0 * * *',
    () => GET__unobserved(request),
  );
}

export const GET = withApiObservability(
  '/api/cron/publish-changelog',
  GET__monitored,
);
