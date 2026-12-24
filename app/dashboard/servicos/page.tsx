'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { useBarbershop } from '@/context/BarbershopContext';
import { useLanguage } from '@/context/LanguageContext';
import { toast } from 'sonner';
import { Service } from '@/types';
import { servicesService } from '@/app/dashboard/_services/services.service';
import { useServices } from '@/app/state/_hooks/dashboard/useServices';
import { ServicesListCard } from '@/app/dashboard/_components/cards/ServicesListCard';
import { ServiceBundlesManager } from '@/app/dashboard/_components/ServiceBundlesManager';
import { ManagementPageHeader } from '@/app/dashboard/_components/shared/ManagementPageHeader';
import { Spinner } from '@/components/ui/spinner';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { AlertTriangle, Clock3, Euro, RefreshCw, Scissors } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';

export default function ServicosPage() {
  const { t } = useLanguage();
  const { barbershopId, loading: isLoadingBarbershop } = useBarbershop();
  const [services, setServices] = useState<Service[]>([]);
  const [showAddServiceForm, setShowAddServiceForm] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const hasLoadedServicesRef = useRef(false);
  const [hasLoadedServices, setHasLoadedServices] = useState(false);

  const fetchServices = useCallback(async () => {
    if (!barbershopId) return;
    const isInitialLoad = !hasLoadedServicesRef.current;
    if (isInitialLoad) setLoadingInitial(true);
    setLoadError(null);
    try {
      const res = await servicesService.getAll(barbershopId);
      if (res.error) throw res.error;
      setServices(res.data ?? []);
      hasLoadedServicesRef.current = true;
      setHasLoadedServices(true);
    } catch (error) {
      console.error('[Serviços Sync Error]:', error);
      setLoadError(t('servicesPage.loadError'));
      toast.error(t('servicesPage.loadError'));
    } finally {
      if (isInitialLoad) setLoadingInitial(false);
    }
  }, [barbershopId, t]);

  useEffect(() => {
    if (!isLoadingBarbershop && barbershopId) {
      queueMicrotask(() => void fetchServices());
    }
  }, [barbershopId, fetchServices, isLoadingBarbershop]);

  const updateServiceOptimistically = useCallback(
    (serviceId: string, patch: Partial<Service>) => {
      setServices((current) =>
        current.map((service) =>
          service.id === serviceId ? { ...service, ...patch } : service,
        ),
      );
    },
    [],
  );

  const {
    loadingService,
    editingService,
    setEditingService,
    newServiceData,
    setNewServiceData,
    handleCreateService,
    handleUpdateService,
    handleDeleteService,
    handleToggleServiceActive,
  } = useServices(barbershopId, fetchServices, updateServiceOptimistically);

  return (
    <div className="w-full min-w-0">
      <div className="mx-auto max-w-7xl space-y-6">
        <ManagementPageHeader
          icon={Scissors}
          eyebrow={t('servicesPage.eyebrow')}
          title={t('servicesPage.title')}
          description={t('servicesPage.description')}
          accentClassName="border-amber-500/20 bg-amber-500/10 text-amber-400"
        />

        {loadingInitial ? (
          <ServicesSkeletonGrid />
        ) : loadError && !hasLoadedServices ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-amber-300/20 bg-amber-300/[0.04] px-5 py-12 text-center">
            <div role="alert" className="flex flex-col items-center gap-2">
              <AlertTriangle
                className="size-7 text-amber-200"
                aria-hidden="true"
              />
              <h2 className="font-medium">{t('servicesPage.loadError')}</h2>
              <p className="max-w-lg text-sm text-muted-foreground">
                {loadError}
              </p>
            </div>
            <Button variant="outline" onClick={() => void fetchServices()}>
              <RefreshCw className="mr-2 size-4" aria-hidden="true" />
              {t('common.retry')}
            </Button>
          </div>
        ) : (
          <>
            {loadError && (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-xl border border-amber-300/20 bg-amber-300/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <p className="text-sm text-muted-foreground">
                  {loadError} Os serviços já carregados continuam visíveis.
                </p>
                <Button
                  variant="outline"
                  onClick={() => void fetchServices()}
                  className="shrink-0"
                >
                  <RefreshCw className="mr-2 size-4" aria-hidden="true" />
                  {t('common.retry')}
                </Button>
              </div>
            )}
            <ServiceBundlesManager services={services} />
            <ServicesListCard
              servicesCount={services.length}
              services={services}
              showAddServiceForm={showAddServiceForm}
              setShowAddServiceForm={setShowAddServiceForm}
              newServiceData={newServiceData}
              setNewServiceData={setNewServiceData}
              handleCreateService={handleCreateService}
              setEditingService={setEditingService}
              handleDeleteService={handleDeleteService}
              handleToggleServiceActive={handleToggleServiceActive}
              loading={loadingService}
            />
          </>
        )}

        <EditServiceDialog
          editingService={editingService}
          setEditingService={setEditingService}
          handleUpdateService={handleUpdateService}
          loadingService={loadingService}
        />
      </div>
    </div>
  );
}

