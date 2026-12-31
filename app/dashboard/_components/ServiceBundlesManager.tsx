'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useBarbershop } from '@/context/BarbershopContext';
import { useLanguage } from '@/context/LanguageContext';
import { createClient } from '@/lib/supabase/client';
import type { Service } from '@/types';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Tag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type ServiceBundle = {
  id: string;
  barbershop_id: string;
  name: string;
  service_ids: string[];
  price: number;
  is_active: boolean;
};

const supabase = createClient();

export function ServiceBundlesManager({ services }: { services: Service[] }) {
  const { barbershopId } = useBarbershop();
  const { locale } = useLanguage();
  const pt = locale === 'pt';
  const [bundles, setBundles] = useState<ServiceBundle[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceBundle | null>(null);
  const [name, setName] = useState('');
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [price, setPrice] = useState('');

  const activeServices = useMemo(
    () => services.filter((item) => item.is_active !== false),
    [services],
  );
  const currency = useCallback(
    (value: number) =>
      new Intl.NumberFormat(pt ? 'pt-PT' : 'en-GB', {
        style: 'currency',
        currency: 'EUR',
      }).format(value),
    [pt],
  );

  const loadBundles = useCallback(async () => {
    if (!barbershopId) {
      setBundles([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from('service_bundles')
      .select('id,barbershop_id,name,service_ids,price,is_active')
      .eq('barbershop_id', barbershopId)
      .order('created_at', { ascending: false });
    if (error) {
      console.error('[SERVICE_BUNDLES_LOAD]', error);
      toast.error(
        pt
          ? 'Não foi possível carregar os bundles.'
          : 'Could not load bundles.',
      );
    } else {
      setBundles((data ?? []) as ServiceBundle[]);
    }
    setLoading(false);
  }, [barbershopId, pt]);

  useEffect(() => {
    void loadBundles();
  }, [loadBundles]);

  const reset = () => {
    setEditing(null);
    setName('');
    setServiceIds([]);
    setPrice('');
    setOpen(false);
  };

  const startCreate = () => {
    setEditing(null);
    setName('');
    setServiceIds([]);
    setPrice('');
    setOpen(true);
  };
  const startEdit = (bundle: ServiceBundle) => {
    setEditing(bundle);
    setName(bundle.name);
    setServiceIds(bundle.service_ids);
    setPrice(String(bundle.price));
    setOpen(true);
  };

  const selectedTotal = serviceIds.reduce(
    (total, id) =>
      total + Number(services.find((item) => item.id === id)?.price ?? 0),
    0,
  );
  const parsedPrice = Number(price);
  const valid =
    name.trim().length > 0 &&
    name.trim().length <= 80 &&
    price.trim().length > 0 &&
    serviceIds.length >= 2 &&
    serviceIds.length <= 10 &&
    Number.isFinite(parsedPrice) &&
    parsedPrice >= 0 &&
    parsedPrice < selectedTotal;

  const save = async () => {
    if (!barbershopId || !valid) return;
    setSaving(true);
    const payload = {
      barbershop_id: barbershopId,
      name: name.trim(),
      service_ids: [...serviceIds].sort(),
      price: Math.round(parsedPrice * 100) / 100,
      is_active: editing?.is_active ?? true,
    };
    const result = editing
      ? await supabase
          .from('service_bundles')
          .update(payload)
          .eq('id', editing.id)
          .eq('barbershop_id', barbershopId)
      : await supabase.from('service_bundles').insert(payload);
    setSaving(false);
    if (result.error) {
      console.error('[SERVICE_BUNDLES_SAVE]', result.error);
      toast.error(
        pt ? 'Não foi possível guardar o bundle.' : 'Could not save bundle.',
      );
      return;
    }
    toast.success(pt ? 'Bundle guardado.' : 'Bundle saved.');
    reset();
    await loadBundles();
  };

  const toggle = async (bundle: ServiceBundle) => {
    const { error } = await supabase
      .from('service_bundles')
      .update({ is_active: !bundle.is_active })
      .eq('id', bundle.id)
      .eq('barbershop_id', barbershopId);
    if (error) {
      toast.error(
        pt
          ? 'Não foi possível atualizar o bundle.'
          : 'Could not update bundle.',
      );
      return;
    }
    await loadBundles();
  };

  const remove = async (bundle: ServiceBundle) => {
    if (
      !window.confirm(
        pt
          ? `Eliminar o bundle "${bundle.name}"?`
          : `Delete bundle "${bundle.name}"?`,
      )
    )
      return;
    const { error } = await supabase
      .from('service_bundles')
      .delete()
      .eq('id', bundle.id)
      .eq('barbershop_id', barbershopId);
    if (error) {
      toast.error(
        pt ? 'Não foi possível eliminar o bundle.' : 'Could not delete bundle.',
      );
      return;
    }
    await loadBundles();
  };

  return (
    <>
      <Card className="silentra-panel silentra-panel-flush">
        <CardHeader className="flex flex-col gap-3 border-b border-white/10 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-3">
            <div>
              <CardTitle className="text-lg text-zinc-50">
                {pt ? 'Bundles e packs' : 'Service bundles'}
              </CardTitle>
              <CardDescription className="mt-1 text-zinc-500">
                {pt
                  ? 'Combina serviços e define um preço especial que aparece automaticamente na marcação.'
                  : 'Combine services and set a special price that appears automatically during booking.'}
              </CardDescription>
            </div>
          </div>
          <Button
            onClick={startCreate}
            disabled={activeServices.length < 2}
            className="min-h-10 shrink-0 bg-zinc-50 text-zinc-950 hover:bg-zinc-200"
          >
            <Plus className="mr-2 size-4" />
            {pt ? 'Criar bundle' : 'Create bundle'}
          </Button>
        </CardHeader>
        <CardContent className="space-y-3 p-5 sm:p-6">
          {loading ? (
            <p className="text-sm text-zinc-500">
              {pt ? 'A carregar bundles…' : 'Loading bundles…'}
            </p>
          ) : bundles.length === 0 ? (
            <div className="silentra-empty">
              <Tag className="mx-auto mb-2 size-5 text-zinc-500" />
              <p className="text-sm text-zinc-400">
                {pt
                  ? 'Ainda não criaste bundles. Junta, por exemplo, Cabelo + Barba e define um preço promocional.'
                  : 'No bundles yet. Combine services such as Hair + Beard and set a promotional price.'}
              </p>
            </div>
          ) : (
            bundles.map((bundle) => {
              const bundleServices = bundle.service_ids
                .map((id) => services.find((item) => item.id === id))
                .filter(Boolean) as Service[];
              const regular = bundleServices.reduce(
                (sum, item) => sum + Number(item.price ?? 0),
                0,
              );
              const saving = Math.max(0, regular - Number(bundle.price));
              return (
                <div
                  key={bundle.id}
                  className="silentra-tile flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-zinc-100">
                        {bundle.name}
                      </p>
                      <span
                        className={
                          bundle.is_active
                            ? 'rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-300'
                            : 'rounded-full bg-zinc-700/40 px-2 py-0.5 text-xs text-zinc-400'
                        }
                      >
                        {bundle.is_active
                          ? pt
                            ? 'Ativo'
                            : 'Active'
                          : pt
                            ? 'Inativo'
                            : 'Inactive'}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-zinc-400">
                      {bundleServices.map((item) => item.name).join(' + ')}
                    </p>
                    <p className="mt-1 text-xs text-zinc-500">
                      {currency(regular)} <span className="px-1">→</span>{' '}
                      <span className="font-semibold text-emerald-300">
                        {currency(Number(bundle.price))}
                      </span>
                      {saving > 0 ? (
                        <span className="ml-2 text-emerald-400">
                          {pt
                            ? `Poupa ${currency(saving)}`
                            : `Save ${currency(saving)}`}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void toggle(bundle)}
                      className="border-white/10 bg-transparent"
                    >
                      {bundle.is_active
                        ? pt
                          ? 'Desativar'
                          : 'Disable'
                        : pt
                          ? 'Ativar'
                          : 'Enable'}
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => startEdit(bundle)}
                      aria-label={pt ? 'Editar bundle' : 'Edit bundle'}
                      className="border-white/10 bg-transparent"
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => void remove(bundle)}
                      aria-label={pt ? 'Eliminar bundle' : 'Delete bundle'}
                      className="border-white/10 bg-transparent text-red-300"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
      <Dialog
        open={open}
        onOpenChange={(value) => (value ? setOpen(true) : reset())}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto border-white/10 bg-zinc-950 text-zinc-100 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing
                ? pt
                  ? 'Editar bundle'
                  : 'Edit bundle'
                : pt
                  ? 'Novo bundle'
                  : 'New bundle'}
            </DialogTitle>
            <DialogDescription className="text-zinc-400">
              {pt
                ? 'Seleciona pelo menos dois serviços e define o preço final do conjunto.'
                : 'Select at least two services and set the final bundle price.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm text-zinc-300">
                {pt ? 'Nome do bundle' : 'Bundle name'}
              </label>
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={80}
                placeholder={pt ? 'Ex.: Cabelo + Barba' : 'E.g. Hair + Beard'}
                className="border-white/10 bg-zinc-900"
              />
            </div>
            <div className="space-y-2">
              <p className="text-sm text-zinc-300">
                {pt ? 'Serviços incluídos' : 'Included services'}
              </p>
              <div className="max-h-52 space-y-2 overflow-y-auto rounded-md border border-white/10 p-3">
                {activeServices.map((service) => (
                  <label
                    key={service.id}
                    className="flex cursor-pointer items-center justify-between gap-3 text-sm"
                  >
                    <span className="min-w-0">
                      {service.name}
                      <span className="ml-2 text-zinc-500">
                        {currency(Number(service.price))}
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      checked={serviceIds.includes(service.id)}
                      onChange={(event) =>
                        setServiceIds((current) =>
                          event.target.checked
                            ? [...current, service.id]
                            : current.filter((id) => id !== service.id),
                        )
                      }
                      className="size-4 accent-emerald-500"
                    />
                  </label>
                ))}
              </div>
              <p className="text-xs text-zinc-500">
                {pt
                  ? 'A ordem de seleção não altera o bundle. Máximo: 10 serviços.'
                  : 'Selection order does not change the bundle. Maximum: 10 services.'}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="silentra-tile">
                <p className="text-xs text-zinc-500">
                  {pt ? 'Preço normal' : 'Regular price'}
                </p>
                <p className="mt-1 font-semibold">{currency(selectedTotal)}</p>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-zinc-400">
                  {pt ? 'Preço do bundle (€)' : 'Bundle price (€)'}
                </label>
                <Input
                  type="number"
                  min="0"
                  max={selectedTotal}
                  step="0.01"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  placeholder="15.00"
                  className="border-white/10 bg-zinc-900"
                />
              </div>
            </div>
            {valid && parsedPrice < selectedTotal ? (
              <p className="text-sm text-emerald-300">
                {pt
                  ? `O cliente poupa ${currency(selectedTotal - parsedPrice)} (${Math.round(((selectedTotal - parsedPrice) / Math.max(selectedTotal, 0.01)) * 100)}%).`
                  : `Customer saves ${currency(selectedTotal - parsedPrice)} (${Math.round(((selectedTotal - parsedPrice) / Math.max(selectedTotal, 0.01)) * 100)}%).`}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={reset}
              className="border-white/10 bg-transparent"
            >
              {pt ? 'Cancelar' : 'Cancel'}
            </Button>
            <Button
              onClick={() => void save()}
              disabled={!valid || saving}
              className="bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
            >
              {saving
                ? pt
                  ? 'A guardar…'
                  : 'Saving…'
                : pt
                  ? 'Guardar bundle'
                  : 'Save bundle'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
