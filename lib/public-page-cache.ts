import type { NextRequest } from 'next/server';
import {
  COOKIE_CONSENT_COOKIE,
  parseCookieConsent,
} from '@/lib/privacy/cookie-consent';

/** Internal route that stores the rendered HTML of public pages. */
export const PUBLIC_PAGE_CACHE_PREFIX = '/public-page';
/** Marks the request in which the cache route renders the original page. */
export const PUBLIC_PAGE_RENDER_HEADER = 'x-silentra-public-render';
/** Query parameter that skips the cache when a page could not be stored. */
export const PUBLIC_PAGE_BYPASS_PARAM = 'sem-cache';

/**
 * Pages whose HTML is the same for every visitor without preferences. Add a
 * page only if it never renders account data, query parameters or live
 * availability on the server.
 */
const CACHEABLE_PAGES = new Set([
  '/',
  '/acceptable-use',
  '/agenda-online-barbearia',
  '/alternatives',
  '/billing-policy',
  '/booking-terms',
  '/cookies',
  '/documentation',
  '/dpa',
  '/enterprise',
  '/guias',
  '/help',
  '/legal',
  '/marcacoes-online-barbearia',
  '/plans',
  '/privacy',
  '/security',
  '/software-gestao-barbearia',
  '/subprocessors',
  '/terms',
]);
const CACHEABLE_ARTICLE = /^\/(?:guias|alternatives)\/[a-z0-9-]{1,80}$/;

export function isPublicPageCacheable(pathname: string): boolean {
  return CACHEABLE_PAGES.has(pathname) || CACHEABLE_ARTICLE.test(pathname);
}

/**
 * On by default only in Vercel production. SILENTRA_PUBLIC_PAGE_CACHE forces it
 * on ("1") for local tests or off ("0") as a switch without a code change.
 */
export function isPublicPageCacheEnabled(): boolean {
  const override = process.env.SILENTRA_PUBLIC_PAGE_CACHE;
  if (override === '0') return false;
  return override === '1' || process.env.VERCEL_ENV === 'production';
}

/**
 * True when the request would render the default Portuguese page without
 * optional tracking. Any cookie that is not known to be neutral counts as
 * personal, so new cookies fail safe to the normal render.
 */
export function servesDefaultPublicPage(request: NextRequest): boolean {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;
  const { headers } = request;
  if (
    headers.has('authorization') ||
    headers.has('rsc') ||
    headers.has('next-router-state-tree') ||
    headers.has('next-action') ||
    request.nextUrl.searchParams.has('_rsc') ||
    request.nextUrl.searchParams.has(PUBLIC_PAGE_BYPASS_PARAM)
  ) {
    return false;
  }

  return request.cookies.getAll().every(({ name, value }) => {
    if (name === 'locale') return value !== 'en';
    if (name === COOKIE_CONSENT_COOKIE) {
      const consent = parseCookieConsent(value);
      return !consent || (!consent.analytics && !consent.marketing);
    }
    return false;
  });
}

const SCRIPT_ELEMENT = /<script\b([^>]*)>([\s\S]*?)<\/script\b[^>]*>/gi;

async function sha256Base64(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value),
  );
  return Buffer.from(digest).toString('base64');
}

/**
 * CSP for a stored page. A nonce cannot be reused, so each inline script is
 * allowed by the hash of its exact content; any other inline script is blocked.
 */
export async function buildCachedPageCsp(html: string): Promise<string> {
  const hashes = new Set<string>();
  for (const [, attributes, body] of html.matchAll(SCRIPT_ELEMENT)) {
    if (!body || /\bsrc=/.test(attributes)) continue;
    // Data blocks such as JSON-LD never execute.
    if (/\btype="application\/(?:ld\+)?json"/.test(attributes)) continue;
    hashes.add(`'sha256-${await sha256Base64(body)}'`);
  }

  return [
    "default-src 'self'",
    `script-src 'self' ${[...hashes].join(' ')} https:`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline' https:",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https:",
    "connect-src 'self' https: wss:",
    "media-src 'self' data: blob: https:",
    "worker-src 'self' blob: data:",
    "frame-src 'self' https:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https:",
    "frame-ancestors 'self'",
    'upgrade-insecure-requests',
  ].join('; ');
}
