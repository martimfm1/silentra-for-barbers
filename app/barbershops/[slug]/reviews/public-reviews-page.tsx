'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Star } from 'lucide-react';
import { accountSelect } from '@/components/auth/account-shell';
import {
  LightPanel,
  PublicHero,
  publicLink,
  publicMain,
  publicPrimary,
} from '@/components/marketing/public-ui';
import { SiteNavbar } from '@/components/site-navbar';
import { useLanguage } from '@/context/LanguageContext';

type Review = {
  id: string;
  client_name: string;
  rating: number;
  comment?: string | null;
  owner_reply?: string | null;
  created_at?: string;
};

type ReviewsPayload = {
  data?: {
    reviews?: Review[];
    rating?: number;
    reviewsCount?: number;
  };
  error?: string;
};

type SortMode = 'newest' | 'highest' | 'lowest';

export function PublicReviewsPage({
  slug,
  barbershopName,
  city,
}: {
  slug: string;
  barbershopName: string;
  city?: string | null;
}) {
  const { locale } = useLanguage();
  const isEnglish = locale === 'en';
  const [reviews, setReviews] = useState<Review[]>([]);
  const [average, setAverage] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [query, setQuery] = useState('');
  const [ratingFilter, setRatingFilter] = useState<number | 'all'>('all');
  const [sort, setSort] = useState<SortMode>('newest');
  const [withCommentOnly, setWithCommentOnly] = useState(false);

  const loadReviews = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      setHasError(false);
      try {
        const response = await fetch(
          `/api/public/barbershops/${encodeURIComponent(slug)}`,
          {
            method: 'GET',
            cache: 'no-store',
            headers: { Accept: 'application/json' },
            signal,
          },
        );
        const payload = (await response.json()) as ReviewsPayload;
        if (!response.ok || !payload.data) {
          throw new Error(payload.error || 'Unable to load reviews');
        }
        const items = Array.isArray(payload.data.reviews)
          ? payload.data.reviews
          : [];
        setReviews(items);
        setAverage(Number(payload.data.rating || 0));
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return;
        setHasError(true);
      } finally {
        if (!signal?.aborted) setIsLoading(false);
      }
    },
    [slug],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadReviews(controller.signal);
    return () => controller.abort();
  }, [loadReviews]);

  const filteredReviews = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const filtered = reviews.filter((review) => {
      if (ratingFilter !== 'all' && Number(review.rating) !== ratingFilter) {
        return false;
      }
      if (withCommentOnly && !review.comment?.trim()) return false;
      if (!normalizedQuery) return true;
      return (
        (review.client_name || '')
          .toLocaleLowerCase()
          .includes(normalizedQuery) ||
        (review.comment || '').toLocaleLowerCase().includes(normalizedQuery)
      );
    });

    return filtered.sort((a, b) => {
      if (sort === 'highest') return b.rating - a.rating;
      if (sort === 'lowest') return a.rating - b.rating;
      return (
        new Date(b.created_at || 0).getTime() -
        new Date(a.created_at || 0).getTime()
      );
    });
  }, [reviews, query, ratingFilter, sort, withCommentOnly]);

  const distribution = useMemo(
    () =>
      [5, 4, 3, 2, 1].map((rating) => ({
        rating,
        count: reviews.filter((review) => Number(review.rating) === rating)
          .length,
      })),
    [reviews],
  );

  const dateLabel = (value?: string) => {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(isEnglish ? 'en-GB' : 'pt-PT', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  };

  const copy = isEnglish
    ? {
        title: 'Reviews',
        intro: `See what customers say about ${barbershopName}.`,
        back: 'Back to barbershop',
        total: 'customer reviews',
        average: 'Average rating',
        distribution: 'Rating breakdown',
        search: 'Search reviews or customer names',
        sort: 'Sort by',
        newest: 'Most recent',
        highest: 'Highest rating',
        lowest: 'Lowest rating',
        all: 'All ratings',
        commentsOnly: 'Reviews with comments only',
        results: 'Showing',
        of: 'of',
        noReviews: 'No reviews yet',
        noReviewsHint:
          'When customers share their experience, it will appear here.',
        noMatches: 'No reviews match these filters.',
        noMatchesHint: 'Try changing your search or clearing the filters.',
        clear: 'Clear filters',
        noComment: 'No written comment',
        retry: 'Try again',
        error: 'Could not load reviews.',
        verified: 'Customer review',
        collection:
          'Reviews are requested by email after a completed appointment. The barbershop can hide reviews; hidden ones are not shown or counted in the average.',
      }
    : {
        title: 'Avaliações',
        intro: `Vê o que os clientes dizem sobre ${barbershopName}.`,
        back: 'Voltar à barbearia',
        total: 'avaliações de clientes',
        average: 'Classificação média',
        distribution: 'Distribuição das avaliações',
        search: 'Pesquisar avaliações ou nomes',
        sort: 'Ordenar por',
        newest: 'Mais recentes',
        highest: 'Melhor classificação',
        lowest: 'Pior classificação',
        all: 'Todas as classificações',
        commentsOnly: 'Só avaliações com comentário',
        results: 'A mostrar',
        of: 'de',
        noReviews: 'Ainda não existem avaliações',
        noReviewsHint:
          'Quando os clientes partilharem a sua experiência, ela aparecerá aqui.',
        noMatches: 'Não existem avaliações com estes filtros.',
        noMatchesHint: 'Experimenta alterar a pesquisa ou limpar os filtros.',
        clear: 'Limpar filtros',
        noComment: 'Sem comentário escrito',
        retry: 'Tentar novamente',
        error: 'Não foi possível carregar as avaliações.',
        verified: 'Avaliação de cliente',
        collection:
          'As avaliações são pedidas por email depois de um atendimento concluído. A barbearia pode ocultar avaliações; as ocultadas não aparecem nem contam para a média.',
      };

  const hasFilters =
    Boolean(query) || ratingFilter !== 'all' || withCommentOnly;
  const clearFilters = () => {
    setQuery('');
    setRatingFilter('all');
    setWithCommentOnly(false);
  };
  const pill = (active: boolean) =>
    `inline-flex min-h-11 items-center gap-1.5 rounded-[var(--silentra-radius-control)] px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ${
      active
        ? 'bg-[#F5F5F5] text-[#101010]'
        : 'text-[var(--text-secondary)] hover:bg-[#202020] hover:text-[var(--text-primary)]'
    }`;

  return (
    <div className="min-h-[100svh] overflow-x-clip bg-[#101010] text-[var(--text-primary)] antialiased">
      <SiteNavbar />
      <main className={publicMain}>
        <PublicHero
          title={copy.title}
          intro={`${copy.intro}${city ? ` ${city}.` : ''}`}
        >
          <Link
            href={`/barbershops/${encodeURIComponent(slug)}`}
            className={`${publicLink} mt-4 inline-flex min-h-11 items-center`}
          >
            {copy.back}
          </Link>
        </PublicHero>

        {!isLoading && !hasError && reviews.length > 0 ? (
          <LightPanel className="mt-10 sm:mt-14">
            <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:items-end lg:gap-16">
              <div>
                <p className="text-[clamp(5rem,14vw,9rem)] font-semibold leading-[0.85] tabular-nums tracking-[-0.07em]">
                  {average.toLocaleString(isEnglish ? 'en-GB' : 'pt-PT', {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  })}
                </p>
                <p className="mt-5 text-lg text-[#5C5C5C]">
                  {copy.average}, {reviews.length} {copy.total}
                </p>
              </div>
              <dl aria-label={copy.distribution} className="space-y-3">
                {distribution.map(({ rating, count }) => (
                  <div
                    key={rating}
                    className="grid grid-cols-[2.5rem_1fr_2rem] items-center gap-3 text-base tabular-nums"
                  >
                    <dt className="inline-flex items-center gap-1 font-semibold">
                      {rating}
                      <Star
                        className="size-3.5 fill-current"
                        aria-hidden="true"
                      />
                    </dt>
                    <div
                      className="h-2 overflow-hidden rounded-full bg-[#DCDCDC]"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full rounded-full bg-[#101010]"
                        style={{
                          width: `${(count / reviews.length) * 100}%`,
                        }}
                      />
                    </div>
                    <dd className="text-right text-[#5C5C5C]">{count}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </LightPanel>
        ) : null}

        {!isLoading && !hasError && reviews.length > 0 ? (
          <section
            className="mt-12 grid gap-4 border-t border-[var(--border-subtle)] pt-8 sm:mt-16"
            aria-label={copy.title}
          >
            <p className="max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
              {copy.collection}
            </p>

            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_16rem]">
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={copy.search}
                aria-label={copy.search}
                className={accountSelect}
              />
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as SortMode)}
                className={accountSelect}
                aria-label={copy.sort}
              >
                <option value="newest">{copy.newest}</option>
                <option value="highest">{copy.highest}</option>
                <option value="lowest">{copy.lowest}</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setRatingFilter('all')}
                aria-pressed={ratingFilter === 'all'}
                className={pill(ratingFilter === 'all')}
              >
                {copy.all}
              </button>
              {[5, 4, 3, 2, 1].map((rating) => (
                <button
                  key={rating}
                  type="button"
                  onClick={() =>
                    setRatingFilter(ratingFilter === rating ? 'all' : rating)
                  }
                  aria-pressed={ratingFilter === rating}
                  className={pill(ratingFilter === rating)}
                >
                  {rating}
                  <Star className="size-3.5 fill-current" aria-hidden="true" />
                </button>
              ))}
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-base text-[var(--text-secondary)] sm:ml-auto">
                <input
                  type="checkbox"
                  checked={withCommentOnly}
                  onChange={(event) => setWithCommentOnly(event.target.checked)}
                  className="size-5 accent-[#36E6A0]"
                />
                {copy.commentsOnly}
              </label>
            </div>

            <p
              className="flex min-h-11 flex-wrap items-center gap-x-4 text-base text-[var(--text-secondary)]"
              aria-live="polite"
            >
              {copy.results} {filteredReviews.length} {copy.of} {reviews.length}
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className={`${publicLink} min-h-11`}
                >
                  {copy.clear}
                </button>
              )}
            </p>
          </section>
        ) : null}

        {isLoading ? (
          <div className="mt-16 flex min-h-48 items-center gap-3 border-t border-[var(--border-subtle)] text-base text-[var(--text-secondary)]">
            <Loader2 className="size-5 animate-spin" aria-hidden="true" />
            {isEnglish ? 'Loading reviews…' : 'A carregar avaliações…'}
          </div>
        ) : hasError ? (
          <div
            className="mt-16 border-t border-[var(--border-subtle)] pt-8"
            role="alert"
          >
            <p className="text-xl font-semibold tracking-[-0.03em]">
              {copy.error}
            </p>
            <button
              type="button"
              onClick={() => void loadReviews()}
              className={`${publicPrimary} mt-6`}
            >
              {copy.retry}
            </button>
          </div>
        ) : filteredReviews.length ? (
          <ul className="mt-4 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
            {filteredReviews.map((review) => (
              <li
                key={review.id}
                className="grid gap-3 py-8 lg:grid-cols-[1fr_2fr] lg:gap-16"
              >
                <div className="min-w-0">
                  <h2 className="truncate text-xl font-semibold tracking-[-0.03em]">
                    {review.client_name || (isEnglish ? 'Customer' : 'Cliente')}
                  </h2>
                  <p className="mt-1 text-base text-[var(--text-secondary)]">
                    {dateLabel(review.created_at)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p
                    className="flex items-center gap-1"
                    aria-label={`${review.rating} ${copy.of} 5`}
                  >
                    {[1, 2, 3, 4, 5].map((value) => (
                      <Star
                        key={value}
                        className={`size-4 ${value <= review.rating ? 'fill-current' : 'text-[#6F6F6F]'}`}
                        aria-hidden="true"
                      />
                    ))}
                  </p>
                  {review.comment?.trim() ? (
                    <p className="mt-3 max-w-2xl whitespace-pre-wrap break-words text-lg leading-relaxed">
                      {review.comment}
                    </p>
                  ) : (
                    <p className="mt-3 text-base text-[var(--text-secondary)]">
                      {copy.noComment}
                    </p>
                  )}
                  {review.owner_reply?.trim() && (
                    <div className="mt-5 max-w-2xl border-l-2 border-[var(--border-strong)] pl-5">
                      <p className="text-base font-semibold">
                        {isEnglish
                          ? 'Barbershop reply'
                          : 'Resposta da barbearia'}
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-base leading-relaxed text-[var(--text-secondary)]">
                        {review.owner_reply}
                      </p>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-16 border-t border-[var(--border-subtle)] pt-8">
            <h2 className="text-xl font-semibold tracking-[-0.03em]">
              {reviews.length ? copy.noMatches : copy.noReviews}
            </h2>
            <p className="mt-2 max-w-md text-base leading-relaxed text-[var(--text-secondary)]">
              {reviews.length ? copy.noMatchesHint : copy.noReviewsHint}
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
