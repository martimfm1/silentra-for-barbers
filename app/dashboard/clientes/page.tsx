'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { AlertTriangle, RefreshCw, Users } from 'lucide-react';
import { toast } from 'sonner';

import { Client } from '@/types';
import { createClient } from '@/lib/supabase/client';
import { useBarbershop } from '@/context/BarbershopContext';
import { useLanguage } from '@/context/LanguageContext';
import { useDashboardLocation } from '@/context/DashboardLocationContext';
import { useClients } from '@/app/state/_hooks/dashboard/useClients';

import { ManagementPageHeader } from '@/app/dashboard/_components/shared/ManagementPageHeader';
import { ClientsListCard } from '@/app/dashboard/_components/cards/ClientsListCard';
import { ClientDetailsDialog } from '@/components/dashboard/client-details-dialog';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';

const CLIENTS_PAGE_SIZE = 50;

export default function ClientesPage() {
  const { t, locale } = useLanguage();
  const { barbershopId, loading: isLoadingBarbershop } = useBarbershop();
  const [clients, setClients] = useState<Client[]>([]);
  const [totalClients, setTotalClients] = useState(0);
  const {
    activeLocation,
    activeLocationId,
    ready: locationReady,
  } = useDashboardLocation();
  const [searchClientQuery, setSearchClientQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [sortBy, setSortBy] = useState<'recent' | 'name' | 'visits' | 'spent'>(
    'recent',
  );
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [showAddClientForm, setShowAddClientForm] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasLoadedClients, setHasLoadedClients] = useState(false);
  const requestController = useRef<AbortController | null>(null);
  const hasLoadedClientsRef = useRef(false);
  const lastBarbershopIdRef = useRef<string | null | undefined>(undefined);

  const fetchClients = useCallback(async () => {
    if (!barbershopId) {
      setClients([]);
      setTotalClients(0);
      hasLoadedClientsRef.current = true;
      setHasLoadedClients(true);
      setLoadError(null);
      setLoadingInitial(false);
      return;
    }

    requestController.current?.abort();
    const controller = new AbortController();
    requestController.current = controller;
    setLoadingInitial(!hasLoadedClientsRef.current);
    setLoadError(null);

    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error(t('crm.sessionExpired'));
      }

      const params = new URLSearchParams({
        limit: String(CLIENTS_PAGE_SIZE),
        offset: String(offset),
      });
      const search = searchClientQuery.trim();
      if (search) params.set('search', search);
      params.set('sort', sortBy);
      if (activeLocationId) params.set('locationId', activeLocationId);

      const response = await fetch(`/api/crm/clients?${params.toString()}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: 'no-store',
        signal: controller.signal,
      });
      const payload = await response.json();

      if (!response.ok || !Array.isArray(payload.clients)) {
        throw new Error(payload.error ?? t('clientsPage.loadError'));
      }

      const total = Number(payload.total) || 0;
      const lastValidOffset =
        total > 0
          ? Math.floor((total - 1) / CLIENTS_PAGE_SIZE) * CLIENTS_PAGE_SIZE
          : 0;

      setTotalClients(total);
      if (offset > lastValidOffset) {
        setOffset(lastValidOffset);
        return;
      }

      setClients(payload.clients as Client[]);
      hasLoadedClientsRef.current = true;
      setHasLoadedClients(true);
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error('[Clientes Sync Error]:', error);
      const message =
        error instanceof Error ? error.message : t('clientsPage.loadError');
      setLoadError(message);
      toast.error(message);
    } finally {
      if (!controller.signal.aborted) setLoadingInitial(false);
    }
  }, [activeLocationId, barbershopId, offset, searchClientQuery, sortBy, t]);

  useEffect(() => {
    if (isLoadingBarbershop || (barbershopId && !locationReady)) return;

    const currentBarbershopId = barbershopId ?? null;
    if (lastBarbershopIdRef.current !== currentBarbershopId) {
      lastBarbershopIdRef.current = currentBarbershopId;
      requestController.current?.abort();
      hasLoadedClientsRef.current = false;
      setHasLoadedClients(false);
      setClients([]);
      setTotalClients(0);
      setLoadError(null);
      setLoadingInitial(true);
      if (offset !== 0) {
        setOffset(0);
        return;
      }
    }

    const timer = window.setTimeout(
      () => void fetchClients(),
      searchClientQuery.trim() ? 250 : 0,
    );

    return () => {
      window.clearTimeout(timer);
      requestController.current?.abort();
    };
  }, [
    barbershopId,
    fetchClients,
    isLoadingBarbershop,
    locationReady,
    offset,
    searchClientQuery,
  ]);

  useEffect(() => {
    setOffset(0);
  }, [activeLocationId]);

  useEffect(
    () => () => {
      requestController.current?.abort();
    },
    [],
  );

  const updateSearch = (value: string) => {
    setSearchClientQuery(value);
    setOffset(0);
  };

  const {
    loadingClients,
    newClientData,
    setNewClientData,
    editingClient,
    setEditingClient,
    handleCreateClient,
    handleUpdateClient,
    handleDeleteClient,
  } = useClients(barbershopId, fetchClients);

  const lastClientDialogBarbershopIdRef = useRef<string | null | undefined>(
    undefined,
  );
  useEffect(() => {
    if (isLoadingBarbershop) {
      setSelectedClientId(null);
      setEditingClient(null);
      setShowAddClientForm(false);
      return;
    }

    const currentBarbershopId = barbershopId ?? null;
    if (lastClientDialogBarbershopIdRef.current !== currentBarbershopId) {
      lastClientDialogBarbershopIdRef.current = currentBarbershopId;
      setSelectedClientId(null);
      setEditingClient(null);
      setShowAddClientForm(false);
    }
  }, [barbershopId, isLoadingBarbershop, setEditingClient]);

  const currentPage = Math.floor(offset / CLIENTS_PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(totalClients / CLIENTS_PAGE_SIZE));

  return (
    <div className="w-full min-w-0">
      <div className="space-y-6">
        <ManagementPageHeader
          icon={Users}
          eyebrow={t('clientsPage.eyebrow')}
          title={t('clientsPage.title')}
          description={
            activeLocation
              ? locale === 'en'
                ? `Clients with bookings at ${activeLocation.name}.`
                : `Clientes com marcações em ${activeLocation.name}.`
              : t('clientsPage.description')
          }
          accentClassName="text-zinc-300 bg-[#202020] border-white/10"
        />

        {isLoadingBarbershop || loadingInitial ? (
          <ClientsListSkeleton />
        ) : loadError && !hasLoadedClients ? (
          <div className="flex flex-col items-start gap-3 rounded-2xl border border-amber-300/20 bg-amber-300/[0.04] px-5 py-12 text-left">
            <div role="alert" className="flex flex-col items-center gap-2">
              <AlertTriangle
                className="size-7 text-amber-200"
                aria-hidden="true"
              />
              <h2 className="font-medium">{t('clientsPage.title')}</h2>
              <p className="max-w-lg text-sm text-muted-foreground">
                {loadError}
              </p>
            </div>
            <Button variant="outline" onClick={() => void fetchClients()}>
              <RefreshCw className="mr-2 size-4" aria-hidden="true" />
              {t('common.retry')}
            </Button>
          </div>
        ) : (
          <>
            {loadError && (
              <div
                role="alert"
                className="mb-4 flex flex-col gap-3 rounded-md border border-amber-300/20 bg-amber-300/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-100">
                    {loadError}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {t('clientsPage.previousResultsHint')}
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={() => void fetchClients()}
                  className="shrink-0"
                >
                  <RefreshCw className="mr-2 size-4" aria-hidden="true" />
                  {t('common.retry')}
                </Button>
              </div>
            )}
            <ClientsListCard
              clientsCount={totalClients}
              filteredClients={clients}
              searchClientQuery={searchClientQuery}
              setSearchClientQuery={updateSearch}
              showAddClientForm={showAddClientForm}
              setShowAddClientForm={setShowAddClientForm}
              newClientData={newClientData}
              setNewClientData={setNewClientData}
              handleCreateClient={handleCreateClient}
              setEditingClient={setEditingClient}
              handleDeleteClient={handleDeleteClient}
              onViewClient={(client) => setSelectedClientId(client.id)}
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={(page) => setOffset((page - 1) * CLIENTS_PAGE_SIZE)}
              sortBy={sortBy}
              setSortBy={(value) => {
                setSortBy(value);
                setOffset(0);
              }}
              loading={loadingClients}
            />
          </>
        )}

        <ClientDetailsDialog
          clientId={selectedClientId}
          open={Boolean(selectedClientId)}
          onOpenChange={(open) => {
            if (!open) setSelectedClientId(null);
          }}
        />

        <EditClientDialog
          editingClient={editingClient}
          onClose={() => setEditingClient(null)}
          onUpdate={handleUpdateClient}
          onChange={setEditingClient}
          loading={loadingClients}
        />
      </div>
    </div>
  );
}

function ClientsListSkeleton() {
  const { t } = useLanguage();
  return (
    <div
      role="status"
      aria-label={t('clientsPage.loading')}
      className="grid gap-3 md:grid-cols-2 lg:grid-cols-3"
    >
      {[...Array(6)].map((_, i) => (
        <div
          key={i}
          className="h-36 animate-pulse rounded-2xl border border-white/5 bg-[#191919]"
        />
      ))}
    </div>
  );
}

interface EditClientDialogProps {
  editingClient: Client | null;
  onClose: () => void;
  onUpdate: (e: React.FormEvent) => void;
  onChange: (client: Client) => void;
  loading: boolean;
}

function EditClientDialog({
  editingClient,
  onClose,
  onUpdate,
  onChange,
  loading,
}: EditClientDialogProps) {
  const { t } = useLanguage();

  return (
    <Dialog open={!!editingClient} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto border-white/10 bg-[#191919] text-white sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{t('clientsPage.editTitle')}</DialogTitle>
        </DialogHeader>

        {editingClient && (
          <form onSubmit={onUpdate} className="grid gap-4 py-4">
            <div className="grid gap-2">
              <label
                htmlFor="edit-client-name"
                className="text-xs text-zinc-400"
              >
                {t('clientsPage.name')}
              </label>
              <input
                id="edit-client-name"
                required
                disabled={loading}
                className="min-h-11 rounded-md border border-white/10 bg-[#202020] p-2.5 text-sm outline-none focus:border-emerald-400/50"
                value={editingClient.name_complete ?? ''}
                onChange={(e) =>
                  onChange({ ...editingClient, name_complete: e.target.value })
                }
              />
            </div>

            <div className="grid gap-2">
              <label
                htmlFor="edit-client-phone"
                className="text-xs text-zinc-400"
              >
                {t('clientsPage.phone')}
              </label>
              <input
                id="edit-client-phone"
                required
                disabled={loading}
                type="tel"
                className="min-h-11 rounded-md border border-white/10 bg-[#202020] p-2.5 text-sm outline-none focus:border-emerald-400/50"
                value={editingClient.num_phone ?? ''}
                onChange={(e) =>
                  onChange({ ...editingClient, num_phone: e.target.value })
                }
              />
            </div>

            <div className="grid gap-2">
              <label
                htmlFor="edit-client-email"
                className="text-xs text-zinc-400"
              >
                {t('auth.email')}
              </label>
              <input
                id="edit-client-email"
                disabled={loading}
                type="email"
                className="min-h-11 rounded-md border border-white/10 bg-[#202020] p-2.5 text-sm outline-none focus:border-emerald-400/50"
                value={editingClient.email ?? ''}
                onChange={(e) =>
                  onChange({ ...editingClient, email: e.target.value })
                }
              />
            </div>

            <div className="grid gap-2">
              <label
                htmlFor="edit-client-birth-date"
                className="text-xs text-zinc-400"
              >
                {t('clientsPage.birthDate')}{' '}
                <span className="text-zinc-400">
                  {t('clientsPage.optional')}
                </span>
              </label>
              <input
                id="edit-client-birth-date"
                disabled={loading}
                type="date"
                className="min-h-11 rounded-md border border-white/10 bg-[#202020] p-2.5 text-sm outline-none focus:border-emerald-400/50"
                value={editingClient.birth_date ?? ''}
                onChange={(e) =>
                  onChange({
                    ...editingClient,
                    birth_date: e.target.value || null,
                  })
                }
              />
            </div>

            <div className="grid gap-2">
              <label
                htmlFor="edit-client-style-notes"
                className="text-xs text-zinc-400"
              >
                {t('crmDetail.styleNotes')}
              </label>
              <Textarea
                id="edit-client-style-notes"
                disabled={loading}
                rows={3}
                maxLength={5000}
                value={editingClient.style_notes ?? ''}
                onChange={(e) =>
                  onChange({ ...editingClient, style_notes: e.target.value })
                }
              />
            </div>

            <DialogFooter>
              <Button
                aria-label={loading ? 'A guardar cliente' : 'Guardar cliente'}
                type="submit"
                disabled={loading}
                className="min-h-11 w-full bg-[#36E6A0] text-[#101010] hover:bg-[#36E6A0]"
              >
                {loading ? (
                  <Spinner className="size-4" />
                ) : (
                  t('clientsPage.saveChanges')
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
