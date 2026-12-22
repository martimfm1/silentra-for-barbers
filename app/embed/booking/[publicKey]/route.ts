import { createHmac, randomBytes } from 'node:crypto';
import { createEnterpriseBookingSessionToken } from '@/lib/bookings/enterprise-integration-session';
import { createAdminClient } from '@/lib/supabase/admin';
import { getClientIp } from '@/lib/security/public-rate-limit';
import { getPublicProfileById } from '@/lib/barbershops/public-profile';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NO_STORE_REFERER_HEADERS = {
  'Cache-Control': 'no-store',
  Vary: 'Referer',
};

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character] ?? character,
  );
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ publicKey: string }> },
) {
  const { publicKey } = await params;
  if (!UUID_PATTERN.test(publicKey)) {
    return new NextResponse('Not found', {
      status: 404,
      headers: NO_STORE_REFERER_HEADERS,
    });
  }

  const admin = createAdminClient();
  const { data: integration, error } = await admin
    .from('booking_integrations')
    .select('id,barbershop_id,shop_id,allowed_origins,active,appearance')
    .eq('public_key', publicKey)
    .maybeSingle();

  if (
    error ||
    !integration ||
    !integration.active ||
    !Array.isArray(integration.allowed_origins) ||
    integration.allowed_origins.length === 0
  ) {
    return new NextResponse('Integration unavailable', {
      status: 404,
      headers: NO_STORE_REFERER_HEADERS,
    });
  }

  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32) {
    return new NextResponse('Temporarily unavailable', {
      status: 503,
      headers: NO_STORE_REFERER_HEADERS,
    });
  }
  const rateKey = createHmac('sha256', secret)
    .update(`booking-embed:${integration.id}:${getClientIp(request)}`)
    .digest('hex');
  const { data: allowed, error: rateError } = await admin.rpc(
    'consume_public_rate_limit',
    {
      p_key: rateKey,
      p_limit: 60,
      p_window_seconds: 600,
    },
  );
  if (rateError || allowed !== true) {
    return new NextResponse('Too many requests', {
      status: rateError ? 503 : 429,
      headers: { ...NO_STORE_REFERER_HEADERS, 'Retry-After': '600' },
    });
  }

  const profile = await getPublicProfileById(integration.barbershop_id);
  if (
    !profile ||
    profile.id !== integration.shop_id ||
    profile.plan !== 'enterprise'
  ) {
    return new NextResponse('Booking profile unavailable', {
      status: 404,
      headers: NO_STORE_REFERER_HEADERS,
    });
  }

  const allowedOrigins = integration.allowed_origins.filter(
    (origin: unknown): origin is string => {
      if (typeof origin !== 'string' || origin.length > 255) return false;
      try {
        const parsed = new URL(origin);
        return (
          parsed.protocol === 'https:' &&
          parsed.origin === origin &&
          !parsed.username &&
          !parsed.password
        );
      } catch {
        return false;
      }
    },
  );
  const frameAncestors = allowedOrigins.join(' ');
  if (!frameAncestors) {
    return new NextResponse('Integration unavailable', {
      status: 404,
      headers: NO_STORE_REFERER_HEADERS,
    });
  }

  // Referrer may be omitted by privacy-focused browsers. When present, reject
  // a mismatched origin; the browser-enforced frame-ancestors policy and the
  // parent postMessage handshake provide the authoritative embedding checks.
  const referer = request.headers.get('referer');
  if (referer) {
    let refererOrigin: string | null = null;
    try {
      const parsedReferer = new URL(referer);
      if (
        parsedReferer.protocol === 'https:' &&
        !parsedReferer.username &&
        !parsedReferer.password
      ) {
        refererOrigin = parsedReferer.origin;
      }
    } catch {
      refererOrigin = null;
    }
    if (!refererOrigin || !allowedOrigins.includes(refererOrigin)) {
      await admin.from('booking_integration_events').insert({
        integration_id: integration.id,
        event_type: 'security.rejected',
        outcome: 'warning',
        error_code: 'ORIGIN_NOT_ALLOWED',
      });
      return new NextResponse('Integration origin not allowed', {
        status: 404,
        headers: NO_STORE_REFERER_HEADERS,
      });
    }
  }

  const nonce = randomBytes(18).toString('base64');
  const allowedOriginsJson = JSON.stringify(allowedOrigins).replace(
    /</g,
    '\\u003c',
  );
  const safeProfileSlug = JSON.stringify(profile.slug).replace(/</g, '\\u003c');
  const appearance =
    integration.appearance && typeof integration.appearance === 'object'
      ? (integration.appearance as Record<string, unknown>)
      : {};
  const theme = ['light', 'dark', 'auto'].includes(String(appearance.mode))
    ? String(appearance.mode)
    : 'auto';
  const accentColor =
    typeof appearance.accentColor === 'string' &&
    /^#[0-9a-f]{6}$/i.test(appearance.accentColor)
      ? appearance.accentColor
      : '#10b981';
  const borderRadius =
    typeof appearance.borderRadius === 'string' &&
    /^(0|[4-9]|1[0-9]|2[0-4])px$/.test(appearance.borderRadius)
      ? appearance.borderRadius
      : '16px';
  const embedSessionToken = createEnterpriseBookingSessionToken({
    integrationId: integration.id,
    shopId: integration.shop_id,
    allowedOrigins,
    ttlSeconds: 1800,
  });
  const safeSessionToken = JSON.stringify(embedSessionToken).replace(
    /</g,
    '\\u003c',
  );
  const bookingUrl = `/barbershops/${encodeURIComponent(profile.slug)}?booking=1&integration=${encodeURIComponent(publicKey)}&embedTheme=${theme}&embedAccent=${encodeURIComponent(accentColor)}&embedRadius=${encodeURIComponent(borderRadius)}`;
  const html = `<!doctype html>
<html lang="pt-PT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>Marcação online — ${escapeHtml(profile.name)}</title>
<style>
*{box-sizing:border-box}html,body{margin:0;width:100%;min-height:100%;background:#09090b}
iframe{display:block;width:100%;height:100vh;min-height:680px;border:0;background:#09090b}
@media(max-width:600px){iframe{height:100dvh;min-height:620px}}
</style>
</head>
<body>
<iframe id="silentra-booking-frame" title="Marcação online — ${escapeHtml(profile.name)}" src="${bookingUrl}" loading="eager" referrerpolicy="strict-origin-when-cross-origin"></iframe>
<script nonce="${nonce}">
(function () {
  var bookingFrame = document.getElementById('silentra-booking-frame');
  var allowedOrigins = ${allowedOriginsJson};
  var expectedSlug = ${safeProfileSlug};
  var sessionToken = ${safeSessionToken};
  var parentHandshakeAccepted = false;
  var childReady = false;
  var innerFrameLoaded = false;
  var sessionSent = false;
  var lastHeight = 0;
  var resizeObserver = null;
  var resizeFallback = null;
  function stopResizeMonitoring() {
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    if (resizeFallback) {
      window.clearInterval(resizeFallback);
      resizeFallback = null;
    }
  }
  function deliverSession() {
    if (!parentHandshakeAccepted || !childReady || !innerFrameLoaded || sessionSent || !bookingFrame.contentWindow) return;
    sessionSent = true;
    bookingFrame.contentWindow.postMessage({ type: 'silentra:session', token: sessionToken }, window.location.origin);
  }
  function postToParent(message) {
    allowedOrigins.forEach(function (origin) {
      window.parent.postMessage(message, origin);
    });
  }
  function reportHeight() {
    try {
      var doc = bookingFrame.contentDocument;
      if (!doc) return;
      var height = Math.max(
        doc.documentElement ? doc.documentElement.scrollHeight : 0,
        doc.body ? doc.body.scrollHeight : 0
      );
      if (!Number.isFinite(height) || height < 1 || Math.abs(height - lastHeight) < 8) return;
      lastHeight = height;
      postToParent({ type: 'silentra:resize', height: Math.min(2400, Math.max(620, height)) });
    } catch (_) { /* Keep the fixed-height fallback if the nested document is unavailable. */ }
  }
  window.addEventListener('resize', reportHeight);
  bookingFrame.addEventListener('load', function () {
    stopResizeMonitoring();
    try {
      var innerDocument = bookingFrame.contentDocument;
      var heading = innerDocument && innerDocument.querySelector('h1');
      var title = innerDocument && String(innerDocument.title || '').toLowerCase();
      var headingText = heading ? String(heading.textContent || '').toLowerCase() : '';
      if ((title && /\b404\b|page not found/.test(title)) || /\b404\b|page not found/.test(headingText)) {
        postToParent({ type: 'silentra:error', code: 'booking_page_unavailable' });
        return;
      }
    } catch (_) {
      postToParent({ type: 'silentra:error', code: 'booking_page_unavailable' });
      return;
    }
    innerFrameLoaded = true;
    deliverSession();
    reportHeight();
    if (window.ResizeObserver && bookingFrame.contentDocument) {
      try {
        resizeObserver = new ResizeObserver(reportHeight);
        resizeObserver.observe(bookingFrame.contentDocument.documentElement);
        if (bookingFrame.contentDocument.body) resizeObserver.observe(bookingFrame.contentDocument.body);
      } catch (_) {
        stopResizeMonitoring();
        resizeFallback = window.setInterval(reportHeight, 1000);
      }
    } else {
      // Legacy browsers only: modern browsers are event-driven via ResizeObserver.
      resizeFallback = window.setInterval(reportHeight, 1000);
    }
  });
  window.addEventListener('message', function (event) {
    if (!event.data || typeof event.data.type !== 'string') return;
    if (event.origin === window.location.origin && event.source === bookingFrame.contentWindow && event.data.type === 'silentra:child-ready') {
      childReady = true;
      deliverSession();
      return;
    }
    if (event.source === window.parent && allowedOrigins.indexOf(event.origin) !== -1 && event.data.type === 'silentra:handshake') {
      parentHandshakeAccepted = true;
      deliverSession();
      return;
    }
    if (event.origin !== window.location.origin || event.source !== bookingFrame.contentWindow) return;
    if (event.data.type === 'silentra:session-ready' && parentHandshakeAccepted && childReady) {
      postToParent({ type: 'silentra:ready', version: '1' });
      return;
    }
    if (event.data.type === 'silentra:booking-completed' && event.data.slug === expectedSlug) {
      postToParent({ type: 'silentra:booking-completed', slug: expectedSlug });
    }
  });
})();
</script>
</body>
</html>`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; frame-src 'self'; style-src 'unsafe-inline'; frame-ancestors ${frameAncestors}; base-uri 'none'; form-action 'none'; object-src 'none'`,
      'Cache-Control': 'private, no-store, max-age=0',
      Vary: 'Referer',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
    },
  });
}
