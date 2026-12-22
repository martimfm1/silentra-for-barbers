'use client';

import { FeaturePlanBadge } from '@/components/billing/FeaturePlanBadge';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  RefreshCcw,
  Receipt,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { useAnimeEnter } from '@/hooks/use-anime-enter';
import { useAnimePulse } from '@/hooks/use-anime-pulse';
import { useAnimeWidth } from '@/hooks/use-anime-width';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SilentraLoading } from '@/components/ui/silentra-loading';
import { useLanguage } from '@/context/LanguageContext';

type TransactionItem = {
  id: string;
  product_id?: string | null;
  service_id?: string | null;
  description: string;
  quantity: number;
  total: number;
};

type TransactionPayment = {
  payment_method: string;
  amount: number;
};

type TransactionRefund = {
  refund_total: number;
  pos_transaction_refund_payments?: TransactionPayment[];
  pos_transaction_refund_items?: {
    transaction_item_id: string;
    quantity: number;
    amount: number;
  }[];
};

type Transaction = {
  id: string;
  location_id: string | null;
  status: string;
  payment_method: string;
  total: number;
  discount: number;
  created_at: string;
  appointments?: {
    professional_id: string | null;
    professionals?: { name: string | null } | null;
  } | null;
  pos_transaction_items?: TransactionItem[];
  pos_transaction_payments?: TransactionPayment[];
  pos_transaction_refunds?: TransactionRefund[];
};

type Location = { id: string; name: string; slug: string };

const money = (value: number, locale: 'pt' | 'en') =>
  new Intl.NumberFormat(locale === 'pt' ? 'pt-PT' : 'en-GB', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

function transactionRefundTotal(transaction: Transaction) {
  return (transaction.pos_transaction_refunds ?? []).reduce(
    (sum, refund) => sum + Number(refund.refund_total || 0),
    0,
  );
}

function netTransactionTotal(transaction: Transaction) {
  return Math.max(
    Number(transaction.total || 0) - transactionRefundTotal(transaction),
    0,
  );
}

function aggregateItemSales(
  transactions: Transaction[],
  kind: 'product' | 'service',
) {
  const map = new Map<
    string,
    { name: string; quantity: number; revenue: number }
  >();
  for (const transaction of transactions) {
    const refundedByItem = new Map<
      string,
      { quantity: number; amount: number }
    >();
    for (const refund of transaction.pos_transaction_refunds ?? []) {
      for (const refundedItem of refund.pos_transaction_refund_items ?? []) {
        const current = refundedByItem.get(
          refundedItem.transaction_item_id,
        ) ?? {
          quantity: 0,
          amount: 0,
        };
        refundedByItem.set(refundedItem.transaction_item_id, {
          quantity: current.quantity + Number(refundedItem.quantity || 0),
          amount: current.amount + Number(refundedItem.amount || 0),
        });
      }
    }
    for (const item of transaction.pos_transaction_items ?? []) {
      const referenceId =
        kind === 'product' ? item.product_id : item.service_id;
      if (!referenceId) continue;
      const refunded = refundedByItem.get(item.id);
      const netQuantity = Math.max(
        Number(item.quantity || 0) - (refunded?.quantity ?? 0),
        0,
      );
      const netAmount = Math.max(
        Number(item.total || 0) - (refunded?.amount ?? 0),
        0,
      );
      const current = map.get(referenceId) ?? {
        name: item.description,
        quantity: 0,
        revenue: 0,
      };
      map.set(referenceId, {
        ...current,
        quantity: current.quantity + netQuantity,
        revenue: current.revenue + netAmount,
      });
    }
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 8);
}

function paymentLabel(value: string, locale: 'pt' | 'en') {
  return (
    (
      {
        cash: locale === 'pt' ? 'Dinheiro' : 'Cash',
        split: locale === 'pt' ? 'Pagamento dividido' : 'Split payment',
        card: locale === 'pt' ? 'Cartão' : 'Card',
        transfer: locale === 'pt' ? 'Transferência' : 'Bank transfer',
        other: locale === 'pt' ? 'Outro' : 'Other',
      } as Record<string, string>
    )[value] ?? value
  );
}

async function authHeaders(locale: 'pt' | 'en') {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token)
    throw new Error(
      locale === 'pt'
        ? 'A tua sessão terminou. Volta a iniciar sessão.'
        : 'Your session has expired. Please sign in again.',
    );
  return { Authorization: `Bearer ${session.access_token}` };
}

