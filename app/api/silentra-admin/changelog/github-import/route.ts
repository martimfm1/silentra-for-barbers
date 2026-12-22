import { NextResponse } from 'next/server';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';
import { withApiObservability } from '@/lib/observability/api';
import { importMergedPullRequestChangelogDrafts } from '@/services/changelog/github-import';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const context = await requirePlatformAdmin();
    const result = await importMergedPullRequestChangelogDrafts(
      context.user.id,
    );
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    console.error('[ADMIN_CHANGELOG_GITHUB_IMPORT]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { error: 'Não foi possível importar os PRs do GitHub.' },
      { status: 500 },
    );
  }
}

export const POST = withApiObservability(
  '/api/silentra-admin/changelog/github-import',
  POST__unobserved,
);
