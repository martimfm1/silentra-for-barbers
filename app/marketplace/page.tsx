'use client';

import Link from 'next/link';
import { SiteNavbar } from '@/components/site-navbar';
import {
  LightPanel,
  PublicHero,
  publicLink,
  publicMain,
  publicOutline,
  publicPrimary,
} from '@/components/marketing/public-ui';
import { useLanguage } from '@/context/LanguageContext';
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';

type Shop = {
  id?: string;
  name: string;
  slug: string | null;
  marketplace_sales_mode?: 'physical_only' | 'physical_and_online';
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
  marketplace_published_at?: string | null;
  marketplace_featured_until?: string | null;
  updated_at?: string;
  barbershops: Shop | Shop[];
};
type CartItem = Product & { quantity: number };
type FulfillmentMethod = 'pickup' | 'delivery';
type CheckoutForm = {
  name: string;
  email: string;
  phone: string;
  fulfillmentMethod: FulfillmentMethod;
  address: string;
  city: string;
  postalCode: string;
  notes: string;
};

const MAX_PUBLIC_ORDER_QUANTITY = 50;

const EMPTY_CHECKOUT: CheckoutForm = {
  name: '',
  email: '',
  phone: '',
  fulfillmentMethod: 'pickup',
  address: '',
  city: '',
  postalCode: '',
  notes: '',
};
const money = (value: number, locale: string) =>
  new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(
    Number(value) || 0,
  );
const getShop = (product: Product) =>
  Array.isArray(product.barbershops)
    ? product.barbershops[0]
    : product.barbershops;

function normalizeStoredCartItem(value: unknown): CartItem | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Partial<CartItem> & { stock_quantity?: unknown };
  if (
    typeof item.id !== 'string' ||
    typeof item.barbershop_id !== 'string' ||
    typeof item.name !== 'string' ||
    !Number.isFinite(Number(item.unit_price)) ||
    !Number.isInteger(item.quantity) ||
    Number(item.quantity) <= 0 ||
    (item.barbershops != null && typeof item.barbershops !== 'object')
  ) {
    return null;
  }

  // Migrate old session carts without keeping the former exact-stock field.
  const legacyStock = Number(item.stock_quantity);
  const stock_status =
    item.stock_status === 'available' || item.stock_status === 'sold_out'
      ? item.stock_status
      : Number.isFinite(legacyStock) && legacyStock > 0
        ? 'available'
        : 'sold_out';
  const { stock_quantity: _legacyStock, ...product } = item;
  return { ...product, stock_status } as CartItem;
}