// --- SUB-COMPONENTES PARA ORGANIZAÇÃO E MANTENABILIDADE ---

function ServicesSkeletonGrid() {
  const { t } = useLanguage();
  return (
    <div
      role="status"
      aria-label={t('servicesPage.loading')}
      className="grid gap-3 md:grid-cols-2 lg:grid-cols-3"
    >
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="h-32 animate-pulse rounded-2xl border border-white/5 bg-white/[0.04]"
        />
      ))}
    </div>
  );
}

interface EditServiceDialogProps {
  editingService: Service | null;
  setEditingService: (service: Service | null) => void;
  handleUpdateService: (e: React.FormEvent) => void;
  loadingService: boolean;
}

function EditServiceDialog({
  editingService,
  setEditingService,
  handleUpdateService,
  loadingService,
}: EditServiceDialogProps) {
  const { t, locale } = useLanguage();
  if (!editingService) return null;

  return (
    <Dialog
      open={!!editingService}
      onOpenChange={(open) => !open && setEditingService(null)}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto border-white/10 bg-zinc-950 text-white sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{t('servicesPage.editTitle')}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleUpdateService} className="grid gap-4 py-4">
          <div className="grid gap-1.5">
            <label
              htmlFor="edit-service-name"
              className="text-xs font-medium text-zinc-400"
            >
              {t('servicesPage.name')}
            </label>
            <Input
              id="edit-service-name"
              required
              disabled={loadingService}
              className="min-h-11 bg-zinc-900/80"
              value={editingService.name}
              onChange={(e) =>
                setEditingService({
                  ...editingService,
                  name: e.target.value,
                })
              }
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <label
                htmlFor="edit-service-category"
                className="text-xs font-medium text-zinc-400"
              >
                {locale === 'pt' ? 'Categoria' : 'Category'}
              </label>
              <Input
                id="edit-service-category"
                disabled={loadingService}
                maxLength={80}
                className="min-h-11 bg-zinc-900/80"
                value={editingService.category ?? ''}
                onChange={(e) =>
                  setEditingService({
                    ...editingService,
                    category: e.target.value,
                  })
                }
              />
            </div>
            <div className="grid gap-1.5">
              <label
                htmlFor="edit-service-color"
                className="text-xs font-medium text-zinc-400"
              >
                {locale === 'pt' ? 'Cor de identificação' : 'Accent colour'}
              </label>
              <div className="flex min-h-11 items-center gap-3 rounded-lg border border-white/10 bg-zinc-900/80 px-3">
                <input
                  id="edit-service-color"
                  aria-label={
                    locale === 'pt' ? 'Cor do serviço' : 'Service colour'
                  }
                  type="color"
                  disabled={loadingService}
                  value={editingService.color ?? '#10b981'}
                  onChange={(e) =>
                    setEditingService({
                      ...editingService,
                      color: e.target.value,
                    })
                  }
                  className="size-7 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <span className="text-xs tabular-nums text-zinc-400">
                  {(editingService.color ?? '#10b981').toUpperCase()}
                </span>
              </div>
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <label
                htmlFor="edit-service-description"
                className="text-xs font-medium text-zinc-400"
              >
                {locale === 'pt' ? 'Descrição' : 'Description'}
              </label>
              <textarea
                id="edit-service-description"
                disabled={loadingService}
                maxLength={500}
                rows={2}
                value={editingService.description ?? ''}
                onChange={(e) =>
                  setEditingService({
                    ...editingService,
                    description: e.target.value,
                  })
                }
                className="min-h-20 w-full resize-y rounded-lg border border-white/10 bg-zinc-900/80 px-3 py-2 text-sm text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
              />
            </div>
          </div>

          <div className="grid gap-1.5">
            <label
              htmlFor="edit-service-price"
              className="text-xs font-medium text-zinc-400"
            >
              {t('servicesPage.price')}
            </label>
            <div className="relative">
              <Euro className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
              <Input
                id="edit-service-price"
                required
                disabled={loadingService}
                type="number"
                min="0"
                step="0.01"
                className="min-h-11 bg-zinc-900/80 pl-9"
                value={editingService.price}
                onChange={(e) =>
                  setEditingService({
                    ...editingService,
                    price: e.target.value as any,
                  })
                }
              />
            </div>
          </div>

          <div className="grid gap-1.5">
            <label
              htmlFor="edit-service-duration"
              className="text-xs font-medium text-zinc-400"
            >
              {t('servicesPage.duration')}
            </label>
            <div className="relative">
              <Clock3 className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
              <Input
                id="edit-service-duration"
                required
                disabled={loadingService}
                type="number"
                min="1"
                className="min-h-11 bg-zinc-900/80 pl-9 pr-12"
                value={editingService.duration ?? ''}
                onChange={(e) =>
                  setEditingService({
                    ...editingService,
                    duration: e.target.value as any,
                  })
                }
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-500">
                min
              </span>
            </div>
          </div>

          <div className="grid gap-1.5">
            <label
              htmlFor="edit-service-buffer"
              className="text-xs font-medium text-zinc-400"
            >
              {locale === 'pt'
                ? 'Buffer após o serviço'
                : 'Buffer after service'}
            </label>
            <div className="relative">
              <Clock3 className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
              <Input
                id="edit-service-buffer"
                disabled={loadingService}
                type="number"
                min="0"
                max="120"
                step="5"
                className="min-h-11 bg-zinc-900/80 pl-9 pr-12"
                value={editingService.buffer_minutes ?? 0}
                onChange={(e) =>
                  setEditingService({
                    ...editingService,
                    buffer_minutes:
                      e.target.value === '' ? 0 : Number(e.target.value),
                  })
                }
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-500">
                min
              </span>
            </div>
            <p className="text-[11px] text-zinc-500">
              {locale === 'pt'
                ? 'Tempo adicional reservado depois da marcação.'
                : 'Extra time reserved after the appointment.'}
            </p>
          </div>

          <div className="rounded-xl border border-emerald-400/15 bg-emerald-400/[0.035] p-3">
            <label className="flex items-start gap-3 text-sm text-zinc-200">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-emerald-400"
                disabled={loadingService}
                checked={editingService.prepayment_enabled === true}
                onChange={(e) =>
                  setEditingService({
                    ...editingService,
                    prepayment_enabled: e.target.checked,
                    prepayment_scope: editingService.prepayment_scope ?? 'all',
                    prepayment_amount_type:
                      editingService.prepayment_amount_type ?? 'full',
                    prepayment_amount: editingService.prepayment_amount ?? 0,
                  })
                }
              />
              <span>
                <span className="block font-medium">
                  {locale === 'pt'
                    ? 'Exigir pré-pagamento neste serviço'
                    : 'Require prepayment for this service'}
                </span>
                <span className="mt-1 block text-xs leading-5 text-zinc-500">
                  {locale === 'pt'
                    ? 'O cliente terá de enviar o pagamento MB WAY antes de a marcação ser confirmada.'
                    : 'The customer must submit the MB WAY payment before the appointment is confirmed.'}
                </span>
              </span>
            </label>
            {editingService.prepayment_enabled === true && (
              <div className="mt-3 grid gap-3 border-t border-white/10 pt-3">
                <label className="grid gap-1.5 text-xs font-medium text-zinc-400">
                  {locale === 'pt' ? 'Aplicar a' : 'Apply to'}
                  <select
                    disabled={loadingService}
                    className="min-h-11 rounded-lg border border-white/10 bg-zinc-900 px-3 text-sm text-zinc-100"
                    value={editingService.prepayment_scope ?? 'all'}
                    onChange={(e) =>
                      setEditingService({
                        ...editingService,
                        prepayment_scope: e.target.value as
                          'all' | 'new_clients' | 'returning_clients',
                      })
                    }
                  >
                    <option value="all">
                      {locale === 'pt' ? 'Todos os clientes' : 'All customers'}
                    </option>
                    <option value="new_clients">
                      {locale === 'pt'
                        ? 'Apenas novos clientes'
                        : 'New customers only'}
                    </option>
                    <option value="returning_clients">
                      {locale === 'pt'
                        ? 'Apenas clientes recorrentes'
                        : 'Returning customers only'}
                    </option>
                  </select>
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1.5 text-xs font-medium text-zinc-400">
                    {locale === 'pt' ? 'Valor a pagar' : 'Amount due'}
                    <select
                      disabled={loadingService}
                      className="min-h-11 rounded-lg border border-white/10 bg-zinc-900 px-3 text-sm text-zinc-100"
                      value={editingService.prepayment_amount_type ?? 'full'}
                      onChange={(e) =>
                        setEditingService({
                          ...editingService,
                          prepayment_amount_type: e.target.value as
                            'full' | 'percentage' | 'fixed',
                          prepayment_amount:
                            e.target.value === 'full'
                              ? 0
                              : (editingService.prepayment_amount ?? 10),
                        })
                      }
                    >
                      <option value="full">
                        {locale === 'pt' ? 'Preço total' : 'Full price'}
                      </option>
                      <option value="percentage">
                        {locale === 'pt' ? 'Percentagem' : 'Percentage'}
                      </option>
                      <option value="fixed">
                        {locale === 'pt'
                          ? 'Valor fixo (€)'
                          : 'Fixed amount (€)'}
                      </option>
                    </select>
                  </label>
                  {editingService.prepayment_amount_type !== 'full' && (
                    <label className="grid gap-1.5 text-xs font-medium text-zinc-400">
                      {editingService.prepayment_amount_type === 'percentage'
                        ? locale === 'pt'
                          ? 'Percentagem (%)'
                          : 'Percentage (%)'
                        : locale === 'pt'
                          ? 'Montante (€)'
                          : 'Amount (€)'}
                      <Input
                        disabled={loadingService}
                        type="number"
                        min="0.01"
                        max={
                          editingService.prepayment_amount_type === 'percentage'
                            ? 100
                            : Number(editingService.price)
                        }
                        step="0.01"
                        className="min-h-11 bg-zinc-900/80"
                        value={editingService.prepayment_amount ?? ''}
                        onChange={(e) =>
                          setEditingService({
                            ...editingService,
                            prepayment_amount:
                              e.target.value === ''
                                ? 0
                                : Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  )}
                </div>
                <p className="text-[11px] leading-5 text-zinc-500">
                  {locale === 'pt'
                    ? 'Clientes recorrentes são clientes com pelo menos uma marcação concluída nesta barbearia. A regra só é aplicada quando o MB WAY está ativo e disponível no plano da barbearia.'
                    : 'Returning customers have at least one completed appointment at this barbershop. The rule only applies when MB WAY is enabled and available on the shop plan.'}
                </p>
              </div>
            )}
          </div>

          <DialogFooter className="mt-2">
            <Button
              aria-label={
                loadingService ? 'A guardar serviço' : 'Guardar alterações'
              }
              type="submit"
              disabled={loadingService}
              className="min-h-11 w-full bg-amber-600 text-white hover:bg-amber-500"
            >
              {loadingService ? (
                <Spinner className="size-4" />
              ) : (
                t('servicesPage.saveChanges')
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
