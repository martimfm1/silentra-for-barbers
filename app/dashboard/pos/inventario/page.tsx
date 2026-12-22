'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  Package,
  Plus,
  RefreshCw,
  Truck,
  Warehouse,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SilentraLoading } from '@/components/ui/silentra-loading';
import { toast } from 'sonner';

type Location = { id: string; name: string; slug: string };
type Product = {
  id: string;
  location_id: string | null;
  location?: { id: string; name: string; slug?: string } | null;
  parent_product_id?: string | null;
  variant_label?: string | null;
  name: string;
  sku: string | null;
  barcode?: string | null;
  unit_price: number;
  cost_price?: number | null;
  stock_quantity: number;
  reserved_stock_quantity?: number;
  low_stock_threshold: number;
  track_stock?: boolean;
  active: boolean;
};
type Supplier = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  tax_number?: string | null;
  active: boolean;
};
type Movement = {
  id: string;
  product_id: string;
  quantity: number;
  reason: string;
  stock_after?: number;
  notes?: string | null;
  created_at: string;
  product?: { name: string; sku: string | null } | null;
  location?: { name: string } | null;
};
type Purchase = {
  id: string;
  invoice_reference: string | null;
  status: string;
  subtotal: number;
  received_at: string;
  supplier?: { name: string } | null;
  location?: { name: string } | null;
  items?: Array<{ product_name: string; quantity: number; unit_cost: number }>;
};
type Report = {
  summary: {
    onHand: number;
    reserved: number;
    available: number;
    costValue: number;
    retailValue: number;
    lowStockCount: number;
    lossQuantity: number;
  };
  lowStockProducts: Product[];
  bestSellers: Array<{ productId: string; name: string; quantitySold: number }>;
  locationBreakdown?: Array<{
    locationId: string;
    locationName?: string;
    onHand: number;
    reserved: number;
    available: number;
    costValue: number;
  }>;
};

const text = (locale: 'pt' | 'en', pt: string, en: string) =>
  locale === 'en' ? en : pt;
const money = (value: number, locale: 'pt' | 'en') =>
  new Intl.NumberFormat(locale === 'pt' ? 'pt-PT' : 'en-IE', {
    style: 'currency',
    currency: 'EUR',
  }).format(Number(value) || 0);
const quantity = (value: number, locale: 'pt' | 'en') =>
  new Intl.NumberFormat(locale === 'pt' ? 'pt-PT' : 'en-IE', {
    maximumFractionDigits: 3,
  }).format(Number(value) || 0);
const dateTime = (value: string, locale: 'pt' | 'en') =>
  new Intl.DateTimeFormat(locale === 'pt' ? 'pt-PT' : 'en-IE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));

async function authHeaders(locale: 'pt' | 'en') {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token)
    throw new Error(
      locale === 'pt'
        ? 'A sessão expirou. Inicia sessão novamente.'
        : 'Your session has expired. Sign in again.',
    );
  return { Authorization: `Bearer ${session.access_token}` };
}

async function readJson(response: Response, fallback: string) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? fallback);
  return body;
}

