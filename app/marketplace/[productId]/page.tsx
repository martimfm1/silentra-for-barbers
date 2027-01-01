'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import { SiteNavbar } from '@/components/site-navbar';
import {
  LightPanel,
  PublicHero,
  publicDark,
  publicLink,
  publicMain,
  publicPrimary,
} from '@/components/marketing/public-ui';
import { Minus, Plus, ShoppingBag } from 'lucide-react';

type Shop = {
  id?: string;
  name: string;
  slug: string | null;
} | null;

type Product = {
  id: string;
  barbershop_id: string;
  name: string;
  description: string | null;
  category: string | null;
  image_url: string | null;
  unit_price: number;
  compare_at_price: number | null;
  stock_status: 'available' | 'sold_out';
  marketplace_featured: boolean;
  marketplace_published_at: string | null;
  marketplace_featured_until: string | null;
  barbershops: Shop | Shop[];
};

const MAX_PUBLIC_ORDER_QUANTITY = 50;

const money = (value: number, locale: string) =>
  new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'EUR',
  }).format(Number(value) || 0);

const getShop = (product: Product) =>
  Array.isArray(product.barbershops)
    ? product.barbershops[0]
    : product.barbershops;

export default function MarketplaceProductPage() {
  const { locale, t } = useLanguage();
  const formatLocale = locale === 'pt' ? 'pt-PT' : 'en-GB';
  const params = useParams<{ productId: string }>();
  const productId = params.productId;
  const [product, setProduct] = useState<Product | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadProduct() {
      setLoading(true);
      setError('');
      try {
        const response = await fetch(
          `/api/marketplace/products?id=${encodeURIComponent(productId)}`,
          { cache: 'no-store' },
        );
        const json = await response.json();
        if (!response.ok) {
          throw new Error(t('storefront.loadError'));
        }
        if (active) setProduct(json.product as Product);
      } catch (cause) {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : t('storefront.loadError'),
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    if (productId) void loadProduct();
    return () => {
      active = false;
    };
  }, [productId, t]);

  function addToCart() {
    if (!product || product.stock_status !== 'available') return;
    const url = new URL('/marketplace', window.location.origin);
    url.searchParams.set('add', product.id);
    url.searchParams.set(
      'qty',
      String(Math.min(Math.max(1, quantity), MAX_PUBLIC_ORDER_QUANTITY)),
    );
    window.location.assign(url.toString());
  }

  const shop = product ? getShop(product) : null;
  const discounted =
    product?.compare_at_price != null &&
    product.compare_at_price > product.unit_price;

  const frame = (children: ReactNode) => (
    <div className="min-h-[100svh] overflow-x-clip bg-[#101010] text-[var(--text-primary)] antialiased">
      <SiteNavbar />
      <main className={publicMain}>{children}</main>
    </div>
  );

  if (loading) {
    return frame(
      <div
        className="grid animate-pulse gap-8 motion-reduce:animate-none md:grid-cols-2 lg:gap-16"
        aria-busy="true"
      >
        <div className="aspect-square rounded-3xl bg-[#191919]" />
        <div className="space-y-5 py-4">
          <div className="h-12 w-3/4 rounded-lg bg-[#191919]" />
          <div className="h-8 w-32 rounded-lg bg-[#191919]" />
          <div className="h-24 rounded-lg bg-[#191919]" />
        </div>
      </div>,
    );
  }

  if (error || !product) {
    return frame(
      <PublicHero
        title={t('storefront.unavailable')}
        intro={error || t('storefront.unavailableDescription')}
      >
        <Link href="/marketplace" className={`${publicPrimary} mt-8`}>
          {t('storefront.backToMarketplace')}
        </Link>
      </PublicHero>,
    );
  }

  const stepper =
    'flex size-11 items-center justify-center rounded-full text-[#101010] outline-none transition-colors hover:bg-[#E2E2E2] focus-visible:ring-2 focus-visible:ring-[#101010] disabled:opacity-30';

  return frame(
    <>
      <Link href="/marketplace" className={publicLink}>
        {t('storefront.backToMarketplace')}
      </Link>

      <section className="mt-8 grid items-start gap-10 lg:grid-cols-2 lg:gap-16">
        <div className="relative aspect-square overflow-hidden rounded-3xl bg-[#191919]">
          {product.image_url ? (
            <div
              className="absolute inset-0 bg-contain bg-center bg-no-repeat"
              style={{ backgroundImage: `url("${product.image_url}")` }}
              role="img"
              aria-label={product.name}
            />
          ) : (
            <ShoppingBag
              className="absolute left-1/2 top-1/2 size-10 -translate-x-1/2 -translate-y-1/2 text-[#6F6F6F]"
              aria-hidden="true"
            />
          )}
        </div>

        <div className="min-w-0">
          <h1 className="text-balance text-[clamp(2.25rem,5vw,3.75rem)] font-semibold leading-[1.03] tracking-[-0.055em]">
            {product.name}
          </h1>
          {shop && (
            <p className="mt-4 text-lg text-[var(--text-secondary)]">
              {t('storefront.soldBy')}{' '}
              <span className="text-[var(--text-primary)]">{shop.name}</span>
            </p>
          )}
          <p className="mt-8 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-4xl font-semibold tabular-nums tracking-[-0.045em]">
              {money(product.unit_price, formatLocale)}
            </span>
            {discounted && (
              <span className="text-lg text-[var(--text-secondary)]">
                <span className="line-through">
                  {money(product.compare_at_price!, formatLocale)}
                </span>{' '}
                {t('storefront.save', {
                  amount: money(
                    product.compare_at_price! - product.unit_price,
                    formatLocale,
                  ),
                })}
              </span>
            )}
          </p>

          {product.stock_status === 'available' ? (
            <LightPanel className="mt-8 !p-5 sm:!p-6">
              <div className="flex items-center justify-between gap-4">
                <p className="text-lg font-semibold tracking-[-0.025em]">
                  {t('storefront.quantity')}
                </p>
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((value) => Math.max(1, value - 1))
                    }
                    disabled={quantity <= 1}
                    className={stepper}
                    aria-label={t('storefront.decreaseQuantity')}
                  >
                    <Minus className="size-5" aria-hidden="true" />
                  </button>
                  <span
                    className="w-10 text-center text-xl font-semibold tabular-nums"
                    aria-live="polite"
                  >
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((value) =>
                        Math.min(MAX_PUBLIC_ORDER_QUANTITY, value + 1),
                      )
                    }
                    disabled={quantity >= MAX_PUBLIC_ORDER_QUANTITY}
                    className={stepper}
                    aria-label={t('storefront.increaseQuantity')}
                  >
                    <Plus className="size-5" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={addToCart}
                className={`${publicDark} mt-5 w-full justify-between gap-4`}
              >
                <span>{t('storefront.addToCart')}</span>
                <span className="tabular-nums">
                  {money(product.unit_price * quantity, formatLocale)}
                </span>
              </button>
            </LightPanel>
          ) : (
            <p className="mt-8 border-t border-[var(--border-subtle)] pt-5 text-lg leading-relaxed">
              {t('storefront.outOfStock')}
            </p>
          )}

          <dl className="mt-10 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {[
              [
                t('storefront.description'),
                product.description || t('storefront.noDescription'),
              ],
              [
                t('storefront.stockAvailable'),
                product.stock_status === 'available'
                  ? t('storefront.availabilityMessage')
                  : t('storefront.soldOutTemporarily'),
              ],
              [t('storefront.shopDelivery'), t('storefront.deliveryOptions')],
            ].map(([title, text]) => (
              <div key={title} className="py-5">
                <dt className="text-base font-semibold">{title}</dt>
                <dd className="mt-1 whitespace-pre-line text-base leading-relaxed text-[var(--text-secondary)]">
                  {text}
                </dd>
              </div>
            ))}
          </dl>

          <p className="mt-6 text-base leading-relaxed text-[var(--text-secondary)]">
            {t('storefront.sellerFulfillmentNotice')}
          </p>
          <Link
            href={`/marketplace?shop=${encodeURIComponent(product.barbershop_id)}`}
            className={`${publicLink} mt-5 inline-block`}
          >
            {t('storefront.moreFromShop')}
          </Link>
        </div>
      </section>
    </>,
  );
}
