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
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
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
      setError(loadError instanceof Error ? loadError.message : (en ? 'Could not load reviews.' : 'Não foi possível carregar as avaliações.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, rating, en]);

  useEffect(() => {
    const timeout = window.setTimeout(() => void loadReviews(), search ? 250 : 0);
    return () => window.clearTimeout(timeout);
  }, [loadReviews, search]);


  const updateReview = useCallback(async (
    reviewId: string,
    changes: { reply?: string | null; moderationStatus?: 'published' | 'hidden' },
  ) => {
    setSavingReviewId(reviewId);
    setError('');
    try {
      const response = await fetch('/api/reviews', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ reviewId, ...changes }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Request failed');
      await loadReviews();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : (en ? 'Could not update review.' : 'Não foi possível atualizar a avaliação.'));
    } finally {
      setSavingReviewId(null);
    }
  }, [loadReviews, en]);

  const maxCount = useMemo(
    () => Math.max(1, ...stats.distribution.map((item) => item.count)),
    [stats.distribution],
  );

  const copy = en
    ? {
        eyebrow: 'Customer experience',
        title: 'Reviews',
        subtitle: 'Understand what customers think about your barbershop.',
        average: 'Average rating',
        total: 'Total reviews',
        distribution: 'Rating distribution',
        latest: 'Latest reviews',
        search: 'Search customer or comment…',
        all: 'All ratings',
        noReviews: 'No reviews yet',
        noReviewsHint: 'Customer feedback will appear here after the first review.',
        noResults: 'No reviews match these filters.',
        noResultsHint: 'Try another search or rating.',
        retry: 'Try again',
        previous: 'Previous',
        next: 'Next',
        page: 'Page',
        of: 'of',
        noComment: 'No written comment',
        verified: 'Verified appointment',
        reply: 'Reply to customer',\n        saveReply: 'Save reply',\n        hide: 'Hide review',\n        publish: 'Publish review',\n        hidden: 'Hidden from public profile',\n        visible: 'Visible on public profile',\n        barber: 'Barber',
        accessTitle: 'Professional ratings are next',
        accessDescription: 'Individual barber profiles and per-professional rating history will be enabled once review-to-appointment linking is migrated.',
      }
    : {
        eyebrow: 'Experiência do cliente',
        title: 'Avaliações',
        subtitle: 'Percebe o que os clientes pensam sobre a tua barbearia.',
        average: 'Classificação média',
        total: 'Total de avaliações',
        distribution: 'Distribuição das avaliações',
        latest: 'Avaliações recentes',
        search: 'Pesquisar cliente ou comentário…',
        all: 'Todas as classificações',
        noReviews: 'Ainda não existem avaliações',
        noReviewsHint: 'As opiniões dos clientes aparecem aqui após a primeira avaliação.',
        noResults: 'Não existem avaliações com estes filtros.',
        noResultsHint: 'Experimenta outra pesquisa ou classificação.',
        retry: 'Tentar novamente',
        previous: 'Anterior',
        next: 'Seguinte',
        page: 'Página',
        of: 'de',
        noComment: 'Sem comentário escrito',
        verified: 'Marcação verificada',
        reply: 'Responder ao cliente',\n        saveReply: 'Guardar resposta',\n        hide: 'Ocultar avaliação',\n        publish: 'Publicar avaliação',\n        hidden: 'Oculta do perfil público',\n        visible: 'Visível no perfil público',\n        barber: 'Barbeiro',
        accessTitle: 'As avaliações por barbeiro são o próximo passo',
        accessDescription: 'O histórico individual e a classificação por profissional serão ativados depois da migração que liga cada avaliação à respetiva marcação.',
      };

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-6 px-3 pb-10 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{copy.eyebrow}</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{copy.title}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{copy.subtitle}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadReviews()} disabled={loading}>
          <RefreshCw className={cn('mr-2 size-4', loading && 'animate-spin')} />
          {en ? 'Refresh' : 'Atualizar'}
        </Button>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,1.4fr)]">
        <Card className="border-border/60">
          <CardContent className="flex items-center gap-4 p-5">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-amber-400/10 text-amber-500">
              <Star className="size-5 fill-current" />
            </span>
            <div className="min-w-0">
              <p className="text-sm text-muted-foreground">{copy.average}</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">{stats.average.toFixed(1)}<span className="ml-1 text-base font-medium text-muted-foreground">/5</span></p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/60">
          <CardContent className="flex items-center gap-4 p-5">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
              <MessageSquareText className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm text-muted-foreground">{copy.total}</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">{stats.total.toLocaleString(en ? 'en-GB' : 'pt-PT')}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/60">
          <CardContent className="p-5">
            <p className="mb-3 text-sm font-medium">{copy.distribution}</p>
            <div className="space-y-2">
              {stats.distribution.map((item) => (
                <div key={item.rating} className="flex items-center gap-2 text-xs">
                  <span className="w-3 text-right tabular-nums text-muted-foreground">{item.rating}</span>
                  <Star className="size-3 fill-amber-400 text-amber-400" />
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-amber-400 transition-[width] duration-300" style={{ width: (item.count / maxCount * 100) + '%' }} />
                  </div>
                  <span className="w-6 text-right tabular-nums text-muted-foreground">{item.count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </section>

      <Card className="border-border/60">
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder={copy.search} className="pl-9" />
            </div>
            <select
              value={rating ?? 'all'}
              onChange={(event) => { setRating(event.target.value === 'all' ? null : Number(event.target.value)); setPage(0); }}
              aria-label={copy.all}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground sm:w-52"
            >
              <option value="all">{copy.all}</option>
              {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} / 5</option>)}
            </select>
          </div>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">{copy.latest}</h2>
          <span className="text-xs tabular-nums text-muted-foreground">{total.toLocaleString(en ? 'en-GB' : 'pt-PT')} {en ? 'results' : 'resultados'}</span>
        </div>
        {loading ? (
          <div className="grid gap-3">
            {[0, 1, 2].map((item) => <div key={item} className="h-32 animate-pulse rounded-2xl border border-border/60 bg-muted/40" />)}
          </div>
        ) : error ? (
          <Card className="border-destructive/30">
            <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
              <p className="text-sm text-destructive">{error}</p>
              <Button variant="outline" onClick={() => void loadReviews()}>{copy.retry}</Button>
            </CardContent>
          </Card>
        ) : reviews.length ? (
          <div className="grid gap-3">
            {reviews.map((review) => (
              <Card key={review.id} className="border-border/60">
                <CardContent className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{review.client_name || (en ? 'Customer' : 'Cliente')}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{dateLabel(review.created_at, locale)}{review.professionals?.name ? ` · ${copy.barber}: ${review.professionals.name}` : ''}</p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/20 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-600 dark:text-amber-300">
                      <Star className="size-3.5 fill-current" /> {review.rating}/5
                    </span>
                  </div>
                  <p className={cn('mt-4 whitespace-pre-wrap break-words text-sm leading-6', review.comment?.trim() ? 'text-foreground/85' : 'italic text-muted-foreground')}>
                    {review.comment?.trim() || copy.noComment}
                  </p>
                  <div className="mt-4 flex items-center gap-1.5 border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
                    <Sparkles className="size-3.5 text-primary" />
                    {copy.verified}
                    <span className="ml-auto">{review.moderation_status === 'hidden' ? copy.hidden : copy.visible}</span>
                  </div>
                  {review.owner_reply && (
                    <div className="mt-3 rounded-xl border border-primary/15 bg-primary/[0.04] p-3">
                      <p className="text-xs font-semibold text-primary">{en ? 'Barbershop reply' : 'Resposta da barbearia'}</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-foreground/85">{review.owner_reply}</p>
                    </div>
                  )}
                  <div className="mt-4 space-y-2">
                    <label htmlFor={`review-reply-${review.id}`} className="text-xs font-medium text-muted-foreground">{copy.reply}</label>
                    <textarea
                      id={`review-reply-${review.id}`}
                      value={replyDrafts[review.id] ?? review.owner_reply ?? ''}
                      onChange={(event) => setReplyDrafts((current) => ({ ...current, [review.id]: event.target.value }))}
                      maxLength={1500}
                      rows={2}
                      className="w-full resize-y rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
                    />
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={savingReviewId === review.id}
                        onClick={() => void updateReview(review.id, { moderationStatus: review.moderation_status === 'hidden' ? 'published' : 'hidden' })}
                      >
                        {review.moderation_status === 'hidden' ? copy.publish : copy.hide}
                      </Button>
                      <Button
                        size="sm"
                        disabled={savingReviewId === review.id || (replyDrafts[review.id] ?? review.owner_reply ?? '').trim().length === 0}
                        onClick={() => void updateReview(review.id, { reply: (replyDrafts[review.id] ?? review.owner_reply ?? '').trim() })}
                      >
                        {copy.saveReply}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="border-dashed border-border/70">
            <CardContent className="flex flex-col items-center px-6 py-12 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground"><MessageSquareText className="size-5" /></span>
              <h3 className="mt-4 text-base font-semibold">{search || rating ? copy.noResults : copy.noReviews}</h3>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">{search || rating ? copy.noResultsHint : copy.noReviewsHint}</p>
            </CardContent>
          </Card>
        )}

        {pages > 1 && (
          <div className="flex items-center justify-between gap-3 pt-2">
            <Button variant="outline" size="sm" disabled={page === 0 || loading} onClick={() => setPage((value) => Math.max(0, value - 1))}><ChevronLeft className="mr-1 size-4" />{copy.previous}</Button>
            <span className="text-xs tabular-nums text-muted-foreground">{copy.page} {page + 1} {copy.of} {pages}</span>
            <Button variant="outline" size="sm" disabled={page + 1 >= pages || loading} onClick={() => setPage((value) => value + 1)}>{copy.next}<ChevronRight className="ml-1 size-4" /></Button>
          </div>
        )}
      </section>

      <Card className="border-primary/15 bg-primary/[0.035]">
        <CardContent className="flex items-start gap-3 p-4 sm:p-5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Sparkles className="size-4" /></span>
          <div>
            <p className="text-sm font-semibold">{copy.accessTitle}</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{copy.accessDescription}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
