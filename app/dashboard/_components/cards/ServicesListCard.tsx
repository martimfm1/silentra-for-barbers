'use client';

import { useMemo, useState } from 'react';
import { Service, ServicesListCardProps } from '@/types';
import { useLanguage } from '@/context/LanguageContext';
import {
  Scissors,
  Plus,
  Clock3,
  Trash2,
  Euro,
  Sparkles,
  ArrowRight,
  Search,
  Copy,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/dashboard/EmptyState';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

export function ServicesListCard({
  servicesCount,
  services,
  showAddServiceForm,
  setShowAddServiceForm,
  newServiceData,
  setNewServiceData,
  handleCreateService,
  setEditingService,
  handleDeleteService,
  handleToggleServiceActive,
  loading,
}: ServicesListCardProps) {
  const { t, locale } = useLanguage();
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'price' | 'duration'>('name');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'active' | 'inactive'
  >('all');
  const filteredServices = useMemo(() => {
    const query = search
      .trim()
      .toLocaleLowerCase(locale === 'pt' ? 'pt-PT' : 'en-GB');
    return [...services]
      .filter((service) =>
        service.name
          .toLocaleLowerCase(locale === 'pt' ? 'pt-PT' : 'en-GB')
          .includes(query),
      )
      .filter(
        (service) =>
          statusFilter === 'all' ||
          (statusFilter === 'active'
            ? service.is_active !== false
            : service.is_active === false),
      )
      .sort((a, b) =>
        sortBy === 'name'
          ? a.name.localeCompare(b.name, locale === 'pt' ? 'pt-PT' : 'en-GB')
          : sortBy === 'price'
            ? Number(a.price) - Number(b.price)
            : Number(a.duration ?? (a as any).min_duration ?? 0) -
              Number(b.duration ?? (b as any).min_duration ?? 0),
      );
  }, [services, search, sortBy, locale, statusFilter]);
  const activeServices = services.filter(
    (service) => service.is_active !== false,
  );
  const averagePrice = activeServices.length
    ? activeServices.reduce(
        (total, service) => total + Number(service.price || 0),
        0,
      ) / activeServices.length
    : null;
  const averageDuration = activeServices.length
    ? Math.round(
        activeServices.reduce(
          (total, service) =>
            total + Number(service.duration ?? service.min_duration ?? 0),
          0,
        ) / activeServices.length,
      )
    : null;
  const duplicateService = (service: Service) => {
    setStatusFilter('all');
    setNewServiceData({
      name: `${service.name} (${locale === 'pt' ? 'cópia' : 'copy'})`,
      description: service.description ?? '',
      category: service.category ?? '',
      color: service.color ?? '#36E6A0',
      price: Number(service.price),
      duration: Number(service.duration ?? (service as any).min_duration ?? 30),
      bufferMinutes: Number(service.buffer_minutes ?? 0),
    });
    setShowAddServiceForm(true);
  };
  return (
    <Card className="silentra-panel silentra-panel-flush">
      <CardHeader className="border-b border-white/10 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="min-w-0">
              <CardTitle className="text-lg font-semibold text-zinc-50">
                {t('servicesListCard.title')}
              </CardTitle>
              <p className="mt-1 text-sm text-zinc-400">
                {servicesCount === 0
                  ? t('servicesListCard.emptyDescription')
                  : `${servicesCount} ${servicesCount === 1 ? t('servicesListCard.configuredSingular') : t('servicesListCard.configuredPlural')}.`}
              </p>{' '}
              {servicesCount > 0 ? (
                <p className="mt-1 text-xs text-zinc-400">
                  {activeServices.length}{' '}
                  {locale === 'pt' ? 'ativos' : 'active'} ·{' '}
                  {locale === 'pt' ? 'média' : 'avg.'}{' '}
                  {averagePrice === null
                    ? '—'
                    : new Intl.NumberFormat(
                        locale === 'pt' ? 'pt-PT' : 'en-GB',
                        { style: 'currency', currency: 'EUR' },
                      ).format(averagePrice)}{' '}
                  · {averageDuration === null ? '—' : `${averageDuration} min`}
                </p>
              ) : null}
            </div>
          </div>
          <Button
            onClick={() => setShowAddServiceForm(true)}
            className="w-full sm:w-auto"
          >
            <Plus aria-hidden="true" />
            {t('servicesListCard.addService')}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-5 sm:p-6">
        <Dialog open={showAddServiceForm} onOpenChange={setShowAddServiceForm}>
          <DialogContent className="border-white/10 bg-zinc-950 text-zinc-100 sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>{t('servicesListCard.addDialogTitle')}</DialogTitle>
              <DialogDescription>
                {t('servicesListCard.addDialogDescription')}
              </DialogDescription>
            </DialogHeader>
            <AddServiceForm
              newServiceData={newServiceData}
              setNewServiceData={setNewServiceData}
              handleCreateService={handleCreateService}
              setShowAddServiceForm={setShowAddServiceForm}
              loading={loading}
            />
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setShowAddServiceForm(false)}
                className="border-white/10 bg-transparent"
              >
                {t('common.close')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {services.length === 0 ? (
          <EmptyState
            icon={Scissors}
            title={t('servicesListCard.noServicesTitle')}
            description={t('servicesListCard.noServicesDescription')}
            actionLabel={t('servicesListCard.addFirst')}
            onAction={() => setShowAddServiceForm(true)}
            tone="amber"
          />
        ) : (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
              <div className="relative min-w-0">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
                  aria-hidden="true"
                />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={
                    locale === 'pt' ? 'Pesquisar serviços…' : 'Search services…'
                  }
                  aria-label={
                    locale === 'pt' ? 'Pesquisar serviços' : 'Search services'
                  }
                  className="min-h-11 bg-[#202020] pl-9"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 sm:w-96">
                <select
                  aria-label={
                    locale === 'pt'
                      ? 'Filtrar estado dos serviços'
                      : 'Filter service status'
                  }
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(event.target.value as typeof statusFilter)
                  }
                  className="min-h-11 min-w-0 rounded-md border border-white/10 bg-[#191919] px-3 text-sm text-zinc-200"
                >
                  <option value="all">
                    {locale === 'pt' ? 'Todos os estados' : 'All statuses'}
                  </option>
                  <option value="active">
                    {locale === 'pt' ? 'Ativos' : 'Active'}
                  </option>
                  <option value="inactive">
                    {locale === 'pt' ? 'Inativos' : 'Inactive'}
                  </option>
                </select>
                <select
                  aria-label={
                    locale === 'pt' ? 'Ordenar serviços' : 'Sort services'
                  }
                  value={sortBy}
                  onChange={(event) =>
                    setSortBy(event.target.value as typeof sortBy)
                  }
                  className="min-h-11 min-w-0 rounded-md border border-white/10 bg-[#191919] px-3 text-sm text-zinc-200"
                >
                  <option value="name">
                    {locale === 'pt' ? 'Nome' : 'Name'}
                  </option>
                  <option value="price">
                    {locale === 'pt' ? 'Preço' : 'Price'}
                  </option>
                  <option value="duration">
                    {locale === 'pt' ? 'Duração' : 'Duration'}
                  </option>
                </select>
              </div>
            </div>
            {filteredServices.length === 0 ? (
              <EmptyState
                icon={Search}
                title={
                  locale === 'pt'
                    ? 'Não foram encontrados serviços'
                    : 'No services match your filters'
                }
                description={
                  locale === 'pt'
                    ? 'Experimenta alterar a pesquisa ou os filtros de estado para voltares a ver os serviços.'
                    : 'Try changing your search or status filter to see your services again.'
                }
                actionLabel={
                  locale === 'pt'
                    ? 'Limpar pesquisa e filtros'
                    : 'Clear search and filters'
                }
                onAction={() => {
                  setSearch('');
                  setStatusFilter('all');
                }}
                tone="neutral"
              />
            ) : (
              <div className="divide-y divide-white/10 border-y border-white/10">
                {filteredServices.map((service) => (
                  <ServiceItemCard
                    key={service.id}
                    service={service}
                    setEditingService={setEditingService}
                    handleDeleteService={handleDeleteService}
                    handleToggleServiceActive={handleToggleServiceActive}
                    loading={loading}
                    onDuplicate={duplicateService}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// --- SUB-COMPONENTES PARA ORGANIZAÇÃO DA ESTRUTURA ---

interface AddServiceFormProps {
  newServiceData: ServicesListCardProps['newServiceData'];
  setNewServiceData: ServicesListCardProps['setNewServiceData'];
  handleCreateService: ServicesListCardProps['handleCreateService'];
  setShowAddServiceForm: ServicesListCardProps['setShowAddServiceForm'];
  loading: boolean;
}

function AddServiceForm({
  newServiceData,
  setNewServiceData,
  handleCreateService,
  setShowAddServiceForm,
  loading,
}: AddServiceFormProps) {
  const { t, locale } = useLanguage();
  async function submit(event: React.FormEvent) {
    const created = await handleCreateService(event);
    if (created) setShowAddServiceForm(false);
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="grid gap-4 py-2">
      <div className="mb-4 flex items-start gap-3">
        <Sparkles className="mt-0.5 size-4 shrink-0 text-amber-400" />
        <div>
          <p className="text-sm font-semibold text-zinc-100">
            {t('servicesListCard.formIntro')}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label
            htmlFor="new-service-category"
            className="text-xs font-medium text-zinc-400"
          >
            {locale === 'pt' ? 'Categoria' : 'Category'}
          </label>
          <Input
            id="new-service-category"
            disabled={loading}
            maxLength={80}
            placeholder={locale === 'pt' ? 'Ex.: Cortes' : 'e.g. Haircuts'}
            className="min-h-11 bg-[#202020]"
            value={newServiceData.category}
            onChange={(e) =>
              setNewServiceData({ ...newServiceData, category: e.target.value })
            }
          />
        </div>
        <div className="grid gap-1.5">
          <label
            htmlFor="new-service-color"
            className="text-xs font-medium text-zinc-400"
          >
            {locale === 'pt' ? 'Cor de identificação' : 'Accent colour'}
          </label>
          <div className="flex min-h-11 items-center gap-3 rounded-md border border-white/10 bg-[#202020] px-3">
            <input
              id="new-service-color"
              aria-label={locale === 'pt' ? 'Cor do serviço' : 'Service colour'}
              type="color"
              disabled={loading}
              value={newServiceData.color}
              onChange={(e) =>
                setNewServiceData({ ...newServiceData, color: e.target.value })
              }
              className="size-7 cursor-pointer rounded border-0 bg-transparent p-0"
            />
            <span className="text-xs tabular-nums text-zinc-400">
              {newServiceData.color.toUpperCase()}
            </span>
          </div>
        </div>
        <div className="grid gap-1.5 sm:col-span-2">
          <label
            htmlFor="new-service-description"
            className="text-xs font-medium text-zinc-400"
          >
            {locale === 'pt' ? 'Descrição' : 'Description'}
          </label>
          <textarea
            id="new-service-description"
            disabled={loading}
            maxLength={500}
            rows={2}
            value={newServiceData.description}
            onChange={(e) =>
              setNewServiceData({
                ...newServiceData,
                description: e.target.value,
              })
            }
            placeholder={
              locale === 'pt'
                ? 'Explica brevemente o que inclui este serviço.'
                : 'Briefly describe what this service includes.'
            }
            className="min-h-20 w-full resize-y rounded-lg border border-white/10 bg-[#202020] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label
            htmlFor="new-service-name"
            className="text-xs font-medium text-zinc-400"
          >
            {locale === 'pt' ? 'Nome' : 'Name'}
          </label>
          <Input
            id="new-service-name"
            required
            disabled={loading}
            autoFocus
            placeholder={t('servicesListCard.namePlaceholder')}
            className="min-h-11 bg-[#202020]"
            value={newServiceData.name}
            onChange={(e) =>
              setNewServiceData({
                ...newServiceData,
                name: e.target.value,
              })
            }
          />
        </div>

        <div className="grid gap-1.5">
          <label
            htmlFor="new-service-price"
            className="text-xs font-medium text-zinc-400"
          >
            {t('servicesListCard.price')}
          </label>
          <div className="relative">
            <Euro className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              id="new-service-price"
              required
              disabled={loading}
              type="number"
              min="0"
              step="0.01"
              placeholder="15,00"
              className="min-h-11 bg-[#202020] pl-9"
              value={newServiceData.price || ''}
              onChange={(e) =>
                setNewServiceData({
                  ...newServiceData,
                  price: parseFloat(e.target.value),
                })
              }
            />
          </div>
        </div>

        <div className="grid gap-1.5">
          <label
            htmlFor="new-service-duration"
            className="text-xs font-medium text-zinc-400"
          >
            {t('servicesListCard.duration')}
          </label>
          <div className="relative">
            <Clock3 className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              id="new-service-duration"
              required
              disabled={loading}
              type="number"
              min="1"
              placeholder="30"
              className="min-h-11 bg-[#202020] pl-9 pr-12"
              value={newServiceData.duration || ''}
              onChange={(e) =>
                setNewServiceData({
                  ...newServiceData,
                  duration: parseInt(e.target.value, 10),
                })
              }
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
              min
            </span>
          </div>
        </div>

        <div className="grid gap-1.5">
          <label
            htmlFor="new-service-buffer"
            className="text-xs font-medium text-zinc-400"
          >
            {locale === 'pt' ? 'Buffer após o serviço' : 'Buffer after service'}
          </label>
          <div className="relative">
            <Clock3 className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              id="new-service-buffer"
              disabled={loading}
              type="number"
              min="0"
              max="120"
              step="5"
              placeholder="0"
              className="min-h-11 bg-[#202020] pl-9 pr-12"
              value={newServiceData.bufferMinutes ?? 0}
              onChange={(e) =>
                setNewServiceData({
                  ...newServiceData,
                  bufferMinutes:
                    e.target.value === '' ? '' : parseInt(e.target.value, 10),
                })
              }
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
              min
            </span>
          </div>
          <p className="text-xs text-zinc-400">
            {locale === 'pt'
              ? 'Tempo adicional reservado depois da marcação.'
              : 'Extra time reserved after the appointment.'}
          </p>
        </div>

        <Button
          aria-label={loading ? 'A guardar serviço' : 'Guardar serviço'}
          type="submit"
          disabled={loading}
          className="min-h-11 bg-amber-600 text-white hover:bg-amber-500"
        >
          {loading ? (
            <Spinner className="size-4" />
          ) : (
            <>
              {t('servicesListCard.submit')}{' '}
              <ArrowRight className="ml-2 size-4" />
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

interface ServiceItemCardProps {
  service: Service;
  setEditingService: (service: Service) => void;
  handleDeleteService: (id: string) => void;
  handleToggleServiceActive: (service: Service) => void;
  loading: boolean;
  onDuplicate: (service: Service) => void;
}

function ServiceItemCard({
  service,
  setEditingService,
  handleDeleteService,
  handleToggleServiceActive,
  loading,
  onDuplicate,
}: ServiceItemCardProps) {
  const { t, locale } = useLanguage();
  return (
    <article className="grid min-w-0 gap-x-6 gap-y-3 py-4 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-center">
      <div className="flex min-w-0 items-start gap-3.5">
        <span
          className="mt-2 size-2.5 shrink-0 rounded-full bg-zinc-500"
          style={{ backgroundColor: service.color ?? undefined }}
          aria-hidden="true"
        />
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-baseline gap-x-3 text-base font-medium text-zinc-50">
            <span className="min-w-0 truncate">{service.name}</span>
            {service.is_active === false ? (
              <span className="text-sm font-normal text-zinc-400">
                {locale === 'pt' ? 'Inativo' : 'Inactive'}
              </span>
            ) : null}
          </h3>
          {service.category || service.description ? (
            <p className="line-clamp-2 max-w-[60ch] text-sm leading-6 text-zinc-400">
              {[service.category, service.description]
                .filter(Boolean)
                .join('. ')}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex items-baseline gap-6 pl-6 tabular-nums lg:justify-end lg:pl-0">
        <p className="text-sm text-zinc-400">
          {service.duration ?? (service as any).min_duration ?? '—'} min
          {Number(service.buffer_minutes ?? 0) > 0 ? (
            <span>
              {' '}
              + {Number(service.buffer_minutes)} min{' '}
              {locale === 'pt' ? 'de intervalo' : 'buffer'}
            </span>
          ) : null}
        </p>
        <p className="text-xl font-semibold tracking-[-0.03em] text-zinc-50 lg:min-w-24 lg:text-right">
          {new Intl.NumberFormat(locale === 'pt' ? 'pt-PT' : 'en-GB', {
            style: 'currency',
            currency: 'EUR',
          }).format(Number(service.price))}
        </p>
      </div>

      <div className="flex items-center gap-1 pl-3 lg:justify-end lg:pl-0">
        <Button
          variant="ghost"
          onClick={() => setEditingService(service)}
          className="text-zinc-200"
          aria-label={t('servicesListCard.edit', { name: service.name })}
        >
          {t('common.edit')}
        </Button>
        <Button
          disabled={loading}
          variant="ghost"
          onClick={() => handleToggleServiceActive(service)}
          className="text-zinc-400"
          aria-label={
            service.is_active === false
              ? locale === 'pt'
                ? `Ativar ${service.name}`
                : `Activate ${service.name}`
              : locale === 'pt'
                ? `Desativar ${service.name}`
                : `Deactivate ${service.name}`
          }
        >
          {service.is_active === false
            ? locale === 'pt'
              ? 'Ativar'
              : 'Activate'
            : locale === 'pt'
              ? 'Desativar'
              : 'Deactivate'}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onDuplicate(service)}
          className="ml-auto text-zinc-400 lg:ml-0"
          title={locale === 'pt' ? 'Duplicar' : 'Duplicate'}
          aria-label={
            locale === 'pt'
              ? `Duplicar ${service.name}`
              : `Duplicate ${service.name}`
          }
        >
          <Copy aria-hidden="true" />
        </Button>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="text-zinc-400 hover:text-red-300"
              title={t('common.delete')}
              aria-label={t('servicesListCard.delete', { name: service.name })}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent className="border-white/10 bg-zinc-950">
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t('servicesListCard.deleteTitle')}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {t('servicesListCard.deleteDescription')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="border-white/10 bg-transparent text-white">
                {t('servicesListCard.keep')}
              </AlertDialogCancel>
              <AlertDialogAction
                className="bg-red-600 text-white"
                onClick={() => handleDeleteService(service.id)}
              >
                {t('servicesListCard.deleteAction')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </article>
  );
}
