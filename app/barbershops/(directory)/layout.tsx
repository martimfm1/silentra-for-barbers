import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { publicH2, publicLink } from '@/components/marketing/public-ui';
import { JsonLd } from '@/components/seo/json-ld';
import { breadcrumbs } from '@/lib/seo/json-ld';
import { getIndexableShops, type IndexableShop } from '@/lib/seo/public-data';
import { absoluteUrl } from '@/lib/seo/site';

/**
 * The search above runs in the browser and only shows who has free slots on
 * the chosen day. This list is part of the page itself, so visitors and
 * search engines can always reach every public barbershop.
 */
export default async function DirectoryLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  let shops: IndexableShop[] = [];
  try {
    shops = await getIndexableShops({ directoryOnly: true });
  } catch {
    console.error('[DIRECTORY_LIST_UNAVAILABLE]');
  }
  const english = (await cookies()).get('locale')?.value === 'en';
  const sorted = [...shops].sort((a, b) => a.name.localeCompare(b.name, 'pt'));

  return (
    <>
      <JsonLd
        graph={[
          breadcrumbs([{ name: 'Barbearias', path: '/barbershops' }]),
          ...(sorted.length
            ? [
                {
                  '@type': 'ItemList',
                  name: 'Barbearias com marcação online',
                  numberOfItems: sorted.length,
                  itemListElement: sorted.slice(0, 200).map((shop, index) => ({
                    '@type': 'ListItem',
                    position: index + 1,
                    name: shop.name,
                    url: absoluteUrl(
                      `/barbershops/${encodeURIComponent(shop.slug)}`,
                    ),
                  })),
                },
              ]
            : []),
        ]}
      />
      {children}
      {sorted.length ? (
        <section
          aria-labelledby="all-barbershops"
          className="bg-[var(--bg-canvas)] text-[var(--text-primary)]"
        >
          <div className="mx-auto max-w-7xl border-t border-[var(--border-subtle)] px-4 py-12 sm:px-6 lg:px-8 lg:py-20">
            <h2 id="all-barbershops" className={publicH2}>
              {english ? 'All barbershops' : 'Todas as barbearias'}
            </h2>
            <ul className="mt-8 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
              {sorted.slice(0, 200).map((shop) => (
                <li
                  key={shop.slug}
                  className="border-b border-[var(--border-subtle)] py-4"
                >
                  <Link
                    href={`/barbershops/${encodeURIComponent(shop.slug)}`}
                    className={publicLink}
                  >
                    {shop.name}
                  </Link>
                  {shop.city ? (
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      {shop.city}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
    </>
  );
}
