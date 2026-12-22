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

function textValue(value: unknown, min: number, max: number) {
  if (typeof value !== 'string') return null;
  const result = value.trim();
  return result.length >= min && result.length <= max ? result : null;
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

async function PATCH__unobserved(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const adminContext = await requirePlatformAdmin();
    const { id } = await context.params;
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        id,
      )
    )
      return NextResponse.json(
        { error: 'Identificador inválido.' },
        { status: 400 },
      );
    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    const titlePt = textValue(body?.title_pt, 3, 140);
    const excerptPt = textValue(body?.excerpt_pt, 5, 280);
    const contentPt = textValue(body?.content_pt, 10, 12000);
    const category = body?.category as (typeof CATEGORIES)[number];
    const status = body?.status as (typeof STATUSES)[number];
    const scheduledAt =
      typeof body?.scheduled_at === 'string' &&
      Number.isFinite(new Date(body.scheduled_at).getTime())
        ? new Date(body.scheduled_at).toISOString()
        : null;
    if (
      !titlePt ||
      !excerptPt ||
      !contentPt ||
      !CATEGORIES.includes(category) ||
      !STATUSES.includes(status)
    )
      return NextResponse.json(
        { error: 'Os campos obrigatórios ou o estado não são válidos.' },
        { status: 400 },
      );
    if (status === 'scheduled' && !scheduledAt)
      return NextResponse.json(
        { error: 'Indica uma data válida para a publicação agendada.' },
        { status: 400 },
      );
    const { data: current, error: readError } = await adminContext.admin
      .from('platform_changelog_entries')
      .select('published_at,status')
      .eq('id', id)
      .maybeSingle();
    if (readError) throw readError;
    if (!current)
      return NextResponse.json(
        { error: 'Atualização não encontrada.' },
        { status: 404 },
      );
    const now = new Date().toISOString();
    const values = {
      slug: slugify(
        typeof body?.slug === 'string' && body.slug.trim()
          ? body.slug
          : titlePt,
      ),
      title_pt: titlePt,
      title_en:
        typeof body?.title_en === 'string'
          ? body.title_en.trim().slice(0, 140) || null
          : null,
      excerpt_pt: excerptPt,
      excerpt_en:
        typeof body?.excerpt_en === 'string'
          ? body.excerpt_en.trim().slice(0, 280) || null
          : null,
      content_pt: contentPt,
      content_en:
        typeof body?.content_en === 'string'
          ? body.content_en.trim().slice(0, 12000) || null
          : null,
      category,
      status,
      featured: body?.featured === true,
      scheduled_at: status === 'scheduled' ? scheduledAt : null,
      published_at:
        status === 'published' ? (current.published_at ?? now) : null,
      updated_by: adminContext.user.id,
      updated_at: now,
    };
    const { data, error } = await adminContext.admin
      .from('platform_changelog_entries')
      .update(values)
      .eq('id', id)
      .select('*')
      .single();
    if (error) {
      if (error.code === '23505')
        return NextResponse.json(
          { error: 'Já existe uma atualização com este endereço.' },
          { status: 409 },
        );
      throw error;
    }
    let notificationsSent = 0;
    if (status === 'published' && current.status !== 'published') {
      try {
        notificationsSent = await notifyPublishedChangelog(
          adminContext.admin,
          data,
        );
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
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    console.error('[ADMIN_CHANGELOG_PATCH]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { error: 'Não foi possível atualizar a publicação.' },
      { status: 500 },
    );
  }
}

async function DELETE__unobserved(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const adminContext = await requirePlatformAdmin();
    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id))
      return NextResponse.json(
        { error: 'Identificador inválido.' },
        { status: 400 },
      );
    const { error } = await adminContext.admin
      .from('platform_changelog_entries')
      .update({
        status: 'archived',
        updated_at: new Date().toISOString(),
        updated_by: adminContext.user.id,
      })
      .eq('id', id);
    if (error) throw error;
    return NextResponse.json(
      { ok: true },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    console.error('[ADMIN_CHANGELOG_ARCHIVE]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { error: 'Não foi possível arquivar a atualização.' },
      { status: 500 },
    );
  }
}

export const PATCH = withApiObservability(
  '/api/silentra-admin/changelog/[id]',
  PATCH__unobserved,
);
export const DELETE = withApiObservability(
  '/api/silentra-admin/changelog/[id]',
  DELETE__unobserved,
);
