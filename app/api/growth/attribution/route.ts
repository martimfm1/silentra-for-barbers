import { NextResponse, type NextRequest } from 'next/server';
import { randomUUID } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { consumePublicRateLimit } from '@/lib/security/public-rate-limit';
import {
  COOKIE_CONSENT_COOKIE,
  parseCookieConsent,
} from '@/lib/privacy/cookie-consent';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VISITOR_COOKIE = 'silentra_growth_visitor';
const MAX_AGE = 60 * 60 * 24 * 180;
const GROWTH_ATTRIBUTION_RATE_LIMIT = 20;
const GROWTH_ATTRIBUTION_RATE_WINDOW_SECONDS = 60 * 60;
const TOUCH_KEYS = [
  'source',
  'medium',
  'campaign',
  'content',
  'term',
  'referrer',
  'landingPath',
  'capturedAt',
] as const;

type Touch = Record<(typeof TOUCH_KEYS)[number], string | null>;

function normalizeTouch(value: unknown): Touch | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const capturedAtMs =
    typeof record.capturedAt === 'string'
      ? Date.parse(record.capturedAt)
      : Number.NaN;
  const now = Date.now();
  if (
    !Number.isFinite(capturedAtMs) ||
    capturedAtMs > now + 5 * 60_000 ||
    capturedAtMs < now - MAX_AGE * 1000
  )
    return null;

  const clean = (key: string, max: number): string | null => {
    const item = record[key];
    if (item === null || item === undefined || item === '') return null;
    if (typeof item !== 'string' || item.length > max) return null;
    return item;
  };

  const landingPath = clean('landingPath', 300);
  if (
    !landingPath?.startsWith('/') ||
    landingPath.includes('?') ||
    landingPath.includes('#')
  ) {
    return null;
  }

  return {
    source: clean('source', 160),
    medium: clean('medium', 160),
    campaign: clean('campaign', 160),
    content: clean('content', 160),
    term: clean('term', 160),
    referrer: clean('referrer', 200),
    landingPath,
    capturedAt: new Date(capturedAtMs).toISOString(),
  };
}

function consentAllowsMarketing(request: NextRequest) {
  return (
    parseCookieConsent(request.cookies.get(COOKIE_CONSENT_COOKIE)?.value)
      ?.marketing === true
  );
}

function sameOrigin(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).origin === request.nextUrl.origin;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false }, { status: 403 });
  }
  if (!consentAllowsMarketing(request)) {
    return NextResponse.json(
      { ok: false, reason: 'consent_required' },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const firstTouch = normalizeTouch(input.firstTouch);
  const lastTouch = normalizeTouch(input.lastTouch);
  if (!firstTouch || !lastTouch) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const visitorId = request.cookies.get(VISITOR_COOKIE)?.value ?? randomUUID();
  if (!/^[0-9a-f-]{36}$/i.test(visitorId)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  let rateLimitAllowed = false;
  try {
    rateLimitAllowed = await consumePublicRateLimit(
      request,
      'growth-attribution',
      visitorId,
      GROWTH_ATTRIBUTION_RATE_LIMIT,
      GROWTH_ATTRIBUTION_RATE_WINDOW_SECONDS,
    );
  } catch {
    return NextResponse.json(
      { ok: false },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  if (!rateLimitAllowed) {
    return NextResponse.json(
      { ok: false, reason: 'rate_limited' },
      {
        status: 429,
        headers: {
          'Cache-Control': 'no-store',
          'Retry-After': String(GROWTH_ATTRIBUTION_RATE_WINDOW_SECONDS),
        },
      },
    );
  }

  const admin = createAdminClient();
  const { data: existing, error: lookupError } = await admin
    .from('growth_attributions')
    .select('id, first_touch')
    .eq('anonymous_id', visitorId)
    .maybeSingle();

  if (lookupError) {
    console.error('[GROWTH_ATTRIBUTION_LOOKUP]', lookupError.code);
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  const preservedFirstTouch =
    (existing?.first_touch as Touch | null) ?? firstTouch;
  const values = {
    anonymous_id: visitorId,
    first_touch: preservedFirstTouch,
    last_touch: lastTouch,
    first_landed_at: preservedFirstTouch.capturedAt ?? firstTouch.capturedAt,
    last_touched_at: lastTouch.capturedAt,
    updated_at: new Date().toISOString(),
  };

  const result = existing
    ? await admin
        .from('growth_attributions')
        .update(values)
        .eq('id', existing.id)
    : await admin.from('growth_attributions').insert(values);

  if (result.error) {
    console.error('[GROWTH_ATTRIBUTION_WRITE]', result.error.code);
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  const response = NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store' } },
  );
  response.cookies.set(VISITOR_COOKIE, visitorId, {
    httpOnly: true,
    secure: request.nextUrl.protocol === 'https:',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE,
  });
  return response;
}

/** Expire the visitor identifier when marketing consent is withdrawn. */
export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false }, { status: 403 });
  }

  const response = NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store' } },
  );
  response.cookies.set(VISITOR_COOKIE, '', {
    httpOnly: true,
    secure: request.nextUrl.protocol === 'https:',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}
