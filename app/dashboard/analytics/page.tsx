'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useRef,
  type ReactNode,
} from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  Lock,
  RefreshCw,
  Scissors,
  Star,
  Target,
  TrendingUp,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { FeaturePlanBadge } from '@/components/billing/FeaturePlanBadge';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { useLanguage } from '@/context/LanguageContext';
import { cn } from '@/lib/utils';
import { useAnimeHeight } from '@/hooks/use-anime-height';
import { PeriodReportsHistory } from '@/components/dashboard/periodic-business-reports';

type Analytics = {
  plan: 'free' | 'pro' | 'enterprise';
  period: {
    from: string;
    to: string;
    previousFrom: string;
    previousTo: string;
  };
  overview: {
    revenue: number;
    previousRevenue: number;
    revenueChangePercent: number | null;
    appointments: number;
    completedAppointments: number;
    scheduledAppointments: number;
    cancelledAppointments: number;
    cancellationRate: number;
    newClients: number;
    totalClients: number;
    activeClientsInPeriod: number;
    serviceRevenue: number;
    productRevenue: number;
    rebookedClients: number;
    rebookingRate: number | null;
  };
  paymentMethods: {
    name: string;
    transactions: number;
    revenue: number;
  }[];
  revenueByDay: { date: string; value: number }[];
  topServices: { name: string; count: number; revenue: number }[];
  professionals: { name: string; appointments: number; revenue: number }[];
  reviewStats: { average: number; total: number };
  clientAgeGroups: { label: string; count: number }[];
  enterprise?: {
    posRevenue: number;
    posTransactions: number;
    combinedRevenue: number;
    locations: { locationId: string; transactions: number; revenue: number }[];
  };
};

type Preset = '7' | '30' | '90' | 'year' | 'custom';
type RevenuePoint = {
  key: string;
  label: string;
  fullLabel: string;
  value: number;
};

function AnimatedRevenueBar({
  item,
  maxRevenue,
  locale,
}: {
  item: RevenuePoint;
  maxRevenue: number;
  locale: string;
}) {
  const heightPercent =
    item.value > 0 ? Math.max((item.value / maxRevenue) * 100, 3) : 0;
  const heightRef = useAnimeHeight<HTMLDivElement>(
    heightPercent,
    item.value > 0,
  );

  return (
    <div className="group flex h-full min-w-0 flex-1 flex-col justify-end">
      <div
        ref={heightRef}
        title={item.fullLabel + ' · ' + money(item.value, locale)}
        aria-label={item.fullLabel + ': ' + money(item.value, locale)}
        className={cn(
          'w-full rounded-t-sm transition-colors duration-200',
          item.value > 0
            ? 'bg-primary/85 group-hover:bg-primary'
            : 'bg-muted/70',
        )}
        style={item.value > 0 ? undefined : { height: '2px' }}
      />
    </div>
  );
}

const GLASS_PANEL = 'border-border/60';

function copy(locale: string, pt: string, en: string) {
  return locale === 'en' ? en : pt;
}

function money(value: number, locale: string) {
  return new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

function formatAxisMoney(value: number, locale: string) {
  return new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    style: 'currency',
    currency: 'EUR',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(Number.isFinite(value) ? value : 0);
}

function formatAxisCount(value: number, locale: string) {
  return new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    maximumFractionDigits: 0,
  }).format(Math.round(Number.isFinite(value) ? value : 0));
}

function dateInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

function shiftDate(date: Date, amount: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function humanDate(
  value: string,
  locale: string,
  style: 'short' | 'long' = 'short',
) {
  const date = new Date(value.slice(0, 10) + 'T00:00:00');
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    day: '2-digit',
    month: style === 'long' ? 'long' : 'short',
    ...(style === 'long' ? { year: 'numeric' as const } : {}),
  }).format(date);
}

function dateDifference(from: string, to: string) {
  const start = new Date(from + 'T00:00:00');
  const end = new Date(to + 'T00:00:00');
  return Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
}

function bucketDate(date: Date, mode: 'day' | 'week' | 'month') {
  const value = new Date(date);
  if (mode === 'month') {
    value.setDate(1);
  } else if (mode === 'week') {
    value.setDate(value.getDate() - ((value.getDay() + 6) % 7));
  }
  return dateInput(value);
}

function buildRevenueSeries(
  rows: Analytics['revenueByDay'],
  from: string,
  to: string,
  locale: string,
): RevenuePoint[] {
  if (!from || !to || from > to) return [];
  const days = dateDifference(from, to);
  const mode: 'day' | 'week' | 'month' =
    days > 120 ? 'month' : days > 42 ? 'week' : 'day';
  const totals = new Map<string, number>();
  const cursor = new Date(from + 'T00:00:00');
  const end = new Date(to + 'T00:00:00');

  while (cursor <= end) {
    const key = bucketDate(cursor, mode);
    if (!totals.has(key)) totals.set(key, 0);
    cursor.setDate(cursor.getDate() + 1);
  }

  rows.forEach((row) => {
    const date = new Date(row.date + 'T00:00:00');
    const key = bucketDate(date, mode);
    totals.set(key, (totals.get(key) ?? 0) + row.value);
  });

  return Array.from(totals.entries()).map(([key, value]) => {
    const date = new Date(key + 'T00:00:00');
    const labelOptions: Intl.DateTimeFormatOptions =
      mode === 'month'
        ? { month: 'short' }
        : mode === 'week'
          ? { day: '2-digit', month: 'short' }
          : { day: '2-digit', month: 'short' };
    const label = new Intl.DateTimeFormat(
      locale === 'en' ? 'en-GB' : 'pt-PT',
      labelOptions,
    ).format(date);
    return {
      key,
      label,
      fullLabel: humanDate(key, locale, 'long'),
      value: Math.round(value * 100) / 100,
    };
  });
}

function paymentLabel(value: string, locale: string) {
  const normalized = value.toLowerCase();
  if (normalized === 'cash' || normalized === 'dinheiro') {
    return copy(locale, 'Dinheiro', 'Cash');
  }
  if (
    normalized === 'card' ||
    normalized === 'cartão' ||
    normalized === 'cartao'
  ) {
    return copy(locale, 'Cartão', 'Card');
  }
  if (normalized === 'mbway' || normalized === 'mb way') return 'MB WAY';
  if (normalized === 'transfer' || normalized === 'bank_transfer') {
    return copy(locale, 'Transferência', 'Bank transfer');
  }
  if (normalized === 'unspecified') {
    return copy(locale, 'Não especificado', 'Unspecified');
  }
  return value;
}

function ageLabel(value: string, locale: string) {
  if (locale !== 'en') return value;
  const labels: Record<string, string> = {
    'Menos de 18': 'Under 18',
    '18–24': '18–24',
    '25–34': '25–34',
    '35–44': '35–44',
    '45–54': '45–54',
    '55–64': '55–64',
    '65+': '65+',
  };
  return labels[value] ?? value;
}

