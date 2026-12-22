import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function safeDashboardHref(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (
    typeof value !== 'string' ||
    value.length > 300 ||
    (value !== '/dashboard' && !value.startsWith('/dashboard/'))
  ) {
    throw new Error('O link tem de ser um caminho interno da dashboard.');
  }
  const parsed = new URL(value, 'https://silentra.invalid');
  if (
    parsed.origin !== 'https://silentra.invalid' ||
    parsed.username ||
    parsed.password ||
    (parsed.pathname !== '/dashboard' &&
      !parsed.pathname.startsWith('/dashboard/'))
  ) {
    throw new Error('O link indicado não é válido.');
  }
  return parsed.pathname + parsed.search + parsed.hash;
}

async function GET__unobserved() {
  try {
    await requirePlatformAdmin();
    const admin = createAdminClient();
    const { data, error } = await admin
      .from('barbershops')
      .select('id,name,slug')
      .order('name', { ascending: true })
      .limit(2000);
    if (error) throw error;
    return NextResponse.json(
      {
        ok: true,
        shops: (data ?? []).map((shop) => ({
          id: shop.id,
          name: shop.name || 'Barbearia sem nome',
          slug: shop.slug,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    console.error('[SILENTRA_ADMIN_COMMUNICATIONS_GET]', error);
    return NextResponse.json(
      { error: 'Não foi possível carregar as barbearias.' },
      { status: 500 },
    );
  }
}

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    await requirePlatformAdmin();
    const body = (await request.json().catch(() => null)) as {
      title?: unknown;
      message?: unknown;
      target?: unknown;
      shopIds?: unknown;
      href?: unknown;
    } | null;

    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const message =
      typeof body?.message === 'string' ? body.message.trim() : '';
    const target = body?.target;
    const rawShopIds = Array.isArray(body?.shopIds) ? body.shopIds : [];
    if (rawShopIds.some((id) => typeof id !== 'string' || !UUID_RE.test(id))) {
      return NextResponse.json(
        { error: 'A seleção contém uma barbearia inválida.' },
        { status: 400 },
      );
    }
    const shopIds = [...new Set(rawShopIds as string[])];
    if (title.length < 3 || title.length > 100) {
      return NextResponse.json(
        { error: 'O título deve ter entre 3 e 100 caracteres.' },
        { status: 400 },
      );
    }
    if (message.length < 5 || message.length > 1200) {
      return NextResponse.json(
        { error: 'A mensagem deve ter entre 5 e 1200 caracteres.' },
        { status: 400 },
      );
    }
    if (target !== 'all' && target !== 'selected') {
      return NextResponse.json(
        { error: 'Escolhe todas as barbearias ou uma seleção específica.' },
        { status: 400 },
      );
    }
    if (target === 'selected' && (!shopIds.length || shopIds.length > 200)) {
      return NextResponse.json(
        { error: 'Seleciona entre 1 e 200 barbearias.' },
        { status: 400 },
      );
    }
    const href = safeDashboardHref(body?.href);
    const admin = createAdminClient();

    let selectedShopIds = shopIds;
    if (target === 'all') {
      const { data: shops, error } = await admin
        .from('barbershops')
        .select('id')
        .limit(2000);
      if (error) throw error;
      selectedShopIds = (shops ?? []).map((shop) => shop.id);
    } else {
      const { data: shops, error } = await admin
        .from('barbershops')
        .select('id')
        .in('id', shopIds);
      if (error) throw error;
      if ((shops ?? []).length !== shopIds.length) {
        return NextResponse.json(
          { error: 'Uma ou mais barbearias selecionadas já não existem.' },
          { status: 400 },
        );
      }
    }

    if (!selectedShopIds.length) {
      return NextResponse.json({
        ok: true,
        sent: 0,
        shops: 0,
        message: 'Não existem barbearias para receber o comunicado.',
      });
    }

    const recipients: Array<{ id: string; barbershop_id: string }> = [];
    for (let offset = 0; offset < selectedShopIds.length; offset += 100) {
      const chunk = selectedShopIds.slice(offset, offset + 100);
      const { data: users, error } = await admin
        .from('users')
        .select('id,barbershop_id')
        .in('barbershop_id', chunk)
        .neq('role', 'client')
        .not('barbershop_id', 'is', null);
      if (error) throw error;
      for (const user of users ?? []) {
        if (user.barbershop_id)
          recipients.push({ id: user.id, barbershop_id: user.barbershop_id });
      }
    }

    if (recipients.length > 12000) {
      return NextResponse.json(
        {
          error:
            'O envio ultrapassa o limite seguro de destinatários. Seleciona menos barbearias.',
        },
        { status: 413 },
      );
    }

    const rows = recipients.map((recipient) => ({
      barbershop_id: recipient.barbershop_id,
      recipient_user_id: recipient.id,
      type: 'platform.announcement',
      metadata: {
        title,
        description: message,
        href,
        category: 'platform',
        sentAt: new Date().toISOString(),
      },
    }));

    let inserted = 0;
    for (let offset = 0; offset < rows.length; offset += 500) {
      const { error } = await admin
        .from('dashboard_notifications')
        .insert(rows.slice(offset, offset + 500));
      if (error) throw error;
      inserted += Math.min(500, rows.length - offset);
    }

    return NextResponse.json(
      {
        ok: true,
        sent: inserted,
        shops: selectedShopIds.length,
        message: `Comunicado enviado a ${inserted} utilizadores de ${selectedShopIds.length} barbearias.`,
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    if (error instanceof Error && error.message.includes('link')) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error('[SILENTRA_ADMIN_COMMUNICATIONS_POST]', error);
    return NextResponse.json(
      { error: 'Não foi possível enviar o comunicado.' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/communications',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/silentra-admin/communications',
  POST__unobserved,
);
