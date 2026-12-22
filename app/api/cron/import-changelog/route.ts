import { NextResponse } from 'next/server';
import { hasValidCronSecret } from '@/lib/security/secret-comparison';
import { withApiObservability } from '@/lib/observability/api';
import { importMergedPullRequestChangelogDrafts } from '@/services/changelog/github-import';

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
    const result = await importMergedPullRequestChangelogDrafts();
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error('[CHANGELOG_IMPORT_CRON]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      {
        ok: false,
        error: 'Não foi possível importar os PRs para o Changelog.',
      },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/cron/import-changelog',
  GET__unobserved,
);
