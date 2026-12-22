'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, Save, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { Appointment, AppointmentProductSale } from '@/types';

type Draft = {
  name: string;
  quantity: string;
  unitPrice: string;
};

type Props = {
  appointment: Appointment;
  locale?: string;
  onSaved?: () => Promise<void> | void;
};

function initialDrafts(
  appointment: Pick<
    Appointment,
    'products_sold' | 'description_products' | 'value_products'
  >,
  locale: string,
): Draft[] {
  const saved = Array.isArray(appointment.products_sold)
    ? appointment.products_sold
    : [];
  if (saved.length > 0) {
    return saved.map((item: AppointmentProductSale) => ({
      name: item.name,
      quantity: String(item.quantity),
      unitPrice: Number(item.unit_price).toFixed(2),
    }));
  }

  const legacyDescription = appointment.description_products?.trim() ?? '';
  const legacyValue = Number(appointment.value_products ?? 0);
  if (legacyDescription || legacyValue > 0) {
    return [
      {
        name:
          legacyDescription ||
          (locale === 'en' ? 'Unitemized product' : 'Produto sem detalhe'),
        quantity: '1',
        unitPrice: legacyValue.toFixed(2),
      },
    ];
  }
  return [];
}

function money(value: number, locale: string) {
  return new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    style: 'currency',
    currency: 'EUR',
  }).format(Number.isFinite(value) ? value : 0);
}

