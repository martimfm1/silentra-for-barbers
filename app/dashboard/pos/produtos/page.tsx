'use client';

import { FeaturePlanBadge } from '@/components/billing/FeaturePlanBadge';
import { useDashboardConfirm } from '@/components/dashboard/dashboard-confirm-provider';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  Image as ImageIcon,
  History,
  Package,
  Pencil,
  Plus,
  Search,
  Settings2,
  Star,
  Store,
  Trash2,
  Truck,
  CheckCircle2,
} from 'lucide-react';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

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
};
type Location = { id: string; name: string; slug: string };
type StockAdjustment = {
  id: string;
  location_id: string;
  product_id: string;
  previous_stock: number;
  quantity_delta: number;
  stock_after: number;
  reason: string;
  created_at: string;
  product?: { name: string; sku: string | null } | null;
  location?: { id: string; name: string } | null;
};
type SalesMode = 'physical_only' | 'physical_and_online';

type FormState = {
  locationId: string;
  name: string;
  description: string;
  category: string;
  imageUrl: string;
  sku: string;
  unitPrice: string;
  compareAtPrice: string;
  stockQuantity: string;
  lowStockThreshold: string;
  active: boolean;
  marketplaceVisible: boolean;
  marketplaceFeatured: boolean;
};

const EMPTY_FORM: FormState = {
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
  active: true,
  marketplaceVisible: false,
  marketplaceFeatured: false,
};
const money = (n: number, locale: 'pt' | 'en') =>
  new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    style: 'currency',
    currency: 'EUR',
  }).format(Number(n) || 0);

const localizedText = (locale: 'pt' | 'en', pt: string, en: string) =>
  locale === 'en' ? en : pt;

