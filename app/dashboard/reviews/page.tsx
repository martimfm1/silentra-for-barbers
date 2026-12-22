'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MessageSquareText,
  RefreshCw,
  Search,
  Star,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Eye,
  EyeOff,
  Reply,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ManagementPageHeader } from '@/app/dashboard/_components/shared/ManagementPageHeader';
import { cn } from '@/lib/utils';

type Review = {
  id: string;
  barbershop_id: string;
  client_name: string;
  rating: number;
  comment: string | null;
  created_at: string;
  professional_id?: string | null;
  professionals?: { name?: string | null } | null;
  owner_reply?: string | null;
  owner_replied_at?: string | null;
  moderation_status?: 'published' | 'hidden';
};

type ReviewsResponse = {
  reviews?: Review[];
  total?: number;
  stats?: {
    average: number;
    total: number;
    distribution: { rating: number; count: number }[];
  };
  error?: string;
};

const PAGE_SIZE = 20;

function dateLabel(value: string, locale: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function RatingStars({
  rating,
  size = 'size-3.5',
}: {
  rating: number;
  size?: string;
}) {
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={rating + ' de 5 estrelas'}
    >
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          className={cn(
            size,
            value <= rating ? 'fill-amber-400 text-amber-400' : 'text-zinc-700',
          )}
        />
      ))}
    </span>
  );
}

