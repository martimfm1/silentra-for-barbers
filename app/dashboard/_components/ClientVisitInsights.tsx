'use client';

import { useLanguage } from '@/context/LanguageContext';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { CalendarClock, Scissors, ShoppingBag, UserRound } from 'lucide-react';

export type CRMClientInsights = {
  completedVisitCount: number;
  lastVisitAt: string | null;
  intervalSampleCount: number;
  medianIntervalDays: number | null;
  expectedReturnAt: string | null;
  daysFromExpectedReturn: number | null;
  returnStatus: 'insufficient_data' | 'on_track' | 'due_soon' | 'overdue';
  mostFrequentProfessional: {
    id: string;
    name: string;
    visitCount: number;
    sharePercent: number;
    isHabitual: boolean;
  } | null;
  mostFrequentService: {
    id: string;
    name: string;
    visitCount: number;
    sharePercent: number;
    isRecurring: boolean;
  } | null;
  topProducts: Array<{
    name: string;
    quantity: number;
    purchaseCount: number;
    lastPurchasedAt: string;
  }>;
};

type Props = {
  insights: CRMClientInsights | null;
  compact?: boolean;
  unavailable?: boolean;
};

export function ClientVisitInsights({
  insights,
  compact = false,
  unavailable = false,
}: Props) {
  const { t, locale } = useLanguage();
  const dateLocale = locale === 'en' ? 'en-GB' : 'pt-PT';
  const formatDate = (value: string) =>
    new Intl.DateTimeFormat(dateLocale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Europe/Lisbon',
    }).format(new Date(value));

  const returnStatusLabel =
    insights?.returnStatus === 'on_track'
      ? t('crmDetail.returnOnTrack')
      : insights?.returnStatus === 'due_soon'
        ? t('crmDetail.returnDueSoon')
        : insights?.returnStatus === 'overdue'
          ? t('crmDetail.returnOverdue')
          : t('crmDetail.returnInsufficient');

  return (
    <Card
      className={
        compact
          ? 'border-white/[0.09] bg-white/[0.025] text-zinc-100'
          : 'border-white/10 bg-white/[0.03]'
      }
    >
      <CardHeader className={compact ? 'pb-3' : undefined}>
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarClock
            className="size-4 text-emerald-300"
            aria-hidden="true"
          />
          {t('crmDetail.visitPatterns')}
        </CardTitle>
        <CardDescription className={compact ? 'text-zinc-400' : undefined}>
          {t('crmDetail.visitPatternsDescription')}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {unavailable ? (
          <p className="text-sm text-muted-foreground">
            {t('crmDetail.insightsUnavailable')}
          </p>
        ) : !insights || insights.completedVisitCount === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('crmDetail.noCompletedVisits')}
          </p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/[0.08] bg-black/[0.12] p-3">
                <p className="text-xs text-muted-foreground">
                  {t('crmDetail.usualInterval')}
                </p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {insights.medianIntervalDays !== null
                    ? `${insights.medianIntervalDays} ${t('crmDetail.daysUnit')}`
                    : '—'}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {insights.intervalSampleCount}{' '}
                  {t('crmDetail.observedIntervals')}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-black/[0.12] p-3">
                <p className="text-xs text-muted-foreground">
                  {t('crmDetail.expectedReturn')}
                </p>
                <p className="mt-1 text-sm font-semibold">
                  {insights.expectedReturnAt
                    ? formatDate(insights.expectedReturnAt)
                    : t('crmDetail.insufficientHistory')}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {returnStatusLabel}
                  {insights.returnStatus === 'overdue' &&
                  insights.daysFromExpectedReturn !== null
                    ? ` · ${insights.daysFromExpectedReturn} ${t('crmDetail.daysLate')}`
                    : ''}
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/[0.08] p-3">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <UserRound className="size-3.5" aria-hidden="true" />
                  {t('crmDetail.usualBarber')}
                </div>
                <p className="mt-1 font-medium">
                  {insights.mostFrequentProfessional?.name ?? '—'}
                </p>
                {insights.mostFrequentProfessional ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {insights.mostFrequentProfessional.visitCount}{' '}
                    {t('crmDetail.visits')}
                    {' · '}
                    {insights.mostFrequentProfessional.sharePercent}%{' · '}
                    {insights.mostFrequentProfessional.isHabitual
                      ? t('crmDetail.habitual')
                      : t('crmDetail.mostFrequent')}
                  </p>
                ) : null}
              </div>
              <div className="rounded-xl border border-white/[0.08] p-3">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Scissors className="size-3.5" aria-hidden="true" />
                  {t('crmDetail.mostFrequentService')}
                </div>
                <p className="mt-1 font-medium">
                  {insights.mostFrequentService?.name ?? '—'}
                </p>
                {insights.mostFrequentService ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {insights.mostFrequentService.visitCount}{' '}
                    {t('crmDetail.visits')}
                    {' · '}
                    {insights.mostFrequentService.sharePercent}%{' · '}
                    {insights.mostFrequentService.isRecurring
                      ? t('crmDetail.recurring')
                      : t('crmDetail.mostFrequent')}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.08] p-3">
              <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                <ShoppingBag className="size-3.5" aria-hidden="true" />
                {t('crmDetail.preferredProducts')}
              </div>
              {insights.topProducts.length > 0 ? (
                <ul className="space-y-2">
                  {insights.topProducts.map((product) => (
                    <li
                      key={product.name}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <span className="min-w-0 truncate">{product.name}</span>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        {product.purchaseCount} {t('crmDetail.productVisits')} ·{' '}
                        {product.quantity}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {t('crmDetail.noProductHistory')}
                </p>
              )}
            </div>
          </>
        )}
        <p className="text-xs text-muted-foreground">
          {t('crmDetail.visitInsightsMethodology')}
        </p>
      </CardContent>
    </Card>
  );
}
