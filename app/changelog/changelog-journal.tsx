'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ChangelogArticleContent } from './[slug]/article-content';
import { ChevronDown } from 'lucide-react';
import { SiteNavbar } from '@/components/site-navbar';
import {
  LightPanel,
  PublicHero,
  publicDark,
  publicH2,
  publicLink,
  publicMain,
  publicOutline,
  publicPrimary,
} from '@/components/marketing/public-ui';

const CATEGORY_META = {
  feature: { pt: 'Novidade', en: 'New feature' },
  improvement: { pt: 'Melhoria', en: 'Improvement' },
  fix: { pt: 'Correção', en: 'Fix' },
  security: { pt: 'Segurança', en: 'Security' },
  announcement: { pt: 'Anúncio', en: 'Announcement' },
} as const;

type Category = keyof typeof CATEGORY_META;

type Entry = {
  id: string;
  slug: string;
  title_pt: string;
  title_en: string | null;
  excerpt_pt: string;
  excerpt_en: string | null;
  content_pt: string | null;
  content_en: string | null;
  category: Category;
  featured: boolean;
  published_at: string;
};

type FeedPayload = {
  entries?: Entry[];
  count?: number;
};

type Props = {
  initialEntries: Entry[];
  initialCount: number;
  availableYears: number[];
  isEnglish: boolean;
  initialLoadError?: boolean;
};

const PAGE_SIZE = 8;

function entryTitle(entry: Entry, isEnglish: boolean) {
  return isEnglish ? entry.title_en || entry.title_pt : entry.title_pt;
}

function entryExcerpt(entry: Entry, isEnglish: boolean) {
  return isEnglish ? entry.excerpt_en || entry.excerpt_pt : entry.excerpt_pt;
}

function entryContent(entry: Entry, isEnglish: boolean) {
  return isEnglish ? entry.content_en || entry.content_pt : entry.content_pt;
}

function dateLabel(value: string, isEnglish: boolean) {
  return new Intl.DateTimeFormat(isEnglish ? 'en-GB' : 'pt-PT', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value));
}

function monthLabel(value: string, isEnglish: boolean) {
  return new Intl.DateTimeFormat(isEnglish ? 'en-GB' : 'pt-PT', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value));
}

function buildFeedUrl(
  search: string,
  category: string,
  year: string,
  offset: number,
) {
  const params = new URLSearchParams({
    offset: String(offset),
    limit: String(PAGE_SIZE),
  });

  if (search.trim()) params.set('q', search.trim());
  if (category) params.set('category', category);
  if (year) params.set('year', year);

  return '/api/changelog?' + params.toString();
}

