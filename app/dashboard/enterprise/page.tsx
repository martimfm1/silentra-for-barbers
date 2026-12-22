'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Check,
  Clock3,
  MapPin,
  Package,
  RefreshCw,
  Scissors,
  TrendingDown,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { useLanguage } from '@/context/LanguageContext';
import {
  addDateOnlyDays,
  getInclusiveDateRangeDays,
  getTodayInTimeZone,
  isValidDateOnly,
} from '@/lib/enterprise/dashboard-date';
import { cn } from '@/lib/utils';
import { EnterpriseReportDelivery } from '@/components/dashboard/enterprise-report-delivery';

type Overview = {
  revenue: number;
  appointments: number;
  completedAppointments: number;
  scheduledAppointments: number;
  cancelledAppointments: number;
  noShows: number;
  clients: number;
  newClients: number;
  returningClients: number;
  capacityMinutes: number;
  bookedMinutes: number;
  occupancyRate: number | null;
  revenueChangePercent: number | null;
  appointmentChangePercent: number | null;
  cancellationRate: number;
  noShowRate: number;
};

type LocationMetric = {
  locationId: string | null;
  name: string;
  revenue: number;
  appointments: number;
  completedAppointments: number;
  scheduledAppointments: number;
  cancelledAppointments: number;
  noShows: number;
  clients: number;
  newClients: number;
  returningClients: number;
  occupancyRate: number | null;
  capacityMinutes: number;
  bookedMinutes: number;
};

type DashboardData = {
  overview: Overview;
  previousOverview: {
    revenue: number;
    appointments: number;
    completedAppointments: number;
    cancelledAppointments: number;
    noShows: number;
    clients: number;
  };
  locations: LocationMetric[];
  topServices: Array<{
    serviceId: string;
    name: string;
    bookings: number;
    revenue: number;
  }>;
  productSales: {
    available: boolean;
    totals: {
      quantitySold: number;
      quantityReturned: number;
      netQuantitySold: number;
      grossRevenue: number;
      discounts: number;
      refunds: number;
      netRevenue: number;
    } | null;
    products: Array<{
      productId: string;
      name: string;
      quantitySold: number;
      quantityReturned: number;
      netQuantitySold: number;
      grossRevenue: number;
      discounts: number;
      refunds: number;
      netRevenue: number;
      locationId: string | null;
      locationName: string;
    }>;
  };
  professionals: Array<{
    professionalId: string;
    name: string;
    appointments: number;
    completedAppointments: number;
    revenue: number;
    capacityMinutes: number;
    bookedMinutes: number;
    occupancyRate: number | null;
  }>;
  trend: Array<{ date: string; revenue: number; appointments: number }>;
  occupancyTrend: Array<{
    date: string;
    capacityMinutes: number;
    bookedMinutes: number;
    occupancyRate: number | null;
  }>;
  monthlyTrend: Array<{
    period: string;
    revenue: number;
    appointments: number;
  }>;
  annualTrend: Array<{ period: string; revenue: number; appointments: number }>;
  hourlyDemand: Array<{ hour: number; appointments: number }>;
  alerts: Array<{
    id: string;
    severity: 'warning' | 'info';
    title: string;
    description: string;
    locationId?: string | null;
  }>;
  locationBreakdowns: {
    services: Array<{
      locationId: string | null;
      serviceId: string;
      name: string;
      bookings: number;
      revenue: number;
    }>;
    professionals: Array<{
      locationId: string | null;
      professionalId: string;
      name: string;
      appointments: number;
      completedAppointments: number;
      revenue: number;
    }>;
    trend: Array<{
      locationId: string | null;
      weekStart: string;
      revenue: number;
      appointments: number;
    }>;
  };
  filters: {
    from: string;
    to: string;
    previousFrom: string;
    previousTo: string;
    locationIds: string[];
    professionalId: string | null;
    serviceId: string | null;
  };
  options: {
    locations: Array<{ id: string; name: string; timezone: string }>;
    professionals: Array<{ id: string; name: string }>;
    services: Array<{ id: string; name: string }>;
  };
};

type Filters = {
  from: string;
  to: string;
  locationIds: string[] | null;
  professionalId: string;
  serviceId: string;
};

const DATE_TODAY = getTodayInTimeZone('Europe/Lisbon');
const DATE_START = addDateOnlyDays(DATE_TODAY, -29);
const SURFACE =
  'border-white/[0.08] bg-zinc-950/55 shadow-[0_12px_40px_rgba(0,0,0,0.12)]';

function money(value: number, locale: string) {
  return new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

function count(value: number, locale: string) {
  return new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
}

function percent(value: number | null, locale: string) {
  if (value === null || !Number.isFinite(value)) return '—';
  return (
    new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
      maximumFractionDigits: 1,
    }).format(value) + '%'
  );
}

function dateLabel(value: string, locale: string) {
  const date = new Date(value + 'T12:00:00.000Z');
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    day: '2-digit',
    month: 'short',
  }).format(date);
}

