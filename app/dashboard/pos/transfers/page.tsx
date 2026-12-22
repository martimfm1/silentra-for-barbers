'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Boxes,
  CheckCircle2,
  RefreshCw,
  Warehouse,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SilentraLoading } from '@/components/ui/silentra-loading';

type Location = {
  id: string;
  name: string;
  slug: string;
};

type Product = {
  id: string;
  name: string;
  sku: string | null;
  unit_price: number;
  stock_quantity: number;
  low_stock_threshold: number;
  reserved_stock_quantity?: number;
  track_stock?: boolean;
};

type Transfer = {
  id: string;
  source_location_id: string;
  destination_location_id: string;
  source_product_id: string;
  destination_product_id: string;
  sku: string;
  product_name: string;
  quantity: number;
  reason: string;
  status: 'completed' | 'pending' | 'shipped' | 'received' | 'cancelled';
  created_at: string;
  shipped_at?: string | null;
  received_at?: string | null;
  cancelled_at?: string | null;
  source_location?: { id: string; name: string } | null;
  destination_location?: { id: string; name: string } | null;
};

function text(locale: 'pt' | 'en', pt: string, en: string) {
  return locale === 'en' ? en : pt;
}

function quantity(value: number, locale: 'pt' | 'en') {
  return new Intl.NumberFormat(locale === 'en' ? 'en-IE' : 'pt-PT', {
    maximumFractionDigits: 3,
  }).format(value);
}

function dateTime(value: string, locale: 'pt' | 'en') {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale === 'en' ? 'en-IE' : 'pt-PT', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date);
}

async function authHeaders() {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('A sessão expirou. Inicia sessão novamente.');
  }
  return { Authorization: `Bearer ${session.access_token}` };
}