export function CompletedAppointmentProducts({
  appointment,
  locale = 'pt',
  onSaved,
}: Props) {
  const isEnglish = locale === 'en';
  const productsSold = appointment.products_sold;
  const legacyDescription = appointment.description_products;
  const legacyValue = appointment.value_products;
  const [items, setItems] = useState<Draft[]>(() =>
    initialDrafts(appointment, locale),
  );
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setItems(
      initialDrafts(
        {
          products_sold: productsSold,
          description_products: legacyDescription,
          value_products: legacyValue,
        },
        locale,
      ),
    );
    setIsEditing(false);
  }, [appointment.id, productsSold, legacyDescription, legacyValue, locale]);

  const total = useMemo(
    () =>
      items.reduce((sum, item) => {
        const quantity = Number(item.quantity);
        const unitPrice = Number(item.unitPrice);
        if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice))
          return sum;
        return sum + quantity * unitPrice;
      }, 0),
    [items],
  );

  const updateItem = (index: number, patch: Partial<Draft>) => {
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item,
      ),
    );
  };

  const startEditing = () => {
    const current = initialDrafts(appointment, locale);
    setItems(
      current.length > 0
        ? current
        : [{ name: '', quantity: '1', unitPrice: '' }],
    );
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setItems(initialDrafts(appointment, locale));
    setIsEditing(false);
  };

  const save = async () => {
    if (isSaving) return;
    const hasIncompleteItem = items.some((item) => {
      const isEmptyRow =
        !item.name.trim() &&
        item.quantity.trim() === '1' &&
        !item.unitPrice.trim();
      return (
        !isEmptyRow &&
        (!item.name.trim() || !item.quantity.trim() || !item.unitPrice.trim())
      );
    });
    if (hasIncompleteItem) {
      toast.error(
        isEnglish
          ? 'Complete the name, quantity and unit price for each product.'
          : 'Preenche o nome, a quantidade e o preço unitário de cada produto.',
      );
      return;
    }

    const normalized = items
      .filter(
        (item) =>
          item.name.trim() ||
          item.quantity.trim() !== '1' ||
          item.unitPrice.trim(),
      )
      .map((item) => ({
        name: item.name.trim(),
        quantity: Number(item.quantity),
        unit_price: Number(item.unitPrice),
      }));

    if (
      normalized.some(
        (item) =>
          !item.name ||
          item.name.length > 160 ||
          !Number.isFinite(item.quantity) ||
          item.quantity <= 0 ||
          !Number.isFinite(item.unit_price) ||
          item.unit_price < 0,
      )
    ) {
      toast.error(
        isEnglish
          ? 'Check each product name, quantity and unit price.'
          : 'Verifica o nome, a quantidade e o preço de cada produto.',
      );
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch(
        '/api/appointments/' + encodeURIComponent(appointment.id) + '/products',
        {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: normalized }),
        },
      );
      const payload = await response.json().catch(() => null);
      if (!response.ok || payload?.success !== true) {
        throw new Error(
          typeof payload?.error === 'string'
            ? payload.error
            : isEnglish
              ? 'Could not save the products.'
              : 'Não foi possível guardar os produtos.',
        );
      }

      toast.success(
        isEnglish ? 'Products saved.' : 'Produtos vendidos guardados.',
      );
      setIsEditing(false);
      await onSaved?.();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : isEnglish
            ? 'Could not save the products.'
            : 'Não foi possível guardar os produtos.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="mb-4 rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-zinc-100">
            {isEnglish ? 'Products sold' : 'Produtos vendidos'}
          </h2>
          <p className="mt-1 text-xs leading-5 text-zinc-500">
            {isEnglish
              ? 'Record the products sold during this appointment.'
              : 'Regista os produtos vendidos durante este atendimento.'}
          </p>
        </div>
        {!isEditing ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={startEditing}
            className="min-h-9 shrink-0 border-white/10 bg-white/[0.04] text-xs text-zinc-100 hover:bg-white/[0.08]"
          >
            {items.length > 0
              ? isEnglish
                ? 'Edit'
                : 'Editar'
              : isEnglish
                ? 'Add products'
                : 'Adicionar'}
          </Button>
        ) : null}
      </div>

      {!isEditing ? (
        <div className="mt-4 space-y-2">
          {items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-xs text-zinc-500">
              {isEnglish
                ? 'No products recorded.'
                : 'Ainda não foram registados produtos.'}
            </p>
          ) : (
            items.map((item, index) => {
              const quantity = Number(item.quantity) || 0;
              const unitPrice = Number(item.unitPrice) || 0;
              return (
                <div
                  key={index}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-black/10 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-zinc-200">
                      {item.name}
                    </p>
                    <p className="mt-1 text-[10px] text-zinc-500">
                      {quantity} × {money(unitPrice, locale)}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-zinc-200">
                    {money(quantity * unitPrice, locale)}
                  </span>
                </div>
              );
            })
          )}
          <div className="flex items-center justify-between border-t border-white/[0.07] pt-3">
            <span className="text-xs font-medium text-zinc-400">
              {isEnglish ? 'Products total' : 'Total de produtos'}
            </span>
            <span className="text-sm font-semibold tabular-nums text-emerald-300">
              {money(total, locale)}
            </span>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {items.map((item, index) => (
            <div
              key={index}
              className="grid gap-2 rounded-xl border border-white/[0.07] bg-black/10 p-3 sm:grid-cols-[minmax(0,1fr)_88px_112px_36px]"
            >
              <label className="min-w-0 space-y-1">
                <span className="text-[10px] font-medium text-zinc-500">
                  {isEnglish ? 'Product' : 'Produto'}
                </span>
                <input
                  type="text"
                  maxLength={160}
                  value={item.name}
                  onChange={(event) =>
                    updateItem(index, { name: event.target.value })
                  }
                  placeholder={isEnglish ? 'E.g. Styling clay' : 'Ex.: Pomada'}
                  className="min-h-10 w-full rounded-lg border border-white/10 bg-zinc-900 px-2.5 text-xs text-white outline-none focus:border-emerald-400/40"
                  disabled={isSaving}
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-medium text-zinc-500">
                  {isEnglish ? 'Qty.' : 'Qtd.'}
                </span>
                <input
                  type="number"
                  min="0.001"
                  max="10000"
                  step="0.001"
                  value={item.quantity}
                  onChange={(event) =>
                    updateItem(index, { quantity: event.target.value })
                  }
                  className="min-h-10 w-full rounded-lg border border-white/10 bg-zinc-900 px-2 text-xs text-white outline-none focus:border-emerald-400/40"
                  disabled={isSaving}
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-medium text-zinc-500">
                  {isEnglish ? 'Unit price' : 'Preço unit.'}
                </span>
                <input
                  type="number"
                  min="0"
                  max="1000000"
                  step="0.01"
                  value={item.unitPrice}
                  onChange={(event) =>
                    updateItem(index, { unitPrice: event.target.value })
                  }
                  className="min-h-10 w-full rounded-lg border border-white/10 bg-zinc-900 px-2 text-xs text-white outline-none focus:border-emerald-400/40"
                  disabled={isSaving}
                />
              </label>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={isSaving}
                onClick={() =>
                  setItems((current) =>
                    current.filter((_, itemIndex) => itemIndex !== index),
                  )
                }
                aria-label={isEnglish ? 'Remove product' : 'Remover produto'}
                className="mt-4 size-9 text-rose-300 hover:bg-rose-400/10 hover:text-rose-200"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ))}

          <Button
            type="button"
            variant="outline"
            disabled={isSaving || items.length >= 25}
            onClick={() =>
              setItems((current) => [
                ...current,
                { name: '', quantity: '1', unitPrice: '' },
              ])
            }
            className="min-h-10 w-full border-dashed border-white/15 bg-transparent text-xs text-zinc-300 hover:bg-white/[0.04]"
          >
            <Plus className="mr-2 size-3.5" aria-hidden="true" />
            {isEnglish ? 'Add another product' : 'Adicionar outro produto'}
          </Button>

          <div className="flex items-center justify-between border-t border-white/[0.07] pt-3">
            <span className="text-xs font-medium text-zinc-400">
              {isEnglish ? 'Products total' : 'Total de produtos'}
            </span>
            <span className="text-sm font-semibold tabular-nums text-emerald-300">
              {money(total, locale)}
            </span>
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={cancelEditing}
              className="min-h-10 border-white/10 bg-transparent text-xs text-zinc-300 hover:bg-white/[0.05]"
            >
              <X className="mr-1.5 size-3.5" aria-hidden="true" />
              {isEnglish ? 'Cancel' : 'Cancelar'}
            </Button>
            <Button
              type="button"
              disabled={isSaving}
              onClick={() => void save()}
              className="min-h-10 bg-emerald-300 text-xs text-zinc-950 hover:bg-emerald-200"
            >
              {isSaving ? (
                <Loader2
                  className="mr-1.5 size-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Save className="mr-1.5 size-3.5" aria-hidden="true" />
              )}
              {isSaving
                ? isEnglish
                  ? 'Saving…'
                  : 'A guardar…'
                : isEnglish
                  ? 'Save products'
                  : 'Guardar produtos'}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