export function ChangelogJournal({
  initialEntries,
  initialCount,
  availableYears,
  isEnglish,
  initialLoadError = false,
}: Props) {
  const [entries, setEntries] = useState(initialEntries);
  const [totalCount, setTotalCount] = useState(initialCount);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedYear, setSelectedYear] = useState('');
  const [hasInteracted, setHasInteracted] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [requestError, setRequestError] = useState(initialLoadError);
  const activeRequest = useRef<AbortController | null>(null);

  const hasFilters = Boolean(search.trim() || selectedCategory || selectedYear);
  const latestEntry = initialEntries[0] ?? null;

  useEffect(() => {
    if (!hasInteracted) return;

    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;

    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setRequestError(false);

      try {
        const response = await fetch(
          buildFeedUrl(search, selectedCategory, selectedYear, 0),
          { cache: 'no-store', signal: controller.signal },
        );

        if (!response.ok) throw new Error('CHANGELOG_FEED_FAILED');

        const payload = (await response.json()) as FeedPayload;
        if (controller.signal.aborted) return;

        setEntries(Array.isArray(payload.entries) ? payload.entries : []);
        setTotalCount(typeof payload.count === 'number' ? payload.count : 0);
      } catch (error) {
        if (
          controller.signal.aborted ||
          (error instanceof Error && error.name === 'AbortError')
        )
          return;
        setRequestError(true);
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [hasInteracted, search, selectedCategory, selectedYear, refreshKey]);

  const loadMore = useCallback(async () => {
    if (isLoading || entries.length >= totalCount) return;

    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setIsLoading(true);
    setRequestError(false);

    try {
      const response = await fetch(
        buildFeedUrl(search, selectedCategory, selectedYear, entries.length),
        { cache: 'no-store', signal: controller.signal },
      );

      if (!response.ok) throw new Error('CHANGELOG_FEED_FAILED');

      const payload = (await response.json()) as FeedPayload;
      if (controller.signal.aborted) return;

      const nextEntries = Array.isArray(payload.entries) ? payload.entries : [];
      setEntries((current) => {
        const existing = new Set(current.map((entry) => entry.slug));
        return current.concat(
          nextEntries.filter((entry) => !existing.has(entry.slug)),
        );
      });
      setTotalCount(
        typeof payload.count === 'number' ? payload.count : totalCount,
      );
    } catch (error) {
      if (
        controller.signal.aborted ||
        (error instanceof Error && error.name === 'AbortError')
      )
        return;
      setRequestError(true);
    } finally {
      if (!controller.signal.aborted) setIsLoading(false);
    }
  }, [
    entries.length,
    isLoading,
    search,
    selectedCategory,
    selectedYear,
    totalCount,
  ]);

  const clearFilters = () => {
    setSearch('');
    setSelectedCategory('');
    setSelectedYear('');
    setHasInteracted(true);
    setIsLoading(true);
  };

  const historyEntries = useMemo(() => {
    if (hasFilters || !latestEntry) return entries;
    return entries.filter((entry) => entry.slug !== latestEntry.slug);
  }, [entries, hasFilters, latestEntry]);

  const monthGroups = useMemo(() => {
    const groups = new Map<string, { label: string; entries: Entry[] }>();

    for (const entry of historyEntries) {
      const date = new Date(entry.published_at);
      const key =
        date.getUTCFullYear() +
        '-' +
        String(date.getUTCMonth() + 1).padStart(2, '0');

      if (!groups.has(key)) {
        groups.set(key, {
          label: monthLabel(entry.published_at, isEnglish),
          entries: [],
        });
      }
      groups.get(key)?.entries.push(entry);
    }

    return Array.from(groups.entries()).map(([key, group]) => ({
      key,
      ...group,
    }));
  }, [historyEntries, isEnglish]);

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setHasInteracted(true);
    setIsLoading(true);
  };

  const handleCategoryChange = (value: string) => {
    setSelectedCategory(value);
    setHasInteracted(true);
    setIsLoading(true);
  };

  const handleYearChange = (value: string) => {
    setSelectedYear(value);
    setHasInteracted(true);
    setIsLoading(true);
  };

  const canLoadMore = entries.length < totalCount;

  const control =
    'min-h-12 w-full appearance-none rounded-[var(--silentra-radius-control)] border border-[#5A5A5A] bg-transparent px-4 text-base text-[var(--text-primary)] outline-none placeholder:text-[#8F8F8F] focus-visible:border-[var(--color-primary)] focus-visible:ring-1 focus-visible:ring-[var(--color-primary)]';
  const categoryName = (category: Category) =>
    isEnglish ? CATEGORY_META[category].en : CATEGORY_META[category].pt;

  return (
    <div className="min-h-[100svh] overflow-x-clip bg-[#101010] text-[var(--text-primary)] antialiased">
      <SiteNavbar />
      <main className={publicMain}>
        <PublicHero
          title={
            isEnglish ? 'Always getting better.' : 'Estamos sempre a melhorar.'
          }
          intro={
            isEnglish
              ? 'New features, improvements and fixes in Silentra, by date.'
              : 'As novidades, melhorias e correções da Silentra, por data.'
          }
        />

        {latestEntry && !hasFilters ? (
          <LightPanel className="mt-12 sm:mt-16">
            <article
              aria-labelledby="latest-update-heading"
              className="grid gap-8 lg:grid-cols-[1fr_2fr] lg:gap-16"
            >
              <p className="text-base leading-relaxed text-[#5C5C5C]">
                {isEnglish ? 'Latest update' : 'Atualização mais recente'}
                <br />
                <time dateTime={latestEntry.published_at}>
                  {dateLabel(latestEntry.published_at, isEnglish)}
                </time>
              </p>
              <div className="min-w-0">
                <h2
                  id="latest-update-heading"
                  className="text-balance text-3xl font-semibold leading-[1.06] tracking-[-0.05em] sm:text-5xl"
                >
                  {entryTitle(latestEntry, isEnglish)}
                </h2>
                <p className="mt-5 max-w-2xl text-pretty text-lg leading-relaxed text-[#3D3D3D]">
                  {entryExcerpt(latestEntry, isEnglish)}
                </p>
                <Link
                  href={'/changelog/' + encodeURIComponent(latestEntry.slug)}
                  className={`${publicDark} mt-7`}
                >
                  {isEnglish ? 'Read this update' : 'Ler esta atualização'}
                </Link>
              </div>
            </article>
          </LightPanel>
        ) : null}

        <section
          aria-labelledby="journal-history-heading"
          className="mt-16 sm:mt-24"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <h2 id="journal-history-heading" className={publicH2}>
              {isEnglish ? 'All updates' : 'Todas as atualizações'}
            </h2>
            <p
              className="text-base text-[var(--text-secondary)]"
              aria-live="polite"
              aria-atomic="true"
            >
              {isLoading
                ? isEnglish
                  ? 'Updating results…'
                  : 'A atualizar resultados…'
                : isEnglish
                  ? `${Math.min(entries.length, totalCount)} of ${totalCount}`
                  : `${Math.min(entries.length, totalCount)} de ${totalCount}`}
            </p>
          </div>

          <div
            className={
              'mt-8 grid gap-4 ' +
              (availableYears.length > 1
                ? 'sm:grid-cols-[minmax(0,1fr)_14rem_10rem]'
                : 'sm:grid-cols-[minmax(0,1fr)_14rem]')
            }
          >
            <input
              id="changelog-search"
              type="search"
              value={search}
              onChange={(event) => handleSearchChange(event.target.value)}
              aria-label={
                isEnglish ? 'Search updates' : 'Pesquisar atualizações'
              }
              placeholder={
                isEnglish ? 'Search updates' : 'Pesquisar atualizações'
              }
              autoComplete="off"
              className={control}
            />
            <div className="relative">
              <select
                id="changelog-category"
                value={selectedCategory}
                onChange={(event) => handleCategoryChange(event.target.value)}
                aria-label={isEnglish ? 'Category' : 'Categoria'}
                className={`${control} bg-[#101010] pr-10`}
              >
                <option value="">
                  {isEnglish ? 'All categories' : 'Todas as categorias'}
                </option>
                {Object.entries(CATEGORY_META).map(([key, category]) => (
                  <option key={key} value={key}>
                    {isEnglish ? category.en : category.pt}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-[var(--text-secondary)]"
              />
            </div>
            {availableYears.length > 1 ? (
              <div className="relative">
                <select
                  id="changelog-year"
                  value={selectedYear}
                  onChange={(event) => handleYearChange(event.target.value)}
                  aria-label={isEnglish ? 'Year' : 'Ano'}
                  className={`${control} bg-[#101010] pr-10`}
                >
                  <option value="">
                    {isEnglish ? 'Any year' : 'Qualquer ano'}
                  </option>
                  {availableYears.map((year) => (
                    <option key={year} value={String(year)}>
                      {year}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-[var(--text-secondary)]"
                />
              </div>
            ) : null}
          </div>
          {hasFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className={`${publicLink} mt-3 min-h-11`}
            >
              {isEnglish ? 'Clear filters' : 'Limpar filtros'}
            </button>
          ) : null}

          {requestError ? (
            <div
              role="alert"
              className="mt-10 max-w-xl border-t border-[var(--border-strong)] pt-6"
            >
              <p className="text-xl font-semibold tracking-[-0.03em]">
                {isEnglish
                  ? 'We could not load the updates.'
                  : 'Não foi possível carregar as atualizações.'}
              </p>
              <p className="mt-2 text-base text-[var(--text-secondary)]">
                {isEnglish
                  ? 'Your filters are still here. Please try again.'
                  : 'Os teus filtros continuam guardados. Tenta novamente.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setHasInteracted(true);
                  setIsLoading(true);
                  setRequestError(false);
                  setRefreshKey((current) => current + 1);
                }}
                className={`${publicOutline} mt-6`}
              >
                {isEnglish ? 'Try again' : 'Tentar novamente'}
              </button>
            </div>
          ) : null}

          {entries.length === 0 && !isLoading && !requestError ? (
            <p className="mt-10 max-w-xl border-t border-[var(--border-subtle)] pt-6 text-lg leading-relaxed text-[var(--text-secondary)]">
              {isEnglish
                ? 'Nothing found. Try another word or remove one of the filters.'
                : 'Não encontrámos resultados. Experimenta outra palavra ou remove um dos filtros.'}
            </p>
          ) : null}

          {!requestError && historyEntries.length > 0 ? (
            <div className="mt-10">
              {monthGroups.map((group) => (
                <section
                  key={group.key}
                  aria-labelledby={'month-' + group.key}
                  className="grid gap-4 border-t border-[var(--border-strong)] pb-12 pt-6 lg:grid-cols-[1fr_2fr] lg:gap-16"
                >
                  <h3
                    id={'month-' + group.key}
                    className="text-xl font-semibold tracking-[-0.03em] first-letter:uppercase lg:sticky lg:top-28 lg:self-start"
                  >
                    {group.label}
                  </h3>

                  <div className="min-w-0 divide-y divide-[var(--border-subtle)]">
                    {group.entries.map((entry) => (
                      <article key={entry.id}>
                        <details className="group">
                          <summary className="grid cursor-pointer list-none grid-cols-[1fr_auto] gap-x-6 rounded-sm py-6 outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] group-first:pt-0 [&::-webkit-details-marker]:hidden">
                            <div className="min-w-0">
                              <h4 className="text-xl font-semibold leading-snug tracking-[-0.03em] sm:text-2xl">
                                {entryTitle(entry, isEnglish)}
                              </h4>
                              <p className="mt-2 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
                                {entryExcerpt(entry, isEnglish)}
                              </p>
                              <p className="mt-3 text-base text-[var(--text-secondary)]">
                                {categoryName(entry.category)},{' '}
                                <time dateTime={entry.published_at}>
                                  {dateLabel(entry.published_at, isEnglish)}
                                </time>
                              </p>
                            </div>
                            <span
                              aria-hidden="true"
                              className="text-2xl font-normal leading-none text-[var(--text-secondary)] transition-transform group-open:rotate-45 motion-reduce:transition-none"
                            >
                              +
                            </span>
                          </summary>

                          <div className="max-w-2xl pb-8">
                            <ChangelogArticleContent
                              content={
                                entryContent(entry, isEnglish) ||
                                entryExcerpt(entry, isEnglish)
                              }
                              isEnglish={isEnglish}
                              compact
                            />
                            <Link
                              href={
                                '/changelog/' + encodeURIComponent(entry.slug)
                              }
                              className={`${publicLink} mt-5 inline-block`}
                            >
                              {isEnglish
                                ? 'Open full update'
                                : 'Abrir a atualização completa'}
                            </Link>
                          </div>
                        </details>
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : null}

          {isLoading ? (
            <p className="sr-only" role="status">
              {isEnglish ? 'Loading updates…' : 'A carregar atualizações…'}
            </p>
          ) : null}

          {!requestError && canLoadMore ? (
            <button
              type="button"
              onClick={() => void loadMore()}
              disabled={isLoading}
              className={`${publicOutline} w-full disabled:cursor-wait disabled:opacity-60 sm:w-auto`}
            >
              {isLoading
                ? isEnglish
                  ? 'Loading…'
                  : 'A carregar…'
                : isEnglish
                  ? 'Load more updates'
                  : 'Carregar mais atualizações'}
            </button>
          ) : null}
        </section>

        <section className="mt-20 flex flex-wrap items-end justify-between gap-6 border-t border-[var(--border-subtle)] pt-10">
          <h2 className={`${publicH2} max-w-2xl`}>
            {isEnglish
              ? 'Missing something? Tell us.'
              : 'Falta-te alguma coisa? Diz-nos.'}
          </h2>
          <a
            href="mailto:support@silentra.me?subject=Sugest%C3%A3o%20para%20a%20Silentra"
            className={publicPrimary}
          >
            {isEnglish ? 'Share an idea' : 'Enviar uma sugestão'}
          </a>
        </section>
      </main>
    </div>
  );
}
