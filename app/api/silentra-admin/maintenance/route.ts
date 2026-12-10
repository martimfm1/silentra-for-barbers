import { NextResponse } from 'next/server';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { assertSameOrigin } from '@/services/billing/http';
import { withApiObservability } from '@/lib/observability/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function GET__unobserved() {
  try {
    await requirePlatformAdmin();
    const admin = createAdminClient();
    const { data, error } = await admin
      .from('platform_maintenance_notice')
      .select('enabled,title,message,starts_at,ends_at,updated_at')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return NextResponse.json({ notice: data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    console.error('[SILENTRA_ADMIN_MAINTENANCE_GET]', error);
    return NextResponse.json({ error: 'Não foi possível carregar a manutenção.' }, { status: 500 });
  }
}

async function PUT__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const context = await requirePlatformAdmin();
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const enabled = body?.enabled === true;
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    const startsAt = typeof body?.startsAt === 'string' ? new Date(body.startsAt) : null;
    const durationDays = Number(body?.durationDays);
    const durationHours = Number(body?.durationHours);

    if (title.length < 3 || title.length > 100) {
      return NextResponse.json({ error: 'O título deve ter entre 3 e 100 caracteres.' }, { status: 400 });
    }
    if (message.length < 5 || message.length > 1000) {
      return NextResponse.json({ error: 'A mensagem deve ter entre 5 e 1000 caracteres.' }, { status: 400 });
    }
    if (!startsAt || !Number.isFinite(startsAt.getTime())) {
      return NextResponse.json({ error: 'Indica uma data e hora de início válidas.' }, { status: 400 });
    }
    if (!Number.isInteger(durationDays) || durationDays < 0 || durationDays > 30 ||
        !Number.isInteger(durationHours) || durationHours < 0 || durationHours > 23 ||
        durationDays * 24 + durationHours < 1) {
      return NextResponse.json({ error: 'A duração deve ser entre 1 hora e 30 dias.' }, { status: 400 });
    }

    const endsAt = new Date(startsAt.getTime() + (durationDays * 24 + durationHours) * 60 * 60 * 1000);
    const admin = createAdminClient();
    const { data: existing, error: readError } = await admin
      .from('platform_maintenance_notice')
      .select('id')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (readError) throw readError;

    const values = {
      enabled, title, message,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      updated_at: new Date().toISOString(),
      updated_by: context.user.id,
    };
    const result = existing?.id
      ? await admin.from('platform_maintenance_notice').update(values).eq('id', existing.id).select().single()
      : await admin.from('platform_maintenance_notice').insert(values).select().single();
    if (result.error) throw result.error;

    return NextResponse.json({ ok: true, notice: result.data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    console.error('[SILENTRA_ADMIN_MAINTENANCE_PUT]', error);
    return NextResponse.json({ error: 'Não foi possível guardar a manutenção.' }, { status: 500 });
  }
}

export const GET = withApiObservability('/api/silentra-admin/maintenance', GET__unobserved);
export const PUT = withApiObservability('/api/silentra-admin/maintenance', PUT__unobserved);
