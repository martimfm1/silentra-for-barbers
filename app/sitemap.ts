import type { MetadataRoute } from 'next';
import { getPublicProfileById } from '@/lib/barbershops/public-profile';
import { getIndexableShops, getPublicProducts } from '@/lib/seo/public-data';
import { seoPages } from '@/lib/seo/pages';
import { absoluteUrl } from '@/lib/seo/site';
import { createAdminClient } from '@/lib/supabase/admin';

const AGENDA_DO_VICTOR_SHOP_SLUG = 'silveira-salon-6f1e9637';

// The Worker caches successful sitemap responses for one hour per Cloudflare data center.
// A cache miss regenerates the sitemap from Supabase; no persistent ISR store is needed.
export const dynamic = 'force-dynamic';
export const revalidate = 0;

type Entry = MetadataRoute.Sitemap[number];

/** `lastmod` only when it is known: a made-up date makes Google ignore all. */
function entry(path: string, updated?: string | null): Entry {
  const date = updated ? new Date(updated) : null;
  return {
    url: absoluteUrl(path),
    ...(date && !Number.isNaN(date.getTime()) ? { lastModified: date } : {}),
  };
}

/** One failing table must not take the rest of the sitemap down. */
async function optional(load: () => Promise<Entry[]>): Promise<Entry[]> {
  try {
    return await load();
  } catch {
    console.error('[SITEMAP_SECTION_UNAVAILABLE]');
    return [];
  }
}

async function enterpriseLandingEntries(): Promise<Entry[]> {
  const { data, error } = await createAdminClient()
    .from('barbershop_landing_pages')
    .select('barbershop_id, updated_at')
    .eq('status', 'active')
    .order('updated_at', { ascending: false })
    .limit(1000);
  if (error) throw new Error('SITEMAP_QUERY_FAILED');

  const entries: Entry[] = [];
  // Resolve a small batch at a time to avoid thousands of concurrent queries.
  for (let offset = 0; offset < data.length; offset += 20) {
    const batch = await Promise.all(
      data.slice(offset, offset + 20).map(async (landingPage) => {
        const profile = await getPublicProfileById(
          String(landingPage.barbershop_id),
        );
        return !profile ||
          profile.plan !== 'enterprise' ||
          profile.public_profile_enabled === false
          ? null
          : entry(
              `/site/${encodeURIComponent(profile.slug)}`,
              landingPage.updated_at,
            );
      }),
    );
    entries.push(...batch.filter((item): item is Entry => item !== null));
  }
  return entries;
}

async function customWebsiteEntries(): Promise<Entry[]> {
  const { data, error } = await createAdminClient()
    .from('custom_website_requests')
    .select('public_slug, published_at, updated_at')
    .eq('status', 'published')
    .not('public_slug', 'is', null)
    .order('published_at', { ascending: false })
    .limit(5000);
  if (error) throw new Error('SITEMAP_QUERY_FAILED');
  return data.flatMap((website) => {
    const slug = String(website.public_slug ?? '')
      .trim()
      .toLowerCase();
    // The canonical address is /site/{slug}; /{slug} only points to it.
    return slug
      ? [
          entry(
            `/site/${encodeURIComponent(slug)}`,
            website.published_at ?? website.updated_at,
          ),
        ]
      : [];
  });
}

async function shopEntries(): Promise<Entry[]> {
  return (await getIndexableShops()).map((shop) =>
    shop.slug === AGENDA_DO_VICTOR_SHOP_SLUG
      ? entry('/agendadovictor', shop.updatedAt)
      : entry(`/barbershops/${encodeURIComponent(shop.slug)}`, shop.updatedAt),
  );
}

async function marketplaceEntries(): Promise<Entry[]> {
  const products = await getPublicProducts();
  if (!products.length) return [];
  return [
    entry('/marketplace', products[0].updatedAt),
    ...products.map((product) =>
      entry(`/marketplace/${product.id}`, product.updatedAt),
    ),
  ];
}

async function changelogEntries(): Promise<Entry[]> {
  const { data, error } = await createAdminClient()
    .from('platform_changelog_entries')
    .select('slug,published_at,updated_at')
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
    .order('published_at', { ascending: false })
    .limit(1000);
  if (error) throw new Error('SITEMAP_QUERY_FAILED');
  return data.flatMap((item) => {
    const slug = String(item.slug ?? '').trim();
    return slug
      ? [
          entry(
            `/changelog/${encodeURIComponent(slug)}`,
            item.published_at ?? item.updated_at,
          ),
        ]
      : [];
  });
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const sections = await Promise.all([
    optional(shopEntries),
    optional(enterpriseLandingEntries),
    optional(customWebsiteEntries),
    optional(marketplaceEntries),
    optional(changelogEntries),
  ]);
  const unique = new Map<string, Entry>();
  for (const item of [
    ...seoPages.map((page) => entry(page.path, page.updated)),
    ...sections.flat(),
  ]) {
    if (!unique.has(item.url)) unique.set(item.url, item);
  }
  return [...unique.values()];
}