function POSOverviewTopItemRow({
  name,
  index,
  quantity,
  share,
  revenueLabel,
  unitsLabel,
  shareLabel,
}: {
  name: string;
  index: number;
  quantity: number;
  share: number;
  revenueLabel: string;
  unitsLabel: string;
  shareLabel: string;
}) {
  const enterRef = useAnimeEnter<HTMLDivElement>();
  const barRef = useAnimeWidth<HTMLDivElement>(share);

  return (
    <div
      ref={enterRef}
      className="rounded-2xl border border-white/10 bg-white/[0.02] p-4"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-sm font-semibold text-primary">
            {index + 1}
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium">{name}</p>
            <p className="text-xs text-muted-foreground">
              {quantity} · {unitsLabel} · {share}% {shareLabel}
            </p>
          </div>
        </div>
        <p className="font-semibold tabular-nums tracking-tight">
          {revenueLabel}
        </p>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div ref={barRef} className="h-full w-0 rounded-full bg-primary" />
      </div>
    </div>
  );
}

function POSOverviewPaymentRow({
  methodLabel,
  salesLabel,
  revenueLabel,
}: {
  methodLabel: string;
  salesLabel: string;
  revenueLabel: string;
}) {
  const enterRef = useAnimeEnter<HTMLDivElement>();

  return (
    <div
      ref={enterRef}
      className="flex items-center justify-between rounded-xl border border-white/10 p-3"
    >
      <div>
        <p className="font-medium">{methodLabel}</p>
        <p className="text-xs text-muted-foreground">{salesLabel}</p>
      </div>
      <p className="font-semibold tabular-nums tracking-tight">
        {revenueLabel}
      </p>
    </div>
  );
}

function POSOverviewMetricCard({
  label,
  value,
  description,
}: {
  label: string;
  value: string;
  description: string;
}) {
  const enterRef = useAnimeEnter<HTMLDivElement>();
  const valueRef = useAnimePulse<HTMLSpanElement>(value);

  return (
    <div ref={enterRef} className="min-w-0">
      <Card>
        <CardContent className="p-5">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">
            <span ref={valueRef} className="inline-block">
              {value}
            </span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{description}</p>
        </CardContent>
      </Card>
    </div>
  );
}

