'use client';

import { useDashboardConfirm } from '@/components/dashboard/dashboard-confirm-provider';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Boxes,
  Check,
  Eye,
  EyeOff,
  ImagePlus,
  Package,
  Pencil,
  Plus,
  RefreshCcw,
  Search,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { SilentraLoading } from '@/components/ui/silentra-loading';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';

type Product = {
  id: string;
  location_id?: string | null;
  name: string;
  description: string | null;
  category: string | null;
  image_url: string | null;
  sku: string | null;
  unit_price: number;
  compare_at_price: number | null;
  stock_quantity: number;
  low_stock_threshold: number;
  active: boolean;
  marketplace_visible: boolean;
  marketplace_featured: boolean;
  marketplace_published_at?: string | null;
  marketplace_featured_until?: string | null;
  updated_at?: string;
};

type Location = { id: string; name: string; slug: string };

type OrderItem = {
  id: string;
  product_name: string;
  unit_price: number;
  quantity: number;
  total: number;
};

type OrderEvent = {
  id: string;
  previous_status: string | null;
  new_status: string;
  customer_message: string | null;
  created_at: string;
};

type Order = {
  id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  notes: string | null;
  subtotal: number;
  total: number;
  fulfillment_method: 'pickup' | 'delivery';
  shipping_address?: string | null;
  shipping_city?: string | null;
  shipping_postal_code?: string | null;
  status: string;
  created_at: string;
  updated_at: string;
  marketplace_order_items: OrderItem[];
  marketplace_order_events?: OrderEvent[];
};

const statuses = [
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'shipped',
  'delivered',
  'completed',
  'cancelled',
] as const;

const money = (value: number, locale: 'pt' | 'en') =>
  new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    style: 'currency',
    currency: 'EUR',
  }).format(Number(value) || 0);

const localizedText = (locale: 'pt' | 'en', pt: string, en: string) =>
  locale === 'en' ? en : pt;

const orderStatusLabels = {
  pt: {
    pending: 'Recebida',
    confirmed: 'Confirmada',
    preparing: 'Em preparação',
    ready: 'Pronta',
    shipped: 'Enviada',
    delivered: 'Entregue',
    completed: 'Concluída',
    cancelled: 'Cancelada',
  },
  en: {
    pending: 'Received',
    confirmed: 'Confirmed',
    preparing: 'Preparing',
    ready: 'Ready',
    shipped: 'Shipped',
    delivered: 'Delivered',
    completed: 'Completed',
    cancelled: 'Cancelled',
  },
} as const;

function statusLabel(status: string, locale: 'pt' | 'en') {
  return (
    orderStatusLabels[locale][status as keyof typeof orderStatusLabels.pt] ??
    status
  );
}

function nextStatus(status: string) {
  const index = statuses.findIndex((value) => value === status);
  if (index < 0 || status === 'cancelled' || status === 'completed')
    return null;
  if (status === 'ready') return 'shipped';
  if (status === 'shipped') return 'delivered';
  if (status === 'delivered') return 'completed';
  return statuses[index + 1] ?? null;
}

const emptyProduct = {
  locationId: '',
  name: '',
  description: '',
  category: '',
  imageUrl: '',
  sku: '',
  unitPrice: '',
  compareAtPrice: '',
  stockQuantity: '0',
  lowStockThreshold: '0',
  marketplaceVisible: true,
  marketplaceFeatured: false,
};

