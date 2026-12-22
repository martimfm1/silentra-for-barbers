import { NextResponse } from 'next/server';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';
import { withApiObservability } from '@/lib/observability/api';
import { notifyPublishedChangelog } from '@/services/changelog/publish-notifications';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CATEGORIES = [
  'feature',
  'improvement',
  'fix',
  'security',
  'announcement',
] as const;
const STATUSES = ['draft', 'scheduled', 'published', 'archived'] as const;
type Category = (typeof CATEGORIES)[number];
type Status = (typeof STATUSES)[number];

function cleanText(value: unknown, min: number, max: number) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length >= min && text.length <= max ? text : null;
}

function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 90);
}

function validDate(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

async function GET__unobserved() {
  try {
    await requirePlatformAdmin();
    const { data, error } = await (
      await import('@/lib/supabase/admin')
    )
      .createAdminClient()
      .from('platform_changelog_entries')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return NextResponse.json(
      { entries: data ?? [] },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    console.error('[ADMIN_CHANGELOG_GET]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { error: 'Não foi possível carregar as atualizações.' },
      { status: 500 },
    );
  }
}

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const context = await requirePlatformAdmin();
    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    const titlePt = cleanText(body?.title_pt, 3, 140);
    const excerptPt = cleanText(body?.excerpt_pt, 5, 280);
    const contentPt = cleanText(body?.content_pt, 10, 12000);
    const category = body?.category as Category;
    const status = body?.status as Status;
    const titleEn =
      body?.title_en === '' ? null : cleanText(body?.title_en, 3, 140);
    const excerptEn =
      body?.excerpt_en === '' ? null : cleanText(body?.excerpt_en, 5, 280);
    const contentEn =
      body?.content_en === '' ? null : cleanText(body?.content_en, 10, 12000);
    if (
      !titlePt ||
      !excerptPt ||
      !contentPt ||
      !CATEGORIES.includes(category) ||
      !STATUSES.includes(status)
    ) {
      return NextResponse.json(
        {
          error:
            'Preenche o título, resumo e conteúdo em português e escolhe uma categoria e estado válidos.',
        },
        { status: 400 },
      );
    }
    const requestedSlug =
      typeof body?.slug === 'string' ? slugify(body.slug) : '';
    const slug = requestedSlug || slugify(titlePt);
    if (!slug)
      return NextResponse.json(
        { error: 'O endereço da atualização é inválido.' },
        { status: 400 },
      );
    const scheduledAt = validDate(body?.scheduled_at);
    if (status === 'scheduled' && !scheduledAt)
      return NextResponse.json(
        { error: 'Indica uma data válida para a publicação agendada.' },
        { status: 400 },
      );
    const now = new Date().toISOString();
    const database = context.admin;
    const { data, error } = await database
      .from('platform_changelog_entries')
      .insert({
        slug,
        title_pt: titlePt,
        title_en: titleEn,
        excerpt_pt: excerptPt,
        excerpt_en: excerptEn,
        content_pt: contentPt,
        content_en: contentEn,
        category,
        status,
        featured: body?.featured === true,
        scheduled_at: status === 'scheduled' ? scheduledAt : null,
        published_at: status === 'published' ? now : null,
        created_by: context.user.id,
        updated_by: context.user.id,
      })
      .select('*')
      .single();
    if (error) {
      if (error.code === '23505')
        return NextResponse.json(
          { error: 'Já existe uma atualização com este endereço ou commit.' },
          { status: 409 },
        );
      throw error;
    }
    let notificationsSent = 0;
    if (status === 'published') {
      try {
        notificationsSent = await notifyPublishedChangelog(database, data);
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
      { ok: true, entry: data, notificationsSent },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    console.error('[ADMIN_CHANGELOG_POST]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { error: 'Não foi possível criar a atualização.' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/changelog',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/silentra-admin/changelog',
  POST__unobserved,
);
