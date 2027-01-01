'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SilentraLoading } from '@/components/ui/silentra-loading';
import { SiteNavbar } from '@/components/site-navbar';
import {
  LightPanel,
  PublicHero,
  publicMain,
  publicOutline,
  publicPrimary,
} from '@/components/marketing/public-ui';
import { useLanguage } from '@/context/LanguageContext';
import { SearchFilterBar } from '@/app/barbershops/components/search-filter-bar';
import { MobileSearchFilterBar } from '@/app/barbershops/components/mobile-search-filter-bar';
import { ShopCard } from '@/app/barbershops/components/shop-card';
import { BookingDrawer } from '@/app/barbershops/components/booking-drawer';
import { LocationRequest } from '@/components/location/location-request';
import { CustomerPortalNavigationGate } from '@/components/customer-portal/customer-portal-navigation-gate';
import type {
  MarketplaceDateFilter,
  MarketplaceSortFilter,
  UserCoordinates,
} from '@/types/marketplace/filters';
import type { MarketplaceShop } from '@/types/marketplace/shops';
import { fetchShops } from '@/lib/api';

const MapPreview = dynamic(
  () => import('@/app/barbershops/components/map-preview').then((module) => module.MapPreview),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full min-h-64 items-center justify-center bg-[#191919] px-3">
        <SilentraLoading variant="compact" />
      </div>
    ),
  },
);

