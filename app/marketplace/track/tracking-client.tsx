'use client';

declare global {
  interface Window {
    __SILENTRA_CONSUME_MARKETPLACE_TRACKING_TOKEN__?: () => string | null;
  }
}

import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';
import { SiteNavbar } from '@/components/site-navbar';
import {
  LightPanel,
  PublicHero,
  RuledSection,
  publicLink,
  publicMain,
  publicOutline,
  publicPrimary,
} from '@/components/marketing/public-ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';

type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'shipped'
  | 'delivered'
  | 'completed'
  | 'cancelled';

type TrackingEvent = {
  id: string;
  previousStatus: OrderStatus | null;
  status: OrderStatus;
  message: string | null;
  createdAt: string;
};

type TrackedOrder = {
  reference: string;
  status: OrderStatus;
  total: number;
  createdAt: string;
  updatedAt: string;
  fulfillmentMethod: 'pickup' | 'delivery';
  shipping: {
    address: string | null;
    city: string | null;
    postalCode: string | null;
    country: string | null;
  } | null;
  shopName: string;
  items: Array<{ name: string; quantity: number; total: number }>;
  history: TrackingEvent[];
};

type Translate = (key: string, variables?: Record<string, unknown>) => string;

function statusLabel(status: OrderStatus, t: Translate): string {
  return t(`orderTracking.status.${status}`);
}

function statusDescription(status: OrderStatus, t: Translate): string {
  return t(`orderTracking.description.${status}`);
}

const PICKUP_STEPS: OrderStatus[] = [
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'completed',
];
const DELIVERY_STEPS: OrderStatus[] = [
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'shipped',
  'delivered',
  'completed',
];
const VALID_STATUSES = new Set<OrderStatus>([
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'shipped',
  'delivered',
  'completed',
  'cancelled',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseTrackedOrder(value: unknown): TrackedOrder | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.reference !== 'string' ||
    typeof value.status !== 'string' ||
    !VALID_STATUSES.has(value.status as OrderStatus) ||
    !Number.isFinite(Number(value.total)) ||
    typeof value.createdAt !== 'string' ||
    typeof value.updatedAt !== 'string' ||
    (value.fulfillmentMethod !== 'pickup' &&
      value.fulfillmentMethod !== 'delivery') ||
    typeof value.shopName !== 'string' ||
    !Array.isArray(value.items) ||
    !Array.isArray(value.history)
  ) {
    return null;
  }

  const items = value.items
    .filter(
      (item): item is Record<string, unknown> =>
        isRecord(item) &&
        typeof item.name === 'string' &&
        Number.isFinite(Number(item.quantity)) &&
        Number(item.quantity) > 0 &&
        Number.isFinite(Number(item.total)),
    )
    .map((item) => ({
      name: item.name as string,
      quantity: Number(item.quantity),
      total: Number(item.total),
    }));

  const history = value.history
    .filter(
      (event): event is Record<string, unknown> =>
        isRecord(event) &&
        typeof event.id === 'string' &&
        typeof event.status === 'string' &&
        VALID_STATUSES.has(event.status as OrderStatus) &&
        typeof event.createdAt === 'string',
    )
    .map((event) => ({
      id: event.id as string,
      previousStatus:
        typeof event.previousStatus === 'string' &&
        VALID_STATUSES.has(event.previousStatus as OrderStatus)
          ? (event.previousStatus as OrderStatus)
          : null,
      status: event.status as OrderStatus,
      message: typeof event.message === 'string' ? event.message : null,
      createdAt: event.createdAt as string,
    }));

  let shipping: TrackedOrder['shipping'] = null;
  if (isRecord(value.shipping)) {
    shipping = {
      address:
        typeof value.shipping.address === 'string'
          ? value.shipping.address
          : null,
      city:
        typeof value.shipping.city === 'string' ? value.shipping.city : null,
      postalCode:
        typeof value.shipping.postalCode === 'string'
          ? value.shipping.postalCode
          : null,
      country:
        typeof value.shipping.country === 'string'
          ? value.shipping.country
          : null,
    };
  }

  return {
    reference: value.reference,
    status: value.status as OrderStatus,
    total: Number(value.total),
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    fulfillmentMethod: value.fulfillmentMethod,
    shipping,
    shopName: value.shopName,
    items,
    history,
  };
}

function money(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'EUR',
  }).format(Number.isFinite(value) ? value : 0);
}

