import { SITE_URL } from '@/lib/seo/site';
import {
  PUBLIC_PAGE_BYPASS_PARAM,
  PUBLIC_PAGE_RENDER_HEADER,
  buildCachedPageCsp,
  isPublicPageCacheable,
} from '@/lib/public-page-cache';

// One render per page and per hour serves every visitor without preferences.
export const dynamic = 'force-static';
export const dynamicParams = true;
export const revalidate = 3600;

export function generateStaticParams() {
  return [];
}

const RENDER_ATTEMPTS = 2;
const RENDER_TIMEOUT_MS = 10_000;

async function renderPage(pathname: string): Promise<Response | null> {
  // Only the configured origin and the allowlisted path: nothing from the
  // visitor's request can reach the stored copy.
  const origin = process.env.SILENTRA_PUBLIC_PAGE_ORIGIN || SITE_URL;
  for (let attempt = 1; attempt <= RENDER_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(new URL(pathname, origin), {
        headers: { Accept: 'text/html', [PUBLIC_PAGE_RENDER_HEADER]: '1' },
        cache: 'no-store',
        redirect: 'manual',
        signal: AbortSignal.timeout(RENDER_TIMEOUT_MS),
      });
      if (response.status === 200 || response.status === 404) return response;
      console.error('[PUBLIC_PAGE_CACHE_RENDER]', {
        pathname,
        attempt,
        status: response.status,
      });
    } catch (error) {
      console.error('[PUBLIC_PAGE_CACHE_RENDER]', {
        pathname,
        attempt,
        reason: error instanceof Error ? error.name : 'UNKNOWN',
      });
    }
  }
  return null;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path?: string[] }> },
) {
  const { path = [] } = await params;
  const pathname = `/${path.join('/')}`;
  if (!isPublicPageCacheable(pathname)) {
    return new Response(null, { status: 404 });
  }

  const page = await renderPage(pathname);
  // Fail open: without a copy to serve, send the visitor to the normal render.
  if (!page) {
    return new Response(null, {
      status: 307,
      headers: { Location: `${pathname}?${PUBLIC_PAGE_BYPASS_PARAM}=1` },
    });
  }

  const html = await page.text();
  const headers = new Headers({
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': await buildCachedPageCsp(html),
  });
  const link = page.headers.get('link');
  if (link) headers.set('Link', link);
  return new Response(html, { status: page.status, headers });
}
