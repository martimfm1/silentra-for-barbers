import { NextResponse } from 'next/server';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { assertSameOrigin } from '@/services/billing/http';
import { withApiObservability } from '@/lib/observability/api';
import { invalidatePlatformMaintenanceCache } from '@/lib/internal/platform-maintenance';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEFAULT_CONTACT_URL = 'mailto:support@silentra.me';
const MAX_MAINTENANCE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

async function GET__unobserved() {
  try {
    await requirePlatformAdmin();
    const admin = createAdminClient();

    // The database scheduler is also invoked on reads as a safe fallback.
    // The pg_cron job in the migration is the primary minute-level scheduler.
    const { error: scheduleError } = await admin.rpc(
      'process_platform_maintenance_schedule',
    );
    if (scheduleError) throw scheduleError;

    const [
      { data: notice, error: noticeError },
      { data: audit, error: auditError },
    ] = await Promise.all([
      admin
        .from('platform_maintenance_notice')
        .select(
          'id,enabled,title,message,starts_at,ends_at,contact_url,auto_disable,updated_at,updated_by,activated_at,activated_by,deactivated_at,deactivated_by',
        )
        .eq('singleton', true)
        .maybeSingle(),
      admin
        .from('platform_maintenance_audit')
        .select('id,action,actor_id,created_at,details')
        .order('created_at', { ascending: false })
        .limit(10),
    ]);

    if (noticeError) throw noticeError;
    if (auditError) throw auditError;

    return NextResponse.json(
      { notice, audit: audit ?? [] },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    console.error('[SILENTRA_ADMIN_MAINTENANCE_GET]', error);
    return NextResponse.json(
      { error: 'Não foi possível carregar a manutenção.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

async function PUT__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const context = await requirePlatformAdmin();
    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;

    const mode = body?.mode;
    if (mode !== 'off' && mode !== 'immediate' && mode !== 'scheduled') {
      return NextResponse.json(
        { error: 'Escolhe um estado de manutenção válido.' },
        { status: 400 },
      );
    }

    const enabled = mode !== 'off';
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const message =
      typeof body?.message === 'string' ? body.message.trim() : '';
    const contactUrl =
      typeof body?.contactUrl === 'string' && body.contactUrl.trim()
        ? body.contactUrl.trim()
        : DEFAULT_CONTACT_URL;
    const autoDisable = body?.autoDisable === true;

    if (title.length < 3 || title.length > 100) {
      return NextResponse.json(
        { error: 'O título deve ter entre 3 e 100 caracteres.' },
        { status: 400 },
      );
    }
    if (message.length < 5 || message.length > 1000) {
      return NextResponse.json(
        { error: 'A mensagem deve ter entre 5 e 1000 caracteres.' },
        { status: 400 },
      );
    }
    if (contactUrl.length > 500) {
      return NextResponse.json(
        { error: 'O link de contacto não pode exceder 500 caracteres.' },
        { status: 400 },
      );
    }

    let parsedContactUrl: URL;
    try {
      parsedContactUrl = new URL(contactUrl);
    } catch {
      return NextResponse.json(
        { error: 'Indica um link de contacto válido (https:// ou mailto:).' },
        { status: 400 },
      );
    }
    if (
      parsedContactUrl.protocol !== 'https:' &&
      parsedContactUrl.protocol !== 'mailto:'
    ) {
      return NextResponse.json(
        { error: 'O link de contacto só pode usar https:// ou mailto:.' },
        { status: 400 },
      );
    }

    const requestedStartsAt =
      typeof body?.startsAt === 'string' ? new Date(body.startsAt) : null;
    const endsAt =
      typeof body?.endsAt === 'string' ? new Date(body.endsAt) : null;
    const startsAt = mode === 'immediate' ? new Date() : requestedStartsAt;

    if (!startsAt || !Number.isFinite(startsAt.getTime())) {
      return NextResponse.json(
        { error: 'Indica uma data e hora de início válidas.' },
        { status: 400 },
      );
    }
    if (!endsAt || !Number.isFinite(endsAt.getTime())) {
      return NextResponse.json(
        { error: 'Indica uma data e hora de fim válidas.' },
        { status: 400 },
      );
    }
    if (endsAt.getTime() <= startsAt.getTime()) {
      return NextResponse.json(
        { error: 'A hora de fim tem de ser posterior à hora de início.' },
        { status: 400 },
      );
    }
    if (endsAt.getTime() - startsAt.getTime() > MAX_MAINTENANCE_WINDOW_MS) {
      return NextResponse.json(
        { error: 'O intervalo de manutenção não pode exceder 30 dias.' },
        { status: 400 },
      );
    }
    if (mode === 'scheduled' && startsAt.getTime() <= Date.now()) {
      return NextResponse.json(
        {
          error:
            'O início agendado tem de estar no futuro. Para começar já, escolhe “Ativar agora”.',
        },
        { status: 400 },
      );
    }

    const admin = context.admin;
    const { data, error } = await admin.rpc('set_platform_maintenance', {
      p_enabled: enabled,
      p_title: title,
      p_message: message,
      p_starts_at: startsAt.toISOString(),
      p_ends_at: endsAt.toISOString(),
      p_contact_url: contactUrl,
      p_auto_disable: autoDisable,
      p_actor_id: context.user.id,
    });

    if (error) throw error;
    invalidatePlatformMaintenanceCache();

    return NextResponse.json(
      { ok: true, notice: data },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    console.error('[SILENTRA_ADMIN_MAINTENANCE_PUT]', error);
    return NextResponse.json(
      { error: 'Não foi possível guardar a manutenção.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/maintenance',
  GET__unobserved,
);
export const PUT = withApiObservability(
  '/api/silentra-admin/maintenance',
  PUT__unobserved,
);
