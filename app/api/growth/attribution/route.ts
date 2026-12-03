import { NextResponse, type NextRequest } from 'next/server';
import { createHash, randomUUID } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { parseCookieConsent, COOKIE_CONSENT_COOKIE } from '@/lib/privacy/cookie-consent';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VISITOR_COOKIE = 'silentra_growth_visitor';
const MAX_AGE = 60 * 60 * 24 * 180;
const TOUCH_KEYS = ['source', 'medium', 'campaign', 'content', 'term', 'referrer', 'landingPath', 'capturedAt'] as const;

type Touch = Record<(typeof TOUCH_KEYS)[number], string | null>;

function validTouch(value: unknown): value is Touch {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return TOUCH_KEYS.every((key) =>
    key === 'capturedAt'
      ? typeof record[key] === 'string' && !Number.isNaN(Date.parse(record[key] as string))
      : record[key] === null || (typeof record[key] === 'string' && (record[key] as string).length <= 300),
  );
}

function consentAllowsMarketing(request: NextRequest) {
  return parseCookieConsent(request.cookies.get(COOKIE_CONSENT_COOKIE)?.value)?.marketing === true;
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
    return NextResponse.json({ ok: false, reason: 'consent_required' }, { status: 403 });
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
  if (!validTouch(input.firstTouch) || !validTouch(input.lastTouch)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const visitorId = request.cookies.get(VISITOR_COOKIE)?.value ?? randomUUID();
  if (!/^[0-9a-f-]{36}$/i.test(visitorId)) {
    return NextResponse.json({ ok: false }, { status: 400 });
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

  const firstTouch = existing?.first_touch ?? input.firstTouch;
  const values = {
    anonymous_id: visitorId,
    first_touch: firstTouch,
    last_touch: input.lastTouch,
    first_landed_at: firstTouch.capturedAt ?? input.firstTouch.capturedAt,
    last_touched_at: input.lastTouch.capturedAt,
    updated_at: new Date().toISOString(),
  };

  const result = existing
    ? await admin.from('growth_attributions').update(values).eq('id', existing.id)
    : await admin.from('growth_attributions').insert(values);

  if (result.error) {
    console.error('[GROWTH_ATTRIBUTION_WRITE]', result.error.code);
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  const response = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  response.cookies.set(VISITOR_COOKIE, visitorId, {
    httpOnly: true,
    secure: request.nextUrl.protocol === 'https:',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE,
  });
  return response;
}
