import { renderOgCard } from '@/lib/seo/og/card';
import { entityCard } from '@/lib/seo/og/entities';
import { findSeoPage, getSeoPage, seoPages } from '@/lib/seo/pages';

/**
 * Share images: `/og/<public path>.png`. The text always comes from the page
 * registry or the database, never from the address, so nobody can use this
 * route to put words in the brand's mouth.
 */
export const runtime = 'nodejs';
// Hourly, so a page that was missing or changed is not stuck for a day.
export const revalidate = 3600;

type Context = { params: Promise<{ path: string[] }> };

export function generateStaticParams() {
  return seoPages.map((page) => ({
    path:
      page.path === '/' ? ['home.png'] : `${page.path.slice(1)}.png`.split('/'),
  }));
}

export async function GET(_request: Request, { params }: Context) {
  const file = (await params).path.join('/');
  if (!file.endsWith('.png') || file.length > 260) {
    return new Response(null, { status: 404 });
  }
  const name = file.slice(0, -4);
  const path = name === 'home' ? '/' : `/${name}`;

  let card = findSeoPage(path)?.og ?? null;
  if (!card) {
    try {
      card = await entityCard(path);
    } catch {
      // A page with a broken preview is worse than one with the generic image.
      console.error('[OG_IMAGE_LOOKUP_FAILED]');
      return renderOgCard(getSeoPage('/').og);
    }
  }
  if (!card) return new Response(null, { status: 404 });
  return renderOgCard(card);
}
