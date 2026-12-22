'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  Loader2,
  Package,
  Scissors,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Client, Professional, Service } from '@/types';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients: Client[];
  services: Service[];
  professionals: Professional[];
  locale: 'pt' | 'en';
  onCreated: () => void | Promise<void>;
};

type MatchField = 'email' | 'phone' | 'name';
type PendingClientMatch = {
  matches: Client[];
  matchedBy: MatchField;
  lookupKey: string;
};

type PastDay = {
  dateStr: string;
  weekdayShort: string;
  dayNumeric: number;
  monthShort: string;
  fullDateFormatted: string;
  isToday: boolean;
};

function localDateValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

function oneMonthBefore(date: Date) {
  const result = new Date(date);
  const preferredDay = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() - 1);
  const lastDayOfPreviousMonth = new Date(
    result.getFullYear(),
    result.getMonth() + 1,
    0,
  ).getDate();
  result.setDate(Math.min(preferredDay, lastDayOfPreviousMonth));
  result.setHours(12, 0, 0, 0);
  return result;
}

function buildPastDays(locale: 'pt' | 'en'): PastDay[] {
  const dateLocale = locale === 'pt' ? 'pt-PT' : 'en-GB';
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const firstAllowedDay = oneMonthBefore(today);
  const days: PastDay[] = [];

  for (let offset = 0; ; offset += 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - offset);
    if (date.getTime() < firstAllowedDay.getTime()) break;

    const full = date.toLocaleDateString(dateLocale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    days.push({
      dateStr: localDateValue(date),
      weekdayShort:
        locale === 'pt'
          ? ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][date.getDay()]
          : date
              .toLocaleDateString(dateLocale, { weekday: 'short' })
              .replace('.', '')
              .toUpperCase(),
      dayNumeric: date.getDate(),
      monthShort: date
        .toLocaleDateString(dateLocale, { month: 'short' })
        .replace('.', ''),
      fullDateFormatted:
        full.charAt(0).toLocaleUpperCase(dateLocale) + full.slice(1),
      isToday: offset === 0,
    });
  }

  return days;
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function normalizePhone(value: string) {
  let digits = value.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('351') && digits.length >= 12) digits = digits.slice(3);
  return digits;
}