function trendLabel(
  value: string,
  grouping: 'day' | 'month' | 'year',
  locale: string,
) {
  if (grouping === 'year') return value;
  if (grouping === 'day') return dateLabel(value, locale);
  const date = new Date(value + '-01T12:00:00.000Z');
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function percentChange(value: number | null, locale: string) {
  if (value === null)
    return locale === 'en' ? 'No previous baseline' : 'Sem período comparável';
  const rounded = Math.abs(value)
    .toFixed(1)
    .replace('.', locale === 'en' ? '.' : ',');
  return (value > 0 ? '+' : value < 0 ? '−' : '') + rounded + '%';
}

function metricLink(filters: Filters, locationId?: string | null) {
  const query = new URLSearchParams();
  query.set('from', filters.from);
  query.set('to', filters.to);
  if (locationId) query.set('locationIds', locationId);
  else if (filters.locationIds?.length)
    query.set('locationIds', filters.locationIds.join(','));
  if (filters.professionalId)
    query.set('professionalId', filters.professionalId);
  if (filters.serviceId) query.set('serviceId', filters.serviceId);
  return '/dashboard/enterprise?' + query.toString();
}

function MetricCard({
  title,
  value,
  description,
  icon: Icon,
  trend,
  positiveWhenUp = true,
  locale,
}: {
  title: string;
  value: string;
  description: string;
  icon: typeof Wallet;
  trend?: number | null;
  positiveWhenUp?: boolean;
  locale: string;
}) {
  const improving =
    trend !== null && trend !== undefined
      ? trend >= 0 === positiveWhenUp
      : false;
  return (
    <Card className={cn(SURFACE, 'min-w-0 overflow-hidden rounded-2xl')}>
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-zinc-400">{title}</p>
            <p className="mt-2 truncate text-2xl font-semibold tracking-tight text-white tabular-nums sm:text-[1.75rem]">
              {value}
            </p>
          </div>
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-emerald-300/15 bg-emerald-300/[0.08] text-emerald-200">
            <Icon className="size-4" aria-hidden="true" />
          </span>
        </div>
        <div className="mt-3 flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1">
          {trend !== undefined ? (
            <span
              className={cn(
                'inline-flex items-center gap-1 text-[11px] font-medium tabular-nums',
                improving
                  ? 'text-emerald-300'
                  : trend === 0 || trend === null
                    ? 'text-zinc-500'
                    : 'text-rose-300',
              )}
            >
              {trend !== null && trend !== undefined && trend !== 0 ? (
                improving ? (
                  <ArrowUpRight className="size-3" />
                ) : (
                  <ArrowDownRight className="size-3" />
                )
              ) : null}
              {percentChange(trend ?? null, locale)}
            </span>
          ) : null}
          <span className="text-[11px] text-zinc-500">{description}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function SectionTitle({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-sm font-semibold text-white sm:text-base">
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-xs text-zinc-500">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5" aria-label="A carregar dashboard">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <Card key={index} className={cn(SURFACE, 'rounded-2xl')}>
            <CardContent className="space-y-3 p-5">
              <Skeleton className="h-3 w-24 bg-white/10" />
              <Skeleton className="h-8 w-32 bg-white/10" />
              <Skeleton className="h-3 w-28 bg-white/10" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card className={cn(SURFACE, 'rounded-2xl')}>
          <CardContent className="space-y-4 p-5">
            <Skeleton className="h-5 w-44 bg-white/10" />
            <Skeleton className="h-52 w-full bg-white/10" />
          </CardContent>
        </Card>
        <Card className={cn(SURFACE, 'rounded-2xl')}>
          <CardContent className="space-y-4 p-5">
            <Skeleton className="h-5 w-36 bg-white/10" />
            <Skeleton className="h-14 w-full bg-white/10" />
            <Skeleton className="h-14 w-full bg-white/10" />
            <Skeleton className="h-14 w-full bg-white/10" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function EnterpriseDashboardPage() {
  const { hasFeature, loading: featureLoading } = useFeatureAccess();
  const { locale } = useLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const isEnglish = locale === 'en';
  const allowed = hasFeature('enterprise_reports');
  const [filters, setFilters] = useState<Filters>({
    from: DATE_START,
    to: DATE_TODAY,
    locationIds: null,
    professionalId: '',
    serviceId: '',
  });
  const [draftFrom, setDraftFrom] = useState(DATE_START);
  const [draftTo, setDraftTo] = useState(DATE_TODAY);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filtersReady, setFiltersReady] = useState(false);
  const [locationPage, setLocationPage] = useState(0);
  const [trendGrouping, setTrendGrouping] = useState<'day' | 'month' | 'year'>(
    'day',
  );
  const requestRef = useRef<AbortController | null>(null);

  const text = useCallback(
    (pt: string, en: string) => (isEnglish ? en : pt),
    [isEnglish],
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const from = params.get('from');
    const to = params.get('to');
    const locationIds = params.get('locationIds');
    const professionalId = params.get('professionalId') ?? '';
    const serviceId = params.get('serviceId') ?? '';
    const fromCandidate = from && isValidDateOnly(from) ? from : DATE_START;
    const toCandidate = to && isValidDateOnly(to) ? to : DATE_TODAY;
    const candidateRangeIsValid =
      fromCandidate <= toCandidate &&
      toCandidate <= DATE_TODAY &&
      getInclusiveDateRangeDays({ from: fromCandidate, to: toCandidate }) <=
        366;
    const validFrom = candidateRangeIsValid ? fromCandidate : DATE_START;
    const validTo = candidateRangeIsValid ? toCandidate : DATE_TODAY;
    const validLocations = locationIds
      ? locationIds.split(',').filter(Boolean)
      : null;
    setFilters({
      from: validFrom,
      to: validTo,
      locationIds: validLocations,
      professionalId,
      serviceId,
    });
    setDraftFrom(validFrom);
    setDraftTo(validTo);
    setFiltersReady(true);
  }, []);

  const queryString = useMemo(() => {
    const query = new URLSearchParams();
    query.set('from', filters.from);
    query.set('to', filters.to);
    if (filters.locationIds?.length)
      query.set('locationIds', filters.locationIds.join(','));
    if (filters.professionalId)
      query.set('professionalId', filters.professionalId);
    if (filters.serviceId) query.set('serviceId', filters.serviceId);
    return query.toString();
  }, [filters]);

  const load = useCallback(async () => {
    if (!allowed || !filtersReady) return;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setLoadError('');
    try {
      const response = await fetch('/api/enterprise/dashboard?' + queryString, {
        cache: 'no-store',
        signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error ??
            text(
              'Não foi possível carregar o dashboard.',
              'Could not load the dashboard.',
            ),
        );
      if (!controller.signal.aborted) setData(result as DashboardData);
    } catch (error) {
      if (controller.signal.aborted) return;
      setLoadError(
        error instanceof Error
          ? error.message
          : text('Erro inesperado.', 'Unexpected error.'),
      );
    } finally {
      if (requestRef.current === controller) setLoading(false);
    }
  }, [allowed, filtersReady, queryString, text]);

  useEffect(() => {
    void load();
    return () => {
      requestRef.current?.abort();
    };
  }, [load]);

  useEffect(() => {
    if (!filtersReady) return;
    router.replace(pathname + (queryString ? '?' + queryString : ''), {
      scroll: false,
    });
  }, [filtersReady, pathname, queryString, router]);

  useEffect(() => {
    setLocationPage(0);
  }, [queryString]);

  const updateFilters = (patch: Partial<Filters>) => {
    setFilters((current) => ({ ...current, ...patch }));
  };

  const selectLocation = (locationId: string, checked: boolean) => {
    const locations = data?.options.locations ?? [];
    setFilters((current) => {
      const selected =
        current.locationIds === null
          ? locations.map((location) => location.id)
          : [...current.locationIds];
      const next = checked
        ? [...new Set([...selected, locationId])]
        : selected.filter((id) => id !== locationId);
      if (next.length === 0) return current;
      return {
        ...current,
        locationIds: next.length === locations.length ? null : next,
      };
    });
  };

  const allLocationsSelected =
    !filters.locationIds ||
    ((data?.options.locations.length ?? 0) > 0 &&
      filters.locationIds.length === data?.options.locations.length);

  const rangeValid =
    isValidDateOnly(draftFrom) &&
    isValidDateOnly(draftTo) &&
    draftFrom <= draftTo &&
    (new Date(draftTo + 'T00:00:00Z').getTime() -
      new Date(draftFrom + 'T00:00:00Z').getTime()) /
      86400000 <
      366;

  const applyDates = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rangeValid) return;
    updateFilters({ from: draftFrom, to: draftTo });
  };

  const openLocationSettings = (locationId: string | null) => {
    if (!locationId) return;
    const returnTo = '/dashboard/enterprise?' + queryString;
    const query = new URLSearchParams({ locationId, returnTo });
    router.push('/dashboard/settings/locations?' + query.toString());
  };

  const locationScopeLabel =
    filters.locationIds === null
      ? text('Todas as localizações', 'All locations')
      : filters.locationIds.length === 1
        ? (data?.options.locations.find(
            (item) => item.id === filters.locationIds?.[0],
          )?.name ?? text('1 localização', '1 location'))
        : text(
            filters.locationIds.length + ' localizações',
            filters.locationIds.length + ' locations',
          );

  const trendItems = !data
    ? []
    : trendGrouping === 'day'
      ? data.trend.map((item) => ({
          period: item.date,
          revenue: item.revenue,
          appointments: item.appointments,
        }))
      : trendGrouping === 'month'
        ? data.monthlyTrend
        : trendGrouping === 'year'
          ? data.annualTrend
          : [];
  const occupancyTrendItems = (() => {
    const grouped = new Map<
      string,
      { period: string; capacityMinutes: number; bookedMinutes: number }
    >();
    for (const item of data?.occupancyTrend ?? []) {
      const period =
        trendGrouping === 'day'
          ? item.date
          : trendGrouping === 'month'
            ? item.date.slice(0, 7)
            : item.date.slice(0, 4);
      const current = grouped.get(period) ?? {
        period,
        capacityMinutes: 0,
        bookedMinutes: 0,
      };
      current.capacityMinutes += item.capacityMinutes;
      current.bookedMinutes += item.bookedMinutes;
      grouped.set(period, current);
    }
    return [...grouped.values()]
      .sort((left, right) => left.period.localeCompare(right.period))
      .map((item) => ({
        ...item,
        occupancyRate:
          item.capacityMinutes > 0
            ? Math.min(
                100,
                Math.round((item.bookedMinutes / item.capacityMinutes) * 1000) /
                  10,
              )
            : null,
      }));
  })();
  const maxOccupancy = 100;
  const maxTrend = Math.max(1, ...trendItems.map((item) => item.revenue));
  const maxHourly = Math.max(
    1,
    ...(data?.hourlyDemand ?? []).map((item) => item.appointments),
  );
  const maxService = Math.max(
    1,
    ...(data?.topServices ?? []).map((item) => item.bookings),
  );
  const topProducts = (data?.productSales.products ?? []).slice(0, 8);
  const maxProductRevenue = Math.max(
    1,
    ...topProducts.map((item) => item.netRevenue),
  );

  if (featureLoading || (!filtersReady && allowed)) {
    return (
      <div className="dashboard-page dashboard-enterprise-page mx-auto w-full min-w-0 space-y-5 px-3 py-4 sm:px-5 lg:px-7">
        <DashboardSkeleton />
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="dashboard-page dashboard-enterprise-page mx-auto flex min-h-[50vh] w-full min-w-0 max-w-3xl items-center px-4 py-8">
        <Card className={cn(SURFACE, 'w-full rounded-2xl')}>
          <CardContent className="space-y-3 p-6">
            <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-300/10 text-emerald-200">
              <BarChart3 className="size-5" />
            </div>
            <h1 className="text-lg font-semibold text-white">
              {text(
                'Dashboard global Enterprise',
                'Enterprise global dashboard',
              )}
            </h1>
            <p className="text-sm leading-6 text-zinc-400">
              {text(
                'Este centro de controlo está incluído no módulo Enterprise e permite acompanhar apenas as localizações a que a tua conta tem acesso.',
                'This control centre is included in the Enterprise module and only displays locations your account can access.',
              )}
            </p>
            <Link
              href="/dashboard/billing"
              className="inline-flex min-h-10 items-center rounded-xl bg-emerald-300 px-4 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-200"
            >
              {text('Ver plano', 'View plan')}
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="dashboard-page dashboard-enterprise-page mx-auto w-full min-w-0 space-y-5 px-3 py-4 sm:space-y-6 sm:px-5 lg:px-7">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-2 inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-300">
            <Activity className="size-3.5" />
            Enterprise
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
            {text('Dashboard global', 'Global dashboard')}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">
            {text(
              'Uma visão consolidada do desempenho da organização e de cada localização.',
              'A consolidated view of your organisation and location performance.',
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard/enterprise/onboarding"
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.07]"
          >
            <MapPin className="size-3.5" />
            {text('Configurar organização', 'Set up organization')}
          </Link>
          <Link
            href="/dashboard/enterprise/commissions"
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-emerald-300/20 bg-emerald-300/[0.08] px-3 text-xs font-medium text-emerald-100 transition hover:bg-emerald-300/[0.14]"
          >
            <Wallet className="size-3.5" />
            {text('Comissões', 'Commissions')}
          </Link>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['csv', 'xls', 'pdf'] as const).map((format) => (
              <a
                key={format}
                href={
                  '/api/enterprise/dashboard/export?' +
                  queryString +
                  '&format=' +
                  format
                }
                aria-label={text(
                  'Exportar relatório em ' + format.toUpperCase(),
                  'Export report as ' + format.toUpperCase(),
                )}
                className="inline-flex h-9 items-center rounded-xl border border-white/10 bg-white/[0.03] px-2.5 text-[11px] font-medium text-zinc-300 transition hover:bg-white/[0.08] hover:text-white"
              >
                {format.toUpperCase()}
              </a>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void load()}
            className="h-9 border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.07] hover:text-white"
          >
            <RefreshCw
              className={cn('mr-2 size-3.5', loading && 'animate-spin')}
            />
            {text('Atualizar', 'Refresh')}
          </Button>
        </div>
      </header>

      <EnterpriseReportDelivery />

      <Card className={cn(SURFACE, 'rounded-2xl')}>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <CalendarDays className="size-4 text-emerald-300" />
              {text('Filtros', 'Filters')}
            </div>
            <span className="text-[11px] text-zinc-500">
              {text(
                'Comparação automática com o período imediatamente anterior.',
                'Automatically compared with the immediately preceding period.',
              )}
            </span>
          </div>
          <form
            onSubmit={applyDates}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto]"
          >
            <label className="min-w-0 space-y-1.5 text-xs text-zinc-400">
              {text('De', 'From')}
              <input
                type="date"
                value={draftFrom}
                max={draftTo}
                onChange={(event) => setDraftFrom(event.target.value)}
                className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white outline-none ring-emerald-300/30 focus:ring-2"
              />
            </label>
            <label className="min-w-0 space-y-1.5 text-xs text-zinc-400">
              {text('Até', 'To')}
              <input
                type="date"
                value={draftTo}
                min={draftFrom}
                max={DATE_TODAY}
                onChange={(event) => setDraftTo(event.target.value)}
                className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white outline-none ring-emerald-300/30 focus:ring-2"
              />
            </label>
            <div className="flex items-end">
              <Button
                type="submit"
                disabled={
                  !rangeValid ||
                  (draftFrom === filters.from && draftTo === filters.to)
                }
                className="h-10 w-full bg-emerald-300 font-semibold text-zinc-950 hover:bg-emerald-200 disabled:bg-white/10 disabled:text-zinc-500 lg:w-auto"
              >
                {text('Aplicar período', 'Apply period')}
              </Button>
            </div>
          </form>

          <div className="grid gap-3 lg:grid-cols-3">
            <div className="min-w-0 space-y-2 lg:col-span-1">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-zinc-400">
                  {text('Localizações', 'Locations')}
                </label>
                <span className="max-w-[55%] truncate text-[11px] text-zinc-500">
                  {locationScopeLabel}
                </span>
              </div>
              <div className="flex max-h-36 flex-wrap gap-2 overflow-y-auto rounded-xl border border-white/[0.07] bg-black/10 p-2">
                <button
                  type="button"
                  onClick={() => updateFilters({ locationIds: null })}
                  className={cn(
                    'inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs transition',
                    allLocationsSelected
                      ? 'border-emerald-300/30 bg-emerald-300/10 text-emerald-200'
                      : 'border-white/10 text-zinc-400 hover:bg-white/5',
                  )}
                >
                  {allLocationsSelected ? <Check className="size-3" /> : null}
                  {text('Todas', 'All')}
                </button>
                {data?.options.locations.map((location) => {
                  const checked =
                    filters.locationIds === null ||
                    filters.locationIds.includes(location.id);
                  return (
                    <label
                      key={location.id}
                      className={cn(
                        'inline-flex min-h-8 cursor-pointer items-center gap-2 rounded-lg border px-2.5 text-xs transition',
                        checked
                          ? 'border-emerald-300/25 bg-emerald-300/[0.08] text-emerald-100'
                          : 'border-white/10 text-zinc-400 hover:bg-white/5',
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) =>
                          selectLocation(location.id, event.target.checked)
                        }
                        className="size-3.5 accent-emerald-300"
                      />
                      <span className="max-w-40 truncate">{location.name}</span>
                    </label>
                  );
                })}
                {!data?.options.locations.length ? (
                  <span className="px-2 py-1 text-xs text-zinc-500">
                    {text(
                      'Sem localizações adicionais configuradas.',
                      'No additional locations configured.',
                    )}
                  </span>
                ) : null}
              </div>
            </div>
            <label className="min-w-0 space-y-2 text-xs text-zinc-400">
              {text('Profissional', 'Professional')}
              <select
                value={filters.professionalId}
                onChange={(event) =>
                  updateFilters({ professionalId: event.target.value })
                }
                className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white outline-none ring-emerald-300/30 focus:ring-2"
              >
                <option value="">
                  {text('Toda a equipa', 'All professionals')}
                </option>
                {data &&
                filters.professionalId &&
                !data.options.professionals.some(
                  (person) => person.id === filters.professionalId,
                ) ? (
                  <option value={filters.professionalId}>
                    {text(
                      'Fora das localizações selecionadas',
                      'Outside selected locations',
                    )}
                  </option>
                ) : null}
                {data?.options.professionals.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="min-w-0 space-y-2 text-xs text-zinc-400">
              {text('Serviço', 'Service')}
              <select
                value={filters.serviceId}
                onChange={(event) =>
                  updateFilters({ serviceId: event.target.value })
                }
                className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white outline-none ring-emerald-300/30 focus:ring-2"
              >
                <option value="">
                  {text('Todos os serviços', 'All services')}
                </option>
                {data &&
                filters.serviceId &&
                !data.options.services.some(
                  (service) => service.id === filters.serviceId,
                ) ? (
                  <option value={filters.serviceId}>
                    {text(
                      'Fora das localizações selecionadas',
                      'Outside selected locations',
                    )}
                  </option>
                ) : null}
                {data?.options.services.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </CardContent>
      </Card>

      {loadError ? (
        <Card className="rounded-2xl border-rose-400/20 bg-rose-400/[0.05]">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm text-rose-200">{loadError}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void load()}
              className="border-rose-300/20 text-rose-100 hover:bg-rose-300/10"
            >
              {text('Tentar novamente', 'Try again')}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {loading && !data ? <DashboardSkeleton /> : null}
      {data && !loadError ? (
        <>
          <section
            aria-label={text('Indicadores globais', 'Global metrics')}
            className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-5"
          >
            <MetricCard
              title={text('Receita total', 'Total revenue')}
              value={money(data.overview.revenue, locale)}
              description={text(
                'Face ao período anterior',
                'vs previous period',
              )}
              icon={Wallet}
              locale={locale}
              trend={data.overview.revenueChangePercent}
            />
            <MetricCard
              title={text('Marcações', 'Appointments')}
              value={count(data.overview.appointments, locale)}
              description={text(
                'Face ao período anterior',
                'vs previous period',
              )}
              icon={CalendarDays}
              locale={locale}
              trend={data.overview.appointmentChangePercent}
            />
            <MetricCard
              title={text('Clientes', 'Clients')}
              value={count(data.overview.clients, locale)}
              description={
                count(data.overview.newClients, locale) +
                text(' novos no período', ' new in period')
              }
              icon={Users}
              locale={locale}
            />
            <MetricCard
              title={text('Ocupação', 'Occupancy')}
              value={percent(data.overview.occupancyRate, locale)}
              description={
                count(data.overview.bookedMinutes, locale) +
                text(' min ocupados', ' min booked')
              }
              icon={Activity}
              locale={locale}
            />
            <MetricCard
              title={text('Cancelamentos', 'Cancellations')}
              value={percent(data.overview.cancellationRate, locale)}
              description={
                count(data.overview.cancelledAppointments, locale) +
                text(' marcações canceladas', ' cancelled appointments')
              }
              icon={XCircle}
              locale={locale}
            />
          </section>

          <section className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.9fr)]">
            <Card className={cn(SURFACE, 'min-w-0 rounded-2xl')}>
              <CardHeader className="space-y-2 pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-sm font-semibold text-white">
                    {text('Evolução da receita', 'Revenue trend')}
                  </CardTitle>
                  <div
                    className="inline-flex items-center gap-1 rounded-xl border border-white/[0.07] bg-white/[0.02] p-1"
                    role="group"
                    aria-label={text('Agrupar evolução', 'Trend grouping')}
                  >
                    {(
                      [
                        ['day', text('Dia', 'Day')],
                        ['month', text('Mês', 'Month')],
                        ['year', text('Ano', 'Year')],
                      ] as const
                    ).map(([grouping, label]) => (
                      <button
                        key={grouping}
                        type="button"
                        aria-pressed={trendGrouping === grouping}
                        onClick={() => setTrendGrouping(grouping)}
                        className={cn(
                          'rounded-lg px-2.5 py-1.5 text-[10px] font-medium transition-colors',
                          trendGrouping === grouping
                            ? 'bg-emerald-300 text-zinc-950'
                            : 'text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200',
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-zinc-500">
                  {dateLabel(filters.from, locale)} –{' '}
                  {dateLabel(filters.to, locale)}
                </p>
              </CardHeader>
              <CardContent>
                {trendItems.some((item) => item.revenue > 0) ? (
                  <div className="flex h-52 items-end gap-1.5 overflow-hidden pt-4 sm:gap-2">
                    {trendItems.map((item) => {
                      const label = trendLabel(
                        item.period,
                        trendGrouping,
                        locale,
                      );
                      const height =
                        item.revenue > 0
                          ? Math.max(3, (item.revenue / maxTrend) * 100)
                          : 1;
                      return (
                        <div
                          key={item.period}
                          className="group flex h-full min-w-0 flex-1 flex-col justify-end"
                        >
                          <div
                            title={label + ' · ' + money(item.revenue, locale)}
                            aria-label={
                              label + ': ' + money(item.revenue, locale)
                            }
                            className="w-full rounded-t-sm bg-emerald-300/75 transition-colors group-hover:bg-emerald-200"
                            style={{ height: height + '%' }}
                          />
                          {trendItems.length <= 14 ? (
                            <span className="mt-2 truncate text-center text-[9px] text-zinc-600">
                              {label}
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex h-52 items-center justify-center text-sm text-zinc-500">
                    {text(
                      'Sem receita registada neste período.',
                      'No revenue recorded in this period.',
                    )}
                  </div>
                )}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3 text-xs">
                  <span className="text-zinc-500">
                    {text('Período anterior', 'Previous period')}
                  </span>
                  <span className="font-medium tabular-nums text-zinc-300">
                    {money(data.previousOverview.revenue, locale)}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card className={cn(SURFACE, 'min-w-0 rounded-2xl')}>
              <CardHeader className="space-y-2 pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-sm font-semibold text-white">
                    {text('Evolução da ocupação', 'Occupancy trend')}
                  </CardTitle>
                  <span className="text-[10px] text-zinc-500">
                    {text(
                      'Capacidade vs. tempo reservado',
                      'Capacity vs. booked time',
                    )}
                  </span>
                </div>
                <p className="text-xs text-zinc-500">
                  {dateLabel(filters.from, locale)} –{' '}
                  {dateLabel(filters.to, locale)}
                </p>
              </CardHeader>
              <CardContent>
                {occupancyTrendItems.some(
                  (item) => item.occupancyRate !== null,
                ) ? (
                  <div className="flex h-52 items-end gap-1.5 overflow-hidden pt-4 sm:gap-2">
                    {occupancyTrendItems.map((item) => {
                      const label = trendLabel(
                        item.period,
                        trendGrouping,
                        locale,
                      );
                      const rate = item.occupancyRate;
                      const height =
                        rate === null
                          ? 1
                          : Math.max(
                              rate > 0 ? 3 : 1,
                              (rate / maxOccupancy) * 100,
                            );
                      return (
                        <div
                          key={item.period}
                          className="group flex h-full min-w-0 flex-1 flex-col justify-end"
                        >
                          <div
                            title={
                              label +
                              ' · ' +
                              (rate === null ? '—' : percent(rate, locale))
                            }
                            aria-label={
                              label +
                              ': ' +
                              (rate === null ? '—' : percent(rate, locale))
                            }
                            className="w-full rounded-t-sm bg-sky-300/70 transition-colors group-hover:bg-sky-200"
                            style={{ height: height + '%' }}
                          />
                          {occupancyTrendItems.length <= 14 ? (
                            <span className="mt-2 truncate text-center text-[9px] text-zinc-600">
                              {label}
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex h-52 items-center justify-center text-sm text-zinc-500">
                    {text(
                      'Sem capacidade horária configurada neste período.',
                      'No working-hour capacity configured for this period.',
                    )}
                  </div>
                )}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3 text-xs">
                  <span className="text-zinc-500">
                    {text(
                      'Ocupação observada no período',
                      'Observed occupancy for period',
                    )}
                  </span>
                  <span className="font-medium tabular-nums text-zinc-300">
                    {percent(data.overview.occupancyRate, locale)}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card className={cn(SURFACE, 'min-w-0 rounded-2xl')}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold text-white">
                  {text('Indicadores de operação', 'Operational indicators')}
                </CardTitle>
                <p className="text-xs text-zinc-500">
                  {text(
                    'Clientes, cancelamentos e assiduidade',
                    'Clients, cancellations and attendance',
                  )}
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                    <p className="text-[11px] text-zinc-500">
                      {text('Novos clientes', 'New clients')}
                    </p>
                    <p className="mt-1 text-xl font-semibold text-white tabular-nums">
                      {count(data.overview.newClients, locale)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                    <p className="text-[11px] text-zinc-500">
                      {text('Recorrentes', 'Returning clients')}
                    </p>
                    <p className="mt-1 text-xl font-semibold text-white tabular-nums">
                      {count(data.overview.returningClients, locale)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                    <p className="text-[11px] text-zinc-500">
                      {text('Faltas registadas', 'Recorded no-shows')}
                    </p>
                    <p className="mt-1 text-xl font-semibold text-white tabular-nums">
                      {count(data.overview.noShows, locale)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-zinc-500">
                      {percent(data.overview.noShowRate, locale)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                    <p className="text-[11px] text-zinc-500">
                      {text('Concluídas', 'Completed')}
                    </p>
                    <p className="mt-1 text-xl font-semibold text-white tabular-nums">
                      {count(data.overview.completedAppointments, locale)}
                    </p>
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-black/10 p-3">
                  <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                    <span className="text-zinc-400">
                      {text('Tempo reservado', 'Booked capacity')}
                    </span>
                    <span className="tabular-nums text-white">
                      {percent(data.overview.occupancyRate, locale)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-emerald-300"
                      style={{
                        width:
                          Math.min(100, data.overview.occupancyRate ?? 0) + '%',
                      }}
                    />
                  </div>
                  <p className="mt-2 text-[10px] text-zinc-500">
                    {count(data.overview.bookedMinutes, locale)} /{' '}
                    {count(data.overview.capacityMinutes, locale)}{' '}
                    {text('minutos disponíveis', 'available minutes')}
                  </p>
                </div>
              </CardContent>
            </Card>
          </section>

          <section className="space-y-3">
            <SectionTitle
              title={text(
                'Comparação entre localizações',
                'Location comparison',
              )}
              description={text(
                'Desempenho consolidado com capacidade e receita por localização.',
                'Consolidated performance, capacity and revenue by location.',
              )}
              action={
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <span className="text-[11px] text-zinc-500">
                    {locationScopeLabel}
                  </span>
                  {data.locations.length > 12 ? (
                    <div className="flex items-center gap-1">
                      <span className="mr-1 text-[10px] tabular-nums text-zinc-500">
                        {locationPage * 12 + 1}–
                        {Math.min(
                          (locationPage + 1) * 12,
                          data.locations.length,
                        )}{' '}
                        / {data.locations.length}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={locationPage === 0}
                        onClick={() =>
                          setLocationPage((current) => Math.max(0, current - 1))
                        }
                        className="h-8 px-2 text-[11px] text-zinc-300 hover:bg-white/10 hover:text-white"
                      >
                        {text('Anterior', 'Previous')}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={
                          locationPage >=
                          Math.ceil(data.locations.length / 12) - 1
                        }
                        onClick={() =>
                          setLocationPage((current) =>
                            Math.min(
                              Math.ceil(data.locations.length / 12) - 1,
                              current + 1,
                            ),
                          )
                        }
                        className="h-8 px-2 text-[11px] text-emerald-200 hover:bg-emerald-300/10 hover:text-emerald-100"
                      >
                        {text('Seguinte', 'Next')}
                      </Button>
                    </div>
                  ) : null}
                </div>
              }
            />

            {data.locations.length ? (
              <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {data.locations
                  .slice(locationPage * 12, (locationPage + 1) * 12)
                  .map((location) => {
                    const locationServices = data.locationBreakdowns.services
                      .filter((item) => item.locationId === location.locationId)
                      .slice(0, 3);
                    const locationProfessionals =
                      data.locationBreakdowns.professionals
                        .filter(
                          (item) => item.locationId === location.locationId,
                        )
                        .slice(0, 3);
                    const locationTrend = data.locationBreakdowns.trend
                      .filter((item) => item.locationId === location.locationId)
                      .slice(-8);
                    const maxLocationRevenue = Math.max(
                      1,
                      ...locationTrend.map((item) => item.revenue),
                    );
                    return (
                      <Card
                        key={location.locationId ?? 'legacy'}
                        className={cn(SURFACE, 'min-w-0 rounded-2xl')}
                      >
                        <CardContent className="space-y-4 p-4 sm:p-5">
                          <div className="flex min-w-0 items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-emerald-300/15 bg-emerald-300/[0.07] text-emerald-200">
                                <MapPin className="size-4" />
                              </span>
                              <div className="min-w-0">
                                <h3 className="truncate text-sm font-semibold text-white">
                                  {location.name}
                                </h3>
                                <p className="text-[10px] text-zinc-500">
                                  {count(location.appointments, locale)}{' '}
                                  {text('marcações', 'appointments')}
                                </p>
                              </div>
                            </div>
                            {location.locationId ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  openLocationSettings(location.locationId)
                                }
                                className="h-8 shrink-0 px-2 text-[11px] text-emerald-200 hover:bg-emerald-300/10 hover:text-emerald-100"
                              >
                                {text('Gerir', 'Manage')}
                              </Button>
                            ) : null}
                          </div>
                          <div>
                            <p className="text-[11px] text-zinc-500">
                              {text('Receita', 'Revenue')}
                            </p>
                            <p className="mt-1 text-2xl font-semibold tracking-tight text-white tabular-nums">
                              {money(location.revenue, locale)}
                            </p>
                          </div>
                          <div className="grid grid-cols-2 gap-3 border-t border-white/[0.07] pt-3 sm:grid-cols-4">
                            <div>
                              <p className="text-[10px] text-zinc-500">
                                {text('Clientes', 'Clients')}
                              </p>
                              <p className="mt-1 text-sm font-semibold text-zinc-200 tabular-nums">
                                {count(location.clients, locale)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-zinc-500">
                                {text('Ocupação', 'Occupancy')}
                              </p>
                              <p className="mt-1 text-sm font-semibold text-zinc-200 tabular-nums">
                                {percent(location.occupancyRate, locale)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-zinc-500">
                                {text('Canceladas', 'Cancelled')}
                              </p>
                              <p className="mt-1 text-sm font-semibold text-zinc-200 tabular-nums">
                                {count(location.cancelledAppointments, locale)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-zinc-500">
                                {text('Faltas', 'No-shows')}
                              </p>
                              <p className="mt-1 text-sm font-semibold text-zinc-200 tabular-nums">
                                {count(location.noShows, locale)}
                              </p>
                            </div>
                          </div>
                          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                            <div className="min-w-0 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                                {text('Serviços mais vendidos', 'Top services')}
                              </p>
                              {locationServices.length ? (
                                locationServices.map((service) => (
                                  <div
                                    key={service.serviceId}
                                    className="flex items-center justify-between gap-2 py-1"
                                  >
                                    <span className="min-w-0 truncate text-[11px] text-zinc-300">
                                      {service.name}
                                    </span>
                                    <span className="shrink-0 text-[10px] tabular-nums text-zinc-500">
                                      {count(service.bookings, locale)}
                                    </span>
                                  </div>
                                ))
                              ) : (
                                <p className="text-[11px] text-zinc-600">
                                  {text(
                                    'Sem serviços concluídos.',
                                    'No completed services.',
                                  )}
                                </p>
                              )}
                            </div>
                            <div className="min-w-0 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                                {text(
                                  'Profissionais em destaque',
                                  'Top professionals',
                                )}
                              </p>
                              {locationProfessionals.length ? (
                                locationProfessionals.map((person) => (
                                  <div
                                    key={person.professionalId}
                                    className="flex items-center justify-between gap-2 py-1"
                                  >
                                    <span className="min-w-0 truncate text-[11px] text-zinc-300">
                                      {person.name}
                                    </span>
                                    <span className="shrink-0 text-[10px] tabular-nums text-zinc-500">
                                      {count(person.appointments, locale)} ·{' '}
                                      {money(person.revenue, locale)}
                                    </span>
                                  </div>
                                ))
                              ) : (
                                <p className="text-[11px] text-zinc-600">
                                  {text(
                                    'Sem atividade de equipa.',
                                    'No team activity.',
                                  )}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="rounded-xl border border-white/[0.06] bg-black/10 p-3">
                            <div className="mb-2 flex items-center justify-between gap-2">
                              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                                {text('Evolução semanal', 'Weekly trend')}
                              </p>
                              <span className="text-[10px] text-zinc-600">
                                {text('Receita', 'Revenue')}
                              </span>
                            </div>
                            {locationTrend.length ? (
                              <div className="flex h-12 items-end gap-1">
                                {locationTrend.map((item) => (
                                  <div
                                    key={item.weekStart}
                                    title={
                                      dateLabel(item.weekStart, locale) +
                                      ' · ' +
                                      money(item.revenue, locale) +
                                      ' · ' +
                                      count(item.appointments, locale) +
                                      ' ' +
                                      text('marcações', 'appointments')
                                    }
                                    className="min-w-0 flex-1 rounded-t-sm bg-emerald-300/65 transition-colors hover:bg-emerald-200"
                                    style={{
                                      height:
                                        Math.max(
                                          item.revenue > 0 ? 3 : 1,
                                          (item.revenue / maxLocationRevenue) *
                                            100,
                                        ) + '%',
                                    }}
                                  />
                                ))}
                              </div>
                            ) : (
                              <p className="text-[11px] text-zinc-600">
                                {text(
                                  'Sem histórico para este período.',
                                  'No history for this period.',
                                )}
                              </p>
                            )}
                          </div>
                          <Link
                            href={metricLink(filters, location.locationId)}
                            className="inline-flex min-h-9 w-full items-center justify-center rounded-lg border border-white/10 text-xs font-medium text-zinc-300 transition hover:border-emerald-300/25 hover:bg-emerald-300/[0.06] hover:text-emerald-100"
                          >
                            {text(
                              'Ver apenas esta localização',
                              'View this location only',
                            )}
                          </Link>
                        </CardContent>
                      </Card>
                    );
                  })}
              </div>
            ) : (
              <Card className={cn(SURFACE, 'rounded-2xl')}>
                <CardContent className="p-6 text-sm text-zinc-500">
                  {text(
                    'Não existem localizações com dados para estes filtros.',
                    'There are no locations with data for these filters.',
                  )}
                </CardContent>
              </Card>
            )}
          </section>

          <section className="grid gap-4 xl:grid-cols-3">
            <Card className={cn(SURFACE, 'min-w-0 rounded-2xl')}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Scissors className="size-4 text-emerald-300" />
                  {text('Serviços mais populares', 'Most popular services')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {data.topServices.length ? (
                  data.topServices.map((service, index) => (
                    <div key={service.serviceId} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="min-w-0 truncate text-zinc-300">
                          <span className="mr-2 text-zinc-600">
                            {index + 1}.
                          </span>
                          {service.name}
                        </span>
                        <span className="shrink-0 tabular-nums text-zinc-400">
                          {count(service.bookings, locale)} ·{' '}
                          {money(service.revenue, locale)}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                        <div
                          className="h-full rounded-full bg-emerald-300/75"
                          style={{
                            width:
                              Math.min(
                                100,
                                (service.bookings / maxService) * 100,
                              ) + '%',
                          }}
                        />
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="py-8 text-center text-sm text-zinc-500">
                    {text(
                      'Sem serviços concluídos neste período.',
                      'No completed services in this period.',
                    )}
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className={cn(SURFACE, 'min-w-0 rounded-2xl')}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Package className="size-4 text-emerald-300" />
                  {text('Produtos mais vendidos', 'Top-selling products')}
                </CardTitle>
                <p className="text-xs text-zinc-500">
                  {text(
                    'Vendas POS líquidas de descontos e devoluções.',
                    'POS sales net of discounts and refunds.',
                  )}
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                {data.productSales.available ? (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                        <p className="text-[10px] text-zinc-500">
                          {text('Receita líquida POS', 'Net POS sales')}
                        </p>
                        <p className="mt-1 text-sm font-semibold tabular-nums text-white">
                          {money(
                            data.productSales.totals?.netRevenue ?? 0,
                            locale,
                          )}
                        </p>
                      </div>
                      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                        <p className="text-[10px] text-zinc-500">
                          {text('Unidades líquidas', 'Net units sold')}
                        </p>
                        <p className="mt-1 text-sm font-semibold tabular-nums text-white">
                          {count(
                            data.productSales.totals?.netQuantitySold ?? 0,
                            locale,
                          )}
                        </p>
                      </div>
                    </div>
                    {topProducts.length ? (
                      topProducts.map((product) => (
                        <div
                          key={
                            product.productId +
                            '-' +
                            (product.locationId ?? 'unassigned')
                          }
                          className="space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-3 text-xs">
                            <span className="min-w-0 truncate text-zinc-300">
                              {product.name}
                            </span>
                            <span className="shrink-0 tabular-nums text-zinc-400">
                              {count(product.netQuantitySold, locale)} ·{' '}
                              {money(product.netRevenue, locale)}
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                            <div
                              className="h-full rounded-full bg-sky-300/70"
                              style={{
                                width:
                                  Math.min(
                                    100,
                                    (product.netRevenue / maxProductRevenue) *
                                      100,
                                  ) + '%',
                              }}
                            />
                          </div>
                          <p className="text-[10px] text-zinc-600">
                            {product.locationName}
                          </p>
                        </div>
                      ))
                    ) : (
                      <p className="py-4 text-center text-sm text-zinc-500">
                        {text(
                          'Sem vendas POS de produtos neste período.',
                          'No POS product sales in this period.',
                        )}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="py-8 text-center text-sm text-zinc-500">
                    {text(
                      'Dados de vendas POS indisponíveis para este relatório.',
                      'POS product sales data is unavailable for this report.',
                    )}
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className={cn(SURFACE, 'min-w-0 rounded-2xl')}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Users className="size-4 text-emerald-300" />
                  {text(
                    'Desempenho dos profissionais',
                    'Professional performance',
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.professionals.length ? (
                  data.professionals.slice(0, 8).map((person) => (
                    <div
                      key={person.professionalId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-zinc-200">
                          {person.name}
                        </p>
                        <p className="mt-1 text-[10px] text-zinc-500">
                          {count(person.appointments, locale)}{' '}
                          {text('marcações', 'appointments')} ·{' '}
                          {percent(person.occupancyRate, locale)}{' '}
                          {text('ocupação', 'occupancy')}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold tabular-nums text-white">
                        {money(person.revenue, locale)}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="py-8 text-center text-sm text-zinc-500">
                    {text(
                      'Sem profissionais com atividade neste período.',
                      'No professionals with activity in this period.',
                    )}
                  </p>
                )}
              </CardContent>
            </Card>
          </section>

          <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(270px,0.7fr)]">
            <Card className={cn(SURFACE, 'min-w-0 rounded-2xl')}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Clock3 className="size-4 text-emerald-300" />
                  {text('Procura por hora', 'Demand by hour')}
                </CardTitle>
                <p className="text-xs text-zinc-500">
                  {text(
                    'Marcações não canceladas agrupadas pela hora local de cada localização.',
                    'Non-cancelled appointments grouped by each location’s local hour.',
                  )}
                </p>
              </CardHeader>
              <CardContent>
                {data.hourlyDemand.length ? (
                  <div className="flex h-36 items-end gap-1.5">
                    {data.hourlyDemand.map((item) => (
                      <div
                        key={item.hour}
                        className="group flex h-full min-w-0 flex-1 flex-col justify-end"
                      >
                        <div
                          title={
                            String(item.hour).padStart(2, '0') +
                            ':00 · ' +
                            count(item.appointments, locale)
                          }
                          className="w-full rounded-t-sm bg-emerald-300/60 transition-colors group-hover:bg-emerald-200"
                          style={{
                            height:
                              Math.max(
                                item.appointments > 0 ? 3 : 1,
                                (item.appointments / maxHourly) * 100,
                              ) + '%',
                          }}
                        />
                        <span className="mt-2 text-center text-[9px] text-zinc-600">
                          {item.hour}h
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-8 text-center text-sm text-zinc-500">
                    {text(
                      'Sem horários de trabalho configurados para o período.',
                      'No working hours configured for this period.',
                    )}
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className={cn(SURFACE, 'min-w-0 rounded-2xl')}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-white">
                  <TrendingDown className="size-4 text-emerald-300" />
                  {text('Alertas e oportunidades', 'Alerts and opportunities')}
                </CardTitle>
                <p className="text-xs text-zinc-500">
                  {text(
                    'Sinais calculados a partir dos dados reais do período.',
                    'Signals calculated from actual period data.',
                  )}
                </p>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.alerts.length ? (
                  data.alerts.map((alert) => (
                    <div
                      key={alert.id}
                      className={cn(
                        'rounded-xl border p-3',
                        alert.severity === 'warning'
                          ? 'border-amber-300/15 bg-amber-300/[0.045]'
                          : 'border-white/[0.07] bg-white/[0.025]',
                      )}
                    >
                      <p
                        className={cn(
                          'text-xs font-semibold',
                          alert.severity === 'warning'
                            ? 'text-amber-200'
                            : 'text-zinc-200',
                        )}
                      >
                        {alert.title}
                      </p>
                      <p className="mt-1 text-[11px] leading-5 text-zinc-500">
                        {alert.description}
                      </p>
                      {alert.locationId ? (
                        <button
                          type="button"
                          onClick={() =>
                            updateFilters({ locationIds: [alert.locationId!] })
                          }
                          className="mt-2 text-[11px] font-medium text-emerald-200 hover:text-emerald-100"
                        >
                          {text('Filtrar localização', 'Filter location')}
                        </button>
                      ) : null}
                    </div>
                  ))
                ) : (
                  <div className="flex min-h-32 flex-col items-center justify-center gap-2 text-center">
                    <Check className="size-5 text-emerald-300" />
                    <p className="text-xs text-zinc-400">
                      {text(
                        'Sem alertas para os filtros atuais.',
                        'No alerts for the current filters.',
                      )}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>
        </>
      ) : null}
    </div>
  );
}