export default function SalesOverviewPage() {
  const { t, locale } = useLanguage();
  const { hasFeature, loading: accessLoading } = useFeatureAccess();
  const allowed = hasFeature('pos');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [locationId, setLocationId] = useState('');
  const loadRequestRef = useRef(0);
  const [loading, setLoading] = useState(true);
  const [hasLoadedTransactions, setHasLoadedTransactions] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [period, setPeriod] = useState<'today' | '7d' | '30d'>('30d');

  async function load() {
    const requestId = ++loadRequestRef.current;
    const isInitialLoad = !hasLoadedTransactions;
    if (isInitialLoad) setLoading(true);
    else setRefreshing(true);
    setLoadError(null);

    try {
      const headers = await authHeaders(locale);
      const locationsResponse = await fetch(
        '/api/enterprise/pos/catalog?locationsOnly=true',
        { headers, cache: 'no-store' },
      );
      const locationsBody = await locationsResponse.json();
      if (!locationsResponse.ok || !Array.isArray(locationsBody.locations)) {
        throw new Error(locationsBody.error || t('posOverviewPage.loadError'));
      }
      if (loadRequestRef.current !== requestId) return;
      setLocations(locationsBody.locations as Location[]);

      const query = locationId
        ? `?locationId=${encodeURIComponent(locationId)}`
        : '';
      const response = await fetch(`/api/enterprise/pos${query}`, {
        headers,
        cache: 'no-store',
      });
      const body = await response.json();
      if (!response.ok || !Array.isArray(body.transactions)) {
        throw new Error(body.error || t('posOverviewPage.loadError'));
      }
      if (loadRequestRef.current !== requestId) return;
      setTransactions(body.transactions as Transaction[]);
      setHasLoadedTransactions(true);
    } catch (error) {
      if (loadRequestRef.current !== requestId) return;
      const message =
        error instanceof Error ? error.message : t('posOverviewPage.loadError');
      setLoadError(message);
    } finally {
      if (loadRequestRef.current === requestId) {
        if (isInitialLoad) setLoading(false);
        else setRefreshing(false);
      }
    }
  }

  useEffect(() => {
    if (!accessLoading && allowed) void load();
  }, [accessLoading, allowed, locationId]);

  const filtered = useMemo(() => {
    const today = new Date();
    const start = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
    );
    start.setDate(
      start.getDate() - (period === 'today' ? 0 : period === '7d' ? 6 : 29),
    );
    return transactions.filter(
      (item) => new Date(item.created_at).getTime() >= start.getTime(),
    );
  }, [transactions, period]);

  const completed = useMemo(
    () => filtered.filter((item) => item.status === 'completed'),
    [filtered],
  );
  const reversed = useMemo(
    () =>
      filtered.filter(
        (item) =>
          item.status === 'refunded' ||
          item.status === 'void' ||
          transactionRefundTotal(item) > 0,
      ),
    [filtered],
  );
  const revenue = useMemo(
    () => completed.reduce((sum, item) => sum + netTransactionTotal(item), 0),
    [completed],
  );
  const reversedValue = useMemo(
    () =>
      reversed.reduce(
        (sum, item) =>
          sum +
          (item.status === 'refunded' || item.status === 'void'
            ? Number(item.total || 0)
            : transactionRefundTotal(item)),
        0,
      ),
    [reversed],
  );
  const average = completed.length ? revenue / completed.length : 0;
  const locationBreakdown = useMemo(() => {
    const names = new Map(
      locations.map((location) => [location.id, location.name]),
    );
    const values = new Map<
      string,
      { name: string; count: number; revenue: number; discounts: number }
    >();
    for (const transaction of completed) {
      const key = transaction.location_id || 'unassigned';
      const name = transaction.location_id
        ? names.get(transaction.location_id) ||
          (locale === 'pt' ? 'Localização desconhecida' : 'Unknown location')
        : locale === 'pt'
          ? 'Sem localização'
          : 'Unassigned location';
      const current = values.get(key) ?? {
        name,
        count: 0,
        revenue: 0,
        discounts: 0,
      };
      values.set(key, {
        ...current,
        count: current.count + 1,
        revenue: current.revenue + netTransactionTotal(transaction),
        discounts: current.discounts + Number(transaction.discount || 0),
      });
    }
    return [...values.entries()]
      .sort((left, right) => right[1].revenue - left[1].revenue)
      .map(([id, stats]) => ({ id, ...stats }));
  }, [completed, locations, locale]);
  const discounts = useMemo(
    () => completed.reduce((sum, item) => sum + Number(item.discount || 0), 0),
    [completed],
  );

  const topProducts = useMemo(
    () => aggregateItemSales(completed, 'product'),
    [completed],
  );
  const topServices = useMemo(
    () => aggregateItemSales(completed, 'service'),
    [completed],
  );

  const paymentBreakdown = useMemo(() => {
    const map = new Map<string, { count: number; revenue: number }>();
    for (const transaction of completed) {
      const allocations = transaction.pos_transaction_payments?.length
        ? transaction.pos_transaction_payments
        : [
            {
              payment_method: transaction.payment_method,
              amount: transaction.total,
            },
          ];
      const netMethods = new Map<string, number>();
      for (const allocation of allocations) {
        netMethods.set(
          allocation.payment_method,
          (netMethods.get(allocation.payment_method) ?? 0) +
            Number(allocation.amount || 0),
        );
      }
      const refundedMethods = new Map<string, number>();
      for (const refund of transaction.pos_transaction_refunds ?? []) {
        for (const allocation of refund.pos_transaction_refund_payments ?? []) {
          refundedMethods.set(
            allocation.payment_method,
            (refundedMethods.get(allocation.payment_method) ?? 0) +
              Number(allocation.amount || 0),
          );
        }
      }
      for (const [method, grossAmount] of netMethods) {
        const netAmount = Math.max(
          grossAmount - (refundedMethods.get(method) ?? 0),
          0,
        );
        if (netAmount <= 0) continue;
        const current = map.get(method) ?? { count: 0, revenue: 0 };
        map.set(method, {
          count: current.count + 1,
          revenue: current.revenue + netAmount,
        });
      }
    }
    return [...map.entries()].sort((a, b) => b[1].revenue - a[1].revenue);
  }, [completed]);

  const professionalBreakdown = useMemo(() => {
    const map = new Map<string, { count: number; revenue: number }>();
    for (const transaction of completed) {
      const professionalName =
        transaction.appointments?.professionals?.name?.trim();
      const key =
        professionalName || (locale === 'pt' ? 'Sem atribuição' : 'Unassigned');
      const current = map.get(key) ?? { count: 0, revenue: 0 };
      map.set(key, {
        count: current.count + 1,
        revenue: current.revenue + netTransactionTotal(transaction),
      });
    }
    return [...map.entries()].sort((a, b) => b[1].revenue - a[1].revenue);
  }, [completed, locale]);

  const dailyRevenue = useMemo(() => {
    const dayCount = period === 'today' ? 1 : period === '7d' ? 7 : 30;
    const today = new Date();
    const totals = new Map<string, number>();
    for (const transaction of completed) {
      const date = new Date(transaction.created_at);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      totals.set(
        key,
        (totals.get(key) ?? 0) + netTransactionTotal(transaction),
      );
    }
    return Array.from({ length: dayCount }, (_, index) => {
      const date = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - (dayCount - index - 1),
      );
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      return {
        key,
        label: date.toLocaleDateString(locale === 'pt' ? 'pt-PT' : 'en-GB', {
          day: '2-digit',
          month: 'short',
        }),
        revenue: totals.get(key) ?? 0,
      };
    });
  }, [completed, period, locale]);

  const maxDailyRevenue = Math.max(
    ...dailyRevenue.map((day) => day.revenue),
    0,
  );

  if (accessLoading) {
    return <SilentraLoading variant="dashboard" />;
  }

  if (!allowed) {
    return (
      <div className="min-h-screen px-4 py-16">
        <div className="mx-auto max-w-xl">
          <Card>
            <CardContent className="flex flex-col items-center gap-4 py-16 text-center">
              <ShoppingBag className="size-8 text-primary" />
              <h1 className="text-2xl font-semibold">
                {t('posOverviewPage.managementTitle')}
              </h1>
              <FeaturePlanBadge feature="pos" />
              <p className="text-muted-foreground">
                {t('posOverviewPage.managementDescription')}
              </p>
              <Button asChild>
                <Link href="/dashboard/billing">
                  {t('posOverviewPage.viewPlans')}
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (loading) {
    return <SilentraLoading variant="dashboard" />;
  }

  if (loadError && !hasLoadedTransactions) {
    return (
      <div className="min-h-screen px-4 py-16">
        <div className="mx-auto max-w-xl">
          <Card className="border-amber-300/20 bg-amber-300/[0.04]">
            <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
              <div role="alert" className="flex flex-col items-center gap-2">
                <AlertTriangle
                  className="size-7 text-amber-200"
                  aria-hidden="true"
                />
                <h1 className="text-lg font-semibold">
                  {t('posOverviewPage.title')}
                </h1>
                <p className="max-w-lg text-sm text-muted-foreground">
                  {loadError}
                </p>
              </div>
              <Button
                variant="outline"
                onClick={() => void load()}
                disabled={refreshing}
              >
                <RefreshCcw className="mr-2 size-4" aria-hidden="true" />
                {t('common.retry')}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen px-4 py-8 text-foreground sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-7">
        {loadError && hasLoadedTransactions && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-amber-300/20 bg-amber-300/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-zinc-100">{loadError}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {locale === 'pt'
                  ? 'Os resultados anteriores continuam visíveis.'
                  : 'Previously loaded results are still visible.'}
              </p>
            </div>
            <Button
              variant="outline"
              onClick={() => void load()}
              disabled={refreshing}
              className="shrink-0"
            >
              <RefreshCcw
                className={`mr-2 size-4 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {t('common.retry')}
            </Button>
          </div>
        )}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link
              href="/dashboard/pos"
              className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ArrowLeft className="size-4" /> {t('posOverviewPage.backToPos')}
            </Link>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                Vendas
              </p>
            </div>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">
              {t('posOverviewPage.title')}
            </h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">
              {t('posOverviewPage.description')}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            {locations.length > 0 ? (
              <div className="min-w-[220px]">
                <label
                  htmlFor="pos-report-location"
                  className="mb-1 block text-xs text-muted-foreground"
                >
                  {locale === 'pt' ? 'Localização' : 'Location'}
                </label>
                <select
                  id="pos-report-location"
                  value={locationId}
                  onChange={(event) => setLocationId(event.target.value)}
                  className="h-10 w-full rounded-md border border-white/10 bg-background px-3 text-sm"
                  disabled={refreshing}
                >
                  <option value="">
                    {locale === 'pt'
                      ? 'Todas as localizações'
                      : 'All locations'}
                  </option>
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="flex rounded-xl border border-white/10 bg-white/[0.02] p-1">
              {(['today', '7d', '30d'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={period === value}
                  onClick={() => setPeriod(value)}
                  className={`min-h-10 rounded-lg px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${period === value ? 'bg-white text-zinc-950' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  {value === 'today'
                    ? t('posOverviewPage.today')
                    : value === '7d'
                      ? t('posOverviewPage.sevenDays')
                      : t('posOverviewPage.thirtyDays')}
                </button>
              ))}
            </div>
            <Button asChild className="min-h-10">
              <Link href="/dashboard/pos">{t('posOverviewPage.newSale')}</Link>
            </Button>
            <Button
              variant="outline"
              onClick={() => void load()}
              disabled={refreshing}
              className="min-h-10"
            >
              <RefreshCcw
                className={`mr-2 size-4 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {t('posOverviewPage.refresh')}
            </Button>
          </div>
        </header>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <POSOverviewMetricCard
            label={t('posOverviewPage.revenue')}
            value={money(revenue, locale)}
            description={t('posOverviewPage.completedSales')}
          />
          <POSOverviewMetricCard
            label={t('posOverviewPage.eyebrow')}
            value={String(completed.length)}
            description={t('posOverviewPage.completedOperations')}
          />
          <POSOverviewMetricCard
            label={t('posOverviewPage.averageValue')}
            value={money(average, locale)}
            description={t('posOverviewPage.perSale')}
          />
          <POSOverviewMetricCard
            label={t('posOverviewPage.discounts')}
            value={money(discounts, locale)}
            description={t('posOverviewPage.discountValue')}
          />
          <POSOverviewMetricCard
            label={t('posOverviewPage.refundsVoids')}
            value={String(reversed.length)}
            description={`${money(reversedValue, locale)} ${t('posOverviewPage.reversed')}`}
          />
        </section>

        {!locationId && locations.length > 1 ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="size-5" />
                {locale === 'pt'
                  ? 'Receita por localização'
                  : 'Revenue by location'}
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                {locale === 'pt'
                  ? 'Comparação das vendas concluídas no período selecionado.'
                  : 'Comparison of completed sales in the selected period.'}
              </p>
            </CardHeader>
            <CardContent>
              {locationBreakdown.length === 0 ? (
                <p className="py-5 text-sm text-muted-foreground">
                  {locale === 'pt'
                    ? 'Ainda não existem vendas por localização neste período.'
                    : 'There are no location sales in this period yet.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {locationBreakdown.map((location) => (
                    <div
                      key={location.id}
                      className="grid gap-2 rounded-xl border border-white/10 p-3 sm:grid-cols-[minmax(0,1.3fr)_auto_auto] sm:items-center"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {location.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {location.count} {t('posOverviewPage.salesCount')} ·{' '}
                          {locale === 'pt' ? 'Descontos' : 'Discounts'}{' '}
                          {money(location.discounts, locale)}
                        </p>
                      </div>
                      <p className="text-sm font-semibold tabular-nums sm:text-right">
                        {money(location.revenue, locale)}
                      </p>
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground sm:text-right">
                        {locale === 'pt' ? 'Receita líquida' : 'Net revenue'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ) : null}

        <section className="grid gap-6 lg:grid-cols-[1.35fr_.65fr]">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="size-5" />
                {t('posOverviewPage.topItems')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div
                role="group"
                aria-label={
                  locale === 'en'
                    ? 'Products and services by share of sales'
                    : 'Produtos e serviços por percentagem da faturação'
                }
                className="space-y-1.5"
              >
                <div className="grid grid-cols-5 border-t border-border/60 pt-1 text-[10px] tabular-nums text-muted-foreground">
                  {['0%', '25%', '50%', '75%', '100%'].map((tick, index) => (
                    <span
                      key={tick}
                      className={
                        index === 0
                          ? 'text-left'
                          : index === 4
                            ? 'text-right'
                            : 'text-center'
                      }
                    >
                      {tick}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="mb-3 text-sm font-semibold">
                  {locale === 'pt' ? 'Produtos mais vendidos' : 'Top products'}
                </h3>
                {topProducts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {locale === 'pt'
                      ? 'Ainda sem vendas de produtos neste período.'
                      : 'No product sales in this period yet.'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {topProducts.map((item, index) => (
                      <POSOverviewTopItemRow
                        key={item.name + index}
                        name={item.name}
                        index={index}
                        quantity={item.quantity}
                        share={
                          revenue > 0
                            ? Math.round((item.revenue / revenue) * 100)
                            : 0
                        }
                        revenueLabel={money(item.revenue, locale)}
                        unitsLabel={t('posOverviewPage.units')}
                        shareLabel={t('posOverviewPage.ofRevenue')}
                      />
                    ))}
                  </div>
                )}
              </div>
              <div className="border-t border-white/10 pt-5">
                <h3 className="mb-3 text-sm font-semibold">
                  {locale === 'pt' ? 'Serviços mais vendidos' : 'Top services'}
                </h3>
                {topServices.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {locale === 'pt'
                      ? 'Ainda sem vendas de serviços neste período.'
                      : 'No service sales in this period yet.'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {topServices.map((item, index) => (
                      <POSOverviewTopItemRow
                        key={item.name + index}
                        name={item.name}
                        index={index}
                        quantity={item.quantity}
                        share={
                          revenue > 0
                            ? Math.round((item.revenue / revenue) * 100)
                            : 0
                        }
                        revenueLabel={money(item.revenue, locale)}
                        unitsLabel={t('posOverviewPage.units')}
                        shareLabel={t('posOverviewPage.ofRevenue')}
                      />
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="size-5" />
                {t('posOverviewPage.paymentMethods')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {paymentBreakdown.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-8 text-center">
                  <p className="text-sm font-medium text-foreground">
                    {t('posOverviewPage.noSalesInPeriod')}
                  </p>
                  <p className="max-w-sm text-xs leading-5 text-muted-foreground">
                    {locale === 'pt'
                      ? 'A distribuição por método de pagamento será apresentada assim que existirem vendas no período.'
                      : 'Payment method breakdown will appear here once there are sales in this period.'}
                  </p>
                  <Button asChild size="sm" variant="outline" className="mt-1">
                    <Link href="/dashboard/pos">
                      {locale === 'pt' ? 'Registar uma venda' : 'Record a sale'}
                    </Link>
                  </Button>
                </div>
              ) : (
                paymentBreakdown.map(([method, stats]) => (
                  <POSOverviewPaymentRow
                    key={method}
                    methodLabel={paymentLabel(method, locale)}
                    salesLabel={`${stats.count} ${t('posOverviewPage.salesCount')}`}
                    revenueLabel={money(stats.revenue, locale)}
                  />
                ))
              )}
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="size-5" />
                {locale === 'pt'
                  ? 'Vendas por profissional'
                  : 'Sales by professional'}
              </CardTitle>
              <p className="text-xs leading-5 text-muted-foreground">
                {locale === 'pt'
                  ? 'A atribuição usa o profissional da marcação associada. Vendas avulsas ou sem marcação ficam em “Sem atribuição”.'
                  : 'Attribution uses the professional on the linked appointment. Walk-in sales or sales without an appointment appear as “Unassigned”.'}
              </p>
            </CardHeader>
            <CardContent className="space-y-3">
              {professionalBreakdown.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {locale === 'pt'
                    ? 'Ainda sem vendas neste período.'
                    : 'No sales in this period yet.'}
                </p>
              ) : (
                professionalBreakdown.map(([name, stats]) => (
                  <POSOverviewPaymentRow
                    key={name}
                    methodLabel={name}
                    salesLabel={`${stats.count} ${t('posOverviewPage.salesCount')}`}
                    revenueLabel={money(stats.revenue, locale)}
                  />
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="size-5" />
                {locale === 'pt' ? 'Evolução da receita' : 'Revenue over time'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div
                role="group"
                aria-label={
                  locale === 'pt'
                    ? 'Receita diária no período selecionado. Os valores detalhados seguem o gráfico.'
                    : 'Daily revenue for the selected period. Detailed values follow the chart.'
                }
              >
                <div
                  aria-hidden="true"
                  className="grid items-end gap-1"
                  style={{
                    gridTemplateColumns: `repeat(${dailyRevenue.length}, minmax(0, 1fr))`,
                  }}
                >
                  {dailyRevenue.map((day, index) => (
                    <div
                      key={day.key}
                      className="min-w-0 text-center"
                      title={`${day.label}: ${money(day.revenue, locale)}`}
                    >
                      <div className="flex h-28 items-end justify-center rounded-md bg-white/[0.025] px-0.5">
                        <div
                          className="w-full max-w-5 rounded-t-sm bg-primary/80"
                          style={{
                            height: `${maxDailyRevenue > 0 ? Math.max((day.revenue / maxDailyRevenue) * 100, day.revenue > 0 ? 2 : 0) : 0}%`,
                          }}
                        />
                      </div>
                      <span className="mt-2 block truncate text-[9px] tabular-nums text-muted-foreground">
                        {period === 'today' ||
                        index === 0 ||
                        index === dailyRevenue.length - 1 ||
                        index % 5 === 0
                          ? day.label
                          : '·'}
                      </span>
                    </div>
                  ))}
                </div>
                <ul className="sr-only">
                  {dailyRevenue.map((day) => (
                    <li key={day.key}>
                      {day.label}: {money(day.revenue, locale)}
                    </li>
                  ))}
                </ul>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {locale === 'pt'
                  ? 'Valores agrupados por dia no fuso horário do navegador.'
                  : 'Values grouped by day in the browser time zone.'}
              </p>
            </CardContent>
          </Card>
        </section>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Receipt className="size-5" />
              {t('posOverviewPage.latestSales')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {completed.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <p className="text-sm font-medium text-foreground">
                  {t('posOverviewPage.noCompletedSales')}
                </p>
                <p className="max-w-sm text-xs leading-5 text-muted-foreground">
                  {locale === 'pt'
                    ? 'As vendas concluídas ficam disponíveis aqui para consulta e acompanhamento.'
                    : 'Completed sales will be listed here so you can review and track them.'}
                </p>
                <Button asChild size="sm" variant="outline" className="mt-1">
                  <Link href="/dashboard/pos">
                    {locale === 'pt' ? 'Começar a vender' : 'Start selling'}
                  </Link>
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="border-b border-white/10 text-left text-muted-foreground">
                    <tr>
                      <th className="px-3 py-3">{t('posOverviewPage.date')}</th>
                      <th className="px-3 py-3">
                        {t('posOverviewPage.items')}
                      </th>
                      <th className="px-3 py-3">
                        {t('posOverviewPage.payment')}
                      </th>
                      <th className="px-3 py-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {completed.slice(0, 20).map((transaction) => (
                      <tr key={transaction.id}>
                        <td className="px-3 py-4 text-muted-foreground">
                          {new Date(transaction.created_at).toLocaleString(
                            locale === 'pt' ? 'pt-PT' : 'en-GB',
                          )}
                        </td>
                        <td className="max-w-[420px] px-3 py-4">
                          {(transaction.pos_transaction_items ?? [])
                            .map(
                              (item) =>
                                `${item.description} × ${item.quantity}`,
                            )
                            .join(', ') || '—'}
                        </td>
                        <td className="px-3 py-4">
                          {paymentLabel(transaction.payment_method, locale)}
                        </td>
                        <td className="px-3 py-4 text-right font-semibold">
                          {money(netTransactionTotal(transaction), locale)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