export default function POSStorePage() {
  const { locale } = useLanguage();
  const activeLocale = locale === 'en' ? 'en' : 'pt';
  const confirm = useDashboardConfirm();
  const { hasFeature, loading: accessLoading } = useFeatureAccess();
  const allowed = hasFeature('pos');
  const [tab, setTab] = useState<'products' | 'orders'>('products');
  const [products, setProducts] = useState<Product[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [plan, setPlan] = useState('free');
  const [orders, setOrders] = useState<Order[]>([]);
  const [query, setQuery] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [productOpen, setProductOpen] = useState(false);
  const [product, setProduct] = useState(emptyProduct);
  const [stockAdjustmentReason, setStockAdjustmentReason] = useState(
    'Ajuste manual de stock',
  );
  const [orderBusy, setOrderBusy] = useState<string | null>(null);

  async function loadProducts() {
    const query = selectedLocationId
      ? `?locationId=${encodeURIComponent(selectedLocationId)}`
      : '';
    const response = await fetch(`/api/marketplace/manage/products${query}`, {
      cache: 'no-store',
    });
    const json = await response.json();
    if (!response.ok)
      throw new Error(
        localizedText(
          activeLocale,
          'Não foi possível carregar os produtos.',
          'Could not load products.',
        ),
      );
    setProducts(json.products ?? []);
    setLocations(Array.isArray(json.locations) ? json.locations : []);
    setPlan(typeof json.plan === 'string' ? json.plan : 'free');
  }

  async function loadOrders() {
    const response = await fetch('/api/marketplace/orders', {
      cache: 'no-store',
    });
    const json = await response.json();
    if (!response.ok)
      throw new Error(
        localizedText(
          activeLocale,
          'Não foi possível carregar as encomendas.',
          'Could not load orders.',
        ),
      );
    setOrders(json.orders ?? []);
  }

  async function loadAll() {
    setLoading(true);
    try {
      await Promise.all([loadProducts(), loadOrders()]);
    } catch {
      toast.error(
        localizedText(
          activeLocale,
          'Não foi possível carregar a loja.',
          'Could not load the store.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!accessLoading && allowed) void loadAll();
  }, [accessLoading, allowed, locale, selectedLocationId]);

  const filteredProducts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return products.filter((item) => {
      if (!showInactive && !item.active) return false;
      if (!normalized) return true;
      return [item.name, item.description, item.category, item.sku]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(normalized);
    });
  }, [products, query, showInactive]);

  const pendingOrders = useMemo(
    () =>
      orders.filter(
        (order) => !['completed', 'cancelled'].includes(order.status),
      ).length,
    [orders],
  );
  const publishedProducts = useMemo(
    () =>
      products.filter(
        (item) =>
          item.active && item.marketplace_visible && item.stock_quantity > 0,
      ).length,
    [products],
  );

  function openCreate() {
    setEditing(null);
    setProduct({
      ...emptyProduct,
      locationId:
        selectedLocationId || (locations.length === 1 ? locations[0].id : ''),
    });
    setStockAdjustmentReason('Stock inicial');
    setProductOpen(true);
  }

  function openEdit(item: Product) {
    setEditing(item);
    setProduct({
      locationId: item.location_id ?? '',
      name: item.name,
      description: item.description ?? '',
      category: item.category ?? '',
      imageUrl: item.image_url ?? '',
      sku: item.sku ?? '',
      unitPrice: String(item.unit_price),
      compareAtPrice:
        item.compare_at_price == null ? '' : String(item.compare_at_price),
      stockQuantity: String(item.stock_quantity),
      lowStockThreshold: String(item.low_stock_threshold),
      marketplaceVisible: item.marketplace_visible,
      marketplaceFeatured: item.marketplace_featured,
    });
    setStockAdjustmentReason(
      item.location_id
        ? 'Ajuste manual de stock'
        : 'Atribuição inicial de localização',
    );
    setProductOpen(true);
  }

  async function saveProduct(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (locations.length > 0 && !product.locationId) {
      toast.error(
        localizedText(
          activeLocale,
          'Seleciona a localização do produto.',
          'Select the product location.',
        ),
      );
      return;
    }

    const hasLocationContext = locations.length > 0;
    const targetStock = Number(product.stockQuantity || 0);
    const previousStock = hasLocationContext
      ? Number(editing?.stock_quantity ?? 0)
      : targetStock;
    const stockNeedsAdjustment =
      hasLocationContext &&
      (Boolean(editing && !editing.location_id) ||
        Math.abs(targetStock - previousStock) > 0.0005);
    if (
      !Number.isFinite(targetStock) ||
      targetStock < 0 ||
      targetStock > 100_000 ||
      Math.round(targetStock * 1000) !== targetStock * 1000
    ) {
      toast.error(
        localizedText(
          activeLocale,
          'Quantidade de stock inválida.',
          'Invalid stock quantity.',
        ),
      );
      return;
    }
    if (stockNeedsAdjustment && stockAdjustmentReason.trim().length < 3) {
      toast.error(
        localizedText(
          activeLocale,
          'Indica o motivo do ajuste de stock.',
          'Enter a reason for the stock adjustment.',
        ),
      );
      return;
    }

    setSaving(true);
    let productSaved = false;
    try {
      const productPayload = {
        ...product,
        stockQuantity: hasLocationContext
          ? String(previousStock)
          : product.stockQuantity,
        marketplaceFeatured:
          stockNeedsAdjustment && targetStock > 0 && product.marketplaceFeatured
            ? false
            : product.marketplaceFeatured,
      };
      if (!editing && hasLocationContext) {
        productPayload.stockQuantity = '0';
        productPayload.marketplaceFeatured = false;
      }

      const endpoint = editing
        ? `/api/marketplace/manage/products/${editing.id}`
        : '/api/marketplace/manage/products';
      const response = await fetch(endpoint, {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(productPayload),
      });
      const json = await response.json();
      if (!response.ok || !json.product?.id) {
        throw new Error(
          json.error ||
            localizedText(
              activeLocale,
              'Não foi possível guardar o produto.',
              'Could not save the product.',
            ),
        );
      }

      const savedProduct = json.product as Product;
      productSaved = true;
      if (hasLocationContext) setEditing(savedProduct);

      if (stockNeedsAdjustment) {
        const adjustmentResponse = await fetch(
          '/api/enterprise/inventory/adjustments',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              locationId: product.locationId,
              productId: savedProduct.id,
              targetStock,
              reason: stockAdjustmentReason.trim(),
              idempotencyKey: crypto.randomUUID(),
            }),
          },
        );
        const adjustmentBody = await adjustmentResponse.json();
        if (!adjustmentResponse.ok) {
          throw new Error(
            adjustmentBody.error ||
              localizedText(
                activeLocale,
                'Os dados foram guardados, mas o ajuste de stock falhou.',
                'Product details were saved, but the stock adjustment failed.',
              ),
          );
        }
      }

      if (
        stockNeedsAdjustment &&
        targetStock > 0 &&
        product.marketplaceFeatured
      ) {
        const featureResponse = await fetch(
          `/api/marketplace/manage/products/${savedProduct.id}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...product,
              stockQuantity: String(targetStock),
              marketplaceFeatured: true,
            }),
          },
        );
        const featureBody = await featureResponse.json();
        if (!featureResponse.ok) {
          throw new Error(
            featureBody.error ||
              localizedText(
                activeLocale,
                'O stock foi atualizado, mas não foi possível ativar o destaque.',
                'Stock was updated, but featured placement could not be enabled.',
              ),
          );
        }
      }

      toast.success(
        editing
          ? localizedText(
              activeLocale,
              'Produto atualizado.',
              'Product updated.',
            )
          : localizedText(activeLocale, 'Produto criado.', 'Product created.'),
      );
      setEditing(null);
      setProduct(emptyProduct);
      setStockAdjustmentReason('Ajuste manual de stock');
      setProductOpen(false);
      await loadProducts();
    } catch (error) {
      toast.error(
        productSaved
          ? localizedText(
              activeLocale,
              'O produto foi guardado. Confirma o ajuste de stock e volta a tentar; o stock só muda através do registo auditável.',
              'Product details were saved. Review the stock adjustment and retry; stock only changes through the audited flow.',
            )
          : error instanceof Error
            ? error.message
            : localizedText(
                activeLocale,
                'Não foi possível guardar o produto.',
                'Could not save the product.',
              ),
      );
    } finally {
      setSaving(false);
    }
  }

  async function archiveProduct(item: Product) {
    const confirmed = await confirm({
      title: localizedText(
        activeLocale,
        'Arquivar produto?',
        'Archive product?',
      ),
      description: localizedText(
        activeLocale,
        `“${item.name}” deixará de aparecer na loja. O histórico da encomenda será preservado.`,
        `“${item.name}” will no longer appear in the store. Order history will be preserved.`,
      ),
      confirmLabel: localizedText(
        activeLocale,
        'Arquivar produto',
        'Archive product',
      ),
      destructive: true,
    });
    if (!confirmed) return;
    try {
      const response = await fetch(
        `/api/marketplace/manage/products/${item.id}`,
        { method: 'DELETE' },
      );
      const json = await response.json();
      if (!response.ok)
        throw new Error(
          localizedText(
            activeLocale,
            'Não foi possível arquivar o produto.',
            'Could not archive the product.',
          ),
        );
      toast.success(
        localizedText(activeLocale, 'Produto arquivado.', 'Product archived.'),
      );
      await loadProducts();
    } catch {
      toast.error(
        localizedText(
          activeLocale,
          'Não foi possível arquivar o produto.',
          'Could not archive the product.',
        ),
      );
    }
  }

  async function advanceOrder(order: Order) {
    const next = nextStatus(order.status);
    if (!next || orderBusy) return;
    setOrderBusy(order.id);
    try {
      const response = await fetch(`/api/marketplace/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: next }),
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(
          localizedText(
            activeLocale,
            'Não foi possível atualizar a encomenda.',
            'Could not update the order.',
          ),
        );
      toast.success(
        localizedText(
          activeLocale,
          `Encomenda ${statusLabel(next, activeLocale).toLowerCase()}.`,
          `Order ${statusLabel(next, activeLocale).toLowerCase()}.`,
        ),
      );
      await loadOrders();
    } catch {
      toast.error(
        localizedText(
          activeLocale,
          'Não foi possível atualizar a encomenda.',
          'Could not update the order.',
        ),
      );
    } finally {
      setOrderBusy(null);
    }
  }

  async function cancelOrder(order: Order) {
    if (
      order.status === 'cancelled' ||
      ['completed', 'delivered', 'shipped'].includes(order.status)
    )
      return;
    const confirmed = await confirm({
      title: localizedText(
        activeLocale,
        'Cancelar encomenda?',
        'Cancel order?',
      ),
      description: localizedText(
        activeLocale,
        `A encomenda de ${order.customer_name} será marcada como cancelada. Esta ação deve ser usada apenas quando a encomenda não vai avançar.`,
        `The order for ${order.customer_name} will be marked as cancelled. Only use this action if the order will not proceed.`,
      ),
      confirmLabel: localizedText(
        activeLocale,
        'Cancelar encomenda',
        'Cancel order',
      ),
      destructive: true,
    });
    if (!confirmed) return;
    setOrderBusy(order.id);
    try {
      const response = await fetch(`/api/marketplace/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'cancelled' }),
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(
          localizedText(
            activeLocale,
            'Não foi possível cancelar a encomenda.',
            'Could not cancel the order.',
          ),
        );
      toast.success(
        localizedText(activeLocale, 'Encomenda cancelada.', 'Order cancelled.'),
      );
      await loadOrders();
    } catch {
      toast.error(
        localizedText(
          activeLocale,
          'Não foi possível cancelar a encomenda.',
          'Could not cancel the order.',
        ),
      );
    } finally {
      setOrderBusy(null);
    }
  }

  if (accessLoading || loading) {
    return <SilentraLoading variant="dashboard" />;
  }

  if (!allowed) {
    return (
      <div className="min-h-screen bg-zinc-950 px-4 py-16 text-zinc-100">
        <Card>
          <CardContent className="py-16 text-center">
            <Package className="mx-auto size-8 text-emerald-400" />
            <h1 className="mt-4 text-2xl font-semibold">
              {localizedText(
                activeLocale,
                'Loja Enterprise',
                'Enterprise store',
              )}
            </h1>
            <p className="mt-2 text-zinc-500">
              {localizedText(
                activeLocale,
                'A loja e o POS fazem parte do módulo Enterprise.',
                'The store and POS are part of the Enterprise module.',
              )}
            </p>
            <Button className="mt-5" asChild>
              <Link href="/dashboard/billing">
                {localizedText(activeLocale, 'Ver planos', 'View plans')}
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 px-4 py-8 text-zinc-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-7">
        <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Link
              href="/dashboard/pos"
              className="inline-flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-100"
            >
              <ArrowLeft className="size-4" />
              {localizedText(activeLocale, 'Voltar ao POS', 'Back to POS')}
            </Link>
            <div className="mt-5 flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-300">
                <ShoppingBag className="size-5" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">
                  POS · Loja
                </p>
                <h1 className="text-3xl font-semibold tracking-tight">
                  {localizedText(
                    activeLocale,
                    'Centro de vendas',
                    'Sales centre',
                  )}
                </h1>
              </div>
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-500">
              {localizedText(
                activeLocale,
                'Gere anúncios, stock e encomendas num fluxo de marketplace. A experiência pública usa o mesmo catálogo e stock do POS.',
                'Manage listings, inventory and orders in one marketplace workflow. The public store uses the same catalogue and stock as the POS.',
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            {locations.length > 0 ? (
              <label className="grid min-w-[210px] gap-1 text-xs text-zinc-400">
                {localizedText(activeLocale, 'Localização', 'Location')}
                <select
                  value={selectedLocationId}
                  onChange={(event) =>
                    setSelectedLocationId(event.target.value)
                  }
                  className="min-h-11 rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white"
                >
                  <option value="">
                    {localizedText(
                      activeLocale,
                      'Todas as localizações',
                      'All locations',
                    )}
                  </option>
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <Button variant="outline" onClick={() => void loadAll()}>
              <RefreshCcw className="mr-2 size-4" />
              {localizedText(activeLocale, 'Atualizar', 'Refresh')}
            </Button>
            <Button onClick={openCreate}>
              <Plus className="mr-2 size-4" />
              {localizedText(activeLocale, 'Novo produto', 'New product')}
            </Button>
          </div>
        </header>

        <section className="grid gap-3 sm:grid-cols-3">
          {[
            {
              label: localizedText(
                activeLocale,
                'Produtos publicados',
                'Published products',
              ),
              value: publishedProducts,
              note: localizedText(
                activeLocale,
                'Visíveis na loja pública',
                'Visible in the public store',
              ),
            },
            {
              label: localizedText(
                activeLocale,
                'Encomendas em curso',
                'Active orders',
              ),
              value: pendingOrders,
              note: localizedText(
                activeLocale,
                'Ainda precisam de ação',
                'Require action',
              ),
            },
            {
              label: localizedText(
                activeLocale,
                'Produtos no catálogo',
                'Catalogue products',
              ),
              value: products.length,
              note: localizedText(
                activeLocale,
                'Inclui arquivados',
                'Includes archived items',
              ),
            },
          ].map((metric) => (
            <Card
              key={metric.label}
              className="border-white/10 bg-white/[0.025]"
            >
              <CardContent className="p-5">
                <p className="text-[11px] uppercase tracking-[0.16em] text-zinc-600">
                  {metric.label}
                </p>
                <p className="mt-2 text-2xl font-semibold text-white">
                  {metric.value}
                </p>
                <p className="mt-1 text-xs text-zinc-500">{metric.note}</p>
              </CardContent>
            </Card>
          ))}
        </section>

        <div className="flex gap-2 border-b border-white/10">
          <button
            type="button"
            onClick={() => setTab('products')}
            className={`min-h-11 border-b-2 px-2 text-sm font-semibold ${tab === 'products' ? 'border-emerald-400 text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300'}`}
          >
            {localizedText(activeLocale, 'Produtos', 'Products')}
          </button>
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`min-h-11 border-b-2 px-2 text-sm font-semibold ${tab === 'orders' ? 'border-emerald-400 text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300'}`}
          >
            {localizedText(activeLocale, 'Encomendas', 'Orders')}
            {pendingOrders > 0 ? ` · ${pendingOrders}` : ''}
          </button>
        </div>

        {tab === 'products' ? (
          <section className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="relative block max-w-xl flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-600"
                  aria-hidden="true"
                />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={localizedText(
                    activeLocale,
                    'Pesquisar produto, categoria ou SKU...',
                    'Search product, category or SKU...',
                  )}
                  className="h-11 border-white/10 bg-white/[0.03] pl-9"
                  aria-label={localizedText(
                    activeLocale,
                    'Pesquisar produtos',
                    'Search products',
                  )}
                />
              </label>
              <button
                type="button"
                onClick={() => setShowInactive((value) => !value)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-3 text-sm text-zinc-400 hover:bg-white/[0.04]"
              >
                {showInactive ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
                {showInactive
                  ? localizedText(
                      activeLocale,
                      'Ocultar arquivados',
                      'Hide archived',
                    )
                  : localizedText(
                      activeLocale,
                      'Mostrar arquivados',
                      'Show archived',
                    )}
              </button>
            </div>
            {filteredProducts.length === 0 ? (
              <Card>
                <CardContent className="py-16 text-center">
                  <Boxes className="mx-auto size-8 text-zinc-700" />
                  <p className="mt-4 text-sm text-zinc-500">
                    {localizedText(
                      activeLocale,
                      'Não existem produtos neste filtro.',
                      'No products match this filter.',
                    )}
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {filteredProducts.map((item) => (
                  <Card
                    key={item.id}
                    className="group overflow-hidden border-white/10 bg-white/[0.025]"
                  >
                    <div className="relative aspect-square overflow-hidden bg-white/[0.02]">
                      {item.image_url ? (
                        <div
                          className="absolute inset-0 bg-cover bg-center transition duration-300 ease-out group-hover:scale-105"
                          style={{ backgroundImage: `url(${item.image_url})` }}
                          role="img"
                          aria-label={item.name}
                        />
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <ImagePlus className="size-8 text-zinc-700" />
                        </div>
                      )}
                      <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                        {item.marketplace_visible && item.active ? (
                          <span className="rounded-full bg-emerald-400/15 px-2 py-1 text-[10px] font-semibold text-emerald-300">
                            {localizedText(
                              activeLocale,
                              'Publicado',
                              'Published',
                            )}
                          </span>
                        ) : (
                          <span className="rounded-full bg-black/50 px-2 py-1 text-[10px] font-semibold text-zinc-400">
                            {localizedText(activeLocale, 'Oculto', 'Hidden')}
                          </span>
                        )}
                        {item.marketplace_featured && (
                          <span className="rounded-full bg-amber-300/15 px-2 py-1 text-[10px] font-semibold text-amber-200">
                            {localizedText(
                              activeLocale,
                              'Destaque',
                              'Featured',
                            )}
                          </span>
                        )}
                      </div>
                      <div className="absolute bottom-3 left-3 rounded-full border border-white/10 bg-zinc-950/80 px-2.5 py-1 text-[10px] text-zinc-300 backdrop-blur">
                        {item.stock_quantity}{' '}
                        {localizedText(activeLocale, 'em stock', 'in stock')}
                      </div>
                    </div>
                    <CardContent className="space-y-4 p-4">
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-[0.14em] text-zinc-600">
                          {item.category ||
                            localizedText(activeLocale, 'Produto', 'Product')}
                        </p>
                        <h2 className="mt-1 truncate font-semibold text-white">
                          {item.name}
                        </h2>
                        <p className="mt-1 line-clamp-2 min-h-10 text-xs leading-5 text-zinc-500">
                          {item.description ||
                            localizedText(
                              activeLocale,
                              'Sem descrição.',
                              'No description.',
                            )}
                        </p>
                      </div>
                      <div className="flex items-end justify-between gap-3">
                        <div>
                          <p className="text-lg font-semibold">
                            {money(item.unit_price, activeLocale)}
                          </p>
                          {item.compare_at_price != null && (
                            <p className="text-[11px] text-zinc-600 line-through">
                              {money(item.compare_at_price, activeLocale)}
                            </p>
                          )}
                        </div>
                        <Button
                          size="icon"
                          variant="outline"
                          onClick={() => openEdit(item)}
                          aria-label={localizedText(
                            activeLocale,
                            `Editar ${item.name}`,
                            `Edit ${item.name}`,
                          )}
                        >
                          <Pencil className="size-4" />
                        </Button>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          className="flex-1"
                          onClick={() => openEdit(item)}
                        >
                          {localizedText(activeLocale, 'Editar', 'Edit')}
                        </Button>
                        {item.active ? (
                          <Button
                            variant="ghost"
                            onClick={() => void archiveProduct(item)}
                            aria-label={localizedText(
                              activeLocale,
                              `Arquivar ${item.name}`,
                              `Archive ${item.name}`,
                            )}
                          >
                            {localizedText(activeLocale, 'Arquivar', 'Archive')}
                          </Button>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="space-y-4">
            {orders.length === 0 ? (
              <Card>
                <CardContent className="py-16 text-center">
                  <Package className="mx-auto size-8 text-zinc-700" />
                  <p className="mt-4 text-sm text-zinc-500">
                    {localizedText(
                      activeLocale,
                      'Ainda não existem encomendas.',
                      'There are no orders yet.',
                    )}
                  </p>
                </CardContent>
              </Card>
            ) : (
              orders.map((order) => {
                const next = nextStatus(order.status);
                const busy = orderBusy === order.id;
                return (
                  <Card
                    key={order.id}
                    className="border-white/10 bg-white/[0.025]"
                  >
                    <CardContent className="p-5 sm:p-6">
                      <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
                              {statusLabel(order.status, activeLocale)}
                            </span>
                            <span className="font-mono text-xs text-zinc-600">
                              #{order.id.slice(0, 8)}
                            </span>
                          </div>
                          <h2 className="mt-2 text-lg font-semibold text-white">
                            {order.customer_name}
                          </h2>
                          <p className="mt-1 text-xs text-zinc-500">
                            {order.customer_email} · {order.customer_phone}
                          </p>
                          <p className="mt-2 text-xs text-zinc-500">
                            {new Date(order.created_at).toLocaleString(
                              activeLocale === 'en' ? 'en-GB' : 'pt-PT',
                            )}{' '}
                            ·{' '}
                            {order.fulfillment_method === 'delivery'
                              ? localizedText(
                                  activeLocale,
                                  'Entrega',
                                  'Delivery',
                                )
                              : localizedText(
                                  activeLocale,
                                  'Levantamento',
                                  'Collection',
                                )}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {next && (
                            <Button
                              onClick={() => void advanceOrder(order)}
                              disabled={busy}
                            >
                              <Check className="mr-2 size-4" />
                              {localizedText(
                                activeLocale,
                                `Avançar para ${statusLabel(next, activeLocale)}`,
                                `Move to ${statusLabel(next, activeLocale)}`,
                              )}
                            </Button>
                          )}
                          {order.status !== 'cancelled' &&
                            !['completed', 'delivered', 'shipped'].includes(
                              order.status,
                            ) && (
                              <Button
                                variant="outline"
                                onClick={() => void cancelOrder(order)}
                                disabled={busy}
                              >
                                Cancelar
                              </Button>
                            )}
                        </div>
                      </div>
                      <div className="mt-5 grid gap-3 lg:grid-cols-[1fr_auto]">
                        <div className="grid gap-2 sm:grid-cols-2">
                          {order.marketplace_order_items.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] p-3"
                            >
                              <div>
                                <p className="text-sm font-medium">
                                  {item.product_name}
                                </p>
                                <p className="text-xs text-zinc-500">
                                  {item.quantity} ×{' '}
                                  {money(item.unit_price, activeLocale)}
                                </p>
                              </div>
                              <p className="text-sm font-semibold">
                                {money(item.total, activeLocale)}
                              </p>
                            </div>
                          ))}
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 lg:min-w-44">
                          <p className="text-xs text-zinc-500">
                            {localizedText(activeLocale, 'Total', 'Total')}
                          </p>
                          <p className="mt-1 text-2xl font-semibold">
                            {money(order.total, activeLocale)}
                          </p>
                          <div className="mt-3 flex items-center gap-2 text-xs text-zinc-500">
                            {order.fulfillment_method === 'delivery' ? (
                              <Truck className="size-4" />
                            ) : (
                              <Package className="size-4" />
                            )}
                            {order.fulfillment_method === 'delivery'
                              ? `${order.shipping_postal_code ?? ''} ${order.shipping_city ?? ''}`
                              : localizedText(
                                  activeLocale,
                                  'Levantamento na barbearia',
                                  'Collection at the barbershop',
                                )}
                          </div>
                        </div>
                      </div>
                      {order.notes && (
                        <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-zinc-400">
                          <strong className="text-zinc-200">
                            {localizedText(activeLocale, 'Nota:', 'Note:')}
                          </strong>{' '}
                          {order.notes}
                        </div>
                      )}
                      {order.marketplace_order_events &&
                        order.marketplace_order_events.length > 0 && (
                          <div className="mt-5 border-t border-white/10 pt-4">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-600">
                              {localizedText(
                                activeLocale,
                                'Histórico',
                                'History',
                              )}
                            </p>
                            <div className="mt-3 space-y-2">
                              {order.marketplace_order_events
                                .slice(-4)
                                .map((event) => (
                                  <div
                                    key={event.id}
                                    className="flex items-center justify-between gap-3 text-xs"
                                  >
                                    <span className="text-zinc-400">
                                      {event.customer_message ||
                                        `${event.previous_status ? statusLabel(event.previous_status, activeLocale) + ' → ' : ''}${statusLabel(event.new_status, activeLocale)}`}
                                    </span>
                                    <span className="shrink-0 text-zinc-700">
                                      {new Date(
                                        event.created_at,
                                      ).toLocaleString(
                                        activeLocale === 'en'
                                          ? 'en-GB'
                                          : 'pt-PT',
                                      )}
                                    </span>
                                  </div>
                                ))}
                            </div>
                          </div>
                        )}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </section>
        )}

        {productOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
            <button
              type="button"
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
              onClick={() => !saving && setProductOpen(false)}
              aria-label={localizedText(activeLocale, 'Fechar', 'Close')}
            />
            <form
              onSubmit={saveProduct}
              className="relative max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-white/10 bg-zinc-950 p-5 shadow-2xl sm:rounded-3xl sm:p-7"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-400">
                    {editing
                      ? localizedText(
                          activeLocale,
                          'Editar anúncio',
                          'Edit listing',
                        )
                      : localizedText(
                          activeLocale,
                          'Novo anúncio',
                          'New listing',
                        )}
                  </p>
                  <h2 className="mt-1 text-2xl font-semibold text-white">
                    {editing
                      ? editing.name
                      : localizedText(
                          activeLocale,
                          'Publicar produto',
                          'Publish product',
                        )}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => !saving && setProductOpen(false)}
                  className="rounded-xl px-3 py-2 text-zinc-500 hover:bg-white/5 hover:text-white"
                >
                  {localizedText(activeLocale, 'Fechar', 'Close')}
                </button>
              </div>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {locations.length > 0 ? (
                  <label className="grid gap-1.5 sm:col-span-2">
                    <span className="text-xs font-medium text-zinc-300">
                      {localizedText(
                        activeLocale,
                        'Localização do stock *',
                        'Stock location *',
                      )}
                    </span>
                    <select
                      required
                      value={product.locationId}
                      onChange={(event) =>
                        setProduct({
                          ...product,
                          locationId: event.target.value,
                        })
                      }
                      disabled={Boolean(editing?.location_id)}
                      className="min-h-11 rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white disabled:opacity-70"
                    >
                      <option value="">
                        {localizedText(
                          activeLocale,
                          'Seleciona uma localização',
                          'Select a location',
                        )}
                      </option>
                      {locations.map((location) => (
                        <option key={location.id} value={location.id}>
                          {location.name}
                        </option>
                      ))}
                    </select>
                    {editing?.location_id ? (
                      <span className="text-xs text-zinc-500">
                        {localizedText(
                          activeLocale,
                          'A localização não pode ser alterada numa edição. Transfere o stock entre localizações.',
                          'Location cannot be changed while editing. Use a stock transfer instead.',
                        )}
                      </span>
                    ) : null}
                  </label>
                ) : null}
                <label className="grid gap-1.5 sm:col-span-2">
                  <span className="text-xs font-medium text-zinc-300">
                    {localizedText(activeLocale, 'Nome *', 'Name *')}
                  </span>
                  <Input
                    required
                    value={product.name}
                    onChange={(e) =>
                      setProduct({ ...product, name: e.target.value })
                    }
                  />
                </label>
                <label className="grid gap-1.5 sm:col-span-2">
                  <span className="text-xs font-medium text-zinc-300">
                    {localizedText(activeLocale, 'Descrição', 'Description')}
                  </span>
                  <textarea
                    value={product.description}
                    onChange={(e) =>
                      setProduct({ ...product, description: e.target.value })
                    }
                    className="min-h-24 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-white outline-none focus:border-emerald-400/40"
                  />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-xs font-medium text-zinc-300">
                    {localizedText(activeLocale, 'Categoria', 'Category')}
                  </span>
                  <Input
                    value={product.category}
                    onChange={(e) =>
                      setProduct({ ...product, category: e.target.value })
                    }
                  />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-xs font-medium text-zinc-300">
                    {localizedText(activeLocale, 'SKU', 'SKU')}
                  </span>
                  <Input
                    value={product.sku}
                    onChange={(e) =>
                      setProduct({ ...product, sku: e.target.value })
                    }
                  />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-xs font-medium text-zinc-300">
                    {localizedText(activeLocale, 'Preço *', 'Price *')}
                  </span>
                  <Input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={product.unitPrice}
                    onChange={(e) =>
                      setProduct({ ...product, unitPrice: e.target.value })
                    }
                  />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-xs font-medium text-zinc-300">
                    {localizedText(
                      activeLocale,
                      'Preço anterior',
                      'Previous price',
                    )}
                  </span>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={product.compareAtPrice}
                    onChange={(e) =>
                      setProduct({ ...product, compareAtPrice: e.target.value })
                    }
                  />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-xs font-medium text-zinc-300">
                    {localizedText(activeLocale, 'Stock *', 'Stock *')}
                  </span>
                  <Input
                    required
                    type="number"
                    min="0"
                    step="0.001"
                    value={product.stockQuantity}
                    onChange={(e) =>
                      setProduct({
                        ...product,
                        stockQuantity: e.target.value,
                        marketplaceFeatured:
                          Number(e.target.value) > 0 &&
                          product.marketplaceFeatured,
                      })
                    }
                  />
                </label>
                {locations.length > 0 ? (
                  <label className="grid gap-1.5 sm:col-span-2">
                    <span className="text-xs font-medium text-zinc-300">
                      {localizedText(
                        activeLocale,
                        'Motivo do ajuste de stock',
                        'Stock adjustment reason',
                      )}
                    </span>
                    <Input
                      value={stockAdjustmentReason}
                      maxLength={300}
                      onChange={(e) => setStockAdjustmentReason(e.target.value)}
                      placeholder={localizedText(
                        activeLocale,
                        'Reposição, quebra, correção de inventário…',
                        'Restock, damage, inventory correction…',
                      )}
                    />
                  </label>
                ) : null}
                <label className="grid gap-1.5">
                  <span className="text-xs font-medium text-zinc-300">
                    {localizedText(
                      activeLocale,
                      'Aviso de stock baixo',
                      'Low-stock alert',
                    )}
                  </span>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={product.lowStockThreshold}
                    onChange={(e) =>
                      setProduct({
                        ...product,
                        lowStockThreshold: e.target.value,
                      })
                    }
                  />
                </label>
                <label className="grid gap-1.5 sm:col-span-2">
                  <span className="text-xs font-medium text-zinc-300">
                    {localizedText(activeLocale, 'Imagem (URL)', 'Image URL')}
                  </span>
                  <Input
                    type="url"
                    placeholder="https://..."
                    value={product.imageUrl}
                    onChange={(e) =>
                      setProduct({ ...product, imageUrl: e.target.value })
                    }
                  />
                </label>
                <label className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-3 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={product.marketplaceVisible}
                    onChange={(e) =>
                      setProduct({
                        ...product,
                        marketplaceVisible: e.target.checked,
                        marketplaceFeatured:
                          e.target.checked && product.marketplaceFeatured,
                      })
                    }
                    className="size-4 accent-emerald-400"
                  />
                  <span>
                    <strong className="block text-sm text-white">
                      {localizedText(
                        activeLocale,
                        'Publicar na loja online',
                        'Publish to online store',
                      )}
                    </strong>
                    <span className="text-xs text-zinc-500">
                      {localizedText(
                        activeLocale,
                        'O produto aparece no marketplace quando existe stock.',
                        'The product appears in the marketplace when stock is available.',
                      )}
                    </span>
                  </span>
                </label>
                <label className="flex items-center gap-3 rounded-2xl border border-amber-300/15 bg-amber-300/[0.035] p-3 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={product.marketplaceFeatured}
                    disabled={
                      plan !== 'enterprise' ||
                      !product.marketplaceVisible ||
                      Number(product.stockQuantity) <= 0 ||
                      Boolean(
                        editing?.marketplace_published_at &&
                        Date.now() >=
                          Date.parse(editing.marketplace_published_at) +
                            3 * 24 * 60 * 60 * 1000,
                      )
                    }
                    onChange={(e) =>
                      setProduct({
                        ...product,
                        marketplaceFeatured: e.target.checked,
                      })
                    }
                    className="size-4 accent-amber-300 disabled:opacity-40"
                  />
                  <span>
                    <strong className="flex items-center gap-2 text-sm text-white">
                      {localizedText(
                        activeLocale,
                        'Destaque Enterprise · 3 dias',
                        'Enterprise featured · 3 days',
                      )}
                    </strong>
                    <span className="mt-1 block text-xs leading-5 text-zinc-500">
                      {plan !== 'enterprise'
                        ? localizedText(
                            activeLocale,
                            'Disponível exclusivamente no plano Enterprise.',
                            'Only available on the Enterprise plan.',
                          )
                        : !product.marketplaceVisible
                          ? localizedText(
                              activeLocale,
                              'Ativa primeiro a publicação online.',
                              'Enable online publishing first.',
                            )
                          : Number(product.stockQuantity) <= 0
                            ? localizedText(
                                activeLocale,
                                'O produto tem de estar ativo e ter stock disponível.',
                                'The product must be active and have stock available.',
                              )
                            : editing?.marketplace_published_at &&
                                Date.now() >=
                                  Date.parse(editing.marketplace_published_at) +
                                    3 * 24 * 60 * 60 * 1000
                              ? localizedText(
                                  activeLocale,
                                  'A janela de destaque deste produto já terminou.',
                                  'The featured period for this product has ended.',
                                )
                              : localizedText(
                                  activeLocale,
                                  'Coloca o produto em destaque até 3 dias após a primeira publicação.',
                                  'Feature the product for up to 3 days after its first publication.',
                                )}
                    </span>
                  </span>
                </label>
              </div>
              <div className="mt-7 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setProductOpen(false)}
                  disabled={saving}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? (
                    <Spinner className="mr-2 size-4" />
                  ) : (
                    <Check className="mr-2 size-4" />
                  )}
                  {saving
                    ? localizedText(activeLocale, 'A guardar…', 'Saving…')
                    : editing
                      ? localizedText(
                          activeLocale,
                          'Guardar alterações',
                          'Save changes',
                        )
                      : localizedText(
                          activeLocale,
                          'Publicar produto',
                          'Publish product',
                        )}
                </Button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
