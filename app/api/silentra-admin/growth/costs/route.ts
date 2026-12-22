import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CATEGORIES = new Set([
  'paid_ads',
  'agency',
  'software',
  'influencer',
  'partnership',
  'sales_time',
  'outreach',
  'event',
  'other',
]);
const ALLOCATION_METHODS = new Set(['direct', 'shared', 'estimated']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CHANNEL_RE = /^[a-z0-9][a-z0-9._-]{0,59}$/;

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { ok: false, error: message },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

async function GET__unobserved(request: Request) {
  try {
    const { admin } = await requirePlatformAdmin();
    const url = new URL(request.url);
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    const channel = url.searchParams.get('channel');
    const rawLimit = Number(url.searchParams.get('limit') ?? 100);
    const limit = Number.isInteger(rawLimit)
      ? Math.max(1, Math.min(rawLimit, 250))
      : 100;

    if ((from && !DATE_RE.test(from)) || (to && !DATE_RE.test(to))) {
      return jsonError('Intervalo de datas inválido.', 400);
    }
    if (from && to && from > to) {
      return jsonError(
        'A data inicial não pode ser posterior à data final.',
        400,
      );
    }

    let query = admin
      .from('growth_marketing_costs')
      .select(
        'id,channel,campaign,cost_category,amount_minor,currency,occurred_on,allocation_method,notes,created_at,updated_at',
      )
      .order('occurred_on', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit);
    if (from) query = query.gte('occurred_on', from);
    if (to) query = query.lte('occurred_on', to);
    if (channel) query = query.eq('channel', channel);

    const { data, error } = await query;
    if (error) throw error;

    const rows = data ?? [];
    const totals = rows.reduce(
      (acc, row) => {
        const currency = row.currency.trim().toUpperCase();
        acc[currency] = (acc[currency] ?? 0) + Number(row.amount_minor);
        return acc;
      },
      {} as Record<string, number>,
    );

    return NextResponse.json(
      { ok: true, costs: rows, totalsMinor: totals, limit },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return jsonError('Not found', 404);
    }
    console.error('[SILENTRA_GROWTH_COSTS_GET_FAILED]', {
      error: error instanceof Error ? error.message : 'UNKNOWN',
    });
    return jsonError('Não foi possível carregar os custos de aquisição.', 500);
  }
}

async function POST__unobserved(request: Request) {
  try {
    const { admin, user } = await requirePlatformAdmin();
    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonError('Pedido inválido.', 400);
    }

    const channel =
      typeof body.channel === 'string' ? body.channel.trim().toLowerCase() : '';
    const campaign =
      typeof body.campaign === 'string' ? body.campaign.trim() : null;
    const costCategory =
      typeof body.costCategory === 'string' ? body.costCategory : '';
    const amountMinor = body.amountMinor;
    const currency =
      typeof body.currency === 'string'
        ? body.currency.trim().toUpperCase()
        : 'EUR';
    const occurredOn =
      typeof body.occurredOn === 'string' ? body.occurredOn : '';
    const allocationMethod =
      typeof body.allocationMethod === 'string'
        ? body.allocationMethod
        : 'direct';
    const notes = typeof body.notes === 'string' ? body.notes.trim() : null;

    if (!CHANNEL_RE.test(channel)) {
      return jsonError('Indica um canal válido (máximo 60 caracteres).', 400);
    }
    if (!CATEGORIES.has(costCategory)) {
      return jsonError('Categoria de custo inválida.', 400);
    }
    if (
      typeof amountMinor !== 'number' ||
      !Number.isSafeInteger(amountMinor) ||
      amountMinor < 0 ||
      amountMinor > 100_000_000_000
    ) {
      return jsonError(
        'O valor deve ser indicado em cêntimos e ser válido.',
        400,
      );
    }
    if (!/^[A-Z]{3}$/.test(currency)) {
      return jsonError('Código de moeda inválido.', 400);
    }
    if (!DATE_RE.test(occurredOn)) {
      return jsonError('Indica uma data válida no formato AAAA-MM-DD.', 400);
    }
    const parsedDate = new Date(`${occurredOn}T00:00:00.000Z`);
    if (
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== occurredOn
    ) {
      return jsonError('A data indicada não existe.', 400);
    }
    if (!ALLOCATION_METHODS.has(allocationMethod)) {
      return jsonError('Método de imputação inválido.', 400);
    }
    if (campaign && campaign.length > 120) {
      return jsonError('O nome da campanha é demasiado longo.', 400);
    }
    if (notes && notes.length > 1000) {
      return jsonError('As notas não podem exceder 1000 caracteres.', 400);
    }

    const { data, error } = await admin
      .from('growth_marketing_costs')
      .insert({
        channel,
        campaign: campaign || null,
        cost_category: costCategory,
        amount_minor: amountMinor,
        currency,
        occurred_on: occurredOn,
        allocation_method: allocationMethod,
        notes: notes || null,
        created_by: user.id,
      })
      .select(
        'id,channel,campaign,cost_category,amount_minor,currency,occurred_on,allocation_method,notes,created_at,updated_at',
      )
      .single();

    if (error) throw error;
    return NextResponse.json(
      { ok: true, cost: data },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return jsonError('Not found', 404);
    }
    console.error('[SILENTRA_GROWTH_COSTS_POST_FAILED]', {
      error: error instanceof Error ? error.message : 'UNKNOWN',
    });
    return jsonError('Não foi possível registar o custo de aquisição.', 500);
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/growth/costs',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/silentra-admin/growth/costs',
  POST__unobserved,
);