export default function MarketplacePage() {
  const { locale, t } = useLanguage();
  const formatLocale = locale === 'pt' ? 'pt-PT' : 'en-GB';
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [shops, setShops] = useState<
    Array<{ id: string; name: string; slug: string | null }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [shopId, setShopId] = useState('');
  const [sort, setSort] = useState('featured');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartRestored, setCartRestored] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [trackingToken, setTrackingToken] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState<boolean | null>(null);
  const [customer, setCustomer] = useState<CheckoutForm>(EMPTY_CHECKOUT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (category) params.set('category', category);
      if (shopId) params.set('shop', shopId);
      params.set('sort', sort);
      const response = await fetch(
        `/api/marketplace/products?${params.toString()}`,
        { cache: 'no-store' },
      );
      const json = await response.json();
      if (!response.ok) throw new Error(t('storefront.loadError'));
      setProducts(json.products ?? []);
      setCategories(json.categories ?? []);
      setShops(json.shops ?? []);
    } catch (err) {
      setError(t('storefront.loadError'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const initialShop = new URLSearchParams(window.location.search).get('shop');
    if (initialShop) setShopId(initialShop);
  }, []);

  useEffect(() => {
    try {
      const stored = window.sessionStorage.getItem('silentra-marketplace-cart');
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setCart(
            parsed
              .map(normalizeStoredCartItem)
              .filter((item): item is CartItem => item !== null),
          );
        }
      }
    } catch {
      try {
        window.sessionStorage.removeItem('silentra-marketplace-cart');
      } catch {
        // Storage can be disabled by browser privacy settings.
      }
    } finally {
      setCartRestored(true);
    }
  }, []);

  useEffect(() => {
    if (!cartRestored) return;
    try {
      if (cart.length) {
        window.sessionStorage.setItem(
          'silentra-marketplace-cart',
          JSON.stringify(cart),
        );
      } else {
        window.sessionStorage.removeItem('silentra-marketplace-cart');
      }
    } catch {
      // The cart still works for the current page if session storage is unavailable.
    }
  }, [cart, cartRestored]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), q ? 220 : 0);
    return () => window.clearTimeout(timer);
  }, [q, category, shopId, sort, locale]);

  useEffect(() => {
    if (loading || !cartRestored) return;
    const url = new URL(window.location.href);
    const productId = url.searchParams.get('add');
    if (!productId) return;

    const requestedProductId = productId;
    const requestedQuantity = Number(url.searchParams.get('qty') ?? '1');
    url.searchParams.delete('add');
    url.searchParams.delete('qty');
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);

    async function addRequestedProduct() {
      let product = products.find((item) => item.id === requestedProductId);
      if (!product) {
        try {
          const response = await fetch(
            `/api/marketplace/products?id=${encodeURIComponent(requestedProductId)}`,
            { cache: 'no-store' },
          );
          const json = await response.json();
          if (response.ok && json.product) {
            product = json.product as Product;
            setProducts((current) =>
              current.some((item) => item.id === requestedProductId)
                ? current
                : [...current, product!],
            );
          }
        } catch {
          // The product may have been unpublished or removed since the detail page was opened.
        }
      }

      if (!product || product.stock_status !== 'available') {
        setError(t('storefront.productUnavailableForCart'));
        return;
      }

      const quantity = Math.min(
        Math.max(
          1,
          Number.isInteger(requestedQuantity) ? requestedQuantity : 1,
        ),
        MAX_PUBLIC_ORDER_QUANTITY,
      );
      const switchingShop =
        cart.length > 0 && cart[0].barbershop_id !== product.barbershop_id;
      if (
        switchingShop &&
        !window.confirm(t('storefront.confirmReplaceCart'))
      ) {
        return;
      }

      setCart((current) => {
        if (switchingShop) return [{ ...product!, quantity }];
        const existing = current.find((item) => item.id === product!.id);
        return existing
          ? current.map((item) =>
              item.id === product!.id
                ? {
                    ...item,
                    quantity: Math.min(
                      MAX_PUBLIC_ORDER_QUANTITY,
                      item.quantity + quantity,
                    ),
                  }
                : item,
            )
          : [...current, { ...product!, quantity }];
      });
      setCartOpen(true);
    }

    void addRequestedProduct();
  }, [cart, cartRestored, loading, products, t]);

  const total = useMemo(
    () =>
      cart.reduce(
        (sum, item) => sum + item.quantity * Number(item.unit_price),
        0,
      ),
    [cart],
  );
  const count = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );
  const cartShop = cart[0] ? getShop(cart[0]) : null;

  function add(product: Product) {
    const existing = cart.find((item) => item.id === product.id);
    const switchingShop =
      cart.length > 0 && cart[0].barbershop_id !== product.barbershop_id;

    // Each order belongs to one seller. Never discard the current cart silently.
    if (switchingShop && !window.confirm(t('storefront.confirmReplaceCart'))) {
      return;
    }

    if (switchingShop) {
      setCart([productWithQty(product)]);
    } else {
      setCart((current) =>
        existing
          ? current.map((item) =>
              item.id === product.id
                ? {
                    ...item,
                    quantity: Math.min(
                      item.quantity + 1,
                      MAX_PUBLIC_ORDER_QUANTITY,
                    ),
                  }
                : item,
            )
          : [...current, productWithQty(product)],
      );
    }
    setCustomer((current) => ({ ...current, fulfillmentMethod: 'pickup' }));
    setCartOpen(true);
  }
  function productWithQty(product: Product): CartItem {
    return { ...product, quantity: 1 };
  }
  function change(id: string, delta: number) {
    setCart((current) =>
      current.flatMap((item) =>
        item.id !== id
          ? [item]
          : item.quantity + delta <= 0
            ? []
            : [
                {
                  ...item,
                  quantity: Math.min(
                    item.quantity + delta,
                    MAX_PUBLIC_ORDER_QUANTITY,
                  ),
                },
              ],
      ),
    );
  }
  function openCheckout() {
    setError('');
    setCheckoutOpen(true);
  }

  async function submitOrder(event: React.FormEvent) {
    event.preventDefault();
    if (!cart.length || saving) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/marketplace/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          barbershopId: cart[0].barbershop_id,
          customerName: customer.name,
          customerEmail: customer.email,
          customerPhone: customer.phone,
          fulfillmentMethod: customer.fulfillmentMethod,
          shipping: {
            address: customer.address,
            city: customer.city,
            postalCode: customer.postalCode,
            country: 'PT',
          },
          notes: customer.notes,
          items: cart.map((item) => ({
            productId: item.id,
            quantity: item.quantity,
          })),
        }),
      });
      const json = await response.json();
      if (response.status === 409) {
        setError(t('storefront.stockChangedAtCheckout'));
        return;
      }
      if (!response.ok) throw new Error(t('storefront.checkoutError'));
      setSubmitted(json.order.id);
      setTrackingToken(
        typeof json.trackingToken === 'string' ? json.trackingToken : null,
      );
      setEmailSent(json.emailSent ?? null);
      setCart([]);
      setCustomer(EMPTY_CHECKOUT);
      setCheckoutOpen(false);
      setCartOpen(false);
      void load();
    } catch (err) {
      setError(t('storefront.checkoutError'));
    } finally {
      setSaving(false);
    }
  }

  const fieldClass =
    'min-h-13 w-full rounded-[var(--silentra-radius-control)] border border-[#5A5A5A] bg-transparent px-4 text-base text-[var(--text-primary)] outline-none placeholder:text-[#8F8F8F] focus-visible:border-[var(--color-primary)] focus-visible:ring-1 focus-visible:ring-[var(--color-primary)]';
  const selectClass =
    'min-h-12 w-full appearance-none rounded-[var(--silentra-radius-control)] border border-[#B8B8B8] bg-white px-4 pr-10 text-base text-[#101010] outline-none focus-visible:border-[#101010] focus-visible:ring-2 focus-visible:ring-[#101010]';

  return (
    <div className="min-h-[100svh] overflow-x-clip bg-[#101010] text-[var(--text-primary)] antialiased">
      <SiteNavbar />
      <main className={publicMain}>
        <PublicHero
          title={
            locale === 'pt'
              ? 'Leva o teu estilo para casa.'
              : 'Bring your style home.'
          }
          intro={t('storefront.catalogSubtitle')}
        />

        <LightPanel className="mt-10 !p-4 sm:mt-14 sm:!p-6">
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_14rem_14rem]">
            <label className="flex min-h-12 items-center rounded-[var(--silentra-radius-control)] border border-[#B8B8B8] bg-white px-4 focus-within:border-[#101010] focus-within:ring-2 focus-within:ring-[#101010]">
              <Search
                className="size-5 shrink-0 text-[#5C5C5C]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={q}
                onChange={(event) => setQ(event.target.value)}
                aria-label={t('storefront.searchProductsLabel')}
                placeholder={t('storefront.searchProductsLabel')}
                className="ml-3 min-w-0 flex-1 bg-transparent py-3 text-base text-[#101010] outline-none placeholder:text-[#5C5C5C]"
              />
            </label>
            <div className="relative">
              <select
                value={shopId}
                onChange={(event) => setShopId(event.target.value)}
                aria-label={t('storefront.filterByShop')}
                data-slot="light-select"
                className={selectClass}
              >
                <option value="">{t('storefront.allShops')}</option>
                {shops.map((shop) => (
                  <option key={shop.id} value={shop.id}>
                    {shop.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-[#5C5C5C]"
                aria-hidden="true"
              />
            </div>
            <div className="relative">
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                aria-label={t('storefront.sortProducts')}
                data-slot="light-select"
                className={selectClass}
              >
                <option value="featured">
                  {t('storefront.featuredProducts')}
                </option>
                <option value="newest">{t('storefront.newest')}</option>
                <option value="price_asc">
                  {t('storefront.priceLowHigh')}
                </option>
                <option value="price_desc">
                  {t('storefront.priceHighLow')}
                </option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-[#5C5C5C]"
                aria-hidden="true"
              />
            </div>
          </div>
        </LightPanel>

        {submitted && (
          <section
            className="mt-10 border-t border-[var(--border-strong)] pt-6"
            role="status"
          >
            <h2 className="text-2xl font-semibold tracking-[-0.035em]">
              {t('storefront.orderCreated')}{' '}
              <span className="tabular-nums">#{submitted.slice(0, 8)}</span>
            </h2>
            <p className="mt-2 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
              {emailSent === false
                ? t('storefront.orderEmailFailed')
                : t('storefront.receiptSent')}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
              {trackingToken && (
                <a
                  href={
                    '/marketplace/track#token=' +
                    encodeURIComponent(trackingToken)
                  }
                  className={publicPrimary}
                >
                  {t('storefront.trackOrder')}
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setSubmitted(null);
                  setTrackingToken(null);
                }}
                className={`${publicLink} min-h-11`}
              >
                {t('storefront.closeConfirmation')}
              </button>
            </div>
          </section>
        )}

        <section className="mt-14 sm:mt-20" aria-labelledby="shop-results">
          <div className="flex items-center justify-between gap-4">
            <h2
              id="shop-results"
              className="text-2xl font-semibold tracking-[-0.035em] sm:text-3xl"
              aria-live="polite"
            >
              {loading
                ? t('storefront.loading')
                : t(
                    products.length === 1
                      ? 'storefront.productCountOne'
                      : 'storefront.productCountMany',
                    { count: products.length },
                  )}
            </h2>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className={count > 0 ? publicPrimary : publicOutline}
            >
              {t('storefront.cart')}
              {count > 0 && (
                <span className="tabular-nums">&nbsp;({count})</span>
              )}
            </button>
          </div>
          <div
            className="silentra-mask-fade-x mt-4 flex gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="group"
            aria-label={t('storefront.filterByCategory')}
          >
            <CategoryTab active={!category} onClick={() => setCategory('')}>
              {t('storefront.allProducts')}
            </CategoryTab>
            {categories.map((item) => (
              <CategoryTab
                key={item}
                active={category === item}
                onClick={() => setCategory(item)}
              >
                {item}
              </CategoryTab>
            ))}
          </div>
          <div className="mt-6 border-t border-[var(--border-subtle)] pt-8">
            {error && !checkoutOpen ? (
              <div role="alert" className="max-w-xl">
                <p className="text-xl font-semibold tracking-[-0.03em]">
                  {error}
                </p>
                <button
                  type="button"
                  onClick={() => void load()}
                  className={`${publicOutline} mt-6`}
                >
                  {t('storefront.retry')}
                </button>
              </div>
            ) : loading ? (
              <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className="aspect-square animate-pulse rounded-2xl bg-[#191919] motion-reduce:animate-none"
                  />
                ))}
              </div>
            ) : products.length === 0 ? (
              <p className="max-w-xl text-lg leading-relaxed text-[var(--text-secondary)]">
                {q || category || shopId
                  ? t('storefront.noFilteredProducts')
                  : t('storefront.noProducts')}
              </p>
            ) : (
              <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
                {products.map((product) => {
                  const productShop = getShop(product);
                  const discounted =
                    product.compare_at_price != null &&
                    product.compare_at_price > product.unit_price;
                  return (
                    <article key={product.id} className="flex flex-col">
                      <Link
                        href={`/marketplace/${product.id}`}
                        className="group rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-4 focus-visible:ring-offset-[#101010]"
                      >
                        <div className="relative aspect-square overflow-hidden rounded-2xl bg-[#191919]">
                          {product.image_url ? (
                            <div
                              className="absolute inset-0 bg-cover bg-center"
                              style={{
                                backgroundImage: `url(${product.image_url})`,
                              }}
                              role="img"
                              aria-label={product.name}
                            />
                          ) : (
                            <ShoppingBag
                              className="absolute left-1/2 top-1/2 size-8 -translate-x-1/2 -translate-y-1/2 text-[#6F6F6F]"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <h3 className="mt-4 text-lg font-semibold leading-snug tracking-[-0.025em] decoration-[#6F6F6F] underline-offset-4 group-hover:underline">
                          {product.name}
                        </h3>
                      </Link>
                      <p className="mt-1 text-base text-[var(--text-secondary)]">
                        {productShop?.name || t('storefront.barbershop')}
                      </p>
                      <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                        <p className="text-xl font-semibold tabular-nums tracking-[-0.03em]">
                          {money(product.unit_price, formatLocale)}
                          {discounted && (
                            <span className="ml-2 text-base font-normal text-[var(--text-secondary)] line-through">
                              {money(product.compare_at_price!, formatLocale)}
                            </span>
                          )}
                        </p>
                        <button
                          type="button"
                          onClick={() => add(product)}
                          aria-label={`${t('storefront.add')}: ${product.name}`}
                          className={`${publicOutline} !min-h-11 !px-4`}
                        >
                          {t('storefront.add')}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <dl className="mt-20 grid gap-8 border-t border-[var(--border-subtle)] pt-8 sm:grid-cols-3">
          {[
            [t('storefront.onlineOrder'), t('storefront.buyWithoutMessages')],
            [t('storefront.realStock'), t('storefront.onlyAvailable')],
            [
              t('storefront.deliveryByShop'),
              t('storefront.noShippingLogistics'),
            ],
          ].map(([title, text]) => (
            <div key={title}>
              <dt className="text-lg font-semibold tracking-[-0.025em]">
                {title}
              </dt>
              <dd className="mt-1 text-base leading-relaxed text-[var(--text-secondary)]">
                {text}
              </dd>
            </div>
          ))}
        </dl>
      </main>
      <AnimatePresence>
        {cartOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50"
          >
            <button
              type="button"
              className="absolute inset-0 bg-[#000000b3]"
              onClick={() => setCartOpen(false)}
              aria-label={t('storefront.cart')}
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-y-0 right-0 flex w-full max-w-lg flex-col bg-[#101010] sm:border-l sm:border-[var(--border-subtle)]"
              role="dialog"
              aria-modal="true"
              aria-label={t('storefront.yourOrder')}
            >
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] p-5 sm:p-7">
                <div>
                  <h2 className="text-2xl font-semibold tracking-[-0.04em]">
                    {t('storefront.yourOrder')}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  className="flex size-11 items-center justify-center rounded-[var(--silentra-radius-control)] text-[var(--text-secondary)] hover:bg-[#202020] hover:text-[#F5F5F5]"
                  aria-label={t('storefront.cart')}
                >
                  <X className="size-5" />
                </button>
              </div>
              {!checkoutOpen ? (
                <>
                  <div className="flex-1 overflow-auto p-5 sm:p-7">
                    {cart.length === 0 ? (
                      <div className="py-4">
                        <p className="text-lg text-[var(--text-secondary)]">
                          {t('storefront.emptyCart')}
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--border-subtle)]">
                        {cart.map((item) => (
                          <div key={item.id} className="py-5 first:pt-0">
                            <div className="flex gap-3">
                              <div
                                className="size-16 shrink-0 rounded-[var(--silentra-radius-control)] bg-[#202020] bg-cover bg-center"
                                style={
                                  item.image_url
                                    ? {
                                        backgroundImage: `url(${item.image_url})`,
                                      }
                                    : undefined
                                }
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-base font-semibold">
                                  {item.name}
                                </p>
                                <p className="mt-1 text-base tabular-nums text-[var(--text-secondary)]">
                                  {money(item.unit_price, formatLocale)}
                                </p>
                                <div className="mt-2 flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => change(item.id, -1)}
                                    className="flex size-11 items-center justify-center rounded-full border border-[var(--border-subtle)] hover:bg-[#202020]"
                                    aria-label={
                                      locale === 'pt'
                                        ? `Diminuir quantidade de ${item.name}`
                                        : `Decrease quantity of ${item.name}`
                                    }
                                  >
                                    <Minus className="size-4" />
                                  </button>
                                  <span className="w-6 text-center text-base tabular-nums font-semibold">
                                    {item.quantity}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => change(item.id, 1)}
                                    className="flex size-11 items-center justify-center rounded-full border border-[var(--border-subtle)] hover:bg-[#202020]"
                                    aria-label={
                                      locale === 'pt'
                                        ? `Aumentar quantidade de ${item.name}`
                                        : `Increase quantity of ${item.name}`
                                    }
                                  >
                                    <Plus className="size-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCart((current) =>
                                        current.filter(
                                          (entry) => entry.id !== item.id,
                                        ),
                                      )
                                    }
                                    className="ml-auto flex size-11 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[#202020] hover:text-[#F5F5F5]"
                                    aria-label={t('storefront.removeProduct', {
                                      product: item.name,
                                    })}
                                  >
                                    <Trash2 className="size-4" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="border-t border-[var(--border-subtle)] p-5 sm:p-7">
                    <div className="flex items-end justify-between">
                      <span className="text-base text-[var(--text-secondary)]">
                        {t('orderTracking.total')}
                      </span>
                      <span className="text-2xl font-semibold">
                        {money(total, formatLocale)}
                      </span>
                    </div>
                    {cartShop && (
                      <div className="mt-3 text-base leading-relaxed text-[var(--text-secondary)]">
                        <div className="text-[var(--text-primary)]">
                          {cartShop.name}
                        </div>
                        <p className="mt-1">
                          {t('storefront.fulfillmentHandledByShop')}
                        </p>
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={!cart.length}
                      onClick={openCheckout}
                      className={`${publicPrimary} mt-4 w-full disabled:cursor-not-allowed disabled:bg-[#202020] disabled:text-[#A3A3A3]`}
                    >
                      {t('storefront.continue')}
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex-1 overflow-auto p-5 sm:p-7">
                  <form onSubmit={submitOrder} className="space-y-4">
                    <p className="text-base leading-relaxed text-[var(--text-secondary)]">
                      {t('storefront.quickOrderNotice')}
                    </p>
                    {[
                      [
                        'name',
                        t('storefront.fullName'),
                        'text',
                        t('storefront.yourName'),
                      ],
                      [
                        'email',
                        t('storefront.email'),
                        'email',
                        t('storefront.exampleEmail'),
                      ],
                      ['phone', t('storefront.phone'), 'tel', '912 345 678'],
                    ].map(([key, label, type, placeholder]) => (
                      <label key={key} className="grid gap-1.5">
                        <span className="text-base font-medium text-[var(--text-primary)]">
                          {label}
                          <span aria-hidden="true"> *</span>
                        </span>
                        <input
                          required
                          type={type}
                          value={customer[key as keyof CheckoutForm] as string}
                          onChange={(event) =>
                            setCustomer((current) => ({
                              ...current,
                              [key]: event.target.value,
                            }))
                          }
                          placeholder={placeholder}
                          className={fieldClass}
                        />
                      </label>
                    ))}
                    <fieldset className="grid gap-2">
                      <legend className="text-base font-medium text-[var(--text-primary)]">
                        {t('storefront.receiveHow')}
                      </legend>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label
                          className={`cursor-pointer rounded-2xl border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--color-primary)] ${customer.fulfillmentMethod === 'pickup' ? 'border-[#F5F5F5] bg-[#202020]' : 'border-[var(--border-subtle)]'}`}
                        >
                          <input
                            type="radio"
                            name="fulfillment"
                            value="pickup"
                            checked={customer.fulfillmentMethod === 'pickup'}
                            onChange={() =>
                              setCustomer((current) => ({
                                ...current,
                                fulfillmentMethod: 'pickup',
                              }))
                            }
                            className="sr-only"
                          />
                          <div className="flex items-center gap-2">
                            <span className="text-base font-semibold">
                              {t('storefront.pickup')}
                            </span>
                          </div>
                          <p className="mt-1 text-base leading-relaxed text-[var(--text-secondary)]">
                            {t('storefront.pickupDescription')}
                          </p>
                        </label>
                        <label
                          className={`cursor-pointer rounded-2xl border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--color-primary)] ${customer.fulfillmentMethod === 'delivery' ? 'border-[#F5F5F5] bg-[#202020]' : 'border-[var(--border-subtle)]'}`}
                        >
                          <input
                            type="radio"
                            name="fulfillment"
                            value="delivery"
                            checked={customer.fulfillmentMethod === 'delivery'}
                            onChange={() =>
                              setCustomer((current) => ({
                                ...current,
                                fulfillmentMethod: 'delivery',
                              }))
                            }
                            className="sr-only"
                          />
                          <div className="flex items-center gap-2">
                            <span className="text-base font-semibold">
                              {t('storefront.delivery')}
                            </span>
                          </div>
                          <p className="mt-1 text-base leading-relaxed text-[var(--text-secondary)]">
                            {t('storefront.deliveryDescription')}
                          </p>
                        </label>
                      </div>
                    </fieldset>
                    {customer.fulfillmentMethod === 'delivery' && (
                      <div className="space-y-4 border-t border-[var(--border-subtle)] pt-5">
                        <div>
                          <p className="text-base font-semibold">
                            {t('storefront.deliveryAddress')}
                          </p>
                          <p className="mt-1 text-base leading-relaxed text-[var(--text-secondary)]">
                            {t('storefront.shippingNoRates')}
                          </p>
                        </div>
                        <label className="grid gap-1.5">
                          <span className="text-base font-medium text-[var(--text-primary)]">
                            {t('storefront.addressRequired')}
                          </span>
                          <input
                            required
                            value={customer.address}
                            onChange={(event) =>
                              setCustomer((current) => ({
                                ...current,
                                address: event.target.value,
                              }))
                            }
                            className={fieldClass}
                            placeholder={t('storefront.streetAddress')}
                          />
                        </label>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="grid gap-1.5">
                            <span className="text-base font-medium text-[var(--text-primary)]">
                              {t('storefront.postalCodeRequired')}
                            </span>
                            <input
                              required
                              value={customer.postalCode}
                              onChange={(event) =>
                                setCustomer((current) => ({
                                  ...current,
                                  postalCode: event.target.value,
                                }))
                              }
                              className={fieldClass}
                              placeholder="1000-001"
                            />
                          </label>
                          <label className="grid gap-1.5">
                            <span className="text-base font-medium text-[var(--text-primary)]">
                              {t('storefront.cityRequired')}
                            </span>
                            <input
                              required
                              value={customer.city}
                              onChange={(event) =>
                                setCustomer((current) => ({
                                  ...current,
                                  city: event.target.value,
                                }))
                              }
                              className={fieldClass}
                              placeholder={t('storefront.cityExample')}
                            />
                          </label>
                        </div>
                      </div>
                    )}
                    <label className="grid gap-1.5">
                      <span className="text-base font-medium text-[var(--text-primary)]">
                        {t('storefront.note')}{' '}
                        <span className="text-[var(--text-secondary)]">
                          ({t('storefront.optional')})
                        </span>
                      </span>
                      <textarea
                        value={customer.notes}
                        onChange={(event) =>
                          setCustomer((current) => ({
                            ...current,
                            notes: event.target.value,
                          }))
                        }
                        className={`${fieldClass} min-h-28 py-3`}
                        placeholder={t('storefront.noteExample')}
                      />
                    </label>
                    {error && (
                      <p role="alert" className="text-base text-[#FDA4A4]">
                        {error}
                      </p>
                    )}
                    <div className="border-t border-[var(--border-subtle)] pt-5">
                      <div className="flex items-center justify-between">
                        <span className="text-base text-[var(--text-secondary)]">
                          {t('orderTracking.total')}
                        </span>
                        <strong className="text-xl">
                          {money(total, formatLocale)}
                        </strong>
                      </div>
                      <div className="mt-1 text-base text-[var(--text-secondary)]">
                        {customer.fulfillmentMethod === 'delivery'
                          ? t('storefront.shippingByShop')
                          : t('storefront.pickupAtShop')}
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={saving}
                      className={`${publicPrimary} w-full disabled:cursor-not-allowed disabled:bg-[#202020] disabled:text-[#A3A3A3]`}
                    >
                      {saving
                        ? t('storefront.creatingOrder')
                        : t('storefront.confirmOrder')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCheckoutOpen(false)}
                      className="min-h-11 w-full text-base font-medium text-[var(--text-secondary)] underline underline-offset-4 hover:text-[var(--text-primary)]"
                    >
                      {t('storefront.backToCart')}
                    </button>
                  </form>
                </div>
              )}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function CategoryTab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-11 shrink-0 items-center border-b-2 text-base font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ${active ? 'border-[var(--color-primary)] text-[var(--text-primary)]' : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
    >
      {children}
    </button>
  );
}
