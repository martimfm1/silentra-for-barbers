'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Search, Tag, X } from 'lucide-react';
import { SilentraLoading } from '@/components/ui/silentra-loading';
import { SiteNavbar } from '@/components/site-navbar';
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
      <div className="flex h-full min-h-64 items-center justify-center bg-[#171719] px-3">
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

  return (
    <div className="silentra-page-shell min-h-[100svh] overflow-x-clip bg-[#09090B] text-zinc-50 antialiased">
      <div className="silentra-page-grid" aria-hidden="true" />
      <SiteNavbar />
      <CustomerPortalNavigationGate>
      <main className="relative z-10 mx-auto w-full max-w-7xl px-3 pb-[max(4rem,env(safe-area-inset-bottom))] pt-[calc(5rem+env(safe-area-inset-top))] sm:px-6 sm:pb-16 sm:pt-28 lg:px-8 lg:pt-32">
        <header className="silentra-section-block relative overflow-hidden rounded-[1.5rem] border-white/[0.08] bg-[#171719] p-4 shadow-none sm:rounded-[2rem] sm:p-8 lg:p-10">

          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#202023] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-300">
              <Search
                className="size-3.5 text-[#34D399]"
                aria-hidden="true"
              />
              {t('directory.title')}
            </div>
            <h1 className="mt-4 max-w-2xl text-[1.95rem] font-semibold leading-[1.02] tracking-[-0.055em] text-zinc-50 sm:mt-5 sm:text-5xl">
              {t('directory.subtitle')}
            </h1>
            <p className="mt-3 max-w-2xl text-[13px] leading-5 text-zinc-400 sm:mt-4 sm:text-base sm:leading-6">
              {t('directory.intro')}
            </p>
          </div>

          <div className="mt-5 grid gap-3 sm:mt-7 sm:gap-4 lg:max-w-5xl">
            <LocationRequest
              value={userLocation}
              onChange={setUserLocation}
              autoRequest
              className="max-w-full min-w-0"
            />
            <div className="hidden sm:block">
              <SearchFilterBar
                query={query}
                setQuery={setQuery}
                activeDate={activeDate}
                setActiveDate={setActiveDate}
                activeFilter={activeFilter}
                setActiveFilter={setActiveFilter}
                view={view}
                setView={setView}
                userLocation={userLocation}
                setUserLocation={setUserLocation}
              />
            </div>
            <div className="sm:hidden">
              <MobileSearchFilterBar
                query={query}
                setQuery={setQuery}
                activeDate={activeDate}
                setActiveDate={setActiveDate}
                activeFilter={activeFilter}
                setActiveFilter={setActiveFilter}
                view={view}
                setView={setView}
                userLocation={userLocation}
                setUserLocation={setUserLocation}
              />
            </div>
          </div>

          {availableTags.length > 0 && (
            <div className="mt-2 rounded-2xl border border-white/10 bg-[#151515] p-2 sm:mt-4 sm:p-4">
              <div className="mb-2 flex items-center gap-2 px-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                <Tag className="size-3.5" aria-hidden="true" />
                {t('directory.categories')}
              </div>
              <div
                className="silentra-mask-fade-x -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                <button
                  type="button"
                  onClick={() => setActiveTag(null)}
                  aria-pressed={activeTag === null}
                  className={`min-h-11 shrink-0 rounded-full border px-3.5 text-xs font-semibold transition active:scale-[0.98] ${activeTag === null ? 'border-[#34D399]/40 bg-[#10B981]/10 text-[#34D399]' : 'border-white/10 bg-[#202023] text-zinc-400 hover:border-white/20 hover:text-zinc-200'}`}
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
                      className={`min-h-11 shrink-0 rounded-full border px-3.5 text-xs font-semibold transition active:scale-[0.98] ${selected ? 'border-[#34D399]/30 bg-[#10B981]/10 text-[#34D399]' : 'border-white/10 bg-[#202023] text-zinc-400 hover:border-white/20 hover:text-zinc-200'}`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
              {activeTag && (
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/5 pt-2 text-[11px] text-zinc-400">
                  <span className="min-w-0 truncate">
                    {t('directory.filter')}{' '}
                    <strong className="text-zinc-300">{activeTag}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTag(null)}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-zinc-400 transition hover:bg-[#202023] hover:text-zinc-200"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                    {t('directory.clear')}
                  </button>
                </div>
              )}
            </div>
          )}
        </header>

        <section className="mt-6 sm:mt-9">
          <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-white/[0.07] bg-[#171719] p-4 sm:mb-5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="min-w-0">
              <p className="silentra-eyebrow mb-1">{t('directory.results')}</p>
              <p className="text-sm text-zinc-400" aria-live="polite">
                {isLoading
                  ? t('directory.searching')
                  : loadError
                    ? t('directory.loadError')
                    : `${visibleShops.length} ${visibleShops.length === 1 ? t('directory.foundOne') : t('directory.foundMany')}`}
              </p>
            </div>
          </div>

          <div className="grid min-w-0 gap-5">
            <div className="min-w-0">
              {isLoading ? (
                <div
                  className="silentra-section-block flex min-h-64 items-center justify-center rounded-3xl"
                  aria-live="polite"
                >
                  <SilentraLoading
                    variant="compact"
                    message={t('directory.loadingShops')}
                  />
                </div>
              ) : loadError ? (
                <div
                  className="silentra-section-block flex min-h-64 flex-col items-center justify-center rounded-3xl border-rose-400/10 p-7 text-center sm:p-12"
                  role="alert"
                >
                  <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-rose-400/15 bg-rose-400/[0.05] text-rose-300">
                    <AlertTriangle className="size-5" aria-hidden="true" />
                  </div>
                  <p className="mt-4 text-base font-semibold text-zinc-200">
                    {t('directory.loadError')}
                  </p>
                  <p className="mt-2 max-w-md text-sm leading-6 text-zinc-400">
                    {t('directory.loadErrorHint')}
                  </p>
                  <button
                    type="button"
                    onClick={retryLoad}
                    className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#10B981] px-5 text-sm font-semibold text-[#09090B] transition hover:bg-[#34D399] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
                  >
                    {t('directory.retry')}
                  </button>
                </div>
              ) : visibleShops.length === 0 ? (
                <div className="silentra-section-block rounded-3xl border-dashed bg-[#171719] p-8 text-center shadow-none sm:p-14">
                  <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-white/10 bg-[#202023] text-zinc-400">
                    <Search className="size-5" aria-hidden="true" />
                  </div>
                  <p className="mt-4 text-base font-semibold text-zinc-200">
                    {t('directory.noResults')}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-zinc-400">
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
                    className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl border border-white/10 bg-[#202023] px-4 text-sm font-semibold text-zinc-200 transition hover:border-[#34D399]/25 hover:bg-[#202023] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
                  >
                    {t('directory.clear')}
                  </button>
                </div>
              ) : view === 'map' ? (
                <div className="h-[calc(100svh-15rem)] min-h-[28rem] max-h-[38rem] overflow-hidden rounded-3xl border border-white/10 bg-[#171719] shadow-none">
                  <MapPreview
                    shops={visibleShops}
                    view={view}
                    onSelectShop={handleNavigateToShop}
                    userLocation={userLocation}
                  />
                </div>
              ) : (
                <div className="grid gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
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