export default function BarbershopsDirectoryPage() {
  const { locale, t } = useLanguage();
  const router = useRouter();
  const [shops, setShops] = useState<MarketplaceShop[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [activeDate, setActiveDate] = useState<MarketplaceDateFilter>('Today');
  const [activeFilter, setActiveFilter] =
    useState<MarketplaceSortFilter>('All');
  const [view, setView] = useState<'grid' | 'map'>('grid');
  const [bookingShop, setBookingShop] = useState<MarketplaceShop | null>(null);
  const [userLocation, setUserLocation] = useState<UserCoordinates | null>(
    null,
  );
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 260);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setLoadError(false);

    fetchShops({
      query: debouncedQuery,
      date: activeDate,
      filter: activeFilter,
      userLocation,
      signal: controller.signal,
    })
      .then((data) => {
        if (controller.signal.aborted) return;
        setShops(data);
      })
      .catch((error) => {
        if (error?.name === 'AbortError') return;
        console.error('[Marketplace] Failed to load shops:', error);
        setShops([]);
        setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [debouncedQuery, activeDate, activeFilter, userLocation, reloadKey]);

  const availableTags = useMemo(() => {
    const unique = new Map<string, string>();
    for (const shop of shops) {
      for (const rawTag of shop.tags ?? []) {
        const tag = rawTag.trim();
        if (!tag) continue;
        const key = tag.toLocaleLowerCase();
        if (!unique.has(key)) unique.set(key, tag);
      }
    }
    return [...unique.values()].sort((a, b) =>
      a.localeCompare(b, locale === 'pt' ? 'pt-PT' : 'en'),
    );
  }, [shops, locale]);

  useEffect(() => {
    if (
      activeTag &&
      !availableTags.some(
        (tag) => tag.toLocaleLowerCase() === activeTag.toLocaleLowerCase(),
      )
    ) {
      setActiveTag(null);
    }
  }, [activeTag, availableTags]);

  const visibleShops = useMemo(() => {
    if (!activeTag) return shops;
    const normalized = activeTag.toLocaleLowerCase();
    return shops.filter((shop) =>
      (shop.tags ?? []).some(
        (tag) => tag.trim().toLocaleLowerCase() === normalized,
      ),
    );
  }, [shops, activeTag]);

  const handleNavigateToShop = (shop: MarketplaceShop) =>
    router.push(`/barbershops/${encodeURIComponent(shop.slug)}`);

  const retryLoad = () => {
    setLoadError(false);
    setIsLoading(true);
    setReloadKey((value) => value + 1);
  };

  const filterProps = {
    query,
    setQuery,
    activeDate,
    setActiveDate,
    activeFilter,
    setActiveFilter,
    view,
    setView,
    userLocation,
    setUserLocation,
  };
  const tagClass = (selected: boolean) =>
    `inline-flex min-h-11 shrink-0 items-center border-b-2 text-base font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ${
      selected
        ? 'border-[var(--color-primary)] text-[var(--text-primary)]'
        : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
    }`;

  return (
    <div className="min-h-[100svh] overflow-x-clip bg-[#101010] text-[var(--text-primary)] antialiased">
      <SiteNavbar />
      <CustomerPortalNavigationGate>
        <main className={publicMain}>
          <PublicHero
            title={t('directory.subtitle')}
            intro={t('directory.intro')}
          />

          <LightPanel className="mt-10 !p-4 sm:mt-14 sm:!p-6">
            <div className="hidden sm:block">
              <SearchFilterBar {...filterProps} />
            </div>
            <div className="sm:hidden">
              <MobileSearchFilterBar {...filterProps} />
            </div>
          </LightPanel>

          <LocationRequest
            value={userLocation}
            onChange={setUserLocation}
            autoRequest
            className="mt-5 min-w-0"
          />

          <section
            className="mt-14 sm:mt-20"
            aria-labelledby="directory-results"
          >
            <h2
              id="directory-results"
              className="text-2xl font-semibold tracking-[-0.035em] sm:text-3xl"
              aria-live="polite"
            >
              {isLoading
                ? t('directory.searching')
                : loadError
                  ? t('directory.results')
                  : `${visibleShops.length} ${visibleShops.length === 1 ? t('directory.foundOne') : t('directory.foundMany')}`}
            </h2>

            {availableTags.length > 0 && (
              <div
                className="silentra-mask-fade-x mt-4 flex gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                role="group"
                aria-label={t('directory.categories')}
              >
                <button
                  type="button"
                  onClick={() => setActiveTag(null)}
                  aria-pressed={activeTag === null}
                  className={tagClass(activeTag === null)}
                >
                  {t('directory.all')}
                </button>
                {availableTags.map((tag) => {
                  const selected =
                    activeTag?.toLocaleLowerCase() === tag.toLocaleLowerCase();
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setActiveTag(selected ? null : tag)}
                      aria-pressed={selected}
                      className={tagClass(selected)}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-6 min-w-0 border-t border-[var(--border-subtle)] pt-8">
              {isLoading ? (
                <div
                  className="flex min-h-64 items-center justify-center"
                  aria-live="polite"
                >
                  <SilentraLoading
                    variant="compact"
                    message={t('directory.loadingShops')}
                  />
                </div>
              ) : loadError ? (
                <div className="max-w-xl py-4" role="alert">
                  <p className="text-xl font-semibold tracking-[-0.03em]">
                    {t('directory.loadError')}
                  </p>
                  <p className="mt-2 text-base leading-relaxed text-[var(--text-secondary)]">
                    {t('directory.loadErrorHint')}
                  </p>
                  <button
                    type="button"
                    onClick={retryLoad}
                    className={`${publicPrimary} mt-6`}
                  >
                    {t('directory.retry')}
                  </button>
                </div>
              ) : visibleShops.length === 0 ? (
                <div className="max-w-xl py-4">
                  <p className="text-xl font-semibold tracking-[-0.03em]">
                    {t('directory.noResults')}
                  </p>
                  <p className="mt-2 text-base leading-relaxed text-[var(--text-secondary)]">
                    {t('directory.noResultsHint')}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setActiveTag(null);
                      setActiveDate('Today');
                      setActiveFilter('All');
                      setView('grid');
                    }}
                    className={`${publicOutline} mt-6`}
                  >
                    {t('directory.clear')}
                  </button>
                </div>
              ) : view === 'map' ? (
                <MapPreview
                  shops={visibleShops}
                  view={view}
                  onSelectShop={handleNavigateToShop}
                  userLocation={userLocation}
                />
              ) : (
                <div className="grid gap-x-6 gap-y-12 md:grid-cols-2 xl:grid-cols-3">
                  {visibleShops.map((shop) => (
                    <ShopCard
                      key={shop.id}
                      shop={shop}
                      onNavigate={() => handleNavigateToShop(shop)}
                      onOpenBooking={() => setBookingShop(shop)}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        </main>
        <BookingDrawer
          shop={bookingShop}
          isOpen={Boolean(bookingShop)}
          onClose={() => setBookingShop(null)}
        />
      </CustomerPortalNavigationGate>
    </div>
  );
}
