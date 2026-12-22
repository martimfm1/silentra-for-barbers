'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Megaphone,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';

const CATEGORY_META = {
  feature: {
    pt: 'Novidade',
    en: 'New feature',
    icon: Sparkles,
    tone: 'border-emerald-300/20 bg-emerald-300/[0.08] text-emerald-200',
    dot: 'bg-emerald-300',
  },
  improvement: {
    pt: 'Melhoria',
    en: 'Improvement',
    icon: TrendingUp,
    tone: 'border-sky-300/20 bg-sky-300/[0.08] text-sky-200',
    dot: 'bg-sky-300',
  },
  fix: {
    pt: 'Correção',
    en: 'Fix',
    icon: CheckCircle2,
    tone: 'border-amber-300/20 bg-amber-300/[0.08] text-amber-200',
    dot: 'bg-amber-300',
  },
  security: {
    pt: 'Segurança',
    en: 'Security',
    icon: ShieldCheck,
    tone: 'border-violet-300/20 bg-violet-300/[0.08] text-violet-200',
    dot: 'bg-violet-300',
  },
  announcement: {
    pt: 'Anúncio',
    en: 'Announcement',
    icon: Megaphone,
    tone: 'border-white/10 bg-white/[0.045] text-zinc-300',
    dot: 'bg-zinc-400',
  },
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

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-[#09090b] text-zinc-100">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[34rem] bg-[radial-gradient(ellipse_at_50%_0%,rgba(16,185,129,0.10),transparent_65%)]" />

      <div className="relative z-10 mx-auto w-full max-w-5xl px-4 pb-20 pt-8 sm:px-6 sm:pt-12">
        <nav
          className="flex items-center justify-between"
          aria-label={isEnglish ? 'Main navigation' : 'Navegação principal'}
        >
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-full pr-3 text-sm font-medium text-zinc-400 transition-colors duration-100 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b]"
          >
            <span aria-hidden="true" className="text-lg leading-none">
              ←
            </span>
            {isEnglish ? 'Back to Silentra' : 'Voltar à Silentra'}
          </Link>
          <span className="hidden text-[11px] font-medium tracking-[0.16em] text-zinc-600 sm:inline">
            SILENTRA / JOURNAL
          </span>
        </nav>

        <header className="mx-auto max-w-3xl pb-14 pt-14 text-center sm:pb-20 sm:pt-20">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-300/15 bg-emerald-300/[0.055] px-3 py-1.5 text-[10px] font-semibold tracking-[0.2em] text-emerald-200">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-emerald-300 shadow-[0_0_10px_rgba(110,231,183,0.45)]"
            />
            SILENTRA UPDATES
          </div>

          <h1 className="mt-6 text-balance text-4xl font-semibold leading-[1.08] tracking-[-0.045em] text-white sm:text-6xl">
            {isEnglish
              ? 'Always getting better.'
              : 'Estamos sempre a melhorar.'}
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-pretty text-base leading-7 text-zinc-400 sm:text-lg sm:leading-8">
            {isEnglish
              ? 'Silentra is always evolving. Discover the new ideas, thoughtful improvements and features making everyday work a little simpler.'
              : 'A Silentra está em constante evolução. Descobre as novidades, melhorias e funcionalidades que estamos a preparar para tornar o teu dia a dia mais simples.'}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-zinc-500">
            {latestEntry ? (
              <span className="inline-flex items-center gap-2">
                <CalendarDays
                  aria-hidden="true"
                  size={14}
                  className="text-emerald-300/80"
                />
                {isEnglish ? 'Latest update' : 'Atualização mais recente'} ·{' '}
                {dateLabel(latestEntry.published_at, isEnglish)}
              </span>
            ) : (
              <span>
                {isEnglish
                  ? 'A journal of ongoing progress'
                  : 'Um diário de evolução contínua'}
              </span>
            )}
            <span
              aria-hidden="true"
              className="hidden size-1 rounded-full bg-zinc-700 sm:inline-block"
            />
            <span>
              {isEnglish
                ? 'Made with care, updated with purpose.'
                : 'Feito com cuidado. Melhorado com intenção.'}
            </span>
          </div>

          <div
            aria-hidden="true"
            className="mx-auto mt-11 flex max-w-[15rem] items-center justify-center gap-2"
          >
            <span className="h-px flex-1 bg-gradient-to-r from-transparent to-white/15" />
            <span className="size-1.5 rounded-full border border-emerald-300/70" />
            <span className="size-2 rounded-full bg-emerald-300/80" />
            <span className="size-1.5 rounded-full border border-white/25" />
            <span className="h-px flex-1 bg-gradient-to-l from-transparent to-white/15" />
          </div>
        </header>

        {latestEntry && !hasFilters ? (
          <section aria-labelledby="latest-update-heading" className="mb-16">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-500">
                {isEnglish ? 'The latest chapter' : 'O capítulo mais recente'}
              </p>
              <span className="text-[11px] text-zinc-600">
                {isEnglish
                  ? 'A closer look at what changed'
                  : 'Um olhar mais próximo sobre o que mudou'}
              </span>
            </div>

            <article className="relative overflow-hidden rounded-[1.7rem] border border-emerald-300/15 bg-[linear-gradient(135deg,rgba(16,185,129,0.075),rgba(255,255,255,0.025)_52%,rgba(255,255,255,0.012))] p-5 shadow-[0_24px_80px_rgba(0,0,0,0.2)] sm:p-8">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full border border-emerald-300/[0.08]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-8 -top-12 size-40 rounded-full border border-emerald-300/[0.08]"
              />

              <div className="relative">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/[0.09] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-200">
                    <span
                      aria-hidden="true"
                      className="size-1.5 rounded-full bg-emerald-300"
                    />
                    {isEnglish ? 'Latest update' : 'Última atualização'}
                  </span>
                  <CategoryLabel
                    category={latestEntry.category}
                    isEnglish={isEnglish}
                  />
                  <time
                    dateTime={latestEntry.published_at}
                    className="text-xs text-zinc-500"
                  >
                    {dateLabel(latestEntry.published_at, isEnglish)}
                  </time>
                </div>

                <h2
                  id="latest-update-heading"
                  className="mt-6 max-w-3xl text-balance text-2xl font-semibold leading-tight tracking-[-0.035em] text-white sm:text-3xl"
                >
                  {entryTitle(latestEntry, isEnglish)}
                </h2>
                <p className="mt-3 max-w-3xl text-sm leading-7 text-zinc-300 sm:text-base">
                  {entryExcerpt(latestEntry, isEnglish)}
                </p>

                {entryContent(latestEntry, isEnglish) &&
                entryContent(latestEntry, isEnglish)?.trim() !==
                  entryExcerpt(latestEntry, isEnglish).trim() ? (
                  <p className="mt-4 max-w-3xl whitespace-pre-line text-sm leading-7 text-zinc-400">
                    {entryContent(latestEntry, isEnglish)}
                  </p>
                ) : null}

                <Link
                  href={'/changelog/' + encodeURIComponent(latestEntry.slug)}
                  className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full border border-white/10 bg-white/[0.045] px-4 text-sm font-semibold text-white transition-colors duration-100 hover:border-emerald-300/25 hover:bg-emerald-300/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#101013]"
                >
                  {isEnglish
                    ? 'Explore this update'
                    : 'Explorar esta atualização'}
                  <ArrowUpRight
                    aria-hidden="true"
                    size={15}
                    className="text-emerald-300"
                  />
                </Link>
              </div>
            </article>
          </section>
        ) : null}

        <section aria-labelledby="journal-history-heading">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-300/80">
                {isEnglish ? 'The journey so far' : 'O caminho até aqui'}
              </p>
              <h2
                id="journal-history-heading"
                className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-white sm:text-3xl"
              >
                {isEnglish
                  ? 'A little better, every day.'
                  : 'A evoluir, todos os dias.'}
              </h2>
            </div>
            <p
              className="text-xs text-zinc-500"
              aria-live="polite"
              aria-atomic="true"
            >
              {isEnglish
                ? 'Showing ' +
                  Math.min(entries.length, totalCount) +
                  ' of ' +
                  totalCount +
                  ' updates'
                : 'A mostrar ' +
                  Math.min(entries.length, totalCount) +
                  ' de ' +
                  totalCount +
                  ' atualizações'}
            </p>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3 sm:p-4">
            <div
              className={
                'grid gap-3 sm:items-end ' +
                (availableYears.length > 1
                  ? 'sm:grid-cols-[minmax(0,1fr)_12rem_9rem_auto]'
                  : 'sm:grid-cols-[minmax(0,1fr)_12rem_auto]')
              }
            >
              <div className="min-w-0">
                <label
                  htmlFor="changelog-search"
                  className="mb-1.5 block text-xs font-medium text-zinc-400"
                >
                  {isEnglish ? 'Search updates' : 'Pesquisar atualizações'}
                </label>
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500"
                  />
                  <input
                    id="changelog-search"
                    type="search"
                    value={search}
                    onChange={(event) => handleSearchChange(event.target.value)}
                    placeholder={
                      isEnglish
                        ? 'A feature, improvement…'
                        : 'Uma novidade, melhoria…'
                    }
                    autoComplete="off"
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0d0d10] pl-10 pr-10 text-sm text-zinc-100 outline-none transition-colors duration-100 placeholder:text-zinc-600 hover:border-white/15 focus:border-emerald-300/45 focus:ring-2 focus:ring-emerald-300/15"
                  />
                  {search ? (
                    <button
                      type="button"
                      onClick={() => handleSearchChange('')}
                      aria-label={
                        isEnglish ? 'Clear search' : 'Limpar pesquisa'
                      }
                      className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                    >
                      <X aria-hidden="true" size={15} />
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="changelog-category"
                  className="mb-1.5 block text-xs font-medium text-zinc-400"
                >
                  {isEnglish ? 'Category' : 'Categoria'}
                </label>
                <div className="relative">
                  <select
                    id="changelog-category"
                    value={selectedCategory}
                    onChange={(event) =>
                      handleCategoryChange(event.target.value)
                    }
                    className="h-11 w-full appearance-none rounded-xl border border-white/10 bg-[#0d0d10] px-3.5 pr-9 text-sm text-zinc-200 outline-none transition-colors duration-100 hover:border-white/15 focus:border-emerald-300/45 focus:ring-2 focus:ring-emerald-300/15"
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
                    size={15}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500"
                  />
                </div>
              </div>

              {availableYears.length > 1 ? (
                <div className="min-w-0">
                  <label
                    htmlFor="changelog-year"
                    className="mb-1.5 block text-xs font-medium text-zinc-400"
                  >
                    {isEnglish ? 'Year' : 'Ano'}
                  </label>
                  <div className="relative">
                    <select
                      id="changelog-year"
                      value={selectedYear}
                      onChange={(event) => handleYearChange(event.target.value)}
                      className="h-11 w-full appearance-none rounded-xl border border-white/10 bg-[#0d0d10] px-3.5 pr-9 text-sm text-zinc-200 outline-none transition-colors duration-100 hover:border-white/15 focus:border-emerald-300/45 focus:ring-2 focus:ring-emerald-300/15"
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
                      size={15}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500"
                    />
                  </div>
                </div>
              ) : null}

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={clearFilters}
                  disabled={!hasFilters}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 px-3 text-xs font-semibold text-zinc-300 transition-colors duration-100 hover:bg-white/[0.055] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:cursor-not-allowed disabled:opacity-35 sm:w-auto"
                >
                  <X aria-hidden="true" size={14} />
                  {isEnglish ? 'Clear' : 'Limpar'}
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
              <p className="text-xs text-zinc-500" aria-live="polite">
                {isLoading
                  ? isEnglish
                    ? 'Updating results…'
                    : 'A atualizar resultados…'
                  : isEnglish
                    ? 'Search and filters work together.'
                    : 'A pesquisa e os filtros funcionam em conjunto.'}
              </p>
              {hasFilters ? (
                <span className="text-[11px] font-medium text-emerald-300/80">
                  {isEnglish ? 'Filtered results' : 'Resultados filtrados'}
                </span>
              ) : null}
            </div>
          </div>

          {requestError ? (
            <div
              role="alert"
              className="mt-6 flex flex-col gap-3 rounded-2xl border border-rose-300/15 bg-rose-300/[0.045] p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-sm font-semibold text-zinc-100">
                  {isEnglish
                    ? 'We could not load the updates.'
                    : 'Não foi possível carregar as atualizações.'}
                </p>
                <p className="mt-1 text-xs leading-5 text-zinc-400">
                  {isEnglish
                    ? 'Your filters are still here. Please try again.'
                    : 'Os teus filtros continuam guardados. Experimenta novamente.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setHasInteracted(true);
                  setIsLoading(true);
                  setRequestError(false);
                  setRefreshKey((current) => current + 1);
                }}
                className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-white/10 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
              >
                {isEnglish ? 'Try again' : 'Tentar novamente'}
              </button>
            </div>
          ) : null}

          {entries.length === 0 && !isLoading && !requestError ? (
            <div className="mt-8 rounded-2xl border border-dashed border-white/10 px-6 py-14 text-center">
              <div className="mx-auto grid size-11 place-items-center rounded-2xl border border-white/10 bg-white/[0.035] text-zinc-400">
                <Search aria-hidden="true" size={18} />
              </div>
              <h3 className="mt-4 text-base font-semibold text-white">
                {isEnglish
                  ? 'Nothing found this time.'
                  : 'Não encontrámos resultados.'}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-500">
                {isEnglish
                  ? 'Try another word or remove one of the filters to explore more updates.'
                  : 'Experimenta outra palavra ou remove um dos filtros para descobrires mais atualizações.'}
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-5 inline-flex min-h-11 items-center justify-center rounded-full border border-white/10 px-4 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-300/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
              >
                {isEnglish
                  ? 'Show all updates'
                  : 'Mostrar todas as atualizações'}
              </button>
            </div>
          ) : null}

          {!requestError && historyEntries.length > 0 ? (
            <div className="relative mt-9">
              <div
                aria-hidden="true"
                className="absolute bottom-3 left-[7px] top-8 w-px bg-gradient-to-b from-emerald-300/35 via-white/10 to-transparent"
              />

              {monthGroups.map((group) => (
                <section
                  key={group.key}
                  aria-labelledby={'month-' + group.key}
                  className="mb-9"
                >
                  <h3
                    id={'month-' + group.key}
                    className="mb-4 pl-7 text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500"
                  >
                    {group.label}
                  </h3>

                  <div className="space-y-5">
                    {group.entries.map((entry) => (
                      <article key={entry.id} className="relative pl-7">
                        <span
                          aria-hidden="true"
                          className={
                            'absolute left-[3px] top-6 size-[9px] rounded-full border-2 border-[#09090b] ring-1 ring-white/15 ' +
                            CATEGORY_META[entry.category].dot
                          }
                        />

                        <details className="group border-b border-white/[0.075] pb-5">
                          <summary className="list-none cursor-pointer rounded-xl py-1 outline-none transition-colors duration-100 marker:hidden focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-4 focus-visible:ring-offset-[#09090b] [&::-webkit-details-marker]:hidden">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                              <CategoryLabel
                                category={entry.category}
                                isEnglish={isEnglish}
                              />
                              <time
                                dateTime={entry.published_at}
                                className="text-[11px] text-zinc-600"
                              >
                                {dateLabel(entry.published_at, isEnglish)}
                              </time>
                            </div>
                            <div className="mt-3 flex items-start justify-between gap-4">
                              <div className="min-w-0">
                                <h4 className="text-base font-semibold leading-snug tracking-[-0.02em] text-white sm:text-lg">
                                  {entryTitle(entry, isEnglish)}
                                </h4>
                                <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-400">
                                  {entryExcerpt(entry, isEnglish)}
                                </p>
                              </div>
                              <span
                                aria-hidden="true"
                                className="mt-1 grid size-8 shrink-0 place-items-center rounded-full border border-white/10 text-zinc-400 transition-colors duration-100 group-hover:border-emerald-300/25 group-hover:text-emerald-200 group-open:rotate-180"
                              >
                                <ChevronDown size={15} />
                              </span>
                            </div>
                            <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300/85">
                              <span className="group-open:hidden">
                                {isEnglish ? 'Read more' : 'Ver detalhes'}
                              </span>
                              <span className="hidden group-open:inline">
                                {isEnglish ? 'Show less' : 'Fechar detalhes'}
                              </span>
                            </span>
                          </summary>

                          <div className="mt-4 rounded-xl border border-white/[0.065] bg-white/[0.025] p-4 sm:p-5">
                            <p className="whitespace-pre-line text-sm leading-7 text-zinc-300">
                              {entryContent(entry, isEnglish) ||
                                entryExcerpt(entry, isEnglish)}
                            </p>
                            <Link
                              href={
                                '/changelog/' + encodeURIComponent(entry.slug)
                              }
                              className="mt-4 inline-flex min-h-10 items-center gap-2 text-xs font-semibold text-emerald-300 transition-colors hover:text-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                            >
                              {isEnglish
                                ? 'Open full update'
                                : 'Consultar atualização completa'}
                              <ArrowUpRight aria-hidden="true" size={14} />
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
            <div
              className="mt-8 space-y-5"
              role="status"
              aria-label={
                isEnglish ? 'Loading updates' : 'A carregar atualizações'
              }
            >
              <span className="sr-only">
                {isEnglish ? 'Loading updates…' : 'A carregar atualizações…'}
              </span>
              {[0, 1, 2].map((item) => (
                <div
                  key={item}
                  className="animate-pulse border-b border-white/[0.07] pb-5 pl-7 motion-reduce:animate-none"
                >
                  <div className="h-3 w-28 rounded bg-white/[0.08]" />
                  <div className="mt-4 h-5 w-2/3 rounded bg-white/[0.08]" />
                  <div className="mt-3 h-3 w-full max-w-2xl rounded bg-white/[0.055]" />
                </div>
              ))}
            </div>
          ) : null}

          {!requestError && canLoadMore ? (
            <div className="mt-8 flex justify-center">
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={isLoading}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-white/10 bg-white/[0.025] px-5 text-sm font-semibold text-zinc-200 transition-colors duration-100 hover:border-emerald-300/25 hover:bg-emerald-300/[0.055] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:cursor-wait disabled:opacity-55"
              >
                {isLoading
                  ? isEnglish
                    ? 'Loading…'
                    : 'A carregar…'
                  : isEnglish
                    ? 'Load more updates'
                    : 'Carregar mais atualizações'}
                {!isLoading ? (
                  <ArrowDown
                    aria-hidden="true"
                    size={15}
                    className="text-emerald-300"
                  />
                ) : null}
              </button>
            </div>
          ) : null}

          {!hasFilters && !canLoadMore && totalCount > 0 ? (
            <p className="mt-8 text-center text-xs text-zinc-600">
              {isEnglish ? 'You are all caught up.' : 'Estás a par de tudo.'}
            </p>
          ) : null}
        </section>

        <section className="mt-20 border-t border-white/[0.08] pt-12 text-center sm:mt-24 sm:pt-16">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300/80">
            {isEnglish ? 'The story continues' : 'A história continua'}
          </p>
          <h2 className="mx-auto mt-4 max-w-2xl text-balance text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
            {isEnglish
              ? 'There is still so much to build.'
              : 'Ainda há muito por construir.'}
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-zinc-400 sm:text-base">
            {isEnglish
              ? 'We are working to make Silentra better, one thoughtful improvement at a time. Thank you for being part of this journey.'
              : 'Estamos a trabalhar para tornar a Silentra cada vez melhor. Obrigado por fazeres parte desta evolução.'}
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-emerald-300 px-5 text-sm font-semibold text-[#07120d] transition-colors duration-100 hover:bg-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b]"
            >
              {isEnglish ? 'Discover Silentra' : 'Conhecer a Silentra'}
              <ArrowUpRight aria-hidden="true" size={15} />
            </Link>
            <a
              href="mailto:support@silentra.me?subject=Sugest%C3%A3o%20para%20a%20Silentra"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/10 px-5 text-sm font-semibold text-zinc-300 transition-colors duration-100 hover:bg-white/[0.05] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            >
              {isEnglish ? 'Share an idea' : 'Enviar uma sugestão'}
            </a>
          </div>
        </section>

        <footer className="mt-16 border-t border-white/[0.06] pt-6 text-center text-[11px] text-zinc-600">
          SILENTRA JOURNAL{' '}
          <span aria-hidden="true" className="mx-2 text-zinc-800">
            ·
          </span>
          {isEnglish
            ? 'A clearer view of what is changing.'
            : 'Uma visão clara do que está a mudar.'}
        </footer>
      </div>
    </main>
  );
}

function CategoryLabel({
  category,
  isEnglish,
}: {
  category: Category;
  isEnglish: boolean;
}) {
  const meta = CATEGORY_META[category];
  const Icon = meta.icon;

  return (
    <span
      className={
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold ' +
        meta.tone
      }
    >
      <Icon aria-hidden="true" size={12} strokeWidth={2} />
      {isEnglish ? meta.en : meta.pt}
    </span>
  );
}