function dateTime(value: string, locale: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function countryLabel(value: string | null): string {
  if (!value) return '';
  if (value.toUpperCase() === 'PT') return 'Portugal';
  return value;
}

export default function MarketplaceOrderTrackingClient() {
  const { locale, t } = useLanguage();
  const formatLocale = locale === 'pt' ? 'pt-PT' : 'en-GB';
  const [token, setToken] = useState<string | null>(null);
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const requestInFlight = useRef(false);
  const activeRef = useRef(true);
  const initialTokenRef = useRef<string | null>(null);
  const fragmentProcessedRef = useRef(false);

  const loadOrder = useCallback(
    async (capability: string, quiet = false) => {
      if (requestInFlight.current) return;
      requestInFlight.current = true;
      if (quiet) setRefreshing(true);
      else setLoading(true);
      setError('');

      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 12_000);

      try {
        const response = await fetch('/api/marketplace/orders/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          credentials: 'same-origin',
          referrerPolicy: 'no-referrer',
          signal: controller.signal,
          body: JSON.stringify({ token: capability }),
        });
        const payload: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          if (response.status === 404 && activeRef.current) setOrder(null);
          throw new Error(t('orderTracking.loadError'));
        }

        const parsed = isRecord(payload)
          ? parseTrackedOrder(payload.order)
          : null;
        if (!parsed) {
          throw new Error(t('orderTracking.invalidResponse'));
        }
        if (activeRef.current) {
          setOrder(parsed);
          setLastUpdated(new Date().toISOString());
          setError('');
        }
      } catch (cause) {
        if (activeRef.current) {
          setError(
            cause instanceof Error && cause.name === 'AbortError'
              ? t('orderTracking.timeout')
              : cause instanceof Error
                ? cause.message
                : t('orderTracking.loadError'),
          );
        }
      } finally {
        window.clearTimeout(timeout);
        requestInFlight.current = false;
        if (activeRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [t],
  );

  useEffect(() => {
    activeRef.current = true;

    // Effects are intentionally replayed by React Strict Mode in development.
    // Keep the first fragment in a ref so that replay after URL scrubbing does
    // not incorrectly conclude that the customer opened a bare tracking page.
    if (!fragmentProcessedRef.current) {
      const fragmentToken = new URLSearchParams(
        window.location.hash.slice(1),
      ).get('token');
      const bootstrapToken =
        window.__SILENTRA_CONSUME_MARKETPLACE_TRACKING_TOKEN__?.() ?? null;
      delete window.__SILENTRA_CONSUME_MARKETPLACE_TRACKING_TOKEN__;
      initialTokenRef.current = fragmentToken ?? bootstrapToken;
      fragmentProcessedRef.current = true;

      // Defence in depth: the root bootstrap normally scrubs this before GTM,
      // Whop Pixel and hydration; repeat the operation before any API call.
      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search,
      );
    }

    const tokenFromFragment = initialTokenRef.current;
    if (!tokenFromFragment) {
      setError(t('orderTracking.missingToken'));
      setLoading(false);
      return () => {
        activeRef.current = false;
      };
    }

    setToken(tokenFromFragment);
    void loadOrder(tokenFromFragment);

    return () => {
      activeRef.current = false;
    };
  }, [loadOrder]);

  useEffect(() => {
    if (!token) return;

    // Poll only while the customer is actively viewing the tracking page.
    let interval: number | null = null;
    const stopPolling = () => {
      if (interval === null) return;
      window.clearInterval(interval);
      interval = null;
    };
    const startPolling = (refreshNow = false) => {
      if (document.visibilityState !== 'visible' || interval !== null) return;
      if (refreshNow) void loadOrder(token, true);
      interval = window.setInterval(() => void loadOrder(token, true), 120_000);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') startPolling(true);
      else stopPolling();
    };

    startPolling();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [token, loadOrder]);

  const steps =
    order?.fulfillmentMethod === 'delivery' ||
    order?.status === 'shipped' ||
    order?.status === 'delivered'
      ? DELIVERY_STEPS
      : PICKUP_STEPS;
  const activeStep = order ? steps.indexOf(order.status) : -1;
  const cancelled = order?.status === 'cancelled';

  const pageTitle = order
    ? statusLabel(order.status, t)
    : t('orderTracking.title');

  return (
    <div className="min-h-[100svh] overflow-x-clip bg-[#101010] text-[var(--text-primary)] antialiased">
      <SiteNavbar />
      <main className={publicMain}>
        <div role="status" aria-live="polite" aria-atomic="true">
          <PublicHero
            title={pageTitle}
            intro={
              order
                ? statusDescription(order.status, t)
                : loading
                  ? t('orderTracking.loading')
                  : error || t('orderTracking.unavailable')
            }
          />
        </div>

        {!order && !loading && (
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            {token && (
              <button
                type="button"
                onClick={() => void loadOrder(token)}
                className={publicPrimary}
              >
                {t('orderTracking.retry')}
              </button>
            )}
            <Link
              href="/marketplace"
              className={'inline-flex min-h-11 items-center ' + publicLink}
            >
              {t('storefront.backToMarketplace')}
            </Link>
          </div>
        )}

        {order && !loading && (
          <>
            {error && (
              <p role="alert" className="mt-6 text-base text-[#FDA4A4]">
                {error}
              </p>
            )}
            <LightPanel className="mt-12 grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
              <div>
                <p className="text-base text-[#5C5C5C]">
                  {t('orderTracking.reference')}
                </p>
                <p className="mt-1 break-all text-3xl font-semibold tracking-[-0.045em]">
                  #{order.reference}
                </p>
                <p className="mt-4 text-lg">{order.shopName}</p>
                <p className="mt-1 text-base text-[#5C5C5C]">
                  {t('orderTracking.createdAt', {
                    date: dateTime(order.createdAt, formatLocale),
                  })}
                </p>
              </div>
              <div>
                <h2 className="text-2xl font-semibold tracking-[-0.04em]">
                  {t('orderTracking.summary')}
                </h2>
                <ul className="mt-4 divide-y divide-[#D4D4D4] border-y border-[#D4D4D4]">
                  {order.items.map((item, index) => (
                    <li
                      key={item.name + '-' + index}
                      className="flex items-baseline justify-between gap-4 py-4 text-lg"
                    >
                      <span className="min-w-0 break-words">
                        {item.name}
                        <span className="block text-base text-[#5C5C5C]">
                          {t('orderTracking.quantity', {
                            quantity: item.quantity,
                          })}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {money(item.total, formatLocale)}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 flex items-baseline justify-between gap-4 text-lg">
                  {t('orderTracking.total')}
                  <strong className="text-3xl font-semibold tabular-nums tracking-[-0.045em]">
                    {money(order.total, formatLocale)}
                  </strong>
                </p>
              </div>
            </LightPanel>

            <div className="mt-12 lg:mt-20">
              {!cancelled && (
                <RuledSection title={t('orderTracking.progress')}>
                  <ol className="divide-y divide-[var(--border-subtle)]">
                    {steps.map((step, index) => {
                      const isDone = index <= activeStep;
                      const isCurrent = step === order.status;
                      return (
                        <li
                          key={step}
                          className="flex min-h-14 items-center justify-between gap-4 py-3 text-lg first:pt-0"
                          aria-current={isCurrent ? 'step' : undefined}
                        >
                          <span
                            className={
                              isCurrent
                                ? 'font-semibold'
                                : 'text-[var(--text-secondary)]'
                            }
                          >
                            {statusLabel(step, t)}
                          </span>
                          {isCurrent ? (
                            <span className="text-base font-medium text-[var(--color-primary)]">
                              {t('orderTracking.current')}
                            </span>
                          ) : isDone ? (
                            <Check
                              className="size-5 text-[var(--text-secondary)]"
                              aria-hidden="true"
                            />
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>
                </RuledSection>
              )}

              <RuledSection
                title={
                  order.fulfillmentMethod === 'delivery'
                    ? t('orderTracking.deliveryDetails')
                    : t('orderTracking.pickup')
                }
              >
                <div className="text-lg leading-relaxed">
                  {order.fulfillmentMethod === 'delivery' ? (
                    order.shipping?.address ? (
                      <address className="not-italic">
                        {order.shipping.address}
                        <br />
                        {[order.shipping.postalCode, order.shipping.city]
                          .filter(Boolean)
                          .join(' ')}
                        {countryLabel(order.shipping.country) && (
                          <>
                            <br />
                            {countryLabel(order.shipping.country)}
                          </>
                        )}
                      </address>
                    ) : (
                      <p>{t('orderTracking.shopHandlesDelivery')}</p>
                    )
                  ) : (
                    <p>{t('orderTracking.pickupPending')}</p>
                  )}
                  <p className="mt-3 text-base text-[var(--text-secondary)]">
                    {t('orderTracking.fulfillmentNotice')}
                  </p>
                </div>
              </RuledSection>

              <RuledSection title={t('orderTracking.history')}>
                {order.history.length === 0 ? (
                  <p className="text-lg text-[var(--text-secondary)]">
                    {t('orderTracking.noHistory')}
                  </p>
                ) : (
                  <ol className="divide-y divide-[var(--border-subtle)]">
                    {order.history.map((event) => (
                      <li
                        key={event.id}
                        className="grid gap-1 py-5 first:pt-0 sm:grid-cols-[11rem_1fr] sm:gap-6"
                      >
                        <time
                          dateTime={event.createdAt}
                          className="text-base text-[var(--text-secondary)]"
                        >
                          {dateTime(event.createdAt, formatLocale)}
                        </time>
                        <div>
                          <p className="text-lg font-semibold tracking-[-0.02em]">
                            {statusLabel(event.status, t)}
                          </p>
                          <p className="mt-1 text-base leading-relaxed text-[var(--text-secondary)]">
                            {event.message ||
                              statusDescription(event.status, t)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </RuledSection>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-8">
              <p className="max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
                {lastUpdated
                  ? t('orderTracking.lastChecked', {
                      date: dateTime(lastUpdated, formatLocale),
                    })
                  : t('orderTracking.lastChanged', {
                      date: dateTime(order.updatedAt, formatLocale),
                    })}{' '}
                {t('orderTracking.privacyNotice')}
              </p>
              {token && (
                <button
                  type="button"
                  onClick={() => void loadOrder(token, true)}
                  disabled={refreshing}
                  className={`${publicOutline} disabled:opacity-60`}
                >
                  {t('orderTracking.refreshStatus')}
                </button>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
