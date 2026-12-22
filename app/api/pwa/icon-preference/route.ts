import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { assertSameOrigin } from '@/services/billing/http';
import { normalizePwaBrand, resolvePwaBrandAccess } from '@/lib/pwa/brand';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function GET__unobserved(request: Request) {
  try {
    const access = await resolvePwaBrandAccess(request);
    const cookieBrand = request.headers
      .get('cookie')
      ?.split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith('silentra-pwa-brand='))
      ?.slice('silentra-pwa-brand='.length);
    const requested = normalizePwaBrand(cookieBrand ?? 'barbers');
    const brand = access.canChoose ? requested : 'barbers';

    return NextResponse.json(
      { brand, plan: access.plan, canChoose: access.canChoose },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return NextResponse.json(
      { brand: 'barbers', plan: 'free', canChoose: false },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  }
}

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const access = await resolvePwaBrandAccess(request);
    const body = (await request.json().catch(() => null)) as {
      brand?: unknown;
    } | null;
    const brand = normalizePwaBrand(body?.brand);

    if (brand === 'silentra' && !access.canChoose) {
      return NextResponse.json(
        {
          error:
            'A escolha do ícone Silentra está disponível nos planos Pro e Enterprise.',
        },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const response = NextResponse.json(
      { ok: true, brand, plan: access.plan, canChoose: access.canChoose },
      { headers: { 'Cache-Control': 'no-store' } },
    );
    response.cookies.set('silentra-pwa-brand', brand, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: 'Não foi possível guardar a identidade da aplicação.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability(
  '/api/pwa/icon-preference',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/pwa/icon-preference',
  POST__unobserved,
);
