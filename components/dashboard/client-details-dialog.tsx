'use client';

import { useEffect, useState } from 'react';
import {
  CalendarClock,
  CalendarDays,
  Mail,
  Phone,
  Scissors,
  StickyNote,
  UserRound,
  Tag,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useLanguage } from '@/context/LanguageContext';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ClientPlansManager } from '@/components/dashboard/client-plans-manager';
import { Spinner } from '@/components/ui/spinner';
import { SilentraLoading } from '@/components/ui/silentra-loading';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type Relation<T> = T | T[] | null | undefined;

type ClientProfile = {
  id: string;
  name_complete: string;
  email?: string | null;
  num_phone?: string | null;
  birth_date?: string | null;
  style_notes?: string | null;
  created_at: string;
};

type Appointment = {
  id: string;
  date_hour: string;
  status: string;
  service_price?: number | string | null;
  value_products?: number | string | null;
  payment_method?: string | null;
  services?: Relation<{ name?: string | null; price?: number | string | null }>;
  professionals?: Relation<{ name?: string | null }>;
};

type ClientTag = {
  id: string;
  name: string;
  color?: string | null;
};

type ClientNote = {
  id: string;
  content: string;
  author_id?: string | null;
  created_at: string;
  updated_at?: string | null;
};

type MarketingPreference = {
  active: boolean;
  consentedAt: string | null;
  unsubscribedAt: string | null;
  email: string | null;
  smsActive: boolean;
  smsConsentedAt: string | null;
  smsUnsubscribedAt: string | null;
  phone: string | null;
};

type ClientDetails = {
  client: ClientProfile;
  appointments: Appointment[];
  upcomingAppointments: Appointment[];
  totalSpent: number;
  notes: ClientNote[];
  tags: ClientTag[];
};

interface ClientDetailsDialogProps {
  clientId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

async function authHeaders(
  contentType = false,
  sessionExpiredMessage: string,
): Promise<Record<string, string>> {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    throw new Error(sessionExpiredMessage);
  }

  return {
    Authorization: `Bearer ${session.access_token}`,
    ...(contentType ? { 'Content-Type': 'application/json' } : {}),
  };
}