export default function POSStockTransfersPage() {
  const { locale } = useLanguage();
  const activeLocale = locale === 'en' ? 'en' : 'pt';
  const { hasFeature, loading: accessLoading } = useFeatureAccess();
  const allowed = hasFeature('inventory');
  const [locations, setLocations] = useState<Location[]>([]);
  const [sourceLocationId, setSourceLocationId] = useState('');
  const [destinationLocationId, setDestinationLocationId] = useState('');
  const [sourceProducts, setSourceProducts] = useState<Product[]>([]);
  const [destinationProducts, setDestinationProducts] = useState<Product[]>([]);
  const [sourceProductId, setSourceProductId] = useState('');
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [quantityValue, setQuantityValue] = useState('1');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [pairLoading, setPairLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const headers = await authHeaders();
      const response = await fetch('/api/enterprise/inventory/transfers', {
        headers,
        cache: 'no-store',
      });
      const json = await response.json();
      if (!response.ok) {
        throw new Error(
          json.error ??
            text(
              activeLocale,
              'Não foi possível carregar as transferências.',
              'Could not load transfers.',
            ),
        );
      }
      const nextLocations = (json.locations ?? []) as Location[];
      setLocations(nextLocations);
      setTransfers((json.transfers ?? []) as Transfer[]);
      if (nextLocations.length >= 2) {
        setSourceLocationId((current) =>
          current && nextLocations.some((location) => location.id === current)
            ? current
            : nextLocations[0].id,
        );
        setDestinationLocationId((current) =>
          current && nextLocations.some((location) => location.id === current)
            ? current
            : (nextLocations.find(
                (location) => location.id !== nextLocations[0].id,
              )?.id ?? ''),
        );
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : text(
              activeLocale,
              'Erro ao carregar transferências.',
              'Unable to load transfers.',
            ),
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadLocationPair(sourceId: string, destinationId: string) {
    if (!sourceId || !destinationId || sourceId === destinationId) {
      setSourceProducts([]);
      setDestinationProducts([]);
      setTransfers([]);
      return;
    }
    setPairLoading(true);
    try {
      const headers = await authHeaders();
      const params = new URLSearchParams({
        sourceLocationId: sourceId,
        destinationLocationId: destinationId,
      });
      const response = await fetch(
        `/api/enterprise/inventory/transfers?${params.toString()}`,
        { headers, cache: 'no-store' },
      );
      const json = await response.json();
      if (!response.ok) {
        throw new Error(
          json.error ??
            text(
              activeLocale,
              'Não foi possível carregar o stock destas localizações.',
              'Could not load stock for these locations.',
            ),
        );
      }
      setSourceProducts((json.sourceProducts ?? []) as Product[]);
      setDestinationProducts((json.destinationProducts ?? []) as Product[]);
      setTransfers((json.transfers ?? []) as Transfer[]);
      setSourceProductId('');
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : text(
              activeLocale,
              'Erro ao carregar o stock.',
              'Unable to load stock.',
            ),
      );
    } finally {
      setPairLoading(false);
    }
  }

  useEffect(() => {
    if (!accessLoading && allowed) void loadAll();
  }, [accessLoading, allowed, activeLocale]);

  useEffect(() => {
    if (sourceLocationId && destinationLocationId) {
      void loadLocationPair(sourceLocationId, destinationLocationId);
    }
  }, [sourceLocationId, destinationLocationId]);

  const sourceLocation = locations.find(
    (location) => location.id === sourceLocationId,
  );
  const destinationLocation = locations.find(
    (location) => location.id === destinationLocationId,
  );
  const matchedSourceProducts = useMemo(() => {
    const destinationSkus = new Set(
      destinationProducts
        .map((product) => product.sku?.trim().toLocaleLowerCase())
        .filter((sku): sku is string => Boolean(sku)),
    );
    return sourceProducts.filter(
      (product) =>
        Boolean(product.sku?.trim()) &&
        destinationSkus.has(product.sku!.trim().toLocaleLowerCase()),
    );
  }, [sourceProducts, destinationProducts]);

  const selectedSourceProduct = matchedSourceProducts.find(
    (product) => product.id === sourceProductId,
  );
  const selectedDestinationProduct = selectedSourceProduct?.sku
    ? destinationProducts.find(
        (product) =>
          product.sku?.trim().toLocaleLowerCase() ===
          selectedSourceProduct.sku!.trim().toLocaleLowerCase(),
      )
    : undefined;
  const parsedQuantity = Number(quantityValue.replace(',', '.'));
  const validQuantity =
    Number.isFinite(parsedQuantity) &&
    parsedQuantity > 0 &&
    parsedQuantity <=
      Math.max(
        0,
        Number(selectedSourceProduct?.stock_quantity ?? 0) -
          Number(selectedSourceProduct?.reserved_stock_quantity ?? 0),
      ) &&
    Math.round(parsedQuantity * 1000) === parsedQuantity * 1000;

  async function updateTransfer(
    transfer: Transfer,
    action: 'ship' | 'receive' | 'cancel',
  ) {
    if (saving) return;
    setSaving(true);
    try {
      const headers = await authHeaders();
      const response = await fetch('/api/enterprise/inventory/transfers', {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ transferId: transfer.id, action }),
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(
          json.error ??
            text(
              activeLocale,
              'Não foi possível atualizar a transferência.',
              'Could not update transfer.',
            ),
        );
      toast.success(
        action === 'ship'
          ? text(activeLocale, 'Transferência enviada.', 'Transfer dispatched.')
          : action === 'receive'
            ? text(
                activeLocale,
                'Receção confirmada e stock atualizado.',
                'Receipt confirmed and stock updated.',
              )
            : text(
                activeLocale,
                'Transferência cancelada.',
                'Transfer cancelled.',
              ),
      );
      await loadLocationPair(sourceLocationId, destinationLocationId);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : text(
              activeLocale,
              'Erro ao atualizar transferência.',
              'Unable to update transfer.',
            ),
      );
    } finally {
      setSaving(false);
    }
  }

  function transferStatusLabel(status: Transfer['status']) {
    const labels: Record<Transfer['status'], [string, string]> = {
      pending: ['Pendente', 'Pending'],
      shipped: ['Enviada', 'Shipped'],
      received: ['Recebida', 'Received'],
      cancelled: ['Cancelada', 'Cancelled'],
      completed: ['Concluída', 'Completed'],
    };
    return text(activeLocale, labels[status][0], labels[status][1]);
  }

  async function submitTransfer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      saving ||
      !selectedSourceProduct ||
      !selectedDestinationProduct ||
      !validQuantity ||
      reason.trim().length < 3
    ) {
      return;
    }

    setSaving(true);
    try {
      const headers = await authHeaders();
      const response = await fetch('/api/enterprise/inventory/transfers', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceLocationId,
          destinationLocationId,
          sourceProductId: selectedSourceProduct.id,
          destinationProductId: selectedDestinationProduct.id,
          quantity: parsedQuantity,
          reason: reason.trim(),
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const json = await response.json();
      if (!response.ok) {
        throw new Error(
          json.error ??
            text(
              activeLocale,
              'Não foi possível transferir o stock.',
              'Could not transfer stock.',
            ),
        );
      }
      toast.success(
        text(
          activeLocale,
          'Transferência criada e stock reservado na origem.',
          'Transfer created and source stock reserved.',
        ),
      );
      setQuantityValue('1');
      setReason('');
      await loadLocationPair(sourceLocationId, destinationLocationId);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : text(
              activeLocale,
              'Erro ao transferir stock.',
              'Unable to transfer stock.',
            ),
      );
    } finally {
      setSaving(false);
    }
  }

  if (accessLoading || loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <SilentraLoading />
      </div>
    );
  }

  if (!allowed) {
    return (
      <Card className="border-white/10 bg-zinc-950/40">
        <CardContent className="p-6 text-sm text-zinc-400">
          {text(
            activeLocale,
            'A gestão de stock está disponível nos planos com Inventário.',
            'Inventory management is not included in your current plan.',
          )}
        </CardContent>
      </Card>
    );
  }

  if (locations.length < 2) {
    return (
      <Card className="border-white/10 bg-zinc-950/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-white">
            <Warehouse className="size-5 text-emerald-300" />
            {text(
              activeLocale,
              'Transferências entre localizações',
              'Inter-location stock transfers',
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-zinc-400">
          <p>
            {text(
              activeLocale,
              'Para transferir stock, precisas de pelo menos duas localizações ativas.',
              'You need at least two active locations to transfer stock.',
            )}
          </p>
          <p>
            {text(
              activeLocale,
              'Cria ou ativa outra localização na gestão Enterprise.',
              'Create or activate another location in Enterprise management.',
            )}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-white">
            {text(activeLocale, 'Transferências de stock', 'Stock transfers')}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">
            {text(
              activeLocale,
              'Reserva stock na origem. Depois de enviado, a localização de destino confirma a receção para concluir a transferência.',
              'Reserve stock at the source. After dispatch, the destination location confirms receipt to complete the transfer.',
            )}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pairLoading || saving}
          onClick={() =>
            void loadLocationPair(sourceLocationId, destinationLocationId)
          }
        >
          <RefreshCw className="mr-2 size-4" />
          {text(activeLocale, 'Atualizar', 'Refresh')}
        </Button>
      </div>

      <Card className="border-white/10 bg-zinc-950/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-white">
            <ArrowLeftRight className="size-4 text-emerald-300" />
            {text(activeLocale, 'Nova transferência', 'New transfer')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submitTransfer} className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <label className="space-y-2 text-sm text-zinc-300">
                <span>
                  {text(
                    activeLocale,
                    'Localização de origem',
                    'Source location',
                  )}
                </span>
                <select
                  value={sourceLocationId}
                  onChange={(event) => {
                    const next = event.target.value;
                    setSourceLocationId(next);
                    if (next === destinationLocationId) {
                      setDestinationLocationId(
                        locations.find((location) => location.id !== next)
                          ?.id ?? '',
                      );
                    }
                    setSourceProductId('');
                  }}
                  className="min-h-11 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  required
                >
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-2 text-sm text-zinc-300">
                <span>
                  {text(
                    activeLocale,
                    'Localização de destino',
                    'Destination location',
                  )}
                </span>
                <select
                  value={destinationLocationId}
                  onChange={(event) => {
                    const next = event.target.value;
                    setDestinationLocationId(next);
                    if (next === sourceLocationId) {
                      setSourceLocationId(
                        locations.find((location) => location.id !== next)
                          ?.id ?? '',
                      );
                    }
                    setSourceProductId('');
                  }}
                  className="min-h-11 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  required
                >
                  {locations
                    .filter((location) => location.id !== sourceLocationId)
                    .map((location) => (
                      <option key={location.id} value={location.id}>
                        {location.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>

            <div className="grid gap-3 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <label className="space-y-2 text-sm text-zinc-300">
                <span>
                  {text(
                    activeLocale,
                    'Produto (SKU correspondente)',
                    'Product (matching SKU)',
                  )}
                </span>
                <select
                  value={sourceProductId}
                  onChange={(event) => setSourceProductId(event.target.value)}
                  disabled={pairLoading || matchedSourceProducts.length === 0}
                  className="min-h-11 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-50"
                  required
                >
                  <option value="">
                    {pairLoading
                      ? text(
                          activeLocale,
                          'A carregar produtos…',
                          'Loading products…',
                        )
                      : text(
                          activeLocale,
                          'Seleciona um produto',
                          'Select a product',
                        )}
                  </option>
                  {matchedSourceProducts.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} · {product.sku} ·{' '}
                      {quantity(Number(product.stock_quantity), activeLocale)}{' '}
                      {text(activeLocale, 'disponíveis', 'available')}
                    </option>
                  ))}
                </select>
                {matchedSourceProducts.length === 0 && !pairLoading && (
                  <span className="block text-xs text-amber-300/80">
                    {text(
                      activeLocale,
                      'Não há produtos com SKU correspondente nas duas localizações.',
                      'No products with a matching SKU exist at both locations.',
                    )}
                  </span>
                )}
              </label>
              <label className="space-y-2 text-sm text-zinc-300">
                <span>
                  {text(
                    activeLocale,
                    'Quantidade a transferir',
                    'Quantity to transfer',
                  )}
                </span>
                <Input
                  inputMode="decimal"
                  value={quantityValue}
                  onChange={(event) => setQuantityValue(event.target.value)}
                  disabled={!selectedSourceProduct || saving}
                  className="min-h-11 border-white/10 bg-zinc-900 text-white"
                  required
                />
                {selectedSourceProduct && (
                  <span className="block text-xs text-zinc-500">
                    {text(
                      activeLocale,
                      'Disponível na origem:',
                      'Available at source:',
                    )}{' '}
                    {quantity(
                      Math.max(
                        0,
                        Number(selectedSourceProduct.stock_quantity) -
                          Number(
                            selectedSourceProduct.reserved_stock_quantity ?? 0,
                          ),
                      ),
                      activeLocale,
                    )}
                  </span>
                )}
              </label>
            </div>

            {selectedSourceProduct && selectedDestinationProduct && (
              <div className="grid gap-2 rounded-xl border border-emerald-400/15 bg-emerald-400/[0.04] p-3 text-sm sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                <div>
                  <div className="text-xs text-zinc-500">
                    {sourceLocation?.name}
                  </div>
                  <div className="font-medium text-white">
                    {quantity(
                      Math.max(
                        0,
                        Number(selectedSourceProduct.stock_quantity) -
                          Number(
                            selectedSourceProduct.reserved_stock_quantity ?? 0,
                          ),
                      ),
                      activeLocale,
                    )}
                  </div>
                </div>
                <ArrowLeftRight className="hidden size-4 text-emerald-300 sm:block" />
                <div>
                  <div className="text-xs text-zinc-500">
                    {destinationLocation?.name}
                  </div>
                  <div className="font-medium text-white">
                    {quantity(
                      Number(selectedDestinationProduct.stock_quantity),
                      activeLocale,
                    )}{' '}
                    →{' '}
                    {quantity(
                      Number(selectedDestinationProduct.stock_quantity) +
                        (Number.isFinite(parsedQuantity) && parsedQuantity > 0
                          ? parsedQuantity
                          : 0),
                      activeLocale,
                    )}
                  </div>
                </div>
              </div>
            )}

            <label className="block space-y-2 text-sm text-zinc-300">
              <span>
                {text(
                  activeLocale,
                  'Motivo da transferência',
                  'Transfer reason',
                )}
              </span>
              <Input
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={300}
                placeholder={text(
                  activeLocale,
                  'Ex.: reposição de stock',
                  'e.g. stock replenishment',
                )}
                className="min-h-11 border-white/10 bg-zinc-900 text-white"
                required
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
              <p className="max-w-xl text-xs text-zinc-500">
                {text(
                  activeLocale,
                  'O stock fica reservado enquanto a transferência estiver pendente. O SKU tem de existir nas duas localizações.',
                  'Stock remains reserved while the transfer is pending. The SKU must exist at both locations.',
                )}
              </p>
              <Button
                type="submit"
                disabled={
                  saving ||
                  pairLoading ||
                  !selectedSourceProduct ||
                  !selectedDestinationProduct ||
                  !validQuantity ||
                  reason.trim().length < 3
                }
                className="min-h-11 bg-emerald-500 text-white hover:bg-emerald-400"
              >
                <ArrowLeftRight className="mr-2 size-4" />
                {saving
                  ? text(activeLocale, 'A transferir…', 'Transferring…')
                  : text(activeLocale, 'Transferir stock', 'Transfer stock')}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="border-white/10 bg-zinc-950/50">
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2 text-base text-white">
            <Boxes className="size-4 text-emerald-300" />
            {text(
              activeLocale,
              'Histórico de transferências',
              'Transfer history',
            )}
          </CardTitle>
          <span className="text-xs text-zinc-500">{transfers.length} / 50</span>
        </CardHeader>
        <CardContent className="space-y-3">
          {pairLoading ? (
            <div className="flex min-h-20 items-center justify-center">
              <SilentraLoading />
            </div>
          ) : transfers.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-zinc-500">
              {text(
                activeLocale,
                'Ainda não existem transferências para este par de localizações.',
                'There are no transfers for this location pair yet.',
              )}
            </p>
          ) : (
            <div className="space-y-2">
              {transfers.map((transfer) => (
                <div
                  key={transfer.id}
                  className="grid gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-white">
                        {transfer.product_name}
                      </span>
                      <span className="rounded-md border border-white/10 px-1.5 py-0.5 text-[11px] text-zinc-400">
                        {transfer.sku}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] ${
                          transfer.status === 'received' ||
                          transfer.status === 'completed'
                            ? 'border-emerald-400/20 text-emerald-300'
                            : transfer.status === 'cancelled'
                              ? 'border-white/10 text-zinc-500'
                              : 'border-amber-400/20 text-amber-300'
                        }`}
                      >
                        {(transfer.status === 'received' ||
                          transfer.status === 'completed') && (
                          <CheckCircle2 className="size-3" />
                        )}
                        {transferStatusLabel(transfer.status)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-2 text-xs text-zinc-500">
                      <span>
                        {transfer.source_location?.name ??
                          transfer.source_location_id}
                      </span>
                      <ArrowLeftRight className="size-3" />
                      <span>
                        {transfer.destination_location?.name ??
                          transfer.destination_location_id}
                      </span>
                      <span>
                        · {dateTime(transfer.created_at, activeLocale)}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-zinc-400">
                      {transfer.reason}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                    <div className="text-left text-lg font-semibold tabular-nums text-white sm:text-right">
                      {quantity(Number(transfer.quantity), activeLocale)}
                    </div>
                    {transfer.status === 'pending' && (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          disabled={saving}
                          onClick={() => void updateTransfer(transfer, 'ship')}
                        >
                          {text(activeLocale, 'Enviar', 'Dispatch')}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={saving}
                          onClick={() =>
                            void updateTransfer(transfer, 'cancel')
                          }
                        >
                          {text(activeLocale, 'Cancelar', 'Cancel')}
                        </Button>
                      </div>
                    )}
                    {transfer.status === 'shipped' && (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          disabled={saving}
                          onClick={() =>
                            void updateTransfer(transfer, 'receive')
                          }
                        >
                          {text(
                            activeLocale,
                            'Confirmar receção',
                            'Confirm receipt',
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={saving}
                          onClick={() =>
                            void updateTransfer(transfer, 'cancel')
                          }
                        >
                          {text(activeLocale, 'Cancelar', 'Cancel')}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
