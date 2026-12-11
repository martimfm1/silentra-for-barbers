export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HOP_BY_HOP_HEADERS = [
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'content-length',
  'set-cookie',
] as const;

function getInternalOrigin(request: Request): string {
  const vercelHost = process.env.VERCEL_URL?.trim();
  const configuredOrigin =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim();

  const candidate = vercelHost
    ? `https://${vercelHost}`
    : configuredOrigin || new URL(request.url).origin;
  const parsed = new URL(candidate);

  if (
    !['https:', 'http:'].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password
  ) {
    throw new Error('Invalid internal booking origin configuration.');
  }

  return parsed.origin;
}

function appendVary(current: string | null, required: string): string {
  const values = (current ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  if (values.includes('*')) return '*';

  const seen = new Set(values.map((value) => value.toLowerCase()));
  if (!seen.has(required.toLowerCase())) values.push(required);
  return values.join(', ');
}

function failureResponse(status: number, message: string): Response {
  return new Response(message, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'Content-Type': 'text/plain; charset=utf-8',
      Vary: 'Referer',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/**
 * The public booking page is an App Router page. Next.js currently replaces
 * custom Vary values on App Page responses with its own RSC dimensions.
 * Proxy it through this Route Handler so the final HTML response can merge
 * Referer into Vary after the page has applied its tenant allowlist and CSP.
 *
 * The upstream page remains the source of truth for Referer authorization:
 * this handler forwards the browser Referer unchanged and never bypasses the
 * page's tenant-specific origin check.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) {
    return failureResponse(404, 'Not found');
  }

  try {
    const target = new URL(
      `/barbershops/${encodeURIComponent(slug)}`,
      getInternalOrigin(request),
    );
    const incomingUrl = new URL(request.url);
    incomingUrl.searchParams.forEach((value, key) => {
      target.searchParams.append(key, value);
    });
    target.searchParams.set('booking', '1');
    target.searchParams.set('embed', '1');

    const upstreamHeaders = new Headers();
    for (const headerName of ['accept', 'accept-language', 'referer', 'user-agent']) {
      const value = request.headers.get(headerName);
      if (value) upstreamHeaders.set(headerName, value);
    }
    if (!upstreamHeaders.has('accept')) {
      upstreamHeaders.set('accept', 'text/html');
    }

    const upstream = await fetch(target, {
      method: 'GET',
      headers: upstreamHeaders,
      cache: 'no-store',
      redirect: 'manual',
    });

    const headers = new Headers(upstream.headers);
    for (const headerName of HOP_BY_HOP_HEADERS) {
      headers.delete(headerName);
    }

    // The outer Proxy injects the nonce and the tenant-authorized CSP into
    // this Route Handler's request. The inner App Page renders its own nonce,
    // but Next.js can replace its response CSP on nested App Router fetches.
    // Rebind every script tag to the outer nonce so the final document and
    // final CSP remain a single, matching security policy.
    const nonce = request.headers.get('x-nonce');
    const contentSecurityPolicy = request.headers.get('Content-Security-Policy');
    if (
      !nonce ||
      !contentSecurityPolicy?.includes("'strict-dynamic'") ||
      !contentSecurityPolicy.includes("'nonce-" + nonce + "'") ||
      !/frame-ancestors\\s+/i.test(contentSecurityPolicy)
    ) {
      return failureResponse(502, 'Booking embed security policy unavailable');
    }

    headers.delete('Content-Security-Policy');
    headers.set('Content-Security-Policy', contentSecurityPolicy);
    headers.set('Vary', appendVary(headers.get('Vary'), 'Referer'));
    headers.set('Cache-Control', 'private, no-store');
    headers.set('X-Content-Type-Options', 'nosniff');
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'text/html; charset=utf-8');
    }

    const html = await upstream.text();
    const rewrittenHtml = html.replace(/<script\\b([^>]*)>/gi, (_tag, attributes: string) => {
      const safeAttributes = attributes.replace(
        /\\snonce=(?:"[^"]*"|'[^']*'|[^\\s>]+)/i,
        '',
      );
      return '<script' + safeAttributes + ' nonce="' + nonce + '">';
    });

    return new Response(rewrittenHtml, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers,
    });
  } catch (error) {
    console.error('[PUBLIC_BOOKING_EMBED_ROUTE]', {
      event: 'upstream_page_failed',
      slug,
      message: error instanceof Error ? error.message : 'UNKNOWN',
    });
    return failureResponse(502, 'Booking embed temporarily unavailable');
  }
}