function downloadUrl(
  type: 'appointments' | 'clients' | 'pos',
  from: string,
  to: string,
  format: 'html' | 'excel',
) {
  const endpoint =
    format === 'excel'
      ? '/api/analytics/export-excel'
      : '/api/analytics/export';
  return (
    endpoint +
    '?type=' +
    type +
    '&from=' +
    encodeURIComponent(from) +
    '&to=' +
    encodeURIComponent(to)
  );
}

export default function AnalyticsPage() {
  const { hasFeature, plan, loading: accessLoading } = useFeatureAccess();
  const { t, locale } = useLanguage();
  const allowed = hasFeature('advanced_analytics');
  const today = dateInput(new Date());
  const initialFrom = dateInput(shiftDate(new Date(), -29));

  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(today);
  const [draftFrom, setDraftFrom] = useState(initialFrom);
  const [draftTo, setDraftTo] = useState(today);
  const [preset, setPreset] = useState<Preset>('30');
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const requestControllerRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    if (!allowed) return;
    requestControllerRef.current?.abort();
    const controller = new AbortController();
    requestControllerRef.current = controller;
    setLoading(true);
    setLoadError(false);
    try {
      const response = await fetch(
        '/api/analytics?from=' +
          encodeURIComponent(from) +
          '&to=' +
          encodeURIComponent(to),
        { cache: 'no-store', signal: controller.signal },
      );
      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.error ?? t('analyticsPage.loadError'));
      }
      if (!controller.signal.aborted) setData(json as Analytics);
    } catch (error) {
      if (controller.signal.aborted) return;
      setLoadError(true);
      toast.error(
        error instanceof Error
          ? error.message
          : t('analyticsPage.loadGenericError'),
      );
    } finally {
      if (requestControllerRef.current === controller) {
        setLoading(false);
      }
    }
  }, [allowed, from, to, t]);

  useEffect(() => {
    void load();
    return () => {
      const controller = requestControllerRef.current;
      requestControllerRef.current = null;
      controller?.abort();
    };
  }, [load]);

  const rangeIsValid =
    Boolean(draftFrom) &&
    Boolean(draftTo) &&
    draftFrom <= draftTo &&
    dateDifference(draftFrom, draftTo) <= 366;

  const applyPreset = (nextPreset: Exclude<Preset, 'custom'>) => {
    const end = new Date();
    const start =
      nextPreset === 'year'
        ? new Date(end.getFullYear(), 0, 1)
        : shiftDate(end, 1 - Number(nextPreset));
    const nextFrom = dateInput(start);
    const nextTo = dateInput(end);
    setPreset(nextPreset);
    setDraftFrom(nextFrom);
    setDraftTo(nextTo);
    setFrom(nextFrom);
    setTo(nextTo);
  };

  const applyCustomRange = () => {
    if (!rangeIsValid) return;
    setPreset('custom');
    if (from === draftFrom && to === draftTo) {
      void load();
      return;
    }
    setFrom(draftFrom);
    setTo(draftTo);
  };

  const analytics = data?.overview;
  const averageTicket =
    analytics && analytics.completedAppointments > 0
      ? analytics.revenue / analytics.completedAppointments
      : 0;
  const completionRate =
    analytics && analytics.appointments > 0
      ? (analytics.completedAppointments / analytics.appointments) * 100
      : 0;
  const revenuePerClient =
    analytics && analytics.activeClientsInPeriod > 0
      ? analytics.revenue / analytics.activeClientsInPeriod
      : 0;
  const dailyAverage =
    analytics && dateDifference(from, to) > 0
      ? analytics.appointments / dateDifference(from, to)
      : 0;

  const revenueSeries = useMemo(
    () => (data ? buildRevenueSeries(data.revenueByDay, from, to, locale) : []),
    [data, from, to, locale],
  );
  const maxRevenue = Math.max(1, ...revenueSeries.map((item) => item.value));
  const revenueAxisTicks = [
    maxRevenue,
    (maxRevenue * 2) / 3,
    maxRevenue / 3,
    0,
  ];
  const maxServiceRevenue = Math.max(
    1,
    ...(data?.topServices.map((item) => item.revenue) ?? []),
  );
  const maxProfessionalRevenue = Math.max(
    1,
    ...(data?.professionals.map((item) => item.revenue) ?? []),
  );
  const maxAgeGroup = Math.max(
    1,
    ...(data?.clientAgeGroups.map((item) => item.count) ?? []),
  );
  const maxPaymentRevenue = Math.max(
    1,
    ...(data?.paymentMethods.map((item) => item.revenue) ?? []),
  );

  const insights = useMemo(() => {
    if (!data)
      return [] as { title: string; description: string; positive?: boolean }[];

    const items: { title: string; description: string; positive?: boolean }[] =
      [];
    const revenueChange = data.overview.revenueChangePercent;
    const clientsWithoutFutureBooking = Math.max(
      0,
      data.overview.activeClientsInPeriod - data.overview.rebookedClients,
    );

    if (revenueChange !== null) {
      items.push({
        title:
          revenueChange >= 0
            ? copy(locale, 'Faturação em crescimento', 'Revenue is growing')
            : copy(
                locale,
                'Faturação abaixo do período anterior',
                'Revenue is below the previous period',
              ),
        description: t(
          revenueChange >= 0
            ? 'analyticsPage.revenueUp'
            : 'analyticsPage.revenueDown',
          { percent: Math.abs(revenueChange).toFixed(1) },
        ),
        positive: revenueChange >= 0,
      });
    }

    if (clientsWithoutFutureBooking > 0) {
      items.push({
        title: copy(
          locale,
          'Clientes sem próxima marcação',
          'Customers without a next booking',
        ),
        description: copy(
          locale,
          clientsWithoutFutureBooking +
            ' clientes com visita concluída ainda não têm uma nova marcação futura. É uma oportunidade para incentivar o regresso.',
          clientsWithoutFutureBooking +
            ' customers with a completed visit do not have a future booking yet. This is an opportunity to encourage a return visit.',
        ),
      });
    }

    if (data.overview.cancelledAppointments > 0) {
      items.push({
        title: copy(
          locale,
          'Cancelamentos a acompanhar',
          'Cancellations to monitor',
        ),
        description: copy(
          locale,
          data.overview.cancelledAppointments +
            ' marcações canceladas (' +
            data.overview.cancellationRate.toFixed(1) +
            '% do total). Acompanha a evolução para perceber se existe um padrão.',
          data.overview.cancelledAppointments +
            ' cancelled bookings (' +
            data.overview.cancellationRate.toFixed(1) +
            '% of the total). Monitor the trend to identify a possible pattern.',
        ),
        positive: false,
      });
    }

    if (data.topServices[0]) {
      items.push({
        title: copy(
          locale,
          'Serviço com maior faturação',
          'Top revenue service',
        ),
        description:
          data.topServices[0].name +
          ' · ' +
          money(data.topServices[0].revenue, locale) +
          ' · ' +
          t('analyticsPage.bookingCount', { count: data.topServices[0].count }),
      });
    }

    if (data.professionals[0]) {
      items.push({
        title: copy(
          locale,
          'Maior faturação por barbeiro',
          'Top barber by revenue',
        ),
        description:
          data.professionals[0].name +
          ' · ' +
          money(data.professionals[0].revenue, locale) +
          ' · ' +
          t('analyticsPage.completedBookings', {
            count: data.professionals[0].appointments,
          }),
      });
    }

    return items.slice(0, 4);
  }, [data, locale, t]);

  if (accessLoading) {
    return (
      <div className="min-w-0 space-y-5 px-3 py-5 sm:px-6 lg:px-8">
        <div className="space-y-2">
          <Skeleton className="h-7 w-48 rounded-lg" />
          <Skeleton className="h-4 w-72 max-w-full rounded-lg" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="min-w-0 space-y-5 px-3 py-6 sm:px-6 sm:py-8 lg:px-8">
        <header className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            {t('analyticsPage.eyebrow')}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {t('analyticsPage.title')}
          </h1>
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
            {t('analyticsPage.description')}
          </p>
        </header>
        <PeriodReportsHistory />
        <div className="mx-auto max-w-xl">
          <Card className={cn(GLASS_PANEL, 'overflow-hidden')}>
            <CardContent className="flex flex-col items-center gap-4 py-10 text-center sm:py-12">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                <Lock className="size-5" aria-hidden="true" />
              </span>
              <h2 className="text-xl font-semibold tracking-tight">
                {t('analyticsPage.advancedTitle')}
              </h2>
              <FeaturePlanBadge feature="advanced_analytics" />
              <p className="max-w-sm text-sm leading-6 text-muted-foreground">
                {t('analyticsPage.upgradeDescription')}
              </p>
              <Button asChild className="min-h-11 w-full sm:w-auto">
                <Link href="/dashboard/billing">
                  {t('analyticsPage.upgrade')}
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const noBookings = Boolean(
    data && data.overview.appointments === 0 && data.overview.revenue === 0,
  );
  const clientsWithoutFutureBooking = data
    ? Math.max(
        0,
        data.overview.activeClientsInPeriod - data.overview.rebookedClients,
      )
    : 0;

  return (
    <div className="min-w-0 overflow-x-clip px-3 py-5 text-foreground sm:px-5 sm:py-6 lg:px-8 lg:py-7">
      <div className="mx-auto max-w-7xl space-y-5 sm:space-y-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              {t('analyticsPage.eyebrow')}
            </p>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
              {t('analyticsPage.title')}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
              {t('analyticsPage.description')}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => void load()}
            disabled={loading}
            className="min-h-11 w-full shrink-0 gap-2 sm:w-auto"
          >
            <RefreshCw
              className={cn('size-4', loading && 'animate-spin')}
              aria-hidden="true"
            />
            {t('analyticsPage.update')}
          </Button>
        </header>

        <nav
          aria-label={copy(
            locale,
            'Navegação dos relatórios',
            'Report navigation',
          )}
          className="flex min-w-0 flex-wrap gap-x-4 gap-y-2 border-b border-border/60 pb-3 text-xs font-medium text-muted-foreground"
        >
          <a
            className="transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            href="#overview"
          >
            {copy(locale, 'Resumo', 'Overview')}
          </a>
          <a
            className="transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            href="#revenue"
          >
            {copy(locale, 'Faturação', 'Revenue')}
          </a>
          <a
            className="transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            href="#customers"
          >
            {copy(locale, 'Clientes', 'Customers')}
          </a>
          <a
            className="transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            href="#team"
          >
            {copy(locale, 'Equipa e serviços', 'Team & services')}
          </a>
          <a
            className="transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            href="#exports"
          >
            {copy(locale, 'Exportar', 'Export')}
          </a>
        </nav>

        <section
          id="filters"
          aria-label={copy(locale, 'Filtros dos relatórios', 'Report filters')}
          className="min-w-0 rounded-2xl border border-border/60 bg-card/30 p-4 sm:p-5"
        >
          <div className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <CalendarDays
                  className="size-4 text-primary"
                  aria-hidden="true"
                />
                {copy(locale, 'Período de análise', 'Reporting period')}
              </div>
              <span className="text-xs text-muted-foreground">
                {data
                  ? humanDate(data.period.from, locale, 'long') +
                    ' — ' +
                    humanDate(data.period.to, locale, 'long')
                  : humanDate(from, locale, 'long') +
                    ' — ' +
                    humanDate(to, locale, 'long')}
              </span>
            </div>

            <div
              role="group"
              aria-label={copy(locale, 'Períodos rápidos', 'Quick date ranges')}
              className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {(
                [
                  ['7', copy(locale, '7 dias', '7 days')],
                  ['30', copy(locale, '30 dias', '30 days')],
                  ['90', copy(locale, '90 dias', '90 days')],
                  ['year', copy(locale, 'Este ano', 'Year to date')],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={preset === value}
                  onClick={() => applyPreset(value)}
                  className={cn(
                    'min-h-11 shrink-0 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                    preset === value
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border/70 bg-background/40 text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                  )}
                >
                  {label}
                </button>
              ))}
              {preset === 'custom' ? (
                <span className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-primary/25 bg-primary/10 px-3 text-xs font-semibold text-primary">
                  {copy(locale, 'Personalizado', 'Custom')}
                </span>
              ) : null}
            </div>

            <div className="grid min-w-0 gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div className="min-w-0">
                <label
                  htmlFor="analytics-from"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {t('analyticsPage.from')}
                </label>
                <Input
                  id="analytics-from"
                  type="date"
                  value={draftFrom}
                  max={draftTo || today}
                  onChange={(event) => {
                    setDraftFrom(event.target.value);
                    setPreset('custom');
                  }}
                  className="mt-1 min-h-11 w-full rounded-lg border-border/60 bg-background/50 text-sm"
                />
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="analytics-to"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {t('analyticsPage.to')}
                </label>
                <Input
                  id="analytics-to"
                  type="date"
                  value={draftTo}
                  min={draftFrom}
                  max={today}
                  onChange={(event) => {
                    setDraftTo(event.target.value);
                    setPreset('custom');
                  }}
                  className="mt-1 min-h-11 w-full rounded-lg border-border/60 bg-background/50 text-sm"
                />
              </div>
              <Button
                type="button"
                onClick={applyCustomRange}
                disabled={!rangeIsValid || loading}
                className="min-h-11 w-full gap-2 sm:w-auto sm:px-5"
              >
                <Activity className="size-4" aria-hidden="true" />
                {t('analyticsPage.update')}
              </Button>
            </div>
            {!rangeIsValid ? (
              <p role="alert" className="text-xs text-destructive">
                {copy(
                  locale,
                  'Escolhe um intervalo válido, com um máximo de 366 dias.',
                  'Choose a valid date range of up to 366 days.',
                )}
              </p>
            ) : null}
          </div>
        </section>

        {loading && !data ? (
          <div role="status" aria-live="polite" className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
              {Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="h-28 rounded-2xl" />
              ))}
            </div>
            <Skeleton className="h-72 rounded-2xl" />
            <span className="sr-only">{t('analyticsPage.updating')}</span>
          </div>
        ) : loadError && !data ? (
          <Card className={GLASS_PANEL}>
            <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
              <XCircle className="size-8 text-destructive" aria-hidden="true" />
              <p className="font-semibold">{t('analyticsPage.loadError')}</p>
              <p className="text-sm text-muted-foreground">
                {t('analyticsPage.loadGenericError')}
              </p>
              <Button
                type="button"
                onClick={() => void load()}
                className="min-h-11"
              >
                <RefreshCw className="mr-2 size-4" aria-hidden="true" />
                {copy(locale, 'Tentar novamente', 'Try again')}
              </Button>
            </CardContent>
          </Card>
        ) : data ? (
          <>
            <section
              id="overview"
              aria-labelledby="analytics-overview-title"
              className={cn('space-y-3', loading && 'opacity-60')}
            >
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2
                    id="analytics-overview-title"
                    className="text-base font-semibold"
                  >
                    {copy(locale, 'Resumo do período', 'Period overview')}
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {copy(
                      locale,
                      'Os indicadores essenciais da tua barbearia.',
                      'The essential indicators for your barbershop.',
                    )}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">
                  {humanDate(from, locale, 'long')} —{' '}
                  {humanDate(to, locale, 'long')}
                </span>
              </div>

              <div className="grid min-w-0 grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-4">
                <Metric
                  title={t('analyticsPage.revenue')}
                  value={money(data.overview.revenue, locale)}
                  detail={
                    data.overview.revenueChangePercent === null
                      ? t('analyticsPage.noComparison')
                      : t('analyticsPage.vsPrevious', {
                          value:
                            (data.overview.revenueChangePercent >= 0
                              ? '+'
                              : '') +
                            data.overview.revenueChangePercent.toFixed(1),
                        })
                  }
                  icon={<Wallet className="size-4" aria-hidden="true" />}
                  tone={
                    data.overview.revenueChangePercent === null
                      ? 'neutral'
                      : data.overview.revenueChangePercent >= 0
                        ? 'positive'
                        : 'negative'
                  }
                />
                <Metric
                  title={t('analyticsPage.averageTicket')}
                  value={money(averageTicket, locale)}
                  detail={t('analyticsPage.perCompletedBooking')}
                  icon={<Target className="size-4" aria-hidden="true" />}
                />
                <Metric
                  title={copy(locale, 'Concluídas', 'Completed')}
                  value={String(data.overview.completedAppointments)}
                  detail={
                    data.overview.appointments > 0
                      ? data.overview.completedAppointments +
                        ' / ' +
                        data.overview.appointments +
                        ' ' +
                        copy(
                          locale,
                          'marcações no período',
                          'bookings in period',
                        )
                      : copy(
                          locale,
                          'Sem marcações no período',
                          'No bookings in this period',
                        )
                  }
                  icon={<CheckCircle2 className="size-4" aria-hidden="true" />}
                />
                <Metric
                  title={copy(
                    locale,
                    'Nova marcação futura',
                    'Future rebooking',
                  )}
                  value={
                    data.overview.rebookingRate === null
                      ? '—'
                      : data.overview.rebookingRate.toFixed(1) + '%'
                  }
                  detail={
                    data.overview.rebookingRate === null
                      ? copy(
                          locale,
                          'Sem clientes identificados suficientes',
                          'Not enough identified customers',
                        )
                      : data.overview.rebookedClients +
                        ' / ' +
                        data.overview.activeClientsInPeriod +
                        ' ' +
                        copy(locale, 'clientes', 'customers')
                  }
                  icon={<CalendarDays className="size-4" aria-hidden="true" />}
                />
                <Metric
                  title={t('analyticsPage.cancellationRate')}
                  value={
                    data.overview.appointments > 0
                      ? data.overview.cancellationRate.toFixed(1) + '%'
                      : '—'
                  }
                  detail={t('analyticsPage.cancellations', {
                    count: data.overview.cancelledAppointments,
                  })}
                  icon={<XCircle className="size-4" aria-hidden="true" />}
                />
                <Metric
                  title={copy(
                    locale,
                    'Sem próxima marcação',
                    'No next booking',
                  )}
                  value={
                    data.overview.activeClientsInPeriod > 0
                      ? String(clientsWithoutFutureBooking)
                      : '—'
                  }
                  detail={copy(
                    locale,
                    'Clientes com visita concluída sem regresso marcado',
                    'Customers with a completed visit and no return booked',
                  )}
                  icon={<Users className="size-4" aria-hidden="true" />}
                />
                <Metric
                  title={copy(locale, 'Avaliações', 'Reviews')}
                  value={
                    data.reviewStats.total > 0
                      ? data.reviewStats.average.toFixed(1) + '/5'
                      : '—'
                  }
                  detail={
                    data.reviewStats.total +
                    ' ' +
                    copy(locale, 'no período selecionado', 'in selected period')
                  }
                  icon={<Star className="size-4" aria-hidden="true" />}
                />
              </div>
            </section>

            {insights.length ? (
              <section
                id="insights"
                aria-labelledby="analytics-insights-title"
                className="space-y-3"
              >
                <div>
                  <h2
                    id="analytics-insights-title"
                    className="text-base font-semibold"
                  >
                    {copy(
                      locale,
                      'O que merece atenção',
                      'What deserves attention',
                    )}
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {copy(
                      locale,
                      'Leituras rápidas para perceber o que está a acontecer e onde agir.',
                      'Quick takeaways to understand what is happening and where to act.',
                    )}
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {insights.map((item, index) => (
                    <Card
                      key={item.title + String(index)}
                      className={cn(GLASS_PANEL, 'min-w-0')}
                    >
                      <CardContent className="flex h-full items-start gap-3 p-4">
                        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/70 text-muted-foreground">
                          {item.positive === undefined ? (
                            <Activity className="size-4" aria-hidden="true" />
                          ) : item.positive ? (
                            <ArrowUpRight
                              className="size-4 text-emerald-500"
                              aria-hidden="true"
                            />
                          ) : (
                            <ArrowDownRight
                              className="size-4 text-amber-500"
                              aria-hidden="true"
                            />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">{item.title}</p>
                          <p className="mt-1 text-xs leading-5 text-muted-foreground">
                            {item.description}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            ) : null}

            <section
              id="revenue"
              aria-labelledby="analytics-revenue-title"
              className="grid min-w-0 gap-4 xl:grid-cols-[1.55fr_1fr]"
            >
              <Card className={cn(GLASS_PANEL, 'min-w-0 overflow-hidden')}>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <CardTitle
                        id="analytics-revenue-title"
                        className="flex items-center gap-2 text-base"
                      >
                        <TrendingUp
                          className="size-4 text-primary"
                          aria-hidden="true"
                        />
                        {t('analyticsPage.revenueOverTime')}
                      </CardTitle>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {copy(
                          locale,
                          'Evolução da faturação de marcações concluídas.',
                          'Completed booking revenue over time.',
                        )}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold tabular-nums">
                        {money(data.overview.revenue, locale)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {copy(locale, 'Período anterior', 'Previous period')}:{' '}
                        {money(data.overview.previousRevenue, locale)}
                      </p>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="min-w-0 p-4 sm:p-5">
                  {data.overview.revenue <= 0 || revenueSeries.length === 0 ? (
                    <Empty />
                  ) : (
                    <div
                      role="group"
                      aria-label={copy(
                        locale,
                        'Gráfico da faturação ao longo do período selecionado. Os valores detalhados seguem o gráfico.',
                        'Revenue chart across the selected period. Detailed values follow the chart.',
                      )}
                    >
                      <div className="mt-1 flex min-w-0 gap-3">
                        <div className="flex w-14 shrink-0 flex-col">
                          <div className="flex h-40 flex-col justify-between text-right text-[10px] tabular-nums text-muted-foreground sm:h-52">
                            {revenueAxisTicks.map((tick, index) => (
                              <span key={index}>
                                {formatAxisMoney(tick, locale)}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="relative h-40 sm:h-52">
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 flex flex-col justify-between"
                            >
                              {[0, 1, 2, 3].map((line) => (
                                <div
                                  key={line}
                                  className="border-t border-dashed border-border/60"
                                />
                              ))}
                            </div>
                            <div className="relative flex h-full min-w-0 items-end gap-1 sm:gap-2">
                              {revenueSeries.map((item) => (
                                <AnimatedRevenueBar
                                  key={item.key}
                                  item={item}
                                  maxRevenue={maxRevenue}
                                  locale={locale}
                                />
                              ))}
                            </div>
                          </div>
                          <div className="mt-3 flex items-center justify-between gap-2 text-[10px] text-muted-foreground sm:text-xs">
                            <span>{revenueSeries[0]?.label}</span>
                            {revenueSeries.length > 2 ? (
                              <span>
                                {
                                  revenueSeries[
                                    Math.floor(revenueSeries.length / 2)
                                  ]?.label
                                }
                              </span>
                            ) : null}
                            <span>
                              {revenueSeries[revenueSeries.length - 1]?.label}
                            </span>
                          </div>
                          <ul className="sr-only">
                            {revenueSeries.map((item) => (
                              <li key={item.key}>
                                {item.fullLabel}: {money(item.value, locale)}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className={cn(GLASS_PANEL, 'min-w-0')}>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">
                    {copy(
                      locale,
                      'Composição da faturação',
                      'Revenue breakdown',
                    )}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {copy(
                      locale,
                      'Serviços concluídos e produtos registados.',
                      'Completed services and recorded products.',
                    )}
                  </p>
                </CardHeader>
                <CardContent className="space-y-5">
                  <HorizontalAxisScale
                    yLabel={copy(locale, 'Origem', 'Source')}
                    xLabel={copy(
                      locale,
                      'Percentagem do total',
                      'Share of total',
                    )}
                    max={100}
                    formatValue={(value) => Math.round(value) + '%'}
                  />
                  <RevenueMix
                    label={copy(locale, 'Serviços', 'Services')}
                    value={data.overview.serviceRevenue}
                    total={data.overview.revenue}
                    locale={locale}
                    accent="bg-primary"
                  />
                  <RevenueMix
                    label={copy(locale, 'Produtos', 'Products')}
                    value={data.overview.productRevenue}
                    total={data.overview.revenue}
                    locale={locale}
                    accent="bg-muted-foreground/60"
                  />
                  <div className="border-t border-border/60 pt-3">
                    <p className="text-xs text-muted-foreground">
                      {copy(locale, 'Total registado', 'Recorded total')}
                    </p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">
                      {money(data.overview.revenue, locale)}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </section>

            <section
              id="customers"
              aria-label={copy(
                locale,
                'Operação e clientes',
                'Operations and customers',
              )}
              className="grid min-w-0 gap-4 xl:grid-cols-2"
            >
              <Card className={cn(GLASS_PANEL, 'min-w-0')}>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Activity
                      className="size-4 text-primary"
                      aria-hidden="true"
                    />
                    {t('analyticsPage.operationalSummary')}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {t('analyticsPage.operationQuality')}
                  </p>
                </CardHeader>
                <CardContent className="space-y-1">
                  <Stat
                    label={t('analyticsPage.bookings')}
                    value={data.overview.appointments}
                  />
                  <Stat
                    label={t('analyticsPage.completed')}
                    value={data.overview.completedAppointments}
                  />
                  <Stat
                    label={t('analyticsPage.scheduled')}
                    value={data.overview.scheduledAppointments}
                  />
                  <Stat
                    label={t('analyticsPage.cancelled')}
                    value={data.overview.cancelledAppointments}
                  />
                  <Stat
                    label={copy(
                      locale,
                      'Média de marcações por dia',
                      'Average bookings per day',
                    )}
                    value={dailyAverage.toFixed(1)}
                  />
                  <div className="border-t border-border/60 pt-3">
                    <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                      <span className="text-muted-foreground">
                        {t('analyticsPage.completionRate')}
                      </span>
                      <span className="font-semibold tabular-nums">
                        {completionRate.toFixed(1)}%
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={t('analyticsPage.completionRate')}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.min(100, Math.max(0, completionRate))}
                      aria-valuetext={completionRate.toFixed(1) + '%'}
                      className="h-2 overflow-hidden rounded-full bg-muted/70"
                    >
                      <div
                        aria-hidden="true"
                        className="h-full rounded-full bg-primary transition-[width] duration-300"
                        style={{
                          width:
                            Math.min(100, Math.max(0, completionRate)) + '%',
                        }}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className={cn(GLASS_PANEL, 'min-w-0')}>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Users className="size-4 text-primary" aria-hidden="true" />
                    {t('analyticsPage.customerHealth')}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {copy(
                      locale,
                      'Clientes com visitas concluídas e respetivo regresso.',
                      'Customers with completed visits and their return activity.',
                    )}
                  </p>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <MetricMini
                      label={t('analyticsPage.activeClients')}
                      value={String(data.overview.activeClientsInPeriod)}
                      detail={copy(
                        locale,
                        'Clientes únicos com marcação concluída',
                        'Unique customers with completed visits',
                      )}
                    />
                    <MetricMini
                      label={copy(
                        locale,
                        'Novos clientes registados',
                        'New customer records',
                      )}
                      value={String(data.overview.newClients)}
                      detail={copy(
                        locale,
                        'Registos criados no período',
                        'Records created in this period',
                      )}
                    />
                    <MetricMini
                      label={copy(
                        locale,
                        'Já têm nova marcação',
                        'Already rebooked',
                      )}
                      value={String(data.overview.rebookedClients)}
                      detail={copy(
                        locale,
                        'Marcações futuras pendentes ou confirmadas',
                        'Future pending or confirmed bookings',
                      )}
                    />
                    <MetricMini
                      label={t('analyticsPage.totalClients')}
                      value={String(data.overview.totalClients)}
                      detail={copy(
                        locale,
                        'Base total registada',
                        'Total registered customer base',
                      )}
                    />
                    <MetricMini
                      label={t('analyticsPage.revenuePerActiveClient')}
                      value={
                        data.overview.activeClientsInPeriod > 0
                          ? money(revenuePerClient, locale)
                          : '—'
                      }
                      detail={copy(
                        locale,
                        'Faturação por cliente identificado',
                        'Revenue per identified customer',
                      )}
                    />
                    <MetricMini
                      label={copy(
                        locale,
                        'Sem próxima marcação',
                        'No next booking',
                      )}
                      value={
                        data.overview.activeClientsInPeriod > 0
                          ? String(clientsWithoutFutureBooking)
                          : '—'
                      }
                      detail={copy(
                        locale,
                        'Clientes que podem precisar de um lembrete',
                        'Customers who may need a reminder',
                      )}
                    />
                  </div>
                  {data.overview.activeClientsInPeriod > 0 ? (
                    <div className="border-t border-border/60 pt-3">
                      <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                        <span className="text-muted-foreground">
                          {copy(
                            locale,
                            'Clientes com nova marcação futura',
                            'Customers with a future booking',
                          )}
                        </span>
                        <span className="font-semibold tabular-nums">
                          {(data.overview.rebookingRate ?? 0).toFixed(1)}%
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={copy(
                          locale,
                          'Clientes com nova marcação futura',
                          'Customers with a future booking',
                        )}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.min(
                          100,
                          Math.max(0, data.overview.rebookingRate ?? 0),
                        )}
                        aria-valuetext={
                          (data.overview.rebookingRate ?? 0).toFixed(1) + '%'
                        }
                        className="h-2 overflow-hidden rounded-full bg-muted/70"
                      >
                        <div
                          aria-hidden="true"
                          className="h-full rounded-full bg-primary transition-[width] duration-300"
                          style={{
                            width:
                              Math.min(
                                100,
                                Math.max(0, data.overview.rebookingRate ?? 0),
                              ) + '%',
                          }}
                        />
                      </div>
                      {clientsWithoutFutureBooking > 0 ? (
                        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-xs leading-5 text-muted-foreground">
                            {copy(
                              locale,
                              'Há clientes sem uma próxima visita marcada. Consulta a lista para fazer o acompanhamento.',
                              'Some customers do not have their next visit booked. Open the list to follow up.',
                            )}
                          </p>
                          <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="min-h-11 shrink-0"
                          >
                            <Link href="/dashboard/clientes">
                              {copy(locale, 'Ver clientes', 'View customers')}
                            </Link>
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </section>

            <section
              id="team"
              aria-label={copy(
                locale,
                'Desempenho da equipa e serviços',
                'Team and service performance',
              )}
              className="grid min-w-0 gap-4 xl:grid-cols-2"
            >
              <Card className={cn(GLASS_PANEL, 'min-w-0')}>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Scissors
                      className="size-4 text-primary"
                      aria-hidden="true"
                    />
                    {t('analyticsPage.bestSellingServices')}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {copy(
                      locale,
                      'Ordenados pela faturação dos serviços, sem misturar vendas de produtos.',
                      'Ranked by service revenue, excluding product sales.',
                    )}
                  </p>
                </CardHeader>
                <CardContent className="space-y-4">
                  {data.topServices.length ? (
                    <HorizontalAxisScale
                      yLabel={copy(locale, 'Serviço', 'Service')}
                      xLabel={copy(locale, 'Faturação (€)', 'Revenue (€)')}
                      max={maxServiceRevenue}
                      formatValue={(value) => formatAxisMoney(value, locale)}
                    />
                  ) : null}
                  {data.topServices.length ? (
                    data.topServices.map((item, index) => (
                      <div key={item.name} className="min-w-0">
                        <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted/70 text-[10px] font-semibold text-muted-foreground">
                              {index + 1}
                            </span>
                            <span className="truncate font-medium">
                              {item.name}
                            </span>
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums">
                            {money(item.revenue, locale)}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label={
                            copy(
                              locale,
                              'Faturação do serviço',
                              'Service revenue',
                            ) +
                            ': ' +
                            item.name
                          }
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={Math.min(
                            100,
                            Math.max(
                              0,
                              (item.revenue / maxServiceRevenue) * 100,
                            ),
                          )}
                          aria-valuetext={money(item.revenue, locale)}
                          className="h-2 overflow-hidden rounded-full bg-muted/70"
                        >
                          <div
                            aria-hidden="true"
                            className="h-full rounded-full bg-primary/85 transition-[width] duration-300"
                            style={{
                              width:
                                Math.max(
                                  (item.revenue / maxServiceRevenue) * 100,
                                  2,
                                ) + '%',
                            }}
                          />
                        </div>
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          {t('analyticsPage.bookingCount', {
                            count: item.count,
                          })}
                          <span className="px-1.5 text-border">·</span>
                          {copy(locale, 'Média', 'Average') +
                            ' ' +
                            money(
                              item.count > 0 ? item.revenue / item.count : 0,
                              locale,
                            )}
                        </p>
                      </div>
                    ))
                  ) : (
                    <Empty />
                  )}
                </CardContent>
              </Card>

              <Card className={cn(GLASS_PANEL, 'min-w-0')}>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Users className="size-4 text-primary" aria-hidden="true" />
                    {t('analyticsPage.professionalPerformance')}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {t('analyticsPage.revenueAndBookings')}
                  </p>
                </CardHeader>
                <CardContent className="space-y-4">
                  {data.professionals.length ? (
                    <HorizontalAxisScale
                      yLabel={copy(locale, 'Barbeiro', 'Barber')}
                      xLabel={copy(locale, 'Faturação (€)', 'Revenue (€)')}
                      max={maxProfessionalRevenue}
                      formatValue={(value) => formatAxisMoney(value, locale)}
                    />
                  ) : null}
                  {data.professionals.length ? (
                    data.professionals.map((item, index) => (
                      <div key={item.name} className="min-w-0">
                        <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted/70 text-[10px] font-semibold text-muted-foreground">
                              {item.name.trim().slice(0, 1).toUpperCase()}
                            </span>
                            <span className="truncate font-medium">
                              {item.name}
                            </span>
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums">
                            {money(item.revenue, locale)}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label={
                            copy(
                              locale,
                              'Faturação do profissional',
                              'Professional revenue',
                            ) +
                            ': ' +
                            item.name
                          }
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={Math.min(
                            100,
                            Math.max(
                              0,
                              (item.revenue / maxProfessionalRevenue) * 100,
                            ),
                          )}
                          aria-valuetext={money(item.revenue, locale)}
                          className="h-2 overflow-hidden rounded-full bg-muted/70"
                        >
                          <div
                            aria-hidden="true"
                            className="h-full rounded-full bg-primary/85 transition-[width] duration-300"
                            style={{
                              width:
                                Math.max(
                                  (item.revenue / maxProfessionalRevenue) * 100,
                                  2,
                                ) + '%',
                            }}
                          />
                        </div>
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          {t('analyticsPage.completedBookings', {
                            count: item.appointments,
                          })}
                          <span className="px-1.5 text-border">·</span>
                          {copy(
                            locale,
                            'Média por marcação',
                            'Average per booking',
                          ) +
                            ' ' +
                            money(
                              item.appointments > 0
                                ? item.revenue / item.appointments
                                : 0,
                              locale,
                            )}
                        </p>
                      </div>
                    ))
                  ) : (
                    <Empty />
                  )}
                </CardContent>
              </Card>
            </section>

            <details
              id="details"
              className="group rounded-2xl border border-border/60 bg-card/20"
            >
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
                <span>
                  {copy(locale, 'Detalhes adicionais', 'Additional details')}
                </span>
                <span className="text-xs font-normal text-muted-foreground group-open:hidden">
                  {copy(
                    locale,
                    'Métodos de pagamento e perfil de clientes',
                    'Payment methods and customer profile',
                  )}
                </span>
                <span className="hidden text-xs font-normal text-muted-foreground group-open:inline">
                  {copy(locale, 'Recolher', 'Collapse')}
                </span>
              </summary>
              <div className="grid min-w-0 gap-4 border-t border-border/60 p-4 xl:grid-cols-2">
                <Card className={cn(GLASS_PANEL, 'min-w-0')}>
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <CreditCard
                        className="size-4 text-primary"
                        aria-hidden="true"
                      />
                      {copy(locale, 'Métodos de pagamento', 'Payment methods')}
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      {copy(
                        locale,
                        'Valor das marcações concluídas por método registado.',
                        'Completed booking value by recorded payment method.',
                      )}
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {data.paymentMethods.length ? (
                      <HorizontalAxisScale
                        yLabel={copy(locale, 'Método', 'Method')}
                        xLabel={copy(locale, 'Faturação (€)', 'Revenue (€)')}
                        max={maxPaymentRevenue}
                        formatValue={(value) => formatAxisMoney(value, locale)}
                      />
                    ) : null}
                    {data.paymentMethods.length ? (
                      data.paymentMethods.map((item) => (
                        <div key={item.name} className="min-w-0">
                          <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                            <span className="truncate font-medium">
                              {paymentLabel(item.name, locale)}
                            </span>
                            <span className="shrink-0 font-semibold tabular-nums">
                              {money(item.revenue, locale)}
                            </span>
                          </div>
                          <div
                            role="progressbar"
                            aria-label={
                              copy(
                                locale,
                                'Faturação por método de pagamento',
                                'Revenue by payment method',
                              ) +
                              ': ' +
                              paymentLabel(item.name, locale)
                            }
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Math.min(
                              100,
                              Math.max(
                                0,
                                (item.revenue / maxPaymentRevenue) * 100,
                              ),
                            )}
                            aria-valuetext={money(item.revenue, locale)}
                            className="h-2 overflow-hidden rounded-full bg-muted/70"
                          >
                            <div
                              aria-hidden="true"
                              className="h-full rounded-full bg-primary/85"
                              style={{
                                width:
                                  Math.max(
                                    (item.revenue / maxPaymentRevenue) * 100,
                                    2,
                                  ) + '%',
                              }}
                            />
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {item.transactions +
                              ' ' +
                              copy(locale, 'marcações', 'bookings')}
                          </p>
                        </div>
                      ))
                    ) : (
                      <Empty />
                    )}
                  </CardContent>
                </Card>

                {data.clientAgeGroups.length ? (
                  <Card className={cn(GLASS_PANEL, 'min-w-0')}>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">
                        {t('analyticsPage.ageProfile')}
                      </CardTitle>
                      <p className="text-xs text-muted-foreground">
                        {t('analyticsPage.knownAges')}
                      </p>
                    </CardHeader>
                    <CardContent className="space-y-3.5">
                      <HorizontalAxisScale
                        yLabel={copy(locale, 'Faixa etária', 'Age group')}
                        xLabel={copy(locale, 'Clientes', 'Customers')}
                        max={maxAgeGroup}
                        formatValue={(value) => formatAxisCount(value, locale)}
                      />
                      {data.clientAgeGroups.map((item) => (
                        <div
                          key={item.label}
                          className="grid grid-cols-[5rem_1fr_2rem] items-center gap-2 text-xs"
                        >
                          <span className="text-muted-foreground">
                            {ageLabel(item.label, locale)}
                          </span>
                          <div
                            role="progressbar"
                            aria-label={
                              copy(
                                locale,
                                'Clientes por faixa etária',
                                'Customers by age group',
                              ) +
                              ': ' +
                              ageLabel(item.label, locale)
                            }
                            aria-valuemin={0}
                            aria-valuemax={maxAgeGroup}
                            aria-valuenow={item.count}
                            aria-valuetext={formatAxisCount(item.count, locale)}
                            className="h-2 overflow-hidden rounded-full bg-muted/70"
                          >
                            <div
                              aria-hidden="true"
                              className="h-full rounded-full bg-primary/75"
                              style={{
                                width:
                                  Math.max(
                                    (item.count / maxAgeGroup) * 100,
                                    2,
                                  ) + '%',
                              }}
                            />
                          </div>
                          <span className="text-right font-semibold tabular-nums">
                            {item.count}
                          </span>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                ) : null}

                {data.enterprise ? (
                  <Card className={cn(GLASS_PANEL, 'min-w-0 xl:col-span-2')}>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">
                        {t('analyticsPage.enterpriseFinance')}
                      </CardTitle>
                      <p className="text-xs text-muted-foreground">
                        {t('analyticsPage.posCombined')}
                      </p>
                    </CardHeader>
                    <CardContent className="grid gap-3 sm:grid-cols-3">
                      <MetricMini
                        label={t('analyticsPage.posRevenue')}
                        value={money(data.enterprise.posRevenue, locale)}
                      />
                      <MetricMini
                        label={t('analyticsPage.posTransactions')}
                        value={String(data.enterprise.posTransactions)}
                      />
                      <MetricMini
                        label={t('analyticsPage.combinedRevenue')}
                        value={money(data.enterprise.combinedRevenue, locale)}
                      />
                    </CardContent>
                  </Card>
                ) : null}
              </div>
            </details>

            {noBookings ? (
              <Card className={cn(GLASS_PANEL, 'border-dashed')}>
                <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
                  <CalendarDays
                    className="size-8 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <h2 className="font-semibold">
                    {copy(
                      locale,
                      'Ainda não existem dados neste período',
                      'No data for this period yet',
                    )}
                  </h2>
                  <p className="max-w-md text-sm text-muted-foreground">
                    {copy(
                      locale,
                      'Experimenta outro intervalo ou abre a agenda para registar as primeiras marcações.',
                      'Try another date range or open the calendar to record your first bookings.',
                    )}
                  </p>
                  <Button asChild variant="outline" className="min-h-11">
                    <Link href="/dashboard/agenda">
                      {copy(locale, 'Abrir agenda', 'Open calendar')}
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            ) : null}

            <section id="exports" aria-labelledby="analytics-exports-title">
              <Card className={cn(GLASS_PANEL, 'overflow-hidden')}>
                <CardHeader className="pb-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                    <div className="min-w-0">
                      <CardTitle
                        id="analytics-exports-title"
                        className="flex flex-wrap items-center gap-2 text-base"
                      >
                        <Download
                          className="size-4 text-primary"
                          aria-hidden="true"
                        />
                        {t('analyticsPage.exportData')}
                        <FeaturePlanBadge feature="advanced_reports" />
                      </CardTitle>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {t('analyticsPage.exportDescription')}
                      </p>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {humanDate(from, locale, 'long')} —{' '}
                      {humanDate(to, locale, 'long')}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="grid gap-3 p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-3">
                  <ExportCard
                    title={t('analyticsPage.bookingsReport')}
                    description={t('analyticsPage.bookingsReportDescription')}
                    type="appointments"
                    from={from}
                    to={to}
                  />
                  <ExportCard
                    title={t('analyticsPage.clientsReport')}
                    description={t('analyticsPage.clientsReportDescription')}
                    type="clients"
                    from={from}
                    to={to}
                  />
                  {plan === 'enterprise' ? (
                    <ExportCard
                      title={t('analyticsPage.financialReport')}
                      description={t(
                        'analyticsPage.financialReportDescription',
                      )}
                      type="pos"
                      from={from}
                      to={to}
                    />
                  ) : (
                    <div className="flex flex-col justify-between rounded-xl border border-dashed border-border bg-muted/10 p-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold">
                            {t('analyticsPage.financialReport')}
                          </p>
                          <FeaturePlanBadge minimumPlan="enterprise" />
                        </div>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">
                          {t('analyticsPage.availableEnterprise')}
                        </p>
                      </div>
                      <Button
                        asChild
                        variant="outline"
                        className="mt-4 min-h-11 w-full"
                      >
                        <Link href="/plans">
                          {t('analyticsPage.viewEnterprise')}
                        </Link>
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </section>

            <section
              aria-label={copy(
                locale,
                'Relatórios periódicos',
                'Periodic reports',
              )}
            >
              <PeriodReportsHistory />
            </section>
          </>
        ) : null}

        {loadError && data ? (
          <p
            role="status"
            className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-3 py-2.5 text-xs text-amber-700 dark:text-amber-300"
          >
            {copy(
              locale,
              'Não foi possível atualizar os dados. Estás a ver a última versão carregada.',
              'Could not refresh the data. You are viewing the last successfully loaded version.',
            )}
          </p>
        ) : null}
        {loading && data ? (
          <p
            role="status"
            aria-live="polite"
            className="text-center text-xs text-muted-foreground"
          >
            {t('analyticsPage.updating')}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Metric({
  title,
  value,
  detail,
  icon,
  tone = 'neutral',
}: {
  title: string;
  value: string;
  detail: string;
  icon: ReactNode;
  tone?: 'positive' | 'negative' | 'neutral';
}) {
  return (
    <Card
      className={cn(
        GLASS_PANEL,
        'min-w-0 overflow-hidden transition-colors hover:border-primary/25',
      )}
    >
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
        <CardTitle className="min-w-0 text-xs font-medium leading-4 text-muted-foreground">
          {title}
        </CardTitle>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground">
          {icon}
        </span>
      </CardHeader>
      <CardContent className="pt-0">
        <p className="break-words text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
          {value}
        </p>
        <p
          className={cn(
            'mt-1 min-h-11 text-[11px] leading-4',
            tone === 'positive'
              ? 'text-emerald-600 dark:text-emerald-400'
              : tone === 'negative'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-muted-foreground',
          )}
        >
          {detail}
        </p>
      </CardContent>
    </Card>
  );
}
function MetricMini({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className={cn(GLASS_PANEL, 'min-w-0 rounded-xl bg-muted/15 p-3.5')}>
      <p className="text-xs leading-4 text-muted-foreground">{label}</p>
      <p className="mt-1 break-words text-lg font-semibold tracking-tight tabular-nums">
        {value}
      </p>
      {detail ? (
        <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
          {detail}
        </p>
      ) : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border/70 py-2.5 last:border-0">
      <span className="min-w-0 text-sm text-muted-foreground">{label}</span>
      <span className="shrink-0 font-semibold tabular-nums">{value}</span>
    </div>
  );
}

function HorizontalAxisScale({
  xLabel,
  yLabel,
  max,
  formatValue,
}: {
  xLabel: string;
  yLabel: string;
  max: number;
  formatValue: (value: number) => string;
}) {
  return (
    <div
      role="group"
      aria-label={yLabel + ' by ' + xLabel}
      className="mb-3 space-y-1.5"
    >
      <div className="flex items-center justify-between gap-3 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        <span className="min-w-0">{yLabel}</span>
        <span className="shrink-0 text-right">{xLabel}</span>
      </div>
      <div className="grid grid-cols-5 border-t border-border/60 pt-1 text-[10px] tabular-nums text-muted-foreground">
        {[0, 0.25, 0.5, 0.75, 1].map((ratio, index) => (
          <span
            key={ratio}
            className={cn(
              index === 0
                ? 'text-left'
                : index === 4
                  ? 'text-right'
                  : 'text-center',
            )}
          >
            {formatValue(max * ratio)}
          </span>
        ))}
      </div>
    </div>
  );
}

function RevenueMix({
  label,
  value,
  total,
  locale,
  accent,
}: {
  label: string;
  value: number;
  total: number;
  locale: string;
  accent: string;
}) {
  const percent = total > 0 ? (value / total) * 100 : 0;
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="shrink-0 font-semibold tabular-nums">
          {money(value, locale)}
        </span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-muted/70 ring-1 ring-border/40">
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-300',
            accent,
          )}
          style={{ width: percent + '%' }}
        />
      </div>
      <p className="mt-1 text-right text-[11px] text-muted-foreground">
        {percent.toFixed(1)}%
      </p>
    </div>
  );
}

function Empty() {
  const { t } = useLanguage();
  return (
    <div className="flex min-h-36 flex-col items-center justify-center gap-2 px-4 py-8 text-center">
      <BarChart3
        className="size-6 text-muted-foreground/60"
        aria-hidden="true"
      />
      <p className="text-sm text-muted-foreground">
        {t('analyticsPage.noData')}
      </p>
    </div>
  );
}

function ExportCard({
  title,
  description,
  type,
  from,
  to,
}: {
  title: string;
  description: string;
  type: 'appointments' | 'clients' | 'pos';
  from: string;
  to: string;
}) {
  const { t } = useLanguage();
  return (
    <div className="flex min-w-0 flex-col justify-between rounded-xl border border-border/70 bg-background p-4">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <FileSpreadsheet className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Button asChild variant="outline" className="min-h-11 w-full">
          <a href={downloadUrl(type, from, to, 'html')}>
            <Download className="mr-2 size-4" aria-hidden="true" />
            {t('analyticsPage.report')}
          </a>
        </Button>
        <Button asChild className="min-h-11 w-full">
          <a href={downloadUrl(type, from, to, 'excel')}>
            <FileSpreadsheet className="mr-2 size-4" aria-hidden="true" />
            {t('analyticsPage.excel')}
          </a>
        </Button>
      </div>
    </div>
  );
}
