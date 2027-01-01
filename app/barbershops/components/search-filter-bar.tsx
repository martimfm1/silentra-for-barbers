'use client';

import { useEffect, useState, useCallback } from 'react';
import { Search, Map, LayoutGrid, X, Loader2 } from 'lucide-react';
import type {
  MarketplaceDateFilter,
  MarketplaceSortFilter,
  UserCoordinates,
} from '@/types/marketplace/filters';
import type { SearchFilterBarProps } from '@/types/marketplace/components';
import { useLanguage } from '@/context/LanguageContext';

const DATE_PILLS: MarketplaceDateFilter[] = ['Today', 'Tomorrow'];
const FILTER_PILLS: MarketplaceSortFilter[] = ['All', 'Near Me', 'Top Rated'];

/** Segmented control on the light panel: the chosen option turns dark. */
const segment = (active: boolean) =>
  `inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--silentra-radius-control)] px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#101010] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F5F5] disabled:opacity-60 ${
    active
      ? 'bg-[#101010] text-[#F5F5F5]'
      : 'text-[#5C5C5C] hover:bg-[#E4E4E4] hover:text-[#101010]'
  }`;

export function SearchFilterBar({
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
}: SearchFilterBarProps) {
  const { t } = useLanguage();
  const [searchTerm, setSearchTerm] = useState(query);
  const [isLocating, setIsLocating] = useState(false);

  useEffect(() => setSearchTerm(query), [query]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (searchTerm !== query) setQuery(searchTerm.trimStart());
    }, 450);
    return () => window.clearTimeout(timer);
  }, [searchTerm, query, setQuery]);

  const handleClear = useCallback(() => {
    setSearchTerm('');
    setQuery('');
  }, [setQuery]);

  const requestLocation = useCallback(() => {
    if (userLocation) {
      setActiveFilter('Near Me');
      return;
    }
    if (!navigator.geolocation) return;

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const location: UserCoordinates = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        setUserLocation(location);
        setActiveFilter('Near Me');
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 120000 },
    );
  }, [setActiveFilter, setUserLocation, userLocation]);

  const handleFilterClick = (pill: MarketplaceSortFilter) => {
    if (pill === 'Near Me' && !userLocation) {
      requestLocation();
      return;
    }
    setActiveFilter(pill);
  };

  const isCustomDate = /^\d{4}-\d{2}-\d{2}$/.test(activeDate);

  return (
    <div role="search" aria-label={t('directory.searchShops')}>
      <div className="flex items-center gap-3">
        <div className="flex min-h-14 min-w-0 flex-1 items-center rounded-[var(--silentra-radius-control)] border border-[#B8B8B8] bg-white px-4 focus-within:border-[#101010] focus-within:ring-2 focus-within:ring-[#101010]">
          <Search
            className="size-5 shrink-0 text-[#5C5C5C]"
            aria-hidden="true"
          />
          <input
            type="search"
            inputMode="search"
            enterKeyHint="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder={t('directory.searchByAddress')}
            aria-label={t('directory.searchByAddress')}
            className="ml-3 w-full min-w-0 flex-1 bg-transparent py-3 text-base text-[#101010] outline-none placeholder:text-[#5C5C5C] [&::-webkit-search-cancel-button]:hidden"
          />
          {searchTerm ? (
            <button
              type="button"
              onClick={handleClear}
              className="-mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-[#5C5C5C] outline-none hover:text-[#101010] focus-visible:ring-2 focus-visible:ring-[#101010]"
              aria-label={t('directory.clearSearch')}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
        <div
          className="flex shrink-0 items-center gap-1"
          role="group"
          aria-label={t('directory.resultsView')}
        >
          <button
            type="button"
            onClick={() => setView('grid')}
            aria-pressed={view === 'grid'}
            className={segment(view === 'grid')}
          >
            <LayoutGrid className="size-4" aria-hidden="true" />
            {t('directory.list')}
          </button>
          <button
            type="button"
            onClick={() => setView('map')}
            aria-pressed={view === 'map'}
            className={segment(view === 'map')}
          >
            <Map className="size-4" aria-hidden="true" />
            {t('directory.map')}
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[#D4D4D4] pt-4">
        <div
          className="flex items-center gap-1"
          role="group"
          aria-label={t('directory.availability')}
        >
          {DATE_PILLS.map((pill) => (
            <button
              key={pill}
              type="button"
              onClick={() => setActiveDate(pill)}
              aria-pressed={activeDate === pill}
              className={segment(activeDate === pill)}
            >
              {pill === 'Today'
                ? t('directory.today')
                : t('directory.tomorrow')}
            </button>
          ))}
        </div>
        <input
          id="marketplace-date"
          type="date"
          aria-label={t('directory.day')}
          min={new Date().toISOString().slice(0, 10)}
          value={isCustomDate ? activeDate : ''}
          onChange={(event) =>
            setActiveDate(
              (event.target.value || 'Today') as MarketplaceDateFilter,
            )
          }
          className={`min-h-11 rounded-[var(--silentra-radius-control)] border bg-white px-3 text-sm font-medium text-[#101010] outline-none [color-scheme:light] focus-visible:ring-2 focus-visible:ring-[#101010] ${isCustomDate ? 'border-[#101010]' : 'border-[#B8B8B8]'}`}
        />
        <div
          className="flex flex-wrap items-center gap-1 lg:ml-auto"
          role="group"
          aria-label={t('directory.filters')}
        >
          {FILTER_PILLS.map((pill) => (
            <button
              key={pill}
              type="button"
              onClick={() => handleFilterClick(pill)}
              aria-pressed={activeFilter === pill}
              disabled={pill === 'Near Me' && isLocating}
              className={segment(activeFilter === pill)}
            >
              {pill === 'Near Me' && isLocating ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : null}
              {pill === 'All'
                ? t('directory.all')
                : pill === 'Near Me'
                  ? userLocation
                    ? t('directory.nearYou')
                    : t('directory.nearMe')
                  : t('directory.topRated')}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