export default function ReviewsDashboardPage() {
  const { locale } = useLanguage();
  const en = locale === 'en';
  const [reviews, setReviews] = useState<Review[]>([]);
  const [stats, setStats] = useState<NonNullable<ReviewsResponse['stats']>>({
    average: 0,
    total: 0,
    distribution: [5, 4, 3, 2, 1].map((rating) => ({ rating, count: 0 })),
  });
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [rating, setRating] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [savingReviewId, setSavingReviewId] = useState<string | null>(null);

  const copy = en
    ? {
        eyebrow: 'Customer experience',
        title: 'Reviews',
        subtitle:
          'A clear view of your customers’ feedback and your barbershop reputation.',
        average: 'Average rating',
        total: 'Total reviews',
        distribution: 'Rating breakdown',
        latest: 'Customer feedback',
        latestHint:
          'Read, reply to and manage the reviews your customers leave.',
        search: 'Search customer or comment…',
        all: 'All ratings',
        noReviews: 'No reviews yet',
        noReviewsHint:
          'Customer feedback will appear here after the first review.',
        noResults: 'No reviews match these filters.',
        noResultsHint: 'Try another search or rating.',
        retry: 'Try again',
        previous: 'Previous',
        next: 'Next',
        page: 'Page',
        of: 'of',
        noComment: 'No written comment',
        verified: 'Verified appointment',
        reply: 'Your reply',
        replyPlaceholder: 'Write a thoughtful reply to your customer…',
        saveReply: 'Save reply',
        hide: 'Hide review',
        publish: 'Publish review',
        hidden: 'Hidden from public profile',
        visible: 'Published on public profile',
        barber: 'Barber',
        refresh: 'Refresh',
        results: 'reviews',
        response: 'Barbershop response',
        replied: 'You have replied to this review',
        notReplied: 'Awaiting your reply',
        reputation: 'Your reputation at a glance',
        distributionHint: 'How customers rate their experience',
        management: 'Thoughtful replies build trust',
        managementHint:
          'Thank customers for positive feedback and respond constructively to concerns. Hidden reviews are removed from your public profile.',
        saving: 'Saving…',
      }
    : {
        eyebrow: 'Experiência do cliente',
        title: 'Avaliações',
        subtitle:
          'Acompanha a opinião dos clientes e gere a reputação da tua barbearia.',
        average: 'Classificação média',
        total: 'Total de avaliações',
        distribution: 'Distribuição das classificações',
        latest: 'Opiniões dos clientes',
        latestHint:
          'Lê, responde e gere as avaliações deixadas pelos teus clientes.',
        search: 'Pesquisar cliente ou comentário…',
        all: 'Todas as classificações',
        noReviews: 'Ainda não existem avaliações',
        noReviewsHint:
          'As opiniões dos clientes aparecem aqui após a primeira avaliação.',
        noResults: 'Não existem avaliações com estes filtros.',
        noResultsHint: 'Experimenta outra pesquisa ou classificação.',
        retry: 'Tentar novamente',
        previous: 'Anterior',
        next: 'Seguinte',
        page: 'Página',
        of: 'de',
        noComment: 'Sem comentário escrito',
        verified: 'Marcação verificada',
        reply: 'A tua resposta',
        replyPlaceholder: 'Escreve uma resposta cuidada ao teu cliente…',
        saveReply: 'Guardar resposta',
        hide: 'Ocultar avaliação',
        publish: 'Publicar avaliação',
        hidden: 'Oculta do perfil público',
        visible: 'Publicada no perfil público',
        barber: 'Barbeiro',
        refresh: 'Atualizar',
        results: 'avaliações',
        response: 'Resposta da barbearia',
        replied: 'Já respondeste a esta avaliação',
        notReplied: 'À espera da tua resposta',
        reputation: 'A reputação da tua barbearia',
        distributionHint: 'Como os clientes avaliam a experiência',
        management: 'Responder também faz parte do atendimento',
        managementHint:
          'Agradece os comentários positivos e responde de forma construtiva às críticas. As avaliações ocultas deixam de aparecer no perfil público.',
        saving: 'A guardar…',
      };

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(page * PAGE_SIZE),
      });
      if (search.trim()) params.set('search', search.trim());
      if (rating) params.set('rating', String(rating));
      const response = await fetch('/api/reviews?' + params.toString(), {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const payload = (await response.json()) as ReviewsResponse;
      if (!response.ok) throw new Error(payload.error || 'Request failed');
      setReviews(payload.reviews ?? []);
      if (payload.stats) setStats(payload.stats);
      setTotal(payload.total ?? 0);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : en
            ? 'Could not load reviews.'
            : 'Não foi possível carregar as avaliações.',
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, rating, en]);

  useEffect(() => {
    const timeout = window.setTimeout(
      () => void loadReviews(),
      search ? 250 : 0,
    );
    return () => window.clearTimeout(timeout);
  }, [loadReviews, search]);

  const updateReview = useCallback(
    async (
      reviewId: string,
      changes: {
        reply?: string | null;
        moderationStatus?: 'published' | 'hidden';
      },
    ) => {
      setSavingReviewId(reviewId);
      setError('');
      try {
        const response = await fetch('/api/reviews', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ reviewId, ...changes }),
        });
        const payload = (await response.json()) as { error?: string };
        if (!response.ok) throw new Error(payload.error || 'Request failed');
        await loadReviews();
      } catch (saveError) {
        setError(
          saveError instanceof Error
            ? saveError.message
            : en
              ? 'Could not update review.'
              : 'Não foi possível atualizar a avaliação.',
        );
      } finally {
        setSavingReviewId(null);
      }
    },
    [loadReviews, en],
  );

  const maxCount = useMemo(
    () => Math.max(1, ...stats.distribution.map((item) => item.count)),
    [stats.distribution],
  );
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const repliedCount = reviews.filter((review) =>
    Boolean(review.owner_reply?.trim()),
  ).length;

  return (
    <div className="dashboard-page mx-auto w-full max-w-[1500px] space-y-6 pb-10 pt-5 sm:space-y-7">
      <ManagementPageHeader
        icon={MessageSquareText}
        eyebrow={copy.eyebrow}
        title={copy.title}
        description={copy.subtitle}
        accentClassName="border-emerald-400/20 bg-emerald-400/10 text-emerald-300"
        actions={
          <Button
            variant="outline"
            onClick={() => void loadReviews()}
            disabled={loading}
            className="w-full sm:w-auto"
          >
            <RefreshCw
              className={cn('mr-2 size-4', loading && 'animate-spin')}
            />
            {copy.refresh}
          </Button>
        }
      />

      <section
        aria-label={copy.reputation}
        className="grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.35fr)]"
      >
        <Card className="dashboard-card relative overflow-hidden border-emerald-400/15 bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,0.12),transparent_58%)]">
          <CardContent className="flex h-full flex-col justify-between gap-6 p-5 sm:p-6">
            <div className="flex items-center gap-2 text-sm font-medium text-zinc-300">
              <span className="grid size-9 place-items-center rounded-xl border border-amber-400/15 bg-amber-400/10 text-amber-300">
                <Star className="size-4 fill-current" />
              </span>
              {copy.reputation}
            </div>
            <div className="flex flex-wrap items-end justify-between gap-5">
              <div>
                <div className="flex items-baseline gap-2">
                  <span className="text-5xl font-semibold tracking-[-0.06em] text-zinc-50 tabular-nums">
                    {stats.average.toFixed(1)}
                  </span>
                  <span className="text-base text-zinc-500">/ 5</span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <RatingStars
                    rating={Math.round(stats.average)}
                    size="size-4"
                  />
                  <span className="text-xs text-zinc-400">
                    {stats.total.toLocaleString(en ? 'en-GB' : 'pt-PT')}{' '}
                    {copy.results}
                  </span>
                </div>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-black/10 px-3 py-2 text-right">
                <p className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                  {copy.total}
                </p>
                <p className="mt-1 text-xl font-semibold text-zinc-100 tabular-nums">
                  {stats.total.toLocaleString(en ? 'en-GB' : 'pt-PT')}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="dashboard-card">
          <CardContent className="p-5 sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  {copy.distribution}
                </h2>
                <p className="mt-1 text-xs text-zinc-500">
                  {copy.distributionHint}
                </p>
              </div>
              <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/[0.06] bg-white/[0.025] text-emerald-300">
                <TrendingUp className="size-4" />
              </span>
            </div>
            <div className="space-y-3">
              {stats.distribution.map((item) => (
                <button
                  key={item.rating}
                  type="button"
                  onClick={() => {
                    setRating((current) =>
                      current === item.rating ? null : item.rating,
                    );
                    setPage(0);
                  }}
                  aria-label={item.rating + ' estrelas: ' + item.count}
                  aria-pressed={rating === item.rating}
                  className={cn(
                    'group flex min-h-8 w-full items-center gap-3 rounded-lg px-2 text-left transition-colors hover:bg-white/[0.035]',
                    rating === item.rating &&
                      'bg-emerald-400/[0.08] ring-1 ring-emerald-400/20',
                  )}
                >
                  <span className="w-3 text-xs font-medium tabular-nums text-zinc-400">
                    {item.rating}
                  </span>
                  <Star className="size-3.5 shrink-0 fill-amber-400 text-amber-400" />
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
                    <span
                      className="block h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-[width] duration-300"
                      style={{ width: (item.count / maxCount) * 100 + '%' }}
                    />
                  </span>
                  <span className="w-8 text-right text-xs tabular-nums text-zinc-500">
                    {item.count}
                  </span>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
              {copy.latest}
            </h2>
            <p className="mt-1 text-sm text-zinc-500">{copy.latestHint}</p>
          </div>
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <Reply className="size-3.5 text-emerald-300" />
              {repliedCount}/{reviews.length}
            </span>
            <span className="text-zinc-700">·</span>
            <span className="tabular-nums">
              {total.toLocaleString(en ? 'en-GB' : 'pt-PT')} {copy.results}
            </span>
          </div>
        </div>

        <Card className="dashboard-card">
          <CardContent className="flex flex-col gap-3 p-3 sm:flex-row sm:p-4">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
              <Input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(0);
                }}
                placeholder={copy.search}
                aria-label={copy.search}
                className="h-11 border-white/[0.08] bg-white/[0.025] pl-9 text-sm placeholder:text-zinc-600"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {[null, 5, 4, 3, 2, 1].map((value) => (
                <Button
                  key={value ?? 'all'}
                  type="button"
                  size="sm"
                  variant={rating === value ? 'secondary' : 'outline'}
                  onClick={() => {
                    setRating(value);
                    setPage(0);
                  }}
                  aria-pressed={rating === value}
                  className={cn(
                    'min-w-10 border-white/[0.08] px-3',
                    rating === value &&
                      'border-emerald-400/25 bg-emerald-400/10 text-emerald-200 hover:bg-emerald-400/15',
                  )}
                >
                  {value === null ? (
                    copy.all
                  ) : (
                    <>
                      <Star className="mr-1 size-3 fill-current" />
                      {value}
                    </>
                  )}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>

        {loading ? (
          <div className="grid gap-3">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="h-48 animate-pulse rounded-2xl border border-white/[0.07] bg-white/[0.018]"
              />
            ))}
          </div>
        ) : error ? (
          <Card className="border-red-400/20">
            <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
              <p className="text-sm text-red-300">{error}</p>
              <Button variant="outline" onClick={() => void loadReviews()}>
                {copy.retry}
              </Button>
            </CardContent>
          </Card>
        ) : reviews.length ? (
          <div className="grid gap-3">
            {reviews.map((review) => {
              const isHidden = review.moderation_status === 'hidden';
              const draft = replyDrafts[review.id] ?? review.owner_reply ?? '';
              const isSaving = savingReviewId === review.id;
              return (
                <Card
                  key={review.id}
                  className={cn(
                    'dashboard-card group transition-colors duration-200 hover:border-white/[0.13]',
                    isHidden && 'border-amber-400/15',
                  )}
                >
                  <CardContent className="p-4 sm:p-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.035] text-sm font-semibold text-zinc-300">
                          {(review.client_name || (en ? 'C' : 'C'))
                            .trim()
                            .charAt(0)
                            .toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-zinc-100">
                            {review.client_name ||
                              (en ? 'Customer' : 'Cliente')}
                          </p>
                          <p className="mt-1 text-xs text-zinc-500">
                            {dateLabel(review.created_at, locale)}
                            {review.professionals?.name
                              ? ' · ' +
                                copy.barber +
                                ': ' +
                                review.professionals.name
                              : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                        <span className="inline-flex items-center gap-2 rounded-lg border border-amber-400/15 bg-amber-400/[0.07] px-2.5 py-2">
                          <RatingStars rating={review.rating} />
                          <span className="text-xs font-semibold tabular-nums text-amber-200">
                            {review.rating}.0
                          </span>
                        </span>
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] font-medium',
                            isHidden
                              ? 'border-amber-400/15 bg-amber-400/[0.06] text-amber-200'
                              : 'border-emerald-400/15 bg-emerald-400/[0.06] text-emerald-200',
                          )}
                        >
                          {isHidden ? (
                            <EyeOff className="size-3.5" />
                          ) : (
                            <Eye className="size-3.5" />
                          )}
                          {isHidden ? copy.hidden : copy.visible}
                        </span>
                      </div>
                    </div>

                    <div className="ml-0 mt-4 sm:ml-[52px]">
                      <p
                        className={cn(
                          'whitespace-pre-wrap break-words text-sm leading-6',
                          review.comment?.trim()
                            ? 'text-zinc-300'
                            : 'italic text-zinc-500',
                        )}
                      >
                        {review.comment?.trim() || copy.noComment}
                      </p>
                      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/[0.06] pt-3 text-[11px] text-zinc-500">
                        <span className="inline-flex items-center gap-1.5">
                          <ShieldCheck className="size-3.5 text-emerald-300" />
                          {copy.verified}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MessageSquareText
                            className={cn(
                              'size-3.5',
                              review.owner_reply
                                ? 'text-emerald-300'
                                : 'text-zinc-600',
                            )}
                          />
                          {review.owner_reply ? copy.replied : copy.notReplied}
                        </span>
                      </div>

                      <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.018] p-3 sm:p-4">
                        {review.owner_reply && (
                          <div className="mb-3 rounded-lg border-l-2 border-emerald-400/50 bg-emerald-400/[0.045] px-3 py-2">
                            <p className="text-[11px] font-semibold text-emerald-300">
                              {copy.response}
                            </p>
                            <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-zinc-300">
                              {review.owner_reply}
                            </p>
                          </div>
                        )}
                        <label
                          htmlFor={'review-reply-' + review.id}
                          className="mb-2 flex items-center gap-2 text-xs font-semibold text-zinc-300"
                        >
                          <Reply className="size-3.5 text-emerald-300" />
                          {copy.reply}
                        </label>
                        <textarea
                          id={'review-reply-' + review.id}
                          value={draft}
                          onChange={(event) =>
                            setReplyDrafts((current) => ({
                              ...current,
                              [review.id]: event.target.value,
                            }))
                          }
                          placeholder={copy.replyPlaceholder}
                          maxLength={1500}
                          rows={2}
                          className="min-h-20 w-full resize-y rounded-lg border border-white/[0.08] bg-black/10 px-3 py-2.5 text-sm leading-5 text-zinc-200 outline-none transition placeholder:text-zinc-600 focus:border-emerald-400/35 focus:ring-2 focus:ring-emerald-400/10"
                        />
                        <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isSaving}
                            onClick={() =>
                              void updateReview(review.id, {
                                moderationStatus: isHidden
                                  ? 'published'
                                  : 'hidden',
                              })
                            }
                            className={cn(
                              'justify-start px-2 text-xs',
                              isHidden
                                ? 'text-emerald-300 hover:bg-emerald-400/[0.07] hover:text-emerald-200'
                                : 'text-zinc-500 hover:bg-amber-400/[0.06] hover:text-amber-200',
                            )}
                          >
                            {isHidden ? (
                              <Eye className="mr-2 size-3.5" />
                            ) : (
                              <EyeOff className="mr-2 size-3.5" />
                            )}
                            {isHidden ? copy.publish : copy.hide}
                          </Button>
                          <div className="flex items-center justify-between gap-3 sm:justify-end">
                            <span className="text-[10px] tabular-nums text-zinc-600">
                              {draft.length}/1500
                            </span>
                            <Button
                              size="sm"
                              disabled={
                                isSaving ||
                                draft.trim().length === 0 ||
                                draft.trim() ===
                                  (review.owner_reply ?? '').trim()
                              }
                              onClick={() =>
                                void updateReview(review.id, {
                                  reply: draft.trim(),
                                })
                              }
                              className="min-w-32 bg-emerald-400 text-zinc-950 hover:bg-emerald-300"
                            >
                              {isSaving ? (
                                <>
                                  <RefreshCw className="mr-2 size-3.5 animate-spin" />
                                  {copy.saving}
                                </>
                              ) : (
                                <>
                                  <Reply className="mr-2 size-3.5" />
                                  {copy.saveReply}
                                </>
                              )}
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card className="border-dashed border-white/[0.12] bg-white/[0.012]">
            <CardContent className="flex flex-col items-center px-6 py-14 text-center">
              <span className="grid size-12 place-items-center rounded-2xl border border-white/[0.07] bg-white/[0.035] text-zinc-400">
                <MessageSquareText className="size-5" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-zinc-100">
                {search || rating ? copy.noResults : copy.noReviews}
              </h3>
              <p className="mt-1 max-w-sm text-sm leading-6 text-zinc-500">
                {search || rating ? copy.noResultsHint : copy.noReviewsHint}
              </p>
              {(search || rating) && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setSearch('');
                    setRating(null);
                    setPage(0);
                  }}
                >
                  {copy.all}
                </Button>
              )}
            </CardContent>
          </Card>
        )}

        {pages > 1 && (
          <div className="flex flex-col gap-3 border-t border-white/[0.06] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-zinc-500">
              {copy.page}{' '}
              <span className="font-medium text-zinc-300">{page + 1}</span>{' '}
              {copy.of} {pages}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 0 || loading}
                onClick={() => setPage((value) => Math.max(0, value - 1))}
              >
                <ChevronLeft className="mr-1 size-4" />
                {copy.previous}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page + 1 >= pages || loading}
                onClick={() => setPage((value) => value + 1)}
              >
                {copy.next}
                <ChevronRight className="ml-1 size-4" />
              </Button>
            </div>
          </div>
        )}
      </section>

      <Card className="border-emerald-400/10 bg-emerald-400/[0.025]">
        <CardContent className="flex items-start gap-3 p-4 sm:p-5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-emerald-400/15 bg-emerald-400/[0.07] text-emerald-300">
            <Sparkles className="size-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-zinc-200">
              {copy.management}
            </p>
            <p className="mt-1 text-sm leading-6 text-zinc-500">
              {copy.managementHint}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