function normalizeName(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

const fieldClass =
  'min-h-11 w-full min-w-0 rounded-xl border border-white/10 bg-white/[0.045] px-3 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-emerald-400/50 focus:ring-2 focus:ring-emerald-400/10 disabled:cursor-not-allowed disabled:opacity-60 [color-scheme:dark]';

const sectionClass =
  'space-y-4 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 shadow-[0_12px_40px_rgba(0,0,0,0.12)] sm:p-5';

export function RegisterCompletedAppointmentDialog({
  open,
  onOpenChange,
  clients,
  services,
  professionals,
  locale,
  onCreated,
}: Props) {
  const isEnglish = locale === 'en';
  const days = useMemo(() => buildPastDays(locale), [locale, open]);
  const today = days[0]?.dateStr ?? localDateValue();
  const [clientId, setClientId] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [pendingClientMatch, setPendingClientMatch] =
    useState<PendingClientMatch | null>(null);
  const dismissedMatchesRef = useRef(new Set<string>());
  const [serviceId, setServiceId] = useState('');
  const [professionalId, setProfessionalId] = useState('');
  const [date, setDate] = useState(today);
  const [time, setTime] = useState('');
  const [calendarExpanded, setCalendarExpanded] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('');
  const [descriptionProducts, setDescriptionProducts] = useState('');
  const [valueProducts, setValueProducts] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedClient = clients.find((client) => client.id === clientId);
  const selectedService = services.find((service) => service.id === serviceId);
  const rawServiceDuration = Number(selectedService?.duration ?? 30);
  const serviceDurationMinutes = Number.isFinite(rawServiceDuration)
    ? Math.min(Math.max(Math.round(rawServiceDuration), 1), 1440)
    : 30;
  const selectedDay = days.find((day) => day.dateStr === date) ?? days[0];
  const visibleDays = calendarExpanded ? days : days.slice(0, 7);
  const hasPastSelection = Boolean(
    date &&
    time &&
    new Date(date + 'T' + time + ':00').getTime() +
      serviceDurationMinutes * 60_000 <=
      Date.now(),
  );

  useEffect(() => {
    if (!open) return;
    setClientId('');
    setManualName('');
    setManualPhone('');
    setManualEmail('');
    setPendingClientMatch(null);
    dismissedMatchesRef.current.clear();
    setServiceId(services[0]?.id ?? '');
    setProfessionalId(professionals[0]?.id ?? '');
    setDate(today);
    setTime('');
    setCalendarExpanded(false);
    setPaymentMethod('');
    setDescriptionProducts('');
    setValueProducts('');
  }, [open, professionals, services, today]);

  const checkForExistingClient = (field: MatchField, rawValue: string) => {
    if (clientId) return;

    const normalizedValue =
      field === 'email'
        ? normalizeEmail(rawValue)
        : field === 'phone'
          ? normalizePhone(rawValue)
          : normalizeName(rawValue);

    if (
      !normalizedValue ||
      (field === 'email' &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedValue)) ||
      (field === 'phone' && normalizedValue.length < 8) ||
      (field === 'name' && normalizedValue.length < 3)
    ) {
      return;
    }

    const lookupKey = field + ':' + normalizedValue;
    if (dismissedMatchesRef.current.has(lookupKey)) return;

    const matchingClients = clients.filter((client) => {
      if (field === 'email') {
        return normalizeEmail(client.email ?? '') === normalizedValue;
      }
      if (field === 'phone') {
        const savedPhone = normalizePhone(client.num_phone ?? '');
        return savedPhone.length >= 8 && savedPhone === normalizedValue;
      }
      return normalizeName(client.name_complete ?? '') === normalizedValue;
    });

    const uniqueMatches = Array.from(
      new Map(matchingClients.map((client) => [client.id, client])).values(),
    );
    const notDismissedMatches = uniqueMatches.filter(
      (client) => !dismissedMatchesRef.current.has('client:' + client.id),
    );

    if (notDismissedMatches.length > 0) {
      setPendingClientMatch({
        matches: notDismissedMatches,
        matchedBy: field,
        lookupKey,
      });
    } else if (uniqueMatches.length > 0) {
      dismissedMatchesRef.current.add(lookupKey);
    }
  };

  const selectMatchedClient = (client: Client) => {
    setClientId(client.id);
    setManualName('');
    setManualPhone('');
    setManualEmail('');
    setPendingClientMatch(null);
  };

  const continueWithoutMatchingClient = () => {
    if (pendingClientMatch) {
      dismissedMatchesRef.current.add(pendingClientMatch.lookupKey);
      pendingClientMatch.matches.forEach((client) => {
        dismissedMatchesRef.current.add('client:' + client.id);
      });
    }
    setPendingClientMatch(null);
  };

  const matchedByLabel = (field: MatchField) => {
    if (field === 'email')
      return isEnglish ? 'email address' : 'endereço de email';
    if (field === 'phone')
      return isEnglish ? 'phone number' : 'número de telemóvel';
    return isEnglish ? 'full name' : 'nome completo';
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    if (!serviceId || !professionalId || !date || !time || !paymentMethod) {
      toast.error(
        isEnglish
          ? 'Choose the service, barber, date, time and payment method.'
          : 'Escolhe o serviço, o barbeiro, a data, a hora e o método de pagamento.',
      );
      return;
    }

    const localDateTime = new Date(date + 'T' + time + ':00');
    if (
      Number.isNaN(localDateTime.getTime()) ||
      localDateTime.getTime() + serviceDurationMinutes * 60_000 > Date.now()
    ) {
      toast.error(
        isEnglish
          ? 'The full service duration must already have elapsed.'
          : 'O atendimento tem de estar totalmente terminado.',
      );
      return;
    }

    if (!selectedClient && (!manualName.trim() || !manualPhone.trim())) {
      toast.error(
        isEnglish
          ? 'Enter the customer name and phone number.'
          : 'Indica o nome e o telemóvel do cliente.',
      );
      return;
    }

    if (
      !selectedClient &&
      manualEmail.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(manualEmail.trim())
    ) {
      toast.error(
        isEnglish
          ? 'Enter a valid customer email address.'
          : 'Indica um endereço de email válido para o cliente.',
      );
      return;
    }

    const extraValue = valueProducts.trim() ? Number(valueProducts) : 0;
    if (!Number.isFinite(extraValue) || extraValue < 0) {
      toast.error(
        isEnglish
          ? 'The extra product amount is not valid.'
          : 'O valor do produto extra não é válido.',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/appointments/register-completed', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: clientId || null,
          clientName: selectedClient?.name_complete ?? manualName.trim(),
          clientPhone: selectedClient?.num_phone ?? manualPhone.trim(),
          clientEmail: selectedClient?.email ?? manualEmail.trim(),
          serviceId,
          professionalId,
          date_hour: localDateTime.toISOString(),
          paymentMethod,
          valueProducts: extraValue,
          descriptionProducts: descriptionProducts.trim(),
        }),
      });

      const result = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };

      if (!response.ok || result.success !== true) {
        throw new Error(
          result.error ||
            (isEnglish
              ? 'Could not save this completed appointment.'
              : 'Não foi possível guardar este atendimento.'),
        );
      }

      toast.success(
        isEnglish
          ? 'Completed appointment added to the history.'
          : 'Atendimento registado no histórico.',
      );
      onOpenChange(false);
      await onCreated();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : isEnglish
            ? 'Could not save this completed appointment.'
            : 'Não foi possível guardar este atendimento.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-3xl flex-col overflow-hidden border border-white/10 bg-[#090f0e] p-0 text-white shadow-[0_32px_120px_rgba(0,0,0,0.72)] sm:max-h-[min(94dvh,900px)] sm:rounded-[28px]">
          <div className="relative shrink-0 overflow-hidden border-b border-white/[0.08] bg-gradient-to-br from-emerald-400/[0.13] via-emerald-400/[0.045] to-transparent px-5 pb-5 pt-6 sm:px-7 sm:pb-6 sm:pt-7">
            <div className="pointer-events-none absolute -right-10 -top-20 size-56 rounded-full bg-emerald-300/[0.09] blur-3xl" />
            <DialogHeader className="relative pr-8 text-left">
              <div className="mb-3 flex size-12 items-center justify-center rounded-2xl border border-emerald-300/20 bg-emerald-300/[0.09] text-emerald-200 shadow-[0_8px_32px_rgba(16,185,129,0.12)]">
                <Scissors className="size-5" aria-hidden="true" />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                  {isEnglish ? 'Register a completed cut' : 'Registar corte'}
                </DialogTitle>
                <span className="rounded-full border border-emerald-300/20 bg-emerald-300/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-200">
                  {isEnglish ? 'History' : 'Histórico'}
                </span>
              </div>
              <DialogDescription className="mt-1 max-w-2xl text-sm leading-6 text-zinc-400">
                {isEnglish
                  ? 'Add a visit that happened without an online booking. It is saved as completed and never blocks the calendar.'
                  : 'Adiciona um corte que aconteceu sem marcação online. Fica concluído no histórico e nunca bloqueia a agenda.'}
              </DialogDescription>
            </DialogHeader>
          </div>

          <form
            onSubmit={handleSubmit}
            className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:space-y-5 sm:p-6"
          >
            <section className={sectionClass}>
              <div className="flex items-center gap-3">
                <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-400/[0.09] text-emerald-200">
                  <UserRound className="size-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-100">
                    {isEnglish ? 'Customer' : 'Cliente'}
                  </h3>
                  <p className="text-xs text-zinc-500">
                    {isEnglish
                      ? 'Select an existing profile or enter their details'
                      : 'Escolhe um perfil existente ou introduz os dados'}
                  </p>
                </div>
              </div>

              <div className="grid gap-2">
                <label
                  htmlFor="historical-client"
                  className="text-xs font-medium text-zinc-400"
                >
                  {isEnglish ? 'Existing customer' : 'Cliente existente'}{' '}
                  <span className="font-normal text-zinc-600">
                    ({isEnglish ? 'optional' : 'opcional'})
                  </span>
                </label>
                <select
                  id="historical-client"
                  className={fieldClass}
                  value={clientId}
                  onChange={(event) => {
                    setClientId(event.target.value);
                    setManualName('');
                    setManualPhone('');
                    setManualEmail('');
                    setPendingClientMatch(null);
                  }}
                  disabled={isSubmitting}
                >
                  <option value="">
                    {isEnglish
                      ? 'Enter customer details manually'
                      : 'Introduzir cliente manualmente'}
                  </option>
                  {clients.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.name_complete}
                      {client.num_phone ? ' · ' + client.num_phone : ''}
                    </option>
                  ))}
                </select>
              </div>

              {selectedClient ? (
                <div className="flex flex-col gap-3 rounded-xl border border-emerald-300/15 bg-emerald-300/[0.055] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-emerald-300/15 bg-emerald-300/[0.09] text-sm font-bold text-emerald-100">
                      {selectedClient.name_complete
                        ?.trim()
                        .charAt(0)
                        .toUpperCase() || 'C'}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-emerald-100">
                        {selectedClient.name_complete}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        {selectedClient.num_phone ||
                          (isEnglish
                            ? 'No phone saved'
                            : 'Sem telemóvel guardado')}
                      </p>
                      {selectedClient.email ? (
                        <p className="break-all text-xs text-zinc-500">
                          {selectedClient.email}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-emerald-300/15 bg-emerald-300/[0.07] px-2.5 py-1 text-[11px] font-medium text-emerald-200 sm:self-center">
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    {isEnglish ? 'Profile linked' : 'Perfil associado'}
                  </span>
                </div>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="grid min-w-0 gap-1.5">
                      <label
                        htmlFor="historical-client-name"
                        className="text-xs font-medium text-zinc-400"
                      >
                        {isEnglish ? 'Customer name' : 'Nome do cliente'}
                      </label>
                      <input
                        id="historical-client-name"
                        className={fieldClass}
                        value={manualName}
                        onChange={(event) => setManualName(event.target.value)}
                        onBlur={(event) =>
                          checkForExistingClient(
                            'name',
                            event.currentTarget.value,
                          )
                        }
                        maxLength={120}
                        autoComplete="name"
                        required
                        disabled={isSubmitting}
                        placeholder={
                          isEnglish ? 'e.g. John Smith' : 'Ex.: João Silva'
                        }
                      />
                    </div>
                    <div className="grid min-w-0 gap-1.5">
                      <label
                        htmlFor="historical-client-phone"
                        className="text-xs font-medium text-zinc-400"
                      >
                        {isEnglish ? 'Phone number' : 'Telemóvel'}
                      </label>
                      <input
                        id="historical-client-phone"
                        className={fieldClass}
                        value={manualPhone}
                        onChange={(event) => setManualPhone(event.target.value)}
                        onBlur={(event) =>
                          checkForExistingClient(
                            'phone',
                            event.currentTarget.value,
                          )
                        }
                        maxLength={40}
                        autoComplete="tel"
                        required
                        disabled={isSubmitting}
                        placeholder="+351 900 000 000"
                      />
                    </div>
                    <div className="grid min-w-0 gap-1.5 sm:col-span-2">
                      <label
                        htmlFor="historical-client-email"
                        className="text-xs font-medium text-zinc-400"
                      >
                        {isEnglish ? 'Email (optional)' : 'Email (opcional)'}
                      </label>
                      <input
                        id="historical-client-email"
                        type="email"
                        className={fieldClass}
                        value={manualEmail}
                        onChange={(event) => setManualEmail(event.target.value)}
                        onBlur={(event) =>
                          checkForExistingClient(
                            'email',
                            event.currentTarget.value,
                          )
                        }
                        maxLength={254}
                        autoComplete="email"
                        disabled={isSubmitting}
                        placeholder="cliente@email.com"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] leading-5 text-zinc-500">
                    {isEnglish
                      ? 'We will check the name, phone and email against your customer list and ask before linking a matching profile.'
                      : 'Vamos comparar o nome, o telemóvel e o email com a tua lista de clientes e perguntar antes de associar um perfil encontrado.'}
                  </p>
                </>
              )}
            </section>

            <section className={sectionClass}>
              <div className="flex items-center gap-3">
                <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-400/[0.09] text-emerald-200">
                  <CalendarDays className="size-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-100">
                    {isEnglish ? 'Appointment details' : 'Detalhes do corte'}
                  </h3>
                  <p className="text-xs text-zinc-500">
                    {isEnglish
                      ? 'Choose the service, barber and when it happened'
                      : 'Escolhe o serviço, o barbeiro e quando aconteceu'}
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid min-w-0 gap-1.5">
                  <label
                    htmlFor="historical-service"
                    className="text-xs font-medium text-zinc-400"
                  >
                    {isEnglish ? 'Service' : 'Serviço'}
                  </label>
                  <select
                    id="historical-service"
                    className={fieldClass}
                    value={serviceId}
                    onChange={(event) => setServiceId(event.target.value)}
                    required
                    disabled={isSubmitting}
                  >
                    <option value="">
                      {isEnglish ? 'Choose a service' : 'Escolher serviço'}
                    </option>
                    {services.map((service) => (
                      <option key={service.id} value={service.id}>
                        {service.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid min-w-0 gap-1.5">
                  <label
                    htmlFor="historical-professional"
                    className="text-xs font-medium text-zinc-400"
                  >
                    {isEnglish ? 'Barber' : 'Barbeiro'}
                  </label>
                  <select
                    id="historical-professional"
                    className={fieldClass}
                    value={professionalId}
                    onChange={(event) => setProfessionalId(event.target.value)}
                    required
                    disabled={isSubmitting}
                  >
                    <option value="">
                      {isEnglish ? 'Choose a barber' : 'Escolher barbeiro'}
                    </option>
                    {professionals.map((professional) => (
                      <option key={professional.id} value={professional.id}>
                        {professional.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-zinc-200">
                      {isEnglish ? 'Day' : 'Dia'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {isEnglish
                        ? 'You can go back up to one month'
                        : 'Podes recuar até um mês'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCalendarExpanded((current) => !current)}
                    aria-expanded={calendarExpanded}
                    className="min-h-9 rounded-lg border border-white/10 bg-white/[0.035] px-3 text-xs font-semibold text-emerald-200 transition hover:border-emerald-300/25 hover:bg-emerald-300/[0.07]"
                  >
                    {calendarExpanded
                      ? isEnglish
                        ? 'Show less'
                        : 'Ver menos'
                      : isEnglish
                        ? 'Show month'
                        : 'Ver mês'}
                  </button>
                </div>

                <div
                  className={
                    calendarExpanded
                      ? 'grid grid-cols-7 gap-1.5 sm:gap-2'
                      : 'flex snap-x gap-2 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
                  }
                  aria-label={
                    isEnglish
                      ? 'Past appointment dates'
                      : 'Datas de cortes anteriores'
                  }
                >
                  {visibleDays.map((day) => {
                    const isSelected = date === day.dateStr;
                    return (
                      <button
                        key={day.dateStr}
                        type="button"
                        aria-pressed={isSelected}
                        aria-label={day.fullDateFormatted}
                        onClick={() => setDate(day.dateStr)}
                        disabled={isSubmitting}
                        className={[
                          'min-w-0 rounded-2xl border py-3 text-center transition motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400',
                          calendarExpanded
                            ? 'w-full px-1'
                            : 'w-[4.15rem] shrink-0 snap-start px-2',
                          isSelected
                            ? 'border-emerald-300/45 bg-emerald-300/[0.12] shadow-[0_8px_24px_rgba(16,185,129,0.08)]'
                            : 'border-white/10 bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.045]',
                        ].join(' ')}
                      >
                        <span className="block truncate whitespace-nowrap text-[9px] font-semibold leading-3 tracking-tight text-zinc-500">
                          {day.isToday
                            ? isEnglish
                              ? 'TODAY'
                              : 'HOJE'
                            : day.weekdayShort}
                        </span>
                        <span className="mt-1 block text-xl font-black text-zinc-100">
                          {day.dayNumeric}
                        </span>
                        <span className="mt-1 block truncate text-[9px] leading-3 text-zinc-500">
                          {day.monthShort}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-black/20 px-3 py-2.5">
                  <span className="inline-flex items-center gap-2 text-xs text-zinc-400">
                    <CalendarDays
                      className="size-3.5 text-emerald-300"
                      aria-hidden="true"
                    />
                    {isEnglish ? 'Selected day' : 'Data selecionada'}
                  </span>
                  <span className="text-xs font-semibold text-zinc-100">
                    {selectedDay?.fullDateFormatted ?? date}
                  </span>
                </div>
              </div>

              <div className="grid gap-1.5 sm:max-w-xs">
                <label
                  htmlFor="historical-time"
                  className="inline-flex items-center gap-2 text-xs font-medium text-zinc-400"
                >
                  <Clock3 className="size-3.5" aria-hidden="true" />
                  {isEnglish ? 'Time' : 'Hora'}
                </label>
                <input
                  id="historical-time"
                  type="time"
                  className={fieldClass}
                  value={time}
                  onChange={(event) => setTime(event.target.value)}
                  required
                  disabled={isSubmitting}
                />
              </div>

              <p className="text-[11px] leading-5 text-zinc-500">
                {isEnglish
                  ? 'Only visits whose full service duration has elapsed can be registered. Dates are limited to the previous month.'
                  : 'Só podes registar cortes cuja duração completa já tenha terminado. A data está limitada ao último mês.'}
              </p>
            </section>

            <section className={sectionClass}>
              <div className="flex items-center gap-3">
                <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-400/[0.09] text-emerald-200">
                  <CreditCard className="size-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-100">
                    {isEnglish ? 'Payment received' : 'Pagamento recebido'}
                  </h3>
                  <p className="text-xs text-zinc-500">
                    {isEnglish
                      ? 'Record how the customer paid'
                      : 'Regista como o cliente pagou'}
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid min-w-0 gap-1.5">
                  <label
                    htmlFor="historical-payment"
                    className="text-xs font-medium text-zinc-400"
                  >
                    {isEnglish ? 'Payment method' : 'Método de pagamento'}
                  </label>
                  <select
                    id="historical-payment"
                    className={fieldClass}
                    value={paymentMethod}
                    onChange={(event) => setPaymentMethod(event.target.value)}
                    required
                    disabled={isSubmitting}
                  >
                    <option value="">
                      {isEnglish ? 'Choose payment method' : 'Escolher método'}
                    </option>
                    <option value="cash">
                      {isEnglish ? 'Cash' : 'Dinheiro'}
                    </option>
                    <option value="mbway">MB WAY</option>
                    <option value="card">
                      {isEnglish ? 'Card' : 'Cartão'}
                    </option>
                  </select>
                </div>
                <div className="grid min-w-0 gap-1.5">
                  <label
                    htmlFor="historical-product-value"
                    className="text-xs font-medium text-zinc-400"
                  >
                    {isEnglish ? 'Extra products (€)' : 'Produtos extra (€)'}
                    <span className="ml-1 font-normal text-zinc-600">
                      ({isEnglish ? 'optional' : 'opcional'})
                    </span>
                  </label>
                  <input
                    id="historical-product-value"
                    type="number"
                    min="0"
                    max="100000"
                    step="0.01"
                    className={fieldClass}
                    value={valueProducts}
                    onChange={(event) => setValueProducts(event.target.value)}
                    disabled={isSubmitting}
                    placeholder="0,00"
                  />
                </div>
                <div className="grid min-w-0 gap-1.5 sm:col-span-2">
                  <label
                    htmlFor="historical-product-description"
                    className="text-xs font-medium text-zinc-400"
                  >
                    {isEnglish
                      ? 'Extra product details'
                      : 'Descrição dos produtos extra'}
                    <span className="ml-1 font-normal text-zinc-600">
                      ({isEnglish ? 'optional' : 'opcional'})
                    </span>
                  </label>
                  <div className="relative">
                    <Package
                      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-600"
                      aria-hidden="true"
                    />
                    <input
                      id="historical-product-description"
                      className={fieldClass + ' pl-9'}
                      value={descriptionProducts}
                      onChange={(event) =>
                        setDescriptionProducts(event.target.value)
                      }
                      maxLength={500}
                      disabled={isSubmitting}
                      placeholder={
                        isEnglish ? 'e.g. Styling clay' : 'Ex.: Pomada'
                      }
                    />
                  </div>
                </div>
              </div>
            </section>

            <div className="flex gap-3 rounded-xl border border-emerald-300/10 bg-emerald-300/[0.045] p-3.5">
              <CheckCircle2
                className="mt-0.5 size-4 shrink-0 text-emerald-300"
                aria-hidden="true"
              />
              <p className="text-xs leading-5 text-zinc-400">
                {isEnglish
                  ? 'This record is saved as completed straight away. It does not block the calendar or send booking confirmations, reminders or review emails.'
                  : 'Este registo fica logo como concluído. Não bloqueia a agenda nem envia confirmações, lembretes ou emails de avaliação.'}
              </p>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-white/[0.08] pt-4 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="ghost"
                onClick={() => onOpenChange(false)}
                disabled={isSubmitting}
                className="min-h-11 text-zinc-300 hover:bg-white/[0.06] hover:text-white"
              >
                {isEnglish ? 'Cancel' : 'Cancelar'}
              </Button>
              <Button
                type="submit"
                disabled={
                  isSubmitting ||
                  !hasPastSelection ||
                  !serviceId ||
                  !professionalId ||
                  !paymentMethod
                }
                className="min-h-11 rounded-xl bg-emerald-500 px-5 font-semibold text-emerald-950 shadow-[0_8px_28px_rgba(16,185,129,0.18)] hover:bg-emerald-400 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2
                    className="mr-2 size-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Scissors className="mr-2 size-4" aria-hidden="true" />
                )}
                {isSubmitting
                  ? isEnglish
                    ? 'Saving…'
                    : 'A guardar…'
                  : isEnglish
                    ? 'Save completed cut'
                    : 'Registar corte'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={pendingClientMatch !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPendingClientMatch(null);
        }}
      >
        <AlertDialogContent className="max-h-[min(82dvh,620px)] w-[calc(100%-2rem)] max-w-md overflow-y-auto border border-white/10 bg-[#0b1210] text-white shadow-[0_28px_100px_rgba(0,0,0,0.7)] sm:rounded-3xl">
          <AlertDialogHeader className="text-left">
            <div className="mb-1 flex size-11 items-center justify-center rounded-2xl border border-emerald-300/20 bg-emerald-300/[0.09] text-emerald-200">
              <UserRound className="size-5" aria-hidden="true" />
            </div>
            <AlertDialogTitle className="text-lg font-semibold text-white">
              {isEnglish
                ? 'We found an existing customer'
                : 'Encontrámos um cliente existente'}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm leading-6 text-zinc-400">
              {pendingClientMatch
                ? isEnglish
                  ? 'The ' +
                    matchedByLabel(pendingClientMatch.matchedBy) +
                    ' matches a customer already saved in this barbershop. Do you want to use that profile?'
                  : 'O ' +
                    matchedByLabel(pendingClientMatch.matchedBy) +
                    ' corresponde a um cliente já guardado nesta barbearia. Queres utilizar esse perfil?'
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-2">
            {pendingClientMatch?.matches.map((client) => (
              <div
                key={client.id}
                className="flex flex-col gap-3 rounded-xl border border-white/[0.09] bg-white/[0.035] p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-zinc-100">
                    {client.name_complete}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {client.num_phone ||
                      (isEnglish ? 'No phone saved' : 'Sem telemóvel guardado')}
                  </p>
                  {client.email ? (
                    <p className="break-all text-xs text-zinc-500">
                      {client.email}
                    </p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  onClick={() => selectMatchedClient(client)}
                  className="min-h-10 shrink-0 rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-emerald-950 hover:bg-emerald-400"
                >
                  {isEnglish ? 'Use profile' : 'Usar perfil'}
                </Button>
              </div>
            ))}
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-white/[0.08] pt-4 sm:flex-row sm:justify-end">
            <AlertDialogCancel
              onClick={continueWithoutMatchingClient}
              className="min-h-10 border-white/10 bg-white/[0.035] text-zinc-300 hover:bg-white/[0.08] hover:text-white"
            >
              {isEnglish ? 'Continue manually' : 'Continuar manualmente'}
            </AlertDialogCancel>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