export default function MarketplaceProductsPage() {
  const { locale } = useLanguage();
  const activeLocale = locale === 'en' ? 'en' : 'pt';
  const confirm = useDashboardConfirm();
  const { hasFeature, loading: accessLoading } = useFeatureAccess();
  const allowed = hasFeature('pos');
  const [products, setProducts] = useState<Product[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [plan, setPlan] = useState('free');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [visibility, setVisibility] = useState('all');
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [stockAdjustmentReason, setStockAdjustmentReason] = useState(
    'Ajuste manual de stock',
  );
  const [stockAdjustments, setStockAdjustments] = useState<StockAdjustment[]>(
    [],
  );
  const [stockAdjustmentsLoading, setStockAdjustmentsLoading] = useState(false);
  const [salesMode, setSalesMode] = useState<SalesMode>('physical_only');

  async function load() {
    setLoading(true);
    try {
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
    } catch {
      toast.error(
        localizedText(
          activeLocale,
          'Erro ao carregar os produtos.',
          'Could not load products.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadSettings() {
    try {
      const response = await fetch('/api/marketplace/manage/settings', {
        cache: 'no-store',
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(
          localizedText(
            activeLocale,
            'Não foi possível carregar as definições.',
            'Could not load settings.',
          ),
        );
      setSalesMode(
        json.marketplaceSalesMode === 'physical_and_online'
          ? 'physical_and_online'
          : 'physical_only',
      );
    } catch {
      toast.error(
        localizedText(
          activeLocale,
          'Erro ao carregar as definições.',
          'Could not load settings.',
        ),
      );
    }
  }

  useEffect(() => {
    if (!accessLoading && allowed) void load();
  }, [accessLoading, allowed, locale, selectedLocationId]);

  useEffect(() => {
    if (!accessLoading && allowed) void loadSettings();
  }, [accessLoading, allowed, locale]);

  useEffect(() => {
    if (accessLoading || !allowed || locations.length === 0) {
      setStockAdjustments([]);
      setStockAdjustmentsLoading(false);
      return;
    }
    let cancelled = false;
    const loadAdjustments = async () => {
      setStockAdjustmentsLoading(true);
      try {
        const query = selectedLocationId
          ? `?locationId=${encodeURIComponent(selectedLocationId)}`
          : '';
        const response = await fetch(
          `/api/enterprise/inventory/adjustments${query}`,
          {
            cache: 'no-store',
          },
        );
        const json = await response.json();
        if (!response.ok || !Array.isArray(json.adjustments)) {
          throw new Error(
            json.error || 'Could not load stock adjustment history.',
          );
        }
        if (!cancelled)
          setStockAdjustments(json.adjustments as StockAdjustment[]);
      } catch {
        if (!cancelled) {
          setStockAdjustments([]);
          toast.error(
            localizedText(
              activeLocale,
              'Não foi possível carregar o histórico de stock.',
              'Could not load stock adjustment history.',
            ),
          );
        }
      } finally {
        if (!cancelled) setStockAdjustmentsLoading(false);
      }
    };
    void loadAdjustments();
    return () => {
      cancelled = true;
    };
  }, [
    accessLoading,
    allowed,
    locations.length,
    selectedLocationId,
    activeLocale,
    products,
  ]);

  const boostWindowOpen =
    !editing?.marketplace_published_at ||
    (Number.isFinite(Date.parse(editing.marketplace_published_at)) &&
      Date.now() <
        Date.parse(editing.marketplace_published_at) + 3 * 24 * 60 * 60 * 1000);
  const canToggleBoost =
    plan === 'enterprise' &&
    boostWindowOpen &&
    form.marketplaceVisible &&
    form.active &&
    Number(form.stockQuantity) > 0;
  const boostHint =
    plan !== 'enterprise'
      ? localizedText(
          activeLocale,
          'O destaque está disponível exclusivamente no plano Enterprise.',
          'Featured placement is only available on the Enterprise plan.',
        )
      : !form.marketplaceVisible
        ? localizedText(
            activeLocale,
            'Ativa primeiro a publicação online.',
            'Enable online publishing first.',
          )
        : !form.active || Number(form.stockQuantity) <= 0
          ? localizedText(
              activeLocale,
              'O produto tem de estar ativo e ter stock disponível.',
              'The product must be active and have stock available.',
            )
          : !boostWindowOpen
            ? localizedText(
                activeLocale,
                'A janela de destaque deste produto já terminou.',
                'The featured period for this product has ended.',
              )
            : localizedText(
                activeLocale,
                'O produto fica em destaque até 3 dias após a primeira publicação.',
                'The product can be featured for up to 3 days after first publication.',
              );

  const categories = useMemo(
    () =>
      [
        ...new Set(
          products
            .map((product) => product.category)
            .filter(Boolean) as string[],
        ),
      ].sort(),
    [products],
  );
  const filtered = useMemo(() => {
    const term = search
      .trim()
      .toLocaleLowerCase(activeLocale === 'en' ? 'en-GB' : 'pt-PT');
    return products.filter((product) => {
      const text =
        `${product.name} ${product.description ?? ''} ${product.sku ?? ''}`.toLocaleLowerCase(
          'pt-PT',
        );
      return (
        (!term || text.includes(term)) &&
        (category === 'all' || product.category === category) &&
        (visibility === 'all' ||
          (visibility === 'published'
            ? product.marketplace_visible
            : !product.marketplace_visible))
      );
    });
  }, [products, search, category, visibility, activeLocale]);

  async function saveSalesMode(next: SalesMode) {
    if (settingsSaving) return;
    setSettingsSaving(true);
    try {
      const response = await fetch('/api/marketplace/manage/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ marketplaceSalesMode: next }),
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(
          localizedText(
            activeLocale,
            'Não foi possível guardar as definições.',
            'Could not save settings.',
          ),
        );
      setSalesMode(next);
      toast.success(
        next === 'physical_and_online'
          ? localizedText(
              activeLocale,
              'Vendas online ativadas.',
              'Online sales enabled.',
            )
          : localizedText(
              activeLocale,
              'Marketplace online desativado.',
              'Online marketplace disabled.',
            ),
      );
    } catch {
      toast.error(
        localizedText(
          activeLocale,
          'Erro ao guardar as definições.',
          'Could not save settings.',
        ),
      );
    } finally {
      setSettingsSaving(false);
    }
  }

  function startCreate() {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      locationId:
        selectedLocationId || (locations.length === 1 ? locations[0].id : ''),
    });
    setStockAdjustmentReason('Stock inicial');
    setFormOpen(true);
  }
  function startEdit(product: Product) {
    setEditing(product);
    setForm({
      locationId: product.location_id ?? '',
      name: product.name,
      description: product.description ?? '',
      category: product.category ?? '',
      imageUrl: product.image_url ?? '',
      sku: product.sku ?? '',
      unitPrice: String(product.unit_price),
      compareAtPrice:
        product.compare_at_price == null
          ? ''
          : String(product.compare_at_price),
      stockQuantity: String(product.stock_quantity),
      lowStockThreshold: String(product.low_stock_threshold),
      active: product.active,
      marketplaceVisible: product.marketplace_visible,
      marketplaceFeatured: product.marketplace_featured,
    });
    setStockAdjustmentReason(
      product.location_id
        ? 'Ajuste manual de stock'
        : 'Atribuição inicial de localização',
    );
    setFormOpen(true);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (locations.length > 0 && !form.locationId) {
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
    const targetStock = Number(form.stockQuantity || 0);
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
        ...form,
        stockQuantity: hasLocationContext
          ? String(previousStock)
          : form.stockQuantity,
        marketplaceFeatured:
          stockNeedsAdjustment && targetStock > 0 && form.marketplaceFeatured
            ? false
            : form.marketplaceFeatured,
      };
      if (!editing && hasLocationContext) {
        productPayload.stockQuantity = '0';
        productPayload.marketplaceFeatured = false;
      }

      const url = editing
        ? `/api/marketplace/manage/products/${editing.id}`
        : '/api/marketplace/manage/products';
      const response = await fetch(url, {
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
              locationId: form.locationId,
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

      if (stockNeedsAdjustment && targetStock > 0 && form.marketplaceFeatured) {
        const featureResponse = await fetch(
          `/api/marketplace/manage/products/${savedProduct.id}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...form,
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
      setForm(EMPTY_FORM);
      setStockAdjustmentReason('Ajuste manual de stock');
      setFormOpen(false);
      await load();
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
                'Erro ao guardar o produto.',
                'Could not save the product.',
              ),
      );
    } finally {
      setSaving(false);
    }
  }

  async function archive(product: Product) {
    const confirmed = await confirm({
      title: localizedText(
        activeLocale,
        'Arquivar produto?',
        'Archive product?',
      ),
      description: localizedText(
        activeLocale,
        `“${product.name}” deixará de estar disponível para venda. Os registos anteriores serão mantidos.`,
        `“${product.name}” will no longer be available for sale. Previous records will be retained.`,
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
        `/api/marketplace/manage/products/${product.id}`,
        { method: 'DELETE' },
      );
      const json = await response.json();
      if (!response.ok)
        throw new Error(
          localizedText(
            activeLocale,
            'Não foi possível arquivar.',
            'Could not archive the product.',
          ),
        );
      toast.success(
        localizedText(activeLocale, 'Produto arquivado.', 'Product archived.'),
      );
      await load();
    } catch {
      toast.error(
        localizedText(
          activeLocale,
          'Erro ao arquivar.',
          'Could not archive the product.',
        ),
      );
    }
  }

  if (accessLoading || loading)
    return (
      <div className="min-h-screen bg-zinc-950 p-6 text-zinc-100">
        <div className="mx-auto max-w-6xl animate-pulse space-y-4">
          <div className="h-20 rounded-2xl bg-white/5" />
          <div className="h-28 rounded-2xl bg-white/5" />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-72 rounded-3xl bg-white/5" />
            ))}
          </div>
        </div>
      </div>
    );
  if (!allowed)
    return (
      <div className="min-h-screen bg-zinc-950 p-6 text-zinc-100">
        <div className="mx-auto max-w-xl rounded-3xl border border-white/10 bg-white/[0.03] p-10 text-center">
          <Package className="mx-auto size-8 text-emerald-300" />
          <h1 className="mt-4 text-2xl font-semibold">
            {localizedText(
              activeLocale,
              'Produtos e vendas',
              'Products and sales',
            )}
          </h1>
          <p className="mt-2 text-sm text-zinc-500">
            {localizedText(
              activeLocale,
              'Esta área faz parte do módulo de vendas.',
              'This section is part of the sales module.',
            )}
          </p>
          <Button asChild className="mt-5">
            <Link href="/dashboard/billing">
              {localizedText(activeLocale, 'Ver plano', 'View plan')}
            </Link>
          </Button>
        </div>
      </div>
    );

  const published = products.filter(
    (product) => product.marketplace_visible && product.active,
  ).length;
  const lowStock = products.filter(
    (product) =>
      product.active && product.stock_quantity <= product.low_stock_threshold,
  ).length;
  const stockUnits = products.reduce(
    (sum, product) => sum + Number(product.stock_quantity),
    0,
  );

  return (
    <div className="min-h-screen px-4 py-8 text-zinc-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Link
              href="/dashboard/pos"
              className="inline-flex min-h-10 items-center gap-2 text-sm text-zinc-500 hover:text-white"
            >
              ←{' '}
              {localizedText(
                activeLocale,
                'Voltar ao ponto de venda',
                'Back to point of sale',
              )}
            </Link>
            <div className="mt-5 flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-300">
                <Store className="size-5" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">
                  Vendas
                </p>
                <h1 className="text-3xl font-semibold tracking-tight">
                  {localizedText(activeLocale, 'Produtos', 'Products')}
                </h1>
              </div>
            </div>
            <p className="mt-2 max-w-2xl text-sm text-zinc-500">
              {localizedText(
                activeLocale,
                'Uma única fonte de verdade para o POS, stock e catálogo online.',
                'A single source of truth for the POS, stock and online catalogue.',
              )}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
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
            <Button variant="outline" asChild className="min-h-11">
              <Link href="/marketplace" target="_blank">
                {localizedText(
                  activeLocale,
                  'Ver marketplace',
                  'View marketplace',
                )}
              </Link>
            </Button>
            <Button
              onClick={startCreate}
              className="min-h-11 bg-zinc-50 text-zinc-950 hover:bg-white"
            >
              <Plus className="mr-2 size-4" />
              Novo produto
            </Button>
          </div>
        </header>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            icon={Package}
            label={localizedText(activeLocale, 'Produtos', 'Products')}
            value={String(products.length)}
            detail={localizedText(
              activeLocale,
              `${published} publicados`,
              `${published} published`,
            )}
          />
          <Metric
            icon={CheckCircle2}
            label="Online"
            value={
              salesMode === 'physical_and_online'
                ? localizedText(activeLocale, 'Ativo', 'Enabled')
                : localizedText(activeLocale, 'Desligado', 'Disabled')
            }
            detail={
              salesMode === 'physical_and_online'
                ? localizedText(
                    activeLocale,
                    'Aceita encomendas online',
                    'Accepts online orders',
                  )
                : localizedText(
                    activeLocale,
                    'Só vendas físicas',
                    'In-person sales only',
                  )
            }
          />
          <Metric
            icon={Store}
            label={localizedText(activeLocale, 'Stock', 'Stock')}
            value={String(stockUnits)}
            detail={localizedText(
              activeLocale,
              'unidades em inventário',
              'units in inventory',
            )}
          />
          <Metric
            icon={Truck}
            label={localizedText(activeLocale, 'Stock baixo', 'Low stock')}
            value={String(lowStock)}
            detail={localizedText(
              activeLocale,
              'precisam de atenção',
              'need attention',
            )}
          />
        </div>

        <Card
          className={`overflow-hidden border ${salesMode === 'physical_and_online' ? 'border-emerald-400/20 bg-emerald-400/[0.035]' : 'border-white/10 bg-white/[0.02]'}`}
        >
          <CardContent className="p-5 sm:p-6">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex gap-4">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03]">
                  {salesMode === 'physical_and_online' ? (
                    <Truck className="size-5 text-emerald-300" />
                  ) : (
                    <Settings2 className="size-5 text-zinc-400" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500">
                    Canal de vendas
                  </p>
                  <h2 className="mt-1 text-base font-semibold">
                    Onde queres vender os teus produtos?
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-500">
                    Vendas físicas usam o POS. Ao ativares vendas online, os
                    produtos publicados aparecem no marketplace e os clientes
                    podem criar encomendas. A Silentra não trata de
                    transportadoras nem expedições.
                  </p>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:min-w-[430px]">
                <ModeButton
                  active={salesMode === 'physical_only'}
                  disabled={settingsSaving}
                  onClick={() => void saveSalesMode('physical_only')}
                  icon={Store}
                  title={localizedText(
                    activeLocale,
                    'Só físico',
                    'In-person only',
                  )}
                  description="POS / store"
                />
                <ModeButton
                  active={salesMode === 'physical_and_online'}
                  disabled={settingsSaving}
                  onClick={() => void saveSalesMode('physical_and_online')}
                  icon={Truck}
                  title={localizedText(
                    activeLocale,
                    'Físico + online',
                    'In-person + online',
                  )}
                  description="Marketplace + POS"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-white/10 bg-white/[0.02]">
          <CardContent className="p-3 sm:p-4">
            <div className="grid gap-3 lg:grid-cols-[1fr_auto_auto]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-600" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={localizedText(
                    activeLocale,
                    'Pesquisar nome, descrição ou SKU',
                    'Search name, description or SKU',
                  )}
                  className="min-h-11 border-white/10 bg-white/[0.03] pl-9"
                  aria-label={localizedText(
                    activeLocale,
                    'Pesquisar produtos',
                    'Search products',
                  )}
                />
              </div>
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                aria-label={localizedText(
                  activeLocale,
                  'Filtrar por categoria',
                  'Filter by category',
                )}
                className="min-h-11 rounded-xl border border-white/10 bg-zinc-950 px-3 text-sm"
              >
                <option value="all">
                  {localizedText(
                    activeLocale,
                    'Todas as categorias',
                    'All categories',
                  )}
                </option>
                {categories.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <select
                value={visibility}
                onChange={(event) => setVisibility(event.target.value)}
                aria-label={localizedText(
                  activeLocale,
                  'Filtrar por publicação',
                  'Filter by publication',
                )}
                className="min-h-11 rounded-xl border border-white/10 bg-zinc-950 px-3 text-sm"
              >
                <option value="all">
                  {localizedText(
                    activeLocale,
                    'Todos os produtos',
                    'All products',
                  )}
                </option>
                <option value="published">
                  {localizedText(
                    activeLocale,
                    'Publicados online',
                    'Published online',
                  )}
                </option>
                <option value="hidden">
                  {localizedText(
                    activeLocale,
                    'Não publicados',
                    'Not published',
                  )}
                </option>
              </select>
            </div>
          </CardContent>
        </Card>

        {locations.length > 0 ? (
          <Card className="border-white/10 bg-white/[0.02]">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <History className="size-4 text-zinc-400" />
                {localizedText(
                  activeLocale,
                  'Histórico de ajustes de stock',
                  'Stock adjustment history',
                )}
              </CardTitle>
              <p className="text-xs text-zinc-500">
                {localizedText(
                  activeLocale,
                  'Registos imutáveis de reposições, perdas e correções por localização.',
                  'Immutable records of restocks, losses and corrections by location.',
                )}
              </p>
            </CardHeader>
            <CardContent>
              {stockAdjustmentsLoading ? (
                <p
                  className="py-6 text-center text-sm text-zinc-500"
                  role="status"
                  aria-live="polite"
                >
                  {localizedText(
                    activeLocale,
                    'A carregar histórico…',
                    'Loading history…',
                  )}
                </p>
              ) : stockAdjustments.length === 0 ? (
                <p className="py-6 text-center text-sm text-zinc-500">
                  {localizedText(
                    activeLocale,
                    'Ainda não existem ajustes registados nesta seleção.',
                    'There are no recorded stock adjustments for this selection yet.',
                  )}
                </p>
              ) : (
                <div className="space-y-2">
                  {stockAdjustments.slice(0, 12).map((adjustment) => (
                    <article
                      key={adjustment.id}
                      className="grid gap-2 rounded-xl border border-white/[0.06] bg-white/[0.015] p-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] sm:items-center"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-200">
                          {adjustment.product?.name ||
                            localizedText(
                              activeLocale,
                              'Produto removido',
                              'Removed product',
                            )}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-zinc-500">
                          {adjustment.location?.name ||
                            locations.find(
                              (location) =>
                                location.id === adjustment.location_id,
                            )?.name ||
                            '—'}{' '}
                          · {adjustment.reason}
                        </p>
                      </div>
                      <p className="text-xs tabular-nums text-zinc-500">
                        {Number(adjustment.previous_stock).toLocaleString(
                          activeLocale === 'pt' ? 'pt-PT' : 'en-GB',
                          { maximumFractionDigits: 3 },
                        )}{' '}
                        →{' '}
                        {Number(adjustment.stock_after).toLocaleString(
                          activeLocale === 'pt' ? 'pt-PT' : 'en-GB',
                          { maximumFractionDigits: 3 },
                        )}{' '}
                        {localizedText(activeLocale, 'unidades', 'units')}
                      </p>
                      <div className="text-left sm:text-right">
                        <p
                          className={`text-sm font-semibold tabular-nums ${Number(adjustment.quantity_delta) >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}
                        >
                          {Number(adjustment.quantity_delta) > 0 ? '+' : ''}
                          {Number(adjustment.quantity_delta).toLocaleString(
                            activeLocale === 'pt' ? 'pt-PT' : 'en-GB',
                          )}
                        </p>
                        <p className="text-[10px] text-zinc-600">
                          {new Date(adjustment.created_at).toLocaleString(
                            activeLocale === 'pt' ? 'pt-PT' : 'en-GB',
                          )}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ) : null}

        <Dialog
          open={formOpen}
          onOpenChange={(open) => {
            setFormOpen(open);
            if (!open) {
              setEditing(null);
              setForm(EMPTY_FORM);
            }
          }}
        >
          <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto border-white/10 bg-zinc-950 p-3 text-zinc-100 sm:max-w-4xl sm:p-5">
            <DialogHeader className="sr-only">
              <DialogTitle>
                {editing
                  ? `${localizedText(activeLocale, 'Editar', 'Edit')} ${editing.name}`
                  : localizedText(activeLocale, 'Novo produto', 'New product')}
              </DialogTitle>
              <DialogDescription>
                {localizedText(
                  activeLocale,
                  'Define o nome, preço, stock e as opções de publicação do produto.',
                  'Set the product name, price, stock and publishing options.',
                )}
              </DialogDescription>
            </DialogHeader>
            {formOpen && (
              <Card className="border-emerald-400/15 bg-emerald-400/[0.025]">
                <CardHeader>
                  <CardTitle>
                    {editing
                      ? `${localizedText(activeLocale, 'Editar', 'Edit')} ${editing.name}`
                      : localizedText(
                          activeLocale,
                          'Novo produto',
                          'New product',
                        )}
                  </CardTitle>
                  <p className="text-sm text-zinc-500">
                    {localizedText(
                      activeLocale,
                      'Preenche a informação pública, preço, imagem e stock. O mesmo stock é usado no POS e no marketplace.',
                      'Enter public details, price, image and stock. The same stock is used by the POS and marketplace.',
                    )}
                  </p>
                </CardHeader>
                <CardContent>
                  <form onSubmit={save} className="grid gap-4 md:grid-cols-2">
                    {locations.length > 0 ? (
                      <label className="grid gap-1.5 md:col-span-2">
                        <span className="text-xs font-medium text-zinc-300">
                          {localizedText(
                            activeLocale,
                            'Localização do stock *',
                            'Stock location *',
                          )}
                        </span>
                        <select
                          required
                          value={form.locationId}
                          onChange={(event) =>
                            setForm({ ...form, locationId: event.target.value })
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
                    <label className="grid gap-1.5 md:col-span-2">
                      <span className="text-xs font-medium text-zinc-300">
                        {localizedText(activeLocale, 'Nome *', 'Name *')}
                      </span>
                      <Input
                        required
                        value={form.name}
                        onChange={(event) =>
                          setForm({ ...form, name: event.target.value })
                        }
                        placeholder="Pomada Matte 100ml"
                      />
                    </label>
                    <label className="grid gap-1.5 md:col-span-2">
                      <span className="text-xs font-medium text-zinc-300">
                        {localizedText(
                          activeLocale,
                          'Descrição',
                          'Description',
                        )}
                      </span>
                      <textarea
                        value={form.description}
                        onChange={(event) =>
                          setForm({ ...form, description: event.target.value })
                        }
                        className="min-h-24 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-white outline-none focus:border-emerald-400/40"
                        placeholder={localizedText(
                          activeLocale,
                          'Descrição curta e útil para o cliente.',
                          'A short, helpful description for customers.',
                        )}
                      />
                    </label>
                    <label className="grid gap-1.5">
                      <span className="text-xs font-medium text-zinc-300">
                        {localizedText(activeLocale, 'Categoria', 'Category')}
                      </span>
                      <Input
                        value={form.category}
                        onChange={(event) =>
                          setForm({ ...form, category: event.target.value })
                        }
                        placeholder={localizedText(
                          activeLocale,
                          'Cabelo',
                          'Hair',
                        )}
                      />
                    </label>
                    <label className="grid gap-1.5">
                      <span className="text-xs font-medium text-zinc-300">
                        {localizedText(activeLocale, 'SKU', 'SKU')}
                      </span>
                      <Input
                        value={form.sku}
                        onChange={(event) =>
                          setForm({ ...form, sku: event.target.value })
                        }
                        placeholder="Opcional"
                      />
                    </label>
                    <label className="grid gap-1.5">
                      <span className="text-xs font-medium text-zinc-300">
                        {localizedText(
                          activeLocale,
                          'Preço (€) *',
                          'Price (€) *',
                        )}
                      </span>
                      <Input
                        required
                        type="number"
                        min="0"
                        step="0.01"
                        value={form.unitPrice}
                        onChange={(event) =>
                          setForm({ ...form, unitPrice: event.target.value })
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
                        value={form.compareAtPrice}
                        onChange={(event) =>
                          setForm({
                            ...form,
                            compareAtPrice: event.target.value,
                          })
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
                        value={form.stockQuantity}
                        onChange={(event) =>
                          setForm({
                            ...form,
                            stockQuantity: event.target.value,
                            marketplaceFeatured:
                              Number(event.target.value) > 0 &&
                              form.marketplaceFeatured,
                          })
                        }
                      />
                    </label>
                    {locations.length > 0 ? (
                      <label className="grid gap-1.5 md:col-span-2">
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
                          onChange={(event) =>
                            setStockAdjustmentReason(event.target.value)
                          }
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
                          'Alerta de stock',
                          'Stock alert',
                        )}
                      </span>
                      <Input
                        type="number"
                        min="0"
                        step="1"
                        value={form.lowStockThreshold}
                        onChange={(event) =>
                          setForm({
                            ...form,
                            lowStockThreshold: event.target.value,
                          })
                        }
                      />
                    </label>
                    <label className="grid gap-1.5 md:col-span-2">
                      <span className="text-xs font-medium text-zinc-300">
                        {localizedText(
                          activeLocale,
                          'URL da imagem',
                          'Image URL',
                        )}
                      </span>
                      <Input
                        type="url"
                        value={form.imageUrl}
                        onChange={(event) =>
                          setForm({ ...form, imageUrl: event.target.value })
                        }
                        placeholder="https://..."
                      />
                    </label>
                    <fieldset className="grid gap-2 md:col-span-2">
                      <legend className="text-xs font-semibold text-zinc-300">
                        {localizedText(
                          activeLocale,
                          'Publicação',
                          'Publishing',
                        )}
                      </legend>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <CheckBox
                          checked={form.active}
                          onChange={(checked) =>
                            setForm({
                              ...form,
                              active: checked,
                              marketplaceFeatured:
                                checked && form.marketplaceFeatured,
                            })
                          }
                          title={localizedText(
                            activeLocale,
                            'Produto ativo',
                            'Active product',
                          )}
                        />
                        <CheckBox
                          checked={form.marketplaceVisible}
                          onChange={(checked) =>
                            setForm({
                              ...form,
                              marketplaceVisible: checked,
                              marketplaceFeatured:
                                checked && form.marketplaceFeatured,
                            })
                          }
                          title={localizedText(
                            activeLocale,
                            'Publicar online',
                            'Publish online',
                          )}
                          accent
                        />
                        <label className="flex items-start gap-3 rounded-xl border border-amber-300/15 bg-amber-300/[0.035] p-3 sm:col-span-3">
                          <input
                            type="checkbox"
                            checked={form.marketplaceFeatured}
                            disabled={!canToggleBoost}
                            onChange={(event) =>
                              setForm({
                                ...form,
                                marketplaceFeatured: event.target.checked,
                              })
                            }
                            className="mt-0.5 size-4 accent-amber-300 disabled:opacity-40"
                          />
                          <span>
                            <strong className="flex flex-wrap items-center gap-2 text-sm text-white">
                              <Star className="size-4 text-amber-200" />
                              {localizedText(
                                activeLocale,
                                'Destaque · até 3 dias',
                                'Featured · up to 3 days',
                              )}
                              <FeaturePlanBadge minimumPlan="enterprise" />
                            </strong>
                            <span className="mt-1 block text-xs leading-5 text-zinc-500">
                              {boostHint}
                            </span>
                          </span>
                        </label>
                      </div>
                    </fieldset>
                    <div className="flex flex-col-reverse gap-2 md:col-span-2 sm:flex-row sm:justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setFormOpen(false);
                          setEditing(null);
                          setForm(EMPTY_FORM);
                        }}
                      >
                        {localizedText(activeLocale, 'Cancelar', 'Cancel')}
                      </Button>
                      <Button
                        type="submit"
                        disabled={saving}
                        className="bg-emerald-400 text-zinc-950 hover:bg-emerald-300"
                      >
                        {saving
                          ? localizedText(activeLocale, 'A guardar…', 'Saving…')
                          : localizedText(
                              activeLocale,
                              'Guardar produto',
                              'Save product',
                            )}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            )}
          </DialogContent>
        </Dialog>

        <section aria-live="polite">
          <div className="mb-3 flex items-end justify-between">
            <div>
              <h2 className="text-base font-semibold">
                {localizedText(activeLocale, 'Catálogo', 'Catalogue')}
              </h2>
              <p className="text-xs text-zinc-500">
                {filtered.length}{' '}
                {localizedText(activeLocale, 'produto', 'product')}
                {filtered.length === 1
                  ? ''
                  : activeLocale === 'en'
                    ? 's'
                    : 's'}{' '}
                {localizedText(
                  activeLocale,
                  'com estes filtros.',
                  'match these filters.',
                )}
              </p>
            </div>
          </div>
          {filtered.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-white/10 p-12 text-center text-sm text-zinc-500">
              {localizedText(
                activeLocale,
                'Não encontrámos produtos. Experimenta limpar os filtros ou criar um novo.',
                'No products found. Try clearing the filters or creating a new product.',
              )}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((product) => (
                <article
                  key={product.id}
                  className="overflow-hidden rounded-3xl border border-white/10 bg-white/[0.025]"
                >
                  <div className="relative aspect-[4/3] bg-white/[0.03]">
                    {product.image_url ? (
                      <div
                        className="absolute inset-0 bg-cover bg-center"
                        style={{ backgroundImage: `url(${product.image_url})` }}
                        role="img"
                        aria-label={product.name}
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center text-zinc-700">
                        <ImageIcon className="size-10" />
                      </div>
                    )}
                    <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                      {product.marketplace_visible && (
                        <span className="rounded-full border border-emerald-400/20 bg-zinc-950/80 px-2 py-1 text-[10px] font-semibold text-emerald-300">
                          Publicado
                        </span>
                      )}
                      {product.marketplace_featured && (
                        <span className="rounded-full border border-amber-400/20 bg-zinc-950/80 px-2 py-1 text-[10px] font-semibold text-amber-200">
                          Destaque
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="space-y-4 p-5">
                    <div>
                      <h3 className="font-semibold text-zinc-100">
                        {product.name}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-zinc-500">
                        {product.description ||
                          localizedText(
                            activeLocale,
                            'Sem descrição.',
                            'No description.',
                          )}
                      </p>
                    </div>
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xl font-semibold">
                            {money(product.unit_price, activeLocale)}
                          </span>
                          {product.compare_at_price &&
                          product.compare_at_price > product.unit_price ? (
                            <span className="text-xs text-zinc-600 line-through">
                              {money(product.compare_at_price, activeLocale)}
                            </span>
                          ) : null}
                        </div>
                        <p
                          className={`mt-1 text-[11px] ${product.stock_quantity <= product.low_stock_threshold ? 'text-amber-300' : 'text-zinc-600'}`}
                        >
                          {product.stock_quantity <= product.low_stock_threshold
                            ? localizedText(
                                activeLocale,
                                'Stock baixo · ',
                                'Low stock · ',
                              )
                            : ''}
                          {product.stock_quantity}{' '}
                          {localizedText(activeLocale, 'em stock', 'in stock')}
                          {product.category ? ` · ${product.category}` : ''}
                        </p>
                      </div>
                      <div className="flex gap-1.5">
                        <Button
                          variant="outline"
                          size="icon"
                          onClick={() => startEdit(product)}
                          aria-label={localizedText(
                            activeLocale,
                            `Editar ${product.name}`,
                            `Edit ${product.name}`,
                          )}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          onClick={() => void archive(product)}
                          aria-label={localizedText(
                            activeLocale,
                            `Arquivar ${product.name}`,
                            `Archive ${product.name}`,
                          )}
                          className="text-rose-300 hover:text-rose-200"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: typeof Package;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <Card className="border-white/10 bg-white/[0.02]">
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-500">{label}</span>
          <Icon className="size-4 text-zinc-600" />
        </div>
        <p className="mt-3 text-2xl font-semibold">{value}</p>
        <p className="mt-1 text-[11px] text-zinc-600">{detail}</p>
      </CardContent>
    </Card>
  );
}
function ModeButton({
  active,
  disabled,
  onClick,
  icon: Icon,
  title,
  description,
}: {
  active: boolean;
  disabled: boolean;
  onClick: () => void;
  icon: typeof Store;
  title: string;
  description: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`min-h-14 rounded-2xl border px-4 text-left transition disabled:opacity-50 ${active ? 'border-emerald-400/25 bg-emerald-400/[0.08]' : 'border-white/10 bg-white/[0.02] hover:bg-white/[0.05]'}`}
    >
      <span className="flex items-center gap-3">
        <span className="flex size-8 items-center justify-center rounded-xl bg-white/[0.05]">
          <Icon
            className={`size-4 ${active ? 'text-emerald-300' : 'text-zinc-500'}`}
          />
        </span>
        <span>
          <span className="block text-xs font-semibold">{title}</span>
          <span className="block text-[11px] text-zinc-600">{description}</span>
        </span>
        {active && <CheckCircle2 className="ml-auto size-4 text-emerald-300" />}
      </span>
    </button>
  );
}
function CheckBox({
  checked,
  onChange,
  title,
  accent,
  icon: Icon,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  title: string;
  accent?: boolean;
  icon?: typeof Star;
}) {
  return (
    <label
      className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs ${accent ? 'border-emerald-400/15 bg-emerald-400/[0.04]' : 'border-white/10 bg-white/[0.025]'}`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {Icon && <Icon className="size-3.5 text-amber-300" />}
      <span>{title}</span>
    </label>
  );
}