function firstRelation<T>(value: Relation<T>): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function formatDate(value: string | null | undefined, locale: string) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat(locale === 'pt' ? 'pt-PT' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(value.includes('T') ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(date);
}

function formatCurrency(
  value: number | string | null | undefined,
  locale: string,
) {
  if (value === null || value === undefined || value === '') return '—';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';

  return new Intl.NumberFormat(locale === 'pt' ? 'pt-PT' : 'en-GB', {
    style: 'currency',
    currency: 'EUR',
  }).format(amount);
}

function statusLabel(status: string, t: (key: string) => string) {
  const statusKeys: Record<string, string> = {
    pending: 'common.pending',
    scheduled: 'common.confirmed',
    completed: 'common.completed',
    cancelled: 'common.cancelled',
  };
  const key = statusKeys[status];
  return key ? t(key) : status;
}

export function ClientDetailsDialog({
  clientId,
  open,
  onOpenChange,
}: ClientDetailsDialogProps) {
  const { t, locale } = useLanguage();
  const [details, setDetails] = useState<ClientDetails | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [availableTags, setAvailableTags] = useState<ClientTag[]>([]);
  const [selectedTagId, setSelectedTagId] = useState('');
  const [savingTag, setSavingTag] = useState(false);
  const [loading, setLoading] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadRetryKey, setLoadRetryKey] = useState(0);
  const [marketingPreference, setMarketingPreference] =
    useState<MarketingPreference | null>(null);
  const [marketingConsentConfirmed, setMarketingConsentConfirmed] =
    useState(false);
  const [smsMarketingConsentConfirmed, setSmsMarketingConsentConfirmed] =
    useState(false);
  const [savingMarketingPreference, setSavingMarketingPreference] =
    useState(false);

  useEffect(() => {
    if (!open || !clientId) return;

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setDetails(null);
    setNoteDraft('');
    setAvailableTags([]);
    setSelectedTagId('');
    setMarketingPreference(null);
    setMarketingConsentConfirmed(false);
    setSmsMarketingConsentConfirmed(false);

    void (async () => {
      try {
        const headers = await authHeaders(false, t('crm.sessionExpired'));
        const response = await fetch(`/api/crm/clients/${clientId}`, {
          headers,
          cache: 'no-store',
          signal: controller.signal,
        });
        const json = await response.json();

        if (!response.ok) {
          throw new Error(json.error ?? t('crmDetail.loadFailed'));
        }

        if (!controller.signal.aborted) {
          setDetails({
            client: json.client,
            appointments: Array.isArray(json.appointments)
              ? json.appointments
              : [],
            upcomingAppointments: Array.isArray(json.upcomingAppointments)
              ? json.upcomingAppointments
              : [],
            totalSpent: Number(json.totalSpent) || 0,
            notes: Array.isArray(json.notes) ? json.notes : [],
            tags: Array.isArray(json.tags) ? json.tags : [],
          });
          try {
            const tagsResponse = await fetch('/api/crm/tags', {
              headers,
              cache: 'no-store',
              signal: controller.signal,
            });
            if (tagsResponse.ok) {
              const tagsPayload = await tagsResponse.json();
              setAvailableTags(
                Array.isArray(tagsPayload.tags) ? tagsPayload.tags : [],
              );
            }
          } catch {
            if (!controller.signal.aborted) setAvailableTags([]);
          }

          try {
            const preferenceResponse = await fetch(
              '/api/crm/clients/' + clientId + '/marketing-preference',
              {
                headers,
                cache: 'no-store',
                signal: controller.signal,
              },
            );
            if (preferenceResponse.ok) {
              const preferencePayload = await preferenceResponse.json();
              if (!controller.signal.aborted) {
                setMarketingPreference(preferencePayload.preference ?? null);
              }
            } else if (!controller.signal.aborted) {
              setMarketingPreference(null);
            }
          } catch {
            if (!controller.signal.aborted) setMarketingPreference(null);
          }
        }
      } catch (requestError) {
        if (controller.signal.aborted) return;
        const message =
          requestError instanceof Error
            ? requestError.message
            : t('crmDetail.loadError');
        setError(message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [clientId, open, t, loadRetryKey]);

  async function updateMarketingPreference(
    consent: boolean,
    channel: 'email' | 'sms' = 'email',
  ) {
    if (!clientId || savingMarketingPreference) return;
    if (consent && channel === 'email' && !marketingConsentConfirmed) return;
    if (consent && channel === 'sms' && !smsMarketingConsentConfirmed) return;
    setSavingMarketingPreference(true);
    try {
      const headers = await authHeaders(true, t('crm.sessionExpired'));
      const response = await fetch(
        '/api/crm/clients/' + clientId + '/marketing-preference',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            consent,
            channel,
            confirmedByCustomer:
              consent &&
              (channel === 'email'
                ? marketingConsentConfirmed
                : smsMarketingConsentConfirmed),
          }),
        },
      );
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(
          payload.error ??
            (locale === 'pt'
              ? 'Não foi possível atualizar a autorização.'
              : 'Could not update marketing permission.'),
        );
      }
      setMarketingPreference(payload.preference ?? null);
      setMarketingConsentConfirmed(false);
      setSmsMarketingConsentConfirmed(false);
      toast.success(
        channel === 'email'
          ? consent
            ? locale === 'pt'
              ? 'Autorização de email registada.'
              : 'Email permission recorded.'
            : locale === 'pt'
              ? 'Autorização de email revogada.'
              : 'Email permission revoked.'
          : consent
            ? locale === 'pt'
              ? 'Autorização de SMS registada.'
              : 'SMS permission recorded.'
            : locale === 'pt'
              ? 'Autorização de SMS revogada.'
              : 'SMS permission revoked.',
      );
    } catch (saveError) {
      toast.error(
        saveError instanceof Error
          ? saveError.message
          : locale === 'pt'
            ? 'Não foi possível guardar a preferência.'
            : 'Could not save the preference.',
      );
    } finally {
      setSavingMarketingPreference(false);
    }
  }

  async function updateClientTag(tagId: string, action: 'add' | 'remove') {
    if (!clientId || !tagId || savingTag) return;
    setSavingTag(true);
    try {
      const headers = await authHeaders(
        action === 'add',
        t('crm.sessionExpired'),
      );
      const response = await fetch(
        `/api/crm/clients/${clientId}/tags${action === 'remove' ? `?tagId=${encodeURIComponent(tagId)}` : ''}`,
        {
          method: action === 'add' ? 'POST' : 'DELETE',
          headers,
          ...(action === 'add' ? { body: JSON.stringify({ tagId }) } : {}),
        },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          payload.error ??
            (locale === 'pt'
              ? 'Não foi possível atualizar as etiquetas.'
              : 'Could not update tags.'),
        );
      const tag = availableTags.find((item) => item.id === tagId);
      setDetails((current) =>
        current
          ? {
              ...current,
              tags:
                action === 'add'
                  ? [
                      ...current.tags.filter((item) => item.id !== tagId),
                      ...(tag ? [tag] : []),
                    ]
                  : current.tags.filter((item) => item.id !== tagId),
            }
          : current,
      );
      setSelectedTagId('');
      toast.success(
        locale === 'pt' ? 'Etiquetas atualizadas.' : 'Tags updated.',
      );
    } catch (tagError) {
      toast.error(
        tagError instanceof Error
          ? tagError.message
          : locale === 'pt'
            ? 'Erro ao atualizar etiquetas.'
            : 'Could not update tags.',
      );
    } finally {
      setSavingTag(false);
    }
  }

  async function addNote(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = noteDraft.trim();
    if (!clientId || !content || savingNote) return;

    setSavingNote(true);
    try {
      const response = await fetch(`/api/crm/clients/${clientId}/notes`, {
        method: 'POST',
        headers: await authHeaders(true, t('crm.sessionExpired')),
        body: JSON.stringify({ content }),
      });
      const json = await response.json();

      if (!response.ok || !json.note) {
        throw new Error(json.error ?? t('crmDetail.saveNoteFailed'));
      }

      setDetails((current) =>
        current
          ? { ...current, notes: [json.note as ClientNote, ...current.notes] }
          : current,
      );
      setNoteDraft('');
      toast.success(t('crmDetail.noteSaved'));
    } catch (saveError) {
      toast.error(
        saveError instanceof Error
          ? saveError.message
          : t('crmDetail.saveNoteError'),
      );
    } finally {
      setSavingNote(false);
    }
  }

  const client = details?.client;
  const appointments = details?.appointments ?? [];
  const upcomingAppointments = details?.upcomingAppointments ?? [];
  const notes = details?.notes ?? [];
  const tags = details?.tags ?? [];
  const completedAppointments = appointments.filter(
    (appointment) => appointment.status === 'completed',
  );
  const appointmentTotal = (appointment: Appointment) => {
    const service = firstRelation(appointment.services);
    const servicePrice =
      Number(appointment.service_price ?? service?.price) || 0;
    const productsPrice = Number(appointment.value_products) || 0;
    return servicePrice + productsPrice;
  };
  const totalSpent = details?.totalSpent ?? 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="isolate max-h-[90dvh] w-[calc(100%-1rem)] gap-5 overflow-y-auto overflow-x-hidden rounded-[1.75rem] border border-white/10 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.12),transparent_48%),#09090b] text-zinc-100 shadow-[0_24px_100px_-28px_rgba(0,0,0,0.9)] sm:max-w-5xl">
        <DialogHeader className="pr-10">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300">
            {t('crmDetail.profile')}
          </p>
          <DialogTitle className="text-xl sm:text-2xl">
            {client?.name_complete ?? t('crmDetail.loadingClient')}
          </DialogTitle>
          <DialogDescription>
            {client?.email || client?.num_phone || t('crmDetail.customerData')}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div
            className="flex min-h-56 items-center justify-center"
            role="status"
            aria-label={t('crmDetail.loadingClient')}
          >
            <SilentraLoading
              variant="compact"
              message={t('crmDetail.loadingClient')}
            />
          </div>
        ) : error ? (
          <div
            className="flex flex-col gap-3 rounded-xl border border-red-500/20 bg-red-500/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between"
            role="alert"
          >
            <p className="min-w-0 text-sm text-red-200">{error}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 shrink-0 border-red-400/25 text-red-100 hover:bg-red-500/10"
              onClick={() =>
                setLoadRetryKey((current) => current + 1)
              }
            >
              {locale === 'pt' ? 'Tentar novamente' : 'Try again'}
            </Button>
          </div>
        ) : client ? (
          <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,0.72fr)]">
            <section className="min-w-0 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Card className="border-white/[0.09] bg-gradient-to-br from-white/[0.045] via-white/[0.025] to-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]">
                  <CardContent className="p-4">
                    <p className="text-xs text-zinc-500">
                      {t('crmDetail.appointmentHistory')}
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {appointments.length + upcomingAppointments.length}
                    </p>
                  </CardContent>
                </Card>
                <Card className="border-white/[0.09] bg-gradient-to-br from-white/[0.045] via-white/[0.025] to-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]">
                  <CardContent className="p-4">
                    <p className="text-xs text-zinc-500">
                      {t('crmDetail.completedBookings')}
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {completedAppointments.length}
                    </p>
                  </CardContent>
                </Card>
                <Card className="border-white/[0.09] bg-gradient-to-br from-white/[0.045] via-white/[0.025] to-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]">
                  <CardContent className="p-4">
                    <p className="text-xs text-zinc-500">
                      {t('crmDetail.totalSpent')}
                    </p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">
                      {formatCurrency(totalSpent, locale)}
                    </p>
                  </CardContent>
                </Card>
                <Card className="border-white/[0.09] bg-gradient-to-br from-white/[0.045] via-white/[0.025] to-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]">
                  <CardContent className="p-4">
                    <p className="text-xs text-zinc-500">
                      {locale === 'pt' ? 'Última visita' : 'Last visit'}
                    </p>
                    <p className="mt-1 text-sm font-semibold tabular-nums">
                      {completedAppointments[0]
                        ? formatDate(completedAppointments[0].date_hour, locale)
                        : '—'}
                    </p>
                  </CardContent>
                </Card>
              </div>

              <Card className="min-w-0 border-white/[0.09] bg-gradient-to-br from-white/[0.045] via-white/[0.025] to-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <CalendarClock className="size-5 text-emerald-300" />
                    {t('clientsPage.upcomingAppointments')}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {upcomingAppointments.length === 0 ? (
                    <p className="text-sm text-zinc-500">
                      {t('clientsPage.noUpcomingAppointments')}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {upcomingAppointments.map((appointment) => {
                        const service = firstRelation(appointment.services);
                        const professional = firstRelation(
                          appointment.professionals,
                        );
                        return (
                          <article
                            key={appointment.id}
                            className="flex min-w-0 flex-col gap-2 rounded-xl border border-blue-500/15 bg-blue-500/[0.04] p-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-zinc-100">
                                {formatDate(appointment.date_hour, locale)}
                              </p>
                              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
                                <span>
                                  {service?.name ||
                                    t('clientsPage.unknownService')}
                                </span>
                                {professional?.name ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{professional.name}</span>
                                  </>
                                ) : null}
                                <span aria-hidden="true">·</span>
                                <span>
                                  {statusLabel(appointment.status, t)}
                                </span>
                              </p>
                            </div>
                            <p className="shrink-0 text-sm font-medium tabular-nums text-zinc-200">
                              {formatCurrency(
                                appointmentTotal(appointment),
                                locale,
                              )}
                            </p>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="min-w-0 border-white/[0.09] bg-gradient-to-br from-white/[0.045] via-white/[0.025] to-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <CalendarDays className="size-5 text-emerald-300" />
                    {t('crmDetail.appointmentHistory')}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {appointments.length === 0 ? (
                    <p className="text-sm text-zinc-500">
                      {t('crmDetail.noAppointments')}
                    </p>
                  ) : (
                    <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                      {appointments.map((appointment) => {
                        const service = firstRelation(appointment.services);
                        const professional = firstRelation(
                          appointment.professionals,
                        );

                        return (
                          <article
                            key={appointment.id}
                            className="flex min-w-0 flex-col gap-2 rounded-xl border border-white/[0.08] bg-black/20 transition-colors duration-200 hover:border-emerald-400/20 hover:bg-white/[0.035] p-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-zinc-100">
                                {formatDate(appointment.date_hour, locale)}
                              </p>
                              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
                                <span>{service?.name || '—'}</span>
                                {professional?.name ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{professional.name}</span>
                                  </>
                                ) : null}
                                <span aria-hidden="true">·</span>
                                <span>
                                  {statusLabel(appointment.status, t)}
                                </span>
                              </p>
                              {appointment.payment_method ? (
                                <p className="mt-1 text-xs text-zinc-600">
                                  {appointment.payment_method}
                                </p>
                              ) : null}
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="text-sm font-medium tabular-nums text-zinc-200">
                                {formatCurrency(
                                  appointment.status === 'completed'
                                    ? appointmentTotal(appointment)
                                    : null,
                                  locale,
                                )}
                              </p>
                              {appointment.status === 'completed' ? (
                                <p className="mt-1 text-[11px] text-zinc-500">
                                  {t('clientsPage.serviceAndProducts', {
                                    service: formatCurrency(
                                      Number(
                                        appointment.service_price ??
                                          service?.price,
                                      ) || 0,
                                      locale,
                                    ),
                                    products: formatCurrency(
                                      Number(appointment.value_products) || 0,
                                      locale,
                                    ),
                                  })}
                                </p>
                              ) : null}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </section>

            <aside className="min-w-0 space-y-4">
              <Card className="border-white/[0.09] bg-gradient-to-br from-white/[0.045] via-white/[0.025] to-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <UserRound className="size-5 text-emerald-300" />
                    {t('crmDetail.customerData')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <Mail className="mt-0.5 size-4 shrink-0 text-zinc-500" />
                    <div className="min-w-0">
                      <p className="text-xs text-zinc-500">
                        {t('crmDetail.email')}
                      </p>
                      <p className="break-all">
                        {client.email || t('crmDetail.noEmail')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Phone className="mt-0.5 size-4 shrink-0 text-zinc-500" />
                    <div className="min-w-0">
                      <p className="text-xs text-zinc-500">
                        {t('crmDetail.phone')}
                      </p>
                      <p>{client.num_phone || t('crmDetail.noPhone')}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <CalendarDays className="mt-0.5 size-4 shrink-0 text-zinc-500" />
                    <div className="min-w-0">
                      <p className="text-xs text-zinc-500">
                        {t('crmDetail.customerSince')}
                      </p>
                      <p>{formatDate(client.created_at, locale)}</p>
                    </div>
                  </div>
                  {client.birth_date ? (
                    <div className="flex items-start gap-2.5">
                      <CalendarDays className="mt-0.5 size-4 shrink-0 text-zinc-500" />
                      <div className="min-w-0">
                        <p className="text-xs text-zinc-500">
                          {t('crmDetail.birthDate')}
                        </p>
                        <p>{formatDate(client.birth_date, locale)}</p>
                      </div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              {marketingPreference ? (
                <>
                <Card className="border-white/[0.09] bg-gradient-to-br from-white/[0.045] via-white/[0.025] to-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]">
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Mail className="size-5 text-emerald-300" />
                      {locale === 'pt'
                        ? 'Comunicações por email'
                        : 'Email marketing'}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-center gap-2">
                      <span
                        className={
                          marketingPreference.active
                            ? 'size-2 rounded-full bg-emerald-300'
                            : 'size-2 rounded-full bg-zinc-500'
                        }
                        aria-hidden="true"
                      />
                      <p className="text-sm font-medium">
                        {marketingPreference.active
                          ? locale === 'pt'
                            ? 'Autorização ativa'
                            : 'Permission active'
                          : locale === 'pt'
                            ? 'Sem autorização ativa'
                            : 'No active permission'}
                      </p>
                    </div>
                    {marketingPreference.active && marketingPreference.consentedAt ? (
                      <p className="text-xs text-zinc-500">
                        {locale === 'pt' ? 'Registada em' : 'Recorded on'}{' '}
                        {formatDate(marketingPreference.consentedAt, locale)}
                      </p>
                    ) : null}
                    {!marketingPreference.email ? (
                      <p className="text-xs text-zinc-500">
                        {locale === 'pt'
                          ? 'Adiciona um email à ficha antes de registares a autorização.'
                          : 'Add an email address before recording permission.'}
                      </p>
                    ) : null}
                    {marketingPreference.active ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={savingMarketingPreference}
                        onClick={() => void updateMarketingPreference(false)}
                      >
                        {savingMarketingPreference
                          ? locale === 'pt'
                            ? 'A guardar…'
                            : 'Saving…'
                          : locale === 'pt'
                            ? 'Revogar autorização'
                            : 'Revoke permission'}
                      </Button>
                    ) : (
                      <div className="space-y-3">
                        <label className="flex items-start gap-2.5 text-xs leading-5 text-zinc-400">
                          <input
                            type="checkbox"
                            checked={marketingConsentConfirmed}
                            onChange={(event) =>
                              setMarketingConsentConfirmed(event.target.checked)
                            }
                            disabled={!marketingPreference.email || savingMarketingPreference}
                            className="mt-0.5 size-4 shrink-0 accent-emerald-500"
                          />
                          <span>
                            {locale === 'pt'
                              ? 'O cliente confirmou expressamente que quer receber novidades e campanhas por email desta barbearia.'
                              : 'The customer explicitly confirmed they want to receive news and campaigns from this barbershop by email.'}
                          </span>
                        </label>
                        <Button
                          type="button"
                          size="sm"
                          disabled={
                            !marketingPreference.email ||
                            !marketingConsentConfirmed ||
                            savingMarketingPreference
                          }
                          onClick={() => void updateMarketingPreference(true)}
                        >
                          {savingMarketingPreference
                            ? locale === 'pt'
                              ? 'A guardar…'
                              : 'Saving…'
                            : locale === 'pt'
                              ? 'Registar autorização'
                              : 'Record permission'}
                        </Button>
                      </div>
                    )}
                    <p className="text-[11px] leading-4 text-zinc-500">
                      {locale === 'pt'
                        ? 'Regista apenas uma autorização dada pelo próprio cliente. O cliente pode cancelar a subscrição em qualquer email.'
                        : 'Only record permission given by the customer. They can unsubscribe from any campaign email.'}
                    </p>
                  </CardContent>
                </Card>
                <Card className="border-white/[0.09] bg-gradient-to-br from-white/[0.045] via-white/[0.025] to-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]">
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Phone className="size-4 text-emerald-300" />
                      {locale === 'pt' ? 'Marketing por SMS' : 'SMS marketing'}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-center gap-2">
                      <span
                        className={
                          marketingPreference.smsActive
                            ? 'size-2 rounded-full bg-emerald-300'
                            : 'size-2 rounded-full bg-zinc-500'
                        }
                        aria-hidden="true"
                      />
                      <p className="text-sm font-medium">
                        {marketingPreference.smsActive
                          ? locale === 'pt'
                            ? 'Autorização ativa'
                            : 'Permission active'
                          : locale === 'pt'
                            ? 'Sem autorização ativa'
                            : 'No active permission'}
                      </p>
                    </div>
                    {marketingPreference.smsActive && marketingPreference.smsConsentedAt ? (
                      <p className="text-xs text-zinc-500">
                        {locale === 'pt' ? 'Registada em' : 'Recorded on'}{' '}
                        {formatDate(marketingPreference.smsConsentedAt, locale)}
                      </p>
                    ) : null}
                    {!marketingPreference.phone ? (
                      <p className="text-xs text-zinc-500">
                        {locale === 'pt'
                          ? 'Adiciona um número de telefone válido à ficha antes de registares a autorização.'
                          : 'Add a valid phone number before recording permission.'}
                      </p>
                    ) : null}
                    {marketingPreference.smsActive ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={savingMarketingPreference}
                        onClick={() => void updateMarketingPreference(false, 'sms')}
                      >
                        {savingMarketingPreference
                          ? locale === 'pt'
                            ? 'A guardar…'
                            : 'Saving…'
                          : locale === 'pt'
                            ? 'Revogar autorização SMS'
                            : 'Revoke SMS permission'}
                      </Button>
                    ) : (
                      <div className="space-y-3">
                        <label className="flex items-start gap-2.5 text-xs leading-5 text-zinc-400">
                          <input
                            type="checkbox"
                            checked={smsMarketingConsentConfirmed}
                            onChange={(event) =>
                              setSmsMarketingConsentConfirmed(event.target.checked)
                            }
                            disabled={!marketingPreference.phone || savingMarketingPreference}
                            className="mt-0.5 size-4 shrink-0 accent-emerald-500"
                          />
                          <span>
                            {locale === 'pt'
                              ? 'O cliente confirmou expressamente que quer receber campanhas promocionais por SMS desta barbearia.'
                              : 'The customer explicitly confirmed they want to receive promotional SMS from this barbershop.'}
                          </span>
                        </label>
                        <Button
                          type="button"
                          size="sm"
                          disabled={
                            !marketingPreference.phone ||
                            !smsMarketingConsentConfirmed ||
                            savingMarketingPreference
                          }
                          onClick={() => void updateMarketingPreference(true, 'sms')}
                        >
                          {savingMarketingPreference
                            ? locale === 'pt'
                              ? 'A guardar…'
                              : 'Saving…'
                            : locale === 'pt'
                              ? 'Registar autorização SMS'
                              : 'Record SMS permission'}
                        </Button>
                      </div>
                    )}
                    <p className="text-[11px] leading-4 text-zinc-500">
                      {locale === 'pt'
                        ? 'Regista apenas uma autorização dada pelo próprio cliente. Cada SMS promocional inclui um link para cancelar a subscrição. As mensagens operacionais da marcação são independentes.'
                        : 'Only record permission given by the customer. Each promotional SMS includes an unsubscribe link. Operational booking messages are separate.'}
                    </p>
                  </CardContent>
                </Card>
                </>
              ) : null}

              <ClientPlansManager clientId={client.id} />

              {client.style_notes?.trim() ? (
                <Card className="border-white/[0.09] bg-gradient-to-br from-white/[0.045] via-white/[0.025] to-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]">
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Scissors className="size-5 text-emerald-300" />
                      {t('crmDetail.styleNotes')}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="whitespace-pre-wrap break-words text-sm text-zinc-300">
                      {client.style_notes}
                    </p>
                  </CardContent>
                </Card>
              ) : null}

              <Card className="border-white/[0.09] bg-gradient-to-br from-white/[0.045] via-white/[0.025] to-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Tag className="size-5 text-emerald-300" />
                    {locale === 'pt' ? 'Etiquetas do cliente' : 'Customer tags'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {tags.length ? (
                      tags.map((tag) => (
                        <span
                          key={tag.id}
                          className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/20 bg-blue-500/[0.08] px-3 py-1.5 text-xs text-blue-100"
                        >
                          {tag.name}
                          {availableTags.some(
                            (availableTag) => availableTag.id === tag.id,
                          ) ? (
                            <button
                              type="button"
                              disabled={savingTag}
                              onClick={() =>
                                void updateClientTag(tag.id, 'remove')
                              }
                              aria-label={
                                locale === 'pt'
                                  ? `Remover etiqueta ${tag.name}`
                                  : `Remove tag ${tag.name}`
                              }
                              className="rounded-full p-0.5 text-blue-200/70 hover:bg-white/10 hover:text-white"
                            >
                              ×
                            </button>
                          ) : null}
                        </span>
                      ))
                    ) : (
                      <p className="text-xs text-zinc-500">
                        {locale === 'pt'
                          ? 'Ainda não existem etiquetas associadas.'
                          : 'No tags assigned yet.'}
                      </p>
                    )}
                  </div>
                  {availableTags.filter(
                    (tag) => !tags.some((assigned) => assigned.id === tag.id),
                  ).length ? (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <select
                        value={selectedTagId}
                        onChange={(event) =>
                          setSelectedTagId(event.target.value)
                        }
                        disabled={savingTag}
                        aria-label={
                          locale === 'pt' ? 'Escolher etiqueta' : 'Choose tag'
                        }
                        className="min-h-10 min-w-0 flex-1 rounded-lg border border-white/10 bg-zinc-950 px-3 text-sm text-zinc-200"
                      >
                        <option value="">
                          {locale === 'pt'
                            ? 'Selecionar etiqueta…'
                            : 'Select a tag…'}
                        </option>
                        {availableTags
                          .filter(
                            (tag) =>
                              !tags.some((assigned) => assigned.id === tag.id),
                          )
                          .map((tag) => (
                            <option key={tag.id} value={tag.id}>
                              {tag.name}
                            </option>
                          ))}
                      </select>
                      <Button
                        type="button"
                        disabled={!selectedTagId || savingTag}
                        onClick={() =>
                          void updateClientTag(selectedTagId, 'add')
                        }
                        className="min-h-10"
                      >
                        {locale === 'pt' ? 'Adicionar etiqueta' : 'Add tag'}
                      </Button>
                    </div>
                  ) : null}
                  {availableTags.length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      {locale === 'pt'
                        ? 'As etiquetas avançadas não estão disponíveis neste plano ou ainda não foram criadas.'
                        : 'Advanced tags are unavailable on this plan or have not been created yet.'}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
              <Card className="border-white/[0.09] bg-gradient-to-br from-white/[0.045] via-white/[0.025] to-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <StickyNote className="size-5 text-emerald-300" />
                    {t('crmDetail.internalNotes')}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={addNote} className="space-y-2.5">
                    <Textarea
                      value={noteDraft}
                      onChange={(event) => setNoteDraft(event.target.value)}
                      maxLength={5000}
                      rows={3}
                      placeholder={t('crmDetail.notePlaceholder')}
                      disabled={savingNote}
                    />
                    <Button
                      type="submit"
                      disabled={savingNote || !noteDraft.trim()}
                      className="min-h-10 w-full"
                    >
                      {savingNote ? <Spinner className="mr-2 size-4" /> : null}
                      {t('crmDetail.saveNote')}
                    </Button>
                  </form>

                  <div className="mt-4 space-y-2.5">
                    {notes.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-white/10 p-3 text-xs text-zinc-500">
                        {t('crmDetail.noNotes')}
                      </p>
                    ) : (
                      notes.map((item) => (
                        <article
                          key={item.id}
                          className="rounded-xl border border-white/[0.08] bg-black/20 transition-colors duration-200 hover:border-emerald-400/20 hover:bg-white/[0.035] p-3"
                        >
                          <p className="whitespace-pre-wrap break-words text-sm text-zinc-200">
                            {item.content}
                          </p>
                          <p className="mt-2 text-[11px] text-zinc-500">
                            {formatDate(item.created_at, locale)}
                          </p>
                        </article>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            </aside>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
