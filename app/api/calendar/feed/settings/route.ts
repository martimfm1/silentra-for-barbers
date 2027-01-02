import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { getMemberAgendaAccess } from '@/lib/calendar/agenda-access';
import { createBarbershopCalendarFeedToken } from '@/lib/calendar/feed-token';
import { getPublicAppUrl } from '@/lib/email/calendar-link';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const AGENDA_ROLES = [
  'owner',
  'admin',
  'manager',
  'barber',
  'receptionist',
  'staff',
] as const;

type ContextResult =
  | {
      ok: true;
      tenant: Extract<
        Awaited<ReturnType<typeof requireTenantAuthorization>>,
        { ok: true }
      >;
      shop: {
        calendar_feed_enabled: boolean;
        calendar_feed_version: number;
      };
    }
  | { ok: false; status: number; message: string };

async function getAuthorizedContext(request: Request): Promise<ContextResult> {
  const tenant = await requireTenantAuthorization(request, AGENDA_ROLES);
  if (!tenant.ok) {
    return {
      ok: false,
      status: tenant.status,
      message:
        tenant.status === 401
          ? 'Não autenticado.'
          : 'Sem permissão para consultar a agenda.',
    };
  }

  const access = await getMemberAgendaAccess(
    tenant.admin,
    tenant.barbershopId,
    tenant.userId,
  );
  if (access !== 'allowed') {
    return access === 'unavailable'
      ? {
          ok: false,
          status: 503,
          message: 'Não foi possível validar as permissões da agenda.',
        }
      : {
          ok: false,
          status: 403,
          message: 'Não tem permissão para sincronizar a agenda.',
        };
  }

  const { data: shop, error: shopError } = await tenant.admin
    .from('barbershops')
    .select('calendar_feed_enabled,calendar_feed_version')
    .eq('id', tenant.barbershopId)
    .maybeSingle();

  if (shopError || !shop) {
    console.error(
      '[CALENDAR_FEED_SETTINGS_READ_ERROR]',
      shopError?.code ?? 'BARBERSHOP_NOT_FOUND',
    );
    return {
      ok: false,
      status: 503,
      message: 'Não foi possível carregar as definições de sincronização.',
    };
  }

  return {
    ok: true,
    tenant,
    shop: {
      calendar_feed_enabled: shop.calendar_feed_enabled === true,
      calendar_feed_version: Number(shop.calendar_feed_version ?? 1),
    },
  };
}

function buildFeedUrl(
  barbershopId: string,
  version: number,
  userId: string,
): string {
  const url = new URL('/api/calendar/feed', getPublicAppUrl());
  url.searchParams.set(
    'token',
    createBarbershopCalendarFeedToken(barbershopId, version, userId),
  );
  return url.toString();
}

async function GET__unobserved(request: Request) {
  const context = await getAuthorizedContext(request);
  if (!context.ok) {
    return NextResponse.json(
      { error: context.message },
      { status: context.status, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(
    {
      enabled: context.shop.calendar_feed_enabled,
      feedUrl: context.shop.calendar_feed_enabled
        ? buildFeedUrl(
            context.tenant.barbershopId,
            context.shop.calendar_feed_version,
            context.tenant.userId,
          )
        : null,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
  } catch {
    return NextResponse.json(
      { error: 'A origem do pedido não pôde ser validada.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const context = await getAuthorizedContext(request);
  if (!context.ok) {
    return NextResponse.json(
      { error: context.message },
      { status: context.status, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const nextVersion = context.shop.calendar_feed_version + 1;
  const { data: updated, error } = await context.tenant.admin
    .from('barbershops')
    .update({
      calendar_feed_enabled: true,
      calendar_feed_version: nextVersion,
    })
    .eq('id', context.tenant.barbershopId)
    .eq('calendar_feed_version', context.shop.calendar_feed_version)
    .select('calendar_feed_enabled,calendar_feed_version')
    .maybeSingle();

  if (error || !updated) {
    console.error(
      '[CALENDAR_FEED_SETTINGS_ROTATE_ERROR]',
      error?.code ?? 'CONCURRENT_UPDATE',
    );
    return NextResponse.json(
      { error: 'Não foi possível gerar o link da agenda. Tenta novamente.' },
      { status: error ? 503 : 409, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(
    {
      enabled: true,
      feedUrl: buildFeedUrl(
        context.tenant.barbershopId,
        Number(updated.calendar_feed_version),
        context.tenant.userId,
      ),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

async function DELETE__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
  } catch {
    return NextResponse.json(
      { error: 'A origem do pedido não pôde ser validada.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const context = await getAuthorizedContext(request);
  if (!context.ok) {
    return NextResponse.json(
      { error: context.message },
      { status: context.status, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const nextVersion = context.shop.calendar_feed_version + 1;
  const { data: updated, error } = await context.tenant.admin
    .from('barbershops')
    .update({
      calendar_feed_enabled: false,
      calendar_feed_version: nextVersion,
    })
    .eq('id', context.tenant.barbershopId)
    .eq('calendar_feed_version', context.shop.calendar_feed_version)
    .select('id')
    .maybeSingle();

  if (error || !updated) {
    console.error(
      '[CALENDAR_FEED_SETTINGS_DISABLE_ERROR]',
      error?.code ?? 'CONCURRENT_UPDATE',
    );
    return NextResponse.json(
      { error: 'Não foi possível desativar a sincronização.' },
      { status: error ? 503 : 409, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(
    { enabled: false, feedUrl: null },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export const GET = withApiObservability(
  '/api/calendar/feed/settings',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/calendar/feed/settings',
  POST__unobserved,
);
export const DELETE = withApiObservability(
  '/api/calendar/feed/settings',
  DELETE__unobserved,
);