export default function POSInventoryPage() {
  const { locale } = useLanguage();
  const language = locale === 'en' ? 'en' : 'pt';
  const { hasFeature, loading: accessLoading } = useFeatureAccess();
  const allowed = hasFeature('inventory');
  const requestId = useRef(0);

  const [locations, setLocations] = useState<Location[]>([]);
  const [locationId, setLocationId] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingSupplier, setSavingSupplier] = useState(false);
  const [savingMovement, setSavingMovement] = useState(false);
  const [savingPurchase, setSavingPurchase] = useState(false);
  const [savingVariant, setSavingVariant] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [newProductName, setNewProductName] = useState('');
  const [newProductSku, setNewProductSku] = useState('');
  const [newProductBarcode, setNewProductBarcode] = useState('');
  const [newProductPrice, setNewProductPrice] = useState('');
  const [newProductCost, setNewProductCost] = useState('');
  const [newProductMinimum, setNewProductMinimum] = useState('0');
  const [newProductTracksStock, setNewProductTracksStock] = useState(true);

  const [supplierName, setSupplierName] = useState('');
  const [supplierEmail, setSupplierEmail] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [supplierTaxNumber, setSupplierTaxNumber] = useState('');

  const [movementProductId, setMovementProductId] = useState('');
  const [movementReason, setMovementReason] = useState('manual_in');
  const [movementQuantity, setMovementQuantity] = useState('1');
  const [movementNotes, setMovementNotes] = useState('');

  const [purchaseSupplierId, setPurchaseSupplierId] = useState('');
  const [purchaseProductId, setPurchaseProductId] = useState('');
  const [purchaseQuantity, setPurchaseQuantity] = useState('1');
  const [purchaseUnitCost, setPurchaseUnitCost] = useState('');
  const [purchaseInvoice, setPurchaseInvoice] = useState('');

  const [variantParentId, setVariantParentId] = useState('');
  const [variantLabel, setVariantLabel] = useState('');
  const [variantSku, setVariantSku] = useState('');
  const [variantBarcode, setVariantBarcode] = useState('');
  const [variantPrice, setVariantPrice] = useState('');
  const [variantCost, setVariantCost] = useState('');
  const [variantMinimum, setVariantMinimum] = useState('0');
  const [variantTracksStock, setVariantTracksStock] = useState(true);

  async function loadData(requestedLocationId = locationId) {
    const currentRequest = ++requestId.current;
    setLoading(true);
    try {
      const headers = await authHeaders(language);
      const inventoryQuery = requestedLocationId
        ? `?locationId=${encodeURIComponent(requestedLocationId)}`
        : '';
      const inventoryResponse = await fetch(
        `/api/enterprise/inventory${inventoryQuery}`,
        { headers, cache: 'no-store' },
      );
      const inventoryJson = await readJson(
        inventoryResponse,
        text(
          language,
          'Não foi possível carregar o inventário.',
          'Could not load inventory.',
        ),
      );
      const nextLocations = (inventoryJson.locations ?? []) as Location[];
      const selectedLocation = requestedLocationId || '';
      if (currentRequest !== requestId.current) return;
      setLocations(nextLocations);
      if (selectedLocation !== locationId) setLocationId(selectedLocation);
      const query = selectedLocation
        ? `?locationId=${encodeURIComponent(selectedLocation)}`
        : '';
      const [
        supplierResponse,
        reportResponse,
        movementResponse,
        purchaseResponse,
      ] = await Promise.all([
        fetch('/api/enterprise/inventory/suppliers', {
          headers,
          cache: 'no-store',
        }),
        fetch(`/api/enterprise/inventory/reports${query}`, {
          headers,
          cache: 'no-store',
        }),
        fetch(`/api/enterprise/inventory/movements${query}`, {
          headers,
          cache: 'no-store',
        }),
        fetch(`/api/enterprise/inventory/purchases${query}`, {
          headers,
          cache: 'no-store',
        }),
      ]);
      const [supplierJson, reportJson, movementJson, purchaseJson] =
        await Promise.all([
          readJson(
            supplierResponse,
            text(
              language,
              'Não foi possível carregar fornecedores.',
              'Could not load suppliers.',
            ),
          ),
          readJson(
            reportResponse,
            text(
              language,
              'Não foi possível gerar relatórios.',
              'Could not load inventory reports.',
            ),
          ),
          readJson(
            movementResponse,
            text(
              language,
              'Não foi possível carregar movimentos.',
              'Could not load movements.',
            ),
          ),
          readJson(
            purchaseResponse,
            text(
              language,
              'Não foi possível carregar compras.',
              'Could not load purchases.',
            ),
          ),
        ]);
      if (currentRequest !== requestId.current) return;
      const nextProducts = (inventoryJson.products ?? []) as Product[];
      setProducts(nextProducts);
      setSuppliers((supplierJson.suppliers ?? []) as Supplier[]);
      setReport(reportJson as Report);
      setMovements((movementJson.movements ?? []) as Movement[]);
      setPurchases((purchaseJson.purchases ?? []) as Purchase[]);
      const locationProducts = nextProducts.filter(
        (product) => product.location_id === selectedLocation && product.active,
      );
      const trackedLocationProducts = locationProducts.filter(
        (product) =>
          product.track_stock !== false && !product.parent_product_id,
      );
      setPurchaseProductId(trackedLocationProducts[0]?.id ?? '');
      setMovementProductId(trackedLocationProducts[0]?.id ?? '');
      setVariantParentId(
        locationProducts.find((product) => !product.parent_product_id)?.id ??
          '',
      );
      if (!purchaseSupplierId && supplierJson.suppliers?.[0]?.id)
        setPurchaseSupplierId(supplierJson.suppliers[0].id);
    } catch (error) {
      if (currentRequest === requestId.current)
        toast.error(
          error instanceof Error
            ? error.message
            : text(
                language,
                'Erro ao carregar inventário.',
                'Unable to load inventory.',
              ),
        );
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (!accessLoading && allowed) void loadData('');
    // Initial load only; location changes call loadData explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessLoading, allowed]);

  async function createProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const unitPrice = Number(newProductPrice.replace(',', '.'));
    const costPrice = newProductCost.trim()
      ? Number(newProductCost.replace(',', '.'))
      : null;
    const lowStockThreshold = Number(newProductMinimum.replace(',', '.'));
    if (
      savingProduct ||
      !locationId ||
      newProductName.trim().length < 1 ||
      !Number.isFinite(unitPrice) ||
      unitPrice < 0 ||
      (costPrice !== null && (!Number.isFinite(costPrice) || costPrice < 0)) ||
      !Number.isFinite(lowStockThreshold) ||
      lowStockThreshold < 0
    )
      return;
    setSavingProduct(true);
    try {
      const response = await fetch('/api/enterprise/inventory', {
        method: 'POST',
        headers: {
          ...(await authHeaders(language)),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          locationId,
          name: newProductName.trim(),
          sku: newProductSku.trim() || null,
          barcode: newProductBarcode.trim() || null,
          unitPrice,
          costPrice,
          stockQuantity: 0,
          lowStockThreshold,
          trackStock: newProductTracksStock,
        }),
      });
      await readJson(
        response,
        text(
          language,
          'Não foi possível criar o produto.',
          'Could not create product.',
        ),
      );
      setNewProductName('');
      setNewProductSku('');
      setNewProductBarcode('');
      setNewProductPrice('');
      setNewProductCost('');
      setNewProductMinimum('0');
      setNewProductTracksStock(true);
      toast.success(
        text(
          language,
          'Produto criado nesta localização.',
          'Product created at this location.',
        ),
      );
      await loadData(locationId);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : text(
              language,
              'Erro ao criar produto.',
              'Unable to create product.',
            ),
      );
    } finally {
      setSavingProduct(false);
    }
  }

  async function createSupplier(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingSupplier || supplierName.trim().length < 2) return;
    setSavingSupplier(true);
    try {
      const response = await fetch('/api/enterprise/inventory/suppliers', {
        method: 'POST',
        headers: {
          ...(await authHeaders(language)),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: supplierName.trim(),
          email: supplierEmail.trim() || null,
          phone: supplierPhone.trim() || null,
          taxNumber: supplierTaxNumber.trim() || null,
        }),
      });
      const body = await readJson(
        response,
        text(
          language,
          'Não foi possível criar o fornecedor.',
          'Could not create supplier.',
        ),
      );
      setSupplierName('');
      setSupplierEmail('');
      setSupplierPhone('');
      setSupplierTaxNumber('');
      setSuppliers((current) =>
        [...current, body.supplier].sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
      );
      setPurchaseSupplierId(body.supplier.id);
      toast.success(text(language, 'Fornecedor criado.', 'Supplier created.'));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : text(
              language,
              'Erro ao criar fornecedor.',
              'Unable to create supplier.',
            ),
      );
    } finally {
      setSavingSupplier(false);
    }
  }

  async function recordMovement(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(movementQuantity.replace(',', '.'));
    if (
      savingMovement ||
      !locationId ||
      !movementProductId ||
      !Number.isFinite(amount) ||
      amount <= 0
    )
      return;
    setSavingMovement(true);
    try {
      const response = await fetch('/api/enterprise/inventory/movements', {
        method: 'POST',
        headers: {
          ...(await authHeaders(language)),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          locationId,
          productId: movementProductId,
          quantity: amount,
          reason: movementReason,
          notes: movementNotes.trim() || null,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      await readJson(
        response,
        text(
          language,
          'Não foi possível registar o movimento.',
          'Could not record movement.',
        ),
      );
      setMovementQuantity('1');
      setMovementNotes('');
      toast.success(
        text(
          language,
          'Movimento de stock registado.',
          'Stock movement recorded.',
        ),
      );
      await loadData(locationId);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : text(
              language,
              'Erro ao registar movimento.',
              'Unable to record movement.',
            ),
      );
    } finally {
      setSavingMovement(false);
    }
  }

  async function receivePurchase(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(purchaseQuantity.replace(',', '.'));
    const unitCost = Number(purchaseUnitCost.replace(',', '.'));
    if (
      savingPurchase ||
      !locationId ||
      !purchaseSupplierId ||
      !purchaseProductId ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isFinite(unitCost) ||
      unitCost < 0
    )
      return;
    setSavingPurchase(true);
    try {
      const response = await fetch('/api/enterprise/inventory/purchases', {
        method: 'POST',
        headers: {
          ...(await authHeaders(language)),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          locationId,
          supplierId: purchaseSupplierId,
          invoiceReference: purchaseInvoice.trim() || null,
          idempotencyKey: crypto.randomUUID(),
          items: [{ productId: purchaseProductId, quantity: amount, unitCost }],
        }),
      });
      await readJson(
        response,
        text(
          language,
          'Não foi possível receber a compra.',
          'Could not receive purchase.',
        ),
      );
      setPurchaseQuantity('1');
      setPurchaseUnitCost('');
      setPurchaseInvoice('');
      toast.success(
        text(
          language,
          'Compra recebida e stock atualizado.',
          'Purchase received and stock updated.',
        ),
      );
      await loadData(locationId);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : text(
              language,
              'Erro ao receber compra.',
              'Unable to receive purchase.',
            ),
      );
    } finally {
      setSavingPurchase(false);
    }
  }

  async function createVariant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const price = Number(variantPrice.replace(',', '.'));
    const cost = variantCost.trim()
      ? Number(variantCost.replace(',', '.'))
      : null;
    const min = Number(variantMinimum.replace(',', '.'));
    const parent = products.find((product) => product.id === variantParentId);
    if (
      savingVariant ||
      !parent ||
      !locationId ||
      !variantLabel.trim() ||
      !Number.isFinite(price) ||
      price < 0 ||
      (cost !== null && (!Number.isFinite(cost) || cost < 0)) ||
      !Number.isFinite(min) ||
      min < 0
    )
      return;
    setSavingVariant(true);
    try {
      const response = await fetch('/api/enterprise/inventory/variants', {
        method: 'POST',
        headers: {
          ...(await authHeaders(language)),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          locationId,
          parentProductId: parent.id,
          name: parent.name,
          variantLabel: variantLabel.trim(),
          sku: variantSku.trim() || null,
          barcode: variantBarcode.trim() || null,
          unitPrice: price,
          costPrice: cost,
          lowStockThreshold: min,
          trackStock: variantTracksStock,
        }),
      });
      await readJson(
        response,
        text(
          language,
          'Não foi possível criar a variante.',
          'Could not create variant.',
        ),
      );
      setVariantLabel('');
      setVariantSku('');
      setVariantBarcode('');
      setVariantPrice('');
      setVariantCost('');
      toast.success(
        text(
          language,
          'Variante criada. Regista agora a entrada de stock ou uma compra.',
          'Variant created. Register an opening stock movement or a purchase next.',
        ),
      );
      await loadData(locationId);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : text(
              language,
              'Erro ao criar variante.',
              'Unable to create variant.',
            ),
      );
    } finally {
      setSavingVariant(false);
    }
  }

  const trackedProducts = products.filter(
    (product) => product.track_stock !== false && product.active,
  );
  const activeSuppliers = suppliers.filter((supplier) => supplier.active);
  const metric = report?.summary;
  const stockValue = metric?.costValue ?? 0;

  if (accessLoading || loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <SilentraLoading />
      </div>
    );
  }
  if (!allowed) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          {text(
            language,
            'O inventário está disponível no plano Enterprise.',
            'Inventory management is available on the Enterprise plan.',
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm text-emerald-300">
            <Boxes className="size-4" />
            {text(
              language,
              'Operação multi-localização',
              'Multi-location operations',
            )}
          </div>
          <h1 className="mt-1 text-xl font-semibold text-white">
            {text(language, 'Inventário', 'Inventory')}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">
            {text(
              language,
              'Controla disponibilidade, reservas, compras e movimentos sem perder o histórico de cada localização.',
              'Track availability, reservations, purchases and movements while preserving each location’s audit history.',
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={locationId}
            onChange={(event) => {
              setLocationId(event.target.value);
              void loadData(event.target.value);
            }}
            className="min-h-10 rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white"
          >
            <option value="">
              {text(language, 'Todas as localizações', 'All locations')}
            </option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadData(locationId)}
          >
            <RefreshCw className="mr-2 size-4" />
            {text(language, 'Atualizar', 'Refresh')}
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Metric
          label={text(language, 'Stock físico', 'On-hand stock')}
          value={quantity(metric?.onHand ?? 0, language)}
          caption={
            locationId
              ? text(
                  language,
                  'Unidades na localização',
                  'Units at this location',
                )
              : text(
                  language,
                  'Unidades na organização',
                  'Units across the organization',
                )
          }
        />
        <Metric
          label={text(language, 'Reservado', 'Reserved')}
          value={quantity(metric?.reserved ?? 0, language)}
          caption={text(
            language,
            'Comprometido com operações',
            'Committed to operations',
          )}
        />
        <Metric
          label={text(language, 'Disponível', 'Available')}
          value={quantity(metric?.available ?? 0, language)}
          caption={text(
            language,
            'Físico menos reservado',
            'On hand minus reserved',
          )}
        />
        <Metric
          label={text(language, 'Valor de aquisição', 'Inventory cost value')}
          value={money(stockValue, language)}
          caption={text(
            language,
            'Estimativa pelo custo registado',
            'Estimate using recorded unit cost',
          )}
        />
        <Metric
          label={text(language, 'Perdas · 30 dias', 'Losses · 30 days')}
          value={quantity(metric?.lossQuantity ?? 0, language)}
          caption={text(
            language,
            'Produtos danificados e desperdício',
            'Damaged goods and waste',
          )}
        />
      </div>

      {metric && metric.lowStockCount > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.04] p-3 text-sm text-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            <strong>
              {metric.lowStockCount}{' '}
              {text(
                language,
                'produtos com stock baixo',
                'products with low stock',
              )}
            </strong>
            <p className="mt-0.5 text-xs text-amber-200/70">
              {text(
                language,
                'O cálculo considera o stock disponível, depois de descontar reservas.',
                'This calculation uses available stock after reservations.',
              )}
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="border-white/10 bg-zinc-950/45">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-white">
              <Plus className="size-4 text-emerald-300" />
              {text(language, 'Novo produto', 'New product')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={createProduct} className="space-y-3">
              <Input
                value={newProductName}
                onChange={(event) => setNewProductName(event.target.value)}
                placeholder={text(language, 'Nome do produto', 'Product name')}
                maxLength={160}
                className="border-white/10 bg-zinc-900 text-white"
                required
              />
              <div className="grid gap-2 sm:grid-cols-2">
                <Input
                  value={newProductSku}
                  onChange={(event) => setNewProductSku(event.target.value)}
                  placeholder="SKU / referência"
                  maxLength={80}
                  className="border-white/10 bg-zinc-900 text-white"
                />
                <Input
                  value={newProductBarcode}
                  onChange={(event) => setNewProductBarcode(event.target.value)}
                  placeholder={text(language, 'Código de barras', 'Barcode')}
                  maxLength={80}
                  className="border-white/10 bg-zinc-900 text-white"
                />
                <Input
                  value={newProductPrice}
                  onChange={(event) => setNewProductPrice(event.target.value)}
                  inputMode="decimal"
                  placeholder={text(
                    language,
                    'Preço de venda (€)',
                    'Retail price (€)',
                  )}
                  className="border-white/10 bg-zinc-900 text-white"
                  required
                />
                <Input
                  value={newProductCost}
                  onChange={(event) => setNewProductCost(event.target.value)}
                  inputMode="decimal"
                  placeholder={text(
                    language,
                    'Custo de aquisição (€)',
                    'Unit cost (€)',
                  )}
                  className="border-white/10 bg-zinc-900 text-white"
                />
                <Input
                  value={newProductMinimum}
                  onChange={(event) => setNewProductMinimum(event.target.value)}
                  inputMode="decimal"
                  placeholder={text(language, 'Stock mínimo', 'Minimum stock')}
                  className="border-white/10 bg-zinc-900 text-white"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-zinc-400">
                <input
                  type="checkbox"
                  checked={newProductTracksStock}
                  onChange={(event) =>
                    setNewProductTracksStock(event.target.checked)
                  }
                  className="size-4 accent-emerald-500"
                />
                {text(
                  language,
                  'Controlar stock deste produto',
                  'Track stock for this product',
                )}
              </label>
              <Button
                type="submit"
                disabled={
                  savingProduct ||
                  !locationId ||
                  newProductName.trim().length < 1
                }
                className="w-full"
              >
                {savingProduct
                  ? text(language, 'A criar…', 'Creating…')
                  : text(language, 'Criar produto', 'Create product')}
              </Button>
              <p className="text-xs text-zinc-500">
                {text(
                  language,
                  'O stock inicial começa a zero. Regista depois uma entrada auditável ou uma compra.',
                  'Opening stock starts at zero. Record an audited inbound movement or purchase afterwards.',
                )}
              </p>
            </form>
          </CardContent>
        </Card>
        <Card className="border-white/10 bg-zinc-950/45">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-white">
              <Truck className="size-4 text-emerald-300" />
              {text(language, 'Fornecedores', 'Suppliers')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={createSupplier}
              className="grid gap-2 sm:grid-cols-2"
            >
              <Input
                value={supplierName}
                onChange={(event) => setSupplierName(event.target.value)}
                placeholder={text(
                  language,
                  'Nome do fornecedor',
                  'Supplier name',
                )}
                required
                maxLength={160}
                className="border-white/10 bg-zinc-900 text-white"
              />
              <Input
                value={supplierPhone}
                onChange={(event) => setSupplierPhone(event.target.value)}
                placeholder={text(language, 'Telefone', 'Phone')}
                maxLength={40}
                className="border-white/10 bg-zinc-900 text-white"
              />
              <Input
                value={supplierEmail}
                onChange={(event) => setSupplierEmail(event.target.value)}
                placeholder="Email"
                type="email"
                maxLength={254}
                className="border-white/10 bg-zinc-900 text-white"
              />
              <Input
                value={supplierTaxNumber}
                onChange={(event) => setSupplierTaxNumber(event.target.value)}
                placeholder={text(language, 'NIF / VAT', 'Tax number')}
                maxLength={40}
                className="border-white/10 bg-zinc-900 text-white"
              />
              <Button
                type="submit"
                disabled={savingSupplier || supplierName.trim().length < 2}
                className="sm:col-span-2"
              >
                <Plus className="mr-2 size-4" />
                {savingSupplier
                  ? text(language, 'A guardar…', 'Saving…')
                  : text(language, 'Adicionar fornecedor', 'Add supplier')}
              </Button>
            </form>
            <div className="max-h-44 space-y-2 overflow-auto">
              {activeSuppliers.length === 0 ? (
                <Empty
                  text={text(
                    language,
                    'Ainda não existem fornecedores.',
                    'No suppliers yet.',
                  )}
                />
              ) : (
                activeSuppliers.map((supplier) => (
                  <div
                    key={supplier.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 px-3 py-2 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-white">
                        {supplier.name}
                      </p>
                      <p className="truncate text-xs text-zinc-500">
                        {supplier.email || supplier.phone || '—'}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-white/10 bg-zinc-950/45">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-white">
              <ArrowDownToLine className="size-4 text-emerald-300" />
              {text(language, 'Receber compra', 'Receive purchase')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={receivePurchase} className="space-y-3">
              {!locationId && (
                <p className="text-xs text-amber-300">
                  {text(
                    language,
                    'Seleciona uma localização para registar entradas de mercadoria.',
                    'Select a location before receiving stock.',
                  )}
                </p>
              )}
              <label className="block space-y-1 text-xs text-zinc-400">
                <span>{text(language, 'Fornecedor', 'Supplier')}</span>
                <select
                  value={purchaseSupplierId}
                  onChange={(event) =>
                    setPurchaseSupplierId(event.target.value)
                  }
                  required
                  className="min-h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white"
                >
                  <option value="">
                    {text(
                      language,
                      'Seleciona um fornecedor',
                      'Choose supplier',
                    )}
                  </option>
                  {activeSuppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-xs text-zinc-400">
                <span>
                  {text(language, 'Produto / variante', 'Product / variant')}
                </span>
                <select
                  value={purchaseProductId}
                  onChange={(event) => setPurchaseProductId(event.target.value)}
                  required
                  className="min-h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white"
                >
                  <option value="">
                    {text(language, 'Seleciona um produto', 'Choose product')}
                  </option>
                  {trackedProducts.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                      {product.variant_label
                        ? ` · ${product.variant_label}`
                        : ''}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid gap-2 sm:grid-cols-3">
                <Input
                  value={purchaseQuantity}
                  onChange={(event) => setPurchaseQuantity(event.target.value)}
                  inputMode="decimal"
                  placeholder={text(language, 'Quantidade', 'Quantity')}
                  aria-label={text(language, 'Quantidade', 'Quantity')}
                  className="border-white/10 bg-zinc-900 text-white"
                  required
                />
                <Input
                  value={purchaseUnitCost}
                  onChange={(event) => setPurchaseUnitCost(event.target.value)}
                  inputMode="decimal"
                  placeholder={text(language, 'Custo unitário', 'Unit cost')}
                  aria-label={text(language, 'Custo unitário', 'Unit cost')}
                  className="border-white/10 bg-zinc-900 text-white"
                  required
                />
                <Input
                  value={purchaseInvoice}
                  onChange={(event) => setPurchaseInvoice(event.target.value)}
                  placeholder={text(
                    language,
                    'Fatura / referência',
                    'Invoice / reference',
                  )}
                  maxLength={120}
                  className="border-white/10 bg-zinc-900 text-white"
                />
              </div>
              <Button
                type="submit"
                disabled={
                  savingPurchase ||
                  !locationId ||
                  !activeSuppliers.length ||
                  !trackedProducts.length
                }
                className="w-full"
              >
                {savingPurchase
                  ? text(language, 'A receber…', 'Receiving…')
                  : text(
                      language,
                      'Registar entrada de mercadoria',
                      'Receive goods',
                    )}
              </Button>
              {!activeSuppliers.length && (
                <p className="text-xs text-amber-300">
                  {text(
                    language,
                    'Cria primeiro um fornecedor.',
                    'Create a supplier first.',
                  )}
                </p>
              )}
            </form>
          </CardContent>
        </Card>

        <Card className="border-white/10 bg-zinc-950/45">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-white">
              <ArrowUpFromLine className="size-4 text-emerald-300" />
              {text(language, 'Movimento manual', 'Manual movement')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={recordMovement} className="space-y-3">
              {!locationId && (
                <p className="text-xs text-amber-300">
                  {text(
                    language,
                    'Seleciona uma localização para registar movimentos.',
                    'Select a location before recording movements.',
                  )}
                </p>
              )}
              <label className="block space-y-1 text-xs text-zinc-400">
                <span>{text(language, 'Produto', 'Product')}</span>
                <select
                  value={movementProductId}
                  onChange={(event) => setMovementProductId(event.target.value)}
                  required
                  className="min-h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white"
                >
                  <option value="">
                    {text(language, 'Seleciona um produto', 'Choose product')}
                  </option>
                  {trackedProducts.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  value={movementReason}
                  onChange={(event) => setMovementReason(event.target.value)}
                  className="min-h-10 rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white"
                >
                  <option value="manual_in">
                    {text(language, 'Entrada manual', 'Manual inbound')}
                  </option>
                  <option value="manual_out">
                    {text(language, 'Saída manual', 'Manual outbound')}
                  </option>
                  <option value="return">
                    {text(language, 'Devolução', 'Return')}
                  </option>
                  <option value="waste">
                    {text(language, 'Perda / desperdício', 'Waste')}
                  </option>
                  <option value="damaged">
                    {text(language, 'Produto danificado', 'Damaged goods')}
                  </option>
                </select>
                <Input
                  value={movementQuantity}
                  onChange={(event) => setMovementQuantity(event.target.value)}
                  inputMode="decimal"
                  placeholder={text(language, 'Quantidade', 'Quantity')}
                  aria-label={text(language, 'Quantidade', 'Quantity')}
                  className="border-white/10 bg-zinc-900 text-white"
                  required
                />
              </div>
              <Input
                value={movementNotes}
                onChange={(event) => setMovementNotes(event.target.value)}
                placeholder={text(
                  language,
                  'Motivo / observações',
                  'Reason / notes',
                )}
                maxLength={500}
                className="border-white/10 bg-zinc-900 text-white"
              />
              <Button
                type="submit"
                disabled={
                  savingMovement || !locationId || !trackedProducts.length
                }
                variant="outline"
                className="w-full"
              >
                {savingMovement
                  ? text(language, 'A registar…', 'Recording…')
                  : text(language, 'Registar movimento', 'Record movement')}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="border-white/10 bg-zinc-950/45">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-white">
              <Package className="size-4 text-emerald-300" />
              {text(language, 'Nova variante', 'New variant')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={createVariant} className="space-y-3">
              {!locationId && (
                <p className="text-xs text-amber-300">
                  {text(
                    language,
                    'Seleciona uma localização para criar uma variante.',
                    'Select a location before creating a variant.',
                  )}
                </p>
              )}
              <label className="block space-y-1 text-xs text-zinc-400">
                <span>{text(language, 'Produto base', 'Parent product')}</span>
                <select
                  value={variantParentId}
                  onChange={(event) => setVariantParentId(event.target.value)}
                  required
                  className="min-h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white"
                >
                  <option value="">
                    {text(
                      language,
                      'Seleciona um produto base',
                      'Choose a parent product',
                    )}
                  </option>
                  {products
                    .filter(
                      (product) => !product.parent_product_id && product.active,
                    )
                    .map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name}
                      </option>
                    ))}
                </select>
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                <Input
                  value={variantLabel}
                  onChange={(event) => setVariantLabel(event.target.value)}
                  placeholder={text(
                    language,
                    'Variante (ex.: 250 ml)',
                    'Variant (e.g. 250 ml)',
                  )}
                  maxLength={120}
                  className="border-white/10 bg-zinc-900 text-white"
                  required
                />
                <Input
                  value={variantSku}
                  onChange={(event) => setVariantSku(event.target.value)}
                  placeholder="SKU / referência"
                  maxLength={80}
                  className="border-white/10 bg-zinc-900 text-white"
                />
                <Input
                  value={variantBarcode}
                  onChange={(event) => setVariantBarcode(event.target.value)}
                  placeholder={text(language, 'Código de barras', 'Barcode')}
                  maxLength={80}
                  className="border-white/10 bg-zinc-900 text-white"
                />
                <Input
                  value={variantPrice}
                  onChange={(event) => setVariantPrice(event.target.value)}
                  inputMode="decimal"
                  placeholder={text(
                    language,
                    'Preço de venda (€)',
                    'Retail price (€)',
                  )}
                  className="border-white/10 bg-zinc-900 text-white"
                  required
                />
                <Input
                  value={variantCost}
                  onChange={(event) => setVariantCost(event.target.value)}
                  inputMode="decimal"
                  placeholder={text(
                    language,
                    'Custo de aquisição (€)',
                    'Unit cost (€)',
                  )}
                  className="border-white/10 bg-zinc-900 text-white"
                />
                <Input
                  value={variantMinimum}
                  onChange={(event) => setVariantMinimum(event.target.value)}
                  inputMode="decimal"
                  placeholder={text(language, 'Stock mínimo', 'Minimum stock')}
                  className="border-white/10 bg-zinc-900 text-white"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-zinc-400">
                <input
                  type="checkbox"
                  checked={variantTracksStock}
                  onChange={(event) =>
                    setVariantTracksStock(event.target.checked)
                  }
                  className="size-4 accent-emerald-500"
                />
                {text(
                  language,
                  'Controlar stock desta variante',
                  'Track stock for this variant',
                )}
              </label>
              <Button
                type="submit"
                disabled={
                  savingVariant ||
                  !locationId ||
                  !variantParentId ||
                  !variantLabel.trim()
                }
                variant="outline"
                className="w-full"
              >
                {savingVariant
                  ? text(language, 'A criar…', 'Creating…')
                  : text(language, 'Criar variante', 'Create variant')}
              </Button>
              <p className="text-xs text-zinc-500">
                {text(
                  language,
                  'Ao adicionar a primeira variante, o produto base passa a ser apenas um agrupador. O stock base tem de estar a zero.',
                  'When the first variant is added, the parent becomes a grouping item. Parent stock must be zero.',
                )}
              </p>
            </form>
          </CardContent>
        </Card>
      </div>

      {locationId === '' && (report?.locationBreakdown?.length ?? 0) > 0 && (
        <Card className="border-white/10 bg-zinc-950/45">
          <CardHeader>
            <CardTitle className="text-base text-white">
              {text(language, 'Resumo por localização', 'Location breakdown')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {report?.locationBreakdown?.map((location) => (
              <div
                key={location.locationId}
                className="grid gap-2 rounded-xl border border-white/10 px-3 py-2 sm:grid-cols-[minmax(0,1.3fr)_repeat(4,minmax(0,.7fr))] sm:items-center"
              >
                <p className="truncate text-sm font-medium text-white">
                  {location.locationName ||
                    text(
                      language,
                      'Sem localização atribuída',
                      'Unassigned location',
                    )}
                </p>
                <StockValue
                  label={text(language, 'Físico', 'On hand')}
                  value={quantity(location.onHand, language)}
                />
                <StockValue
                  label={text(language, 'Reservado', 'Reserved')}
                  value={quantity(location.reserved, language)}
                />
                <StockValue
                  label={text(language, 'Disponível', 'Available')}
                  value={quantity(location.available, language)}
                />
                <StockValue
                  label={text(language, 'Custo', 'Cost')}
                  value={money(location.costValue, language)}
                />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card className="border-white/10 bg-zinc-950/45">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-white">
            <Warehouse className="size-4 text-emerald-300" />
            {text(language, 'Stock por produto', 'Stock by product')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {products.filter((product) => product.active).length === 0 ? (
            <Empty
              text={text(
                language,
                'Ainda não existem produtos nesta localização.',
                'There are no products at this location yet.',
              )}
            />
          ) : (
            products
              .filter((product) => product.active)
              .map((product) => {
                const onHand = Number(product.stock_quantity);
                const reserved = Number(product.reserved_stock_quantity ?? 0);
                const available = Math.max(0, onHand - reserved);
                const low =
                  product.track_stock !== false &&
                  Number(product.low_stock_threshold) > 0 &&
                  available <= Number(product.low_stock_threshold);
                return (
                  <div
                    key={product.id}
                    className="grid gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-3 sm:grid-cols-[minmax(0,1.3fr)_repeat(4,minmax(0,.7fr))] sm:items-center"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">
                        {product.name}
                        {product.variant_label
                          ? ` · ${product.variant_label}`
                          : ''}
                      </p>
                      <p className="truncate text-xs text-zinc-500">
                        {product.location?.name
                          ? `${product.location.name} · `
                          : ''}
                        {product.sku ||
                          product.barcode ||
                          text(language, 'Sem referência', 'No reference')}
                      </p>
                    </div>
                    <StockValue
                      label={text(language, 'Físico', 'On hand')}
                      value={
                        product.track_stock === false
                          ? '—'
                          : quantity(onHand, language)
                      }
                    />
                    <StockValue
                      label={text(language, 'Reservado', 'Reserved')}
                      value={
                        product.track_stock === false
                          ? '—'
                          : quantity(reserved, language)
                      }
                    />
                    <StockValue
                      label={text(language, 'Disponível', 'Available')}
                      value={
                        product.track_stock === false
                          ? text(language, 'Sem controlo', 'Untracked')
                          : quantity(available, language)
                      }
                    />
                    <div className="text-left sm:text-right">
                      <p className="text-[11px] text-zinc-500">
                        {text(language, 'Mínimo', 'Minimum')}
                      </p>
                      <p
                        className={`text-sm font-medium tabular-nums ${low ? 'text-amber-300' : 'text-white'}`}
                      >
                        {product.track_stock === false
                          ? '—'
                          : quantity(
                              Number(product.low_stock_threshold),
                              language,
                            )}
                      </p>
                    </div>
                  </div>
                );
              })
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="border-white/10 bg-zinc-950/45">
          <CardHeader>
            <CardTitle className="text-base text-white">
              {text(language, 'Stock reduzido', 'Low stock')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {(report?.lowStockProducts ?? []).length === 0 ? (
              <Empty
                text={text(
                  language,
                  'Não existem alertas de stock baixo.',
                  'No low-stock alerts.',
                )}
              />
            ) : (
              report?.lowStockProducts.map((product) => (
                <div
                  key={product.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-amber-400/10 px-3 py-2"
                >
                  <p className="min-w-0 truncate text-sm text-white">
                    {product.name}
                  </p>
                  <p className="shrink-0 text-xs tabular-nums text-amber-300">
                    {quantity(
                      Number(product.stock_quantity) -
                        Number(product.reserved_stock_quantity ?? 0),
                      language,
                    )}{' '}
                    / {quantity(Number(product.low_stock_threshold), language)}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
        <Card className="border-white/10 bg-zinc-950/45">
          <CardHeader>
            <CardTitle className="text-base text-white">
              {text(
                language,
                'Produtos mais vendidos · 30 dias',
                'Top sellers · 30 days',
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {(report?.bestSellers ?? []).length === 0 ? (
              <Empty
                text={text(
                  language,
                  'Ainda não existem vendas de produtos neste período.',
                  'No product sales in this period yet.',
                )}
              />
            ) : (
              report?.bestSellers.map((product, index) => (
                <div
                  key={product.productId}
                  className="flex items-center justify-between rounded-lg border border-white/10 px-3 py-2"
                >
                  <span className="min-w-0 truncate text-sm text-white">
                    {index + 1}. {product.name}
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-zinc-300">
                    {quantity(product.quantitySold, language)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="border-white/10 bg-zinc-950/45">
          <CardHeader>
            <CardTitle className="text-base text-white">
              {text(language, 'Movimentos recentes', 'Recent movements')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {movements.length === 0 ? (
              <Empty
                text={text(
                  language,
                  'Ainda não existem movimentos de stock.',
                  'No stock movements yet.',
                )}
              />
            ) : (
              movements.slice(0, 12).map((movement) => (
                <div
                  key={movement.id}
                  className="flex items-center justify-between gap-3 border-b border-white/[.06] py-2 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm text-white">
                      {movement.product?.name ??
                        text(language, 'Produto', 'Product')}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {movement.location?.name
                        ? `${movement.location.name} · `
                        : ''}
                      {movement.reason} ·{' '}
                      {dateTime(movement.created_at, language)}
                    </p>
                  </div>
                  <p
                    className={`shrink-0 text-sm font-semibold tabular-nums ${Number(movement.quantity) > 0 ? 'text-emerald-300' : 'text-zinc-300'}`}
                  >
                    {Number(movement.quantity) > 0 ? '+' : ''}
                    {quantity(Number(movement.quantity), language)}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
        <Card className="border-white/10 bg-zinc-950/45">
          <CardHeader>
            <CardTitle className="text-base text-white">
              {text(language, 'Histórico de compras', 'Purchase history')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {purchases.length === 0 ? (
              <Empty
                text={text(
                  language,
                  'Ainda não existem compras recebidas.',
                  'No received purchases yet.',
                )}
              />
            ) : (
              purchases.slice(0, 12).map((purchase) => (
                <div
                  key={purchase.id}
                  className="flex items-center justify-between gap-3 border-b border-white/[.06] py-2 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm text-white">
                      {purchase.supplier?.name ??
                        text(language, 'Fornecedor', 'Supplier')}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {purchase.location?.name
                        ? `${purchase.location.name} · `
                        : ''}
                      {purchase.invoice_reference || '—'} ·{' '}
                      {dateTime(purchase.received_at, language)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold tabular-nums text-white">
                    {money(Number(purchase.subtotal), language)}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  caption,
}: {
  label: string;
  value: string;
  caption: string;
}) {
  return (
    <Card className="border-white/10 bg-zinc-950/45">
      <CardContent className="p-4">
        <p className="text-xs text-zinc-500">{label}</p>
        <p className="mt-2 text-2xl font-semibold tabular-nums text-white">
          {value}
        </p>
        <p className="mt-1 text-xs text-zinc-500">{caption}</p>
      </CardContent>
    </Card>
  );
}
function StockValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-left sm:text-right">
      <p className="text-[11px] text-zinc-500">{label}</p>
      <p className="text-sm font-medium tabular-nums text-white">{value}</p>
    </div>
  );
}
function Empty({ text }: { text: string }) {
  return (
    <p className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-zinc-500">
      {text}
    </p>
  );
}
