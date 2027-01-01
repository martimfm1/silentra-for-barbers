import type { Metadata } from 'next';
import { getSeoPage } from '@/lib/seo/pages';
import { SITE_NAME, absoluteUrl } from '@/lib/seo/site';

/** Address of the generated share image for a public path. */
export function ogImagePath(path: string): string {
  return path === '/' ? '/og/home.png' : `/og${path}.png`;
}

/** Adds the brand when the title still fits in a search result. */
export function withBrand(title: string): string {
  return title.length <= 49 && !/silentra/i.test(title)
    ? `${title} | Silentra`
    : title;
}

export function clipDescription(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[,.;:]$/, '') + '…';
}

type EntityMetadata = {
  path: string;
  title: string;
  description: string;
  type?: 'website' | 'article';
  /** Own image of the entity. Falls back to the generated one. */
  image?: string | null;
  imageAlt?: string;
  siteName?: string;
  locale?: 'pt_PT' | 'en_GB';
  publishedTime?: string;
  modifiedTime?: string;
  index?: boolean;
};

/**
 * Complete metadata for an indexable page. Next.js replaces `openGraph` as a
 * whole when a page defines it, so a page that forgets the image loses it:
 * always build metadata here.
 */
export function entityMetadata({
  path,
  title,
  description,
  type = 'website',
  image,
  imageAlt,
  siteName = SITE_NAME,
  locale = 'pt_PT',
  publishedTime,
  modifiedTime,
  index = true,
}: EntityMetadata): Metadata {
  const url = absoluteUrl(path);
  const alt = imageAlt ?? title;
  const images = image
    ? [{ url: image, alt }]
    : [{ url: absoluteUrl(ogImagePath(path)), width: 1200, height: 630, alt }];
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    robots: {
      index,
      follow: true,
      googleBot: {
        index,
        follow: true,
        'max-snippet': -1,
        'max-image-preview': 'large',
        'max-video-preview': -1,
      },
    },
    openGraph: {
      title,
      description,
      url,
      siteName,
      locale,
      images,
      ...(type === 'article'
        ? { type: 'article', publishedTime, modifiedTime }
        : { type: 'website' }),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: images.map((item) => ({ url: item.url, alt: item.alt })),
    },
  };
}

/** Metadata for a page listed in `lib/seo/pages.ts`. */
export function pageMetadata(path: string): Metadata {
  const page = getSeoPage(path);
  return entityMetadata({
    path: page.path,
    title: page.title,
    description: page.description,
    type: page.type,
    modifiedTime: page.type === 'article' ? page.updated : undefined,
    imageAlt: page.og.headline,
  });
}
