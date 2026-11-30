'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  CalendarDays,
  Clock3,
  Eye,
  Info,
  LogOut,
  Mail,
  History,
  Bell,
  CalendarPlus,
  CalendarCheck2,
  ChevronDown,
  MapPin,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { AccountSecuritySettings } from '@/components/account/account-security-settings';
import { LoyaltySummary } from '@/components/customer-portal/loyalty-summary';
import { CustomerExperiencePanel } from '@/components/customer-portal/customer-experience-panel';
import { useAccessibleDialog } from '@/hooks/useAccessibleDialog';

type Appointment = {
  id: string;
  dateHour: string;
  durationMinutes: number;
  status: string;
  serviceId: string | null;
  serviceName: string;
  servicePrice: number;
  professionalId: string | null;
  professionalName: string | null;
  barbershopName: string;
  barbershopAddress: string | null;
  cancellationReason?: string | null;
  cancelledAt?: string | null;
};
type ServiceOption = {
  id: string;
  name: string;
  price: number;
  durationMinutes: number;
  bufferMinutes: number;
  active: boolean;
};
type ProfessionalOption = {
  id: string;
  name: string;
  active: boolean;
};
type Availability = {
  date: string;
  availableSlots: string[];
  closedDay: boolean;
  blockedIntervals: Array<{
    startTime: string | null;
    endTime: string | null;
    reason: string;
  }>;
};

const formatDate = (value: string) =>
  new Intl.DateTimeFormat('pt-PT', {
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date(value));
const formatShortDate = (value: string) =>
  new Intl.DateTimeFormat('pt-PT', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
const statusLabel = (value: string) =>
  ({
    scheduled: 'Confirmada',
    pending: 'À espera de confirmação',
    cancelled: 'Cancelada',
    completed: 'Concluída',
  })[value] ?? value;

const statusDescription = (value: string) =>
  ({
    scheduled: 'A barbearia confirmou o teu horário. A marcação está reservada.',
    pending:
      'O teu pedido foi recebido, mas ainda aguarda confirmação da barbearia. O horário só fica confirmado quando o estado mudar para «Confirmada».',
    cancelled: 'Esta marcação foi cancelada e já não ocupa o horário.',
    completed: 'Este atendimento já foi concluído.',
  })[value] ?? 'Consulta os detalhes da marcação para ver o estado atual.';

const statusTone = (value: string) =>
  value === 'scheduled'
    ? 'border-emerald-300/50 bg-emerald-300/15 text-emerald-100'
    : value === 'pending'
      ? 'border-amber-300/55 bg-amber-300/15 text-amber-100'
      : value === 'cancelled'
        ? 'border-rose-300/55 bg-rose-300/15 text-rose-100'
        : value === 'completed'
          ? 'border-sky-300/55 bg-sky-300/15 text-sky-100'
          : 'border-white/20 bg-white/[0.08] text-zinc-100';

const statusCardTone = (value: string) =>
  value === 'scheduled'
    ? 'border-l-4 border-l-emerald-400 border-emerald-300/25 bg-gradient-to-r from-emerald-400/[0.11] via-white/[0.035] to-transparent'
    : value === 'pending'
      ? 'border-l-4 border-l-amber-300 border-amber-300/30 bg-gradient-to-r from-amber-300/[0.12] via-white/[0.035] to-transparent'
      : value === 'cancelled'
        ? 'border-l-4 border-l-rose-400 border-rose-300/30 bg-gradient-to-r from-rose-400/[0.11] via-white/[0.035] to-transparent'
        : 'border-l-4 border-l-sky-400 border-sky-300/25 bg-gradient-to-r from-sky-400/[0.10] via-white/[0.035] to-transparent';

export function MyBookingsPage({
  initialEmail = '',
}: {
  initialEmail?: string;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [upcoming, setUpcoming] = useState<Appointment[]>([]);
  const [bookingTab, setBookingTab] = useState<'upcoming' | 'past'>('upcoming');
  const [past, setPast] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const [details, setDetails] = useState<Appointment | null>(null);
  const [reschedule, setReschedule] = useState<Appointment | null>(null);
  const detailsDialogRef = useRef<HTMLDivElement | null>(null);
  const rescheduleDialogRef = useRef<HTMLDivElement | null>(null);
  const bookingsHeadingRef = useRef<HTMLHeadingElement | null>(null);
  useAccessibleDialog({
    open: Boolean(details),
    dialogRef: detailsDialogRef,
    onClose: () => setDetails(null),
  });
  useAccessibleDialog({
    open: Boolean(reschedule),
    dialogRef: rescheduleDialogRef,
    onClose: () => setReschedule(null),
    restoreFocusRef: bookingsHeadingRef,
  });
  const [date, setDate] = useState('');
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [serviceOptions, setServiceOptions] = useState<ServiceOption[]>([]);
  const [professionalOptions, setProfessionalOptions] = useState<ProfessionalOption[]>([]);
  const [editServiceId, setEditServiceId] = useState('');
  const [editProfessionalId, setEditProfessionalId] = useState('');

  async function load(options: { showLoading?: boolean; silent?: boolean } = {}) {
    const showLoading = options.showLoading ?? true;
    if (showLoading) setLoading(true);
    else setRefreshing(true);

    try {
      const response = await fetch('/api/customer-portal/appointments', {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        const sessionResponse = await fetch('/api/customer-portal/session', {
          method: 'POST',
          cache: 'no-store',
        });
        const sessionData = await sessionResponse.json().catch(() => ({}));
        if (sessionResponse.status === 403 && sessionData.code === 'MFA_REQUIRED') {
          window.location.assign('/auth/mfa?next=%2Fmy-bookings');
          return true;
        }
        if (sessionResponse.ok) {
          const retry = await fetch('/api/customer-portal/appointments', {
            cache: 'no-store',
            headers: { Accept: 'application/json' },
          });
          const retryData = await retry.json().catch(() => ({}));
          if (!retry.ok) throw new Error(retryData.error || 'Não foi possível carregar as marcações.');
          setSessionEmail(retryData.email ?? null);
          setUpcoming(retryData.upcoming ?? []);
          setPast(retryData.past ?? []);
          setLoadError(null);
          return true;
        }
        setSessionEmail(null);
        setUpcoming([]);
        setPast([]);
        setLoadError(null);
        return true;
      }
      if (!response.ok)
        throw new Error(
          data.error || 'Não foi possível carregar as marcações.',
        );
      setSessionEmail(data.email ?? null);
      setUpcoming(data.upcoming ?? []);
      setPast(data.past ?? []);
      setLoadError(null);
      return true;
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar as marcações.';
      setLoadError(message);
      if (!options.silent) toast.error(message);
      return false;
    } finally {
      if (showLoading) setLoading(false);
      else setRefreshing(false);
    }
  }

  useEffect(() => {
    void load({ showLoading: true });
  }, []);

  async function requestCode(event?: FormEvent) {
    event?.preventDefault();
    setLoading(true);
    try {
      const response = await fetch('/api/customer-portal/request-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(data.error || 'Não foi possível enviar o código.');
      setStep('code');
      toast.success('Se o pedido for elegível, vais receber um código por email. Verifica também a pasta de spam.');
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível enviar o código.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function verifyCode(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    try {
      const response = await fetch('/api/customer-portal/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code, clientPlatform: 'web' }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Código inválido.');
      setCode('');
      if (data.mfaRequired) {
        window.location.assign('/auth/mfa?next=%2Fmy-bookings');
        return;
      }
      const sessionResponse = await fetch('/api/customer-portal/session', {
        method: 'POST',
        cache: 'no-store',
      });
      const sessionData = await sessionResponse.json().catch(() => ({}));
      if (sessionResponse.status === 403 && sessionData.code === 'MFA_REQUIRED') {
        window.location.assign('/auth/mfa?next=%2Fmy-bookings');
        return;
      }
      if (!sessionResponse.ok)
        throw new Error(sessionData.error || 'Não foi possível iniciar a sessão do portal.');
      await load({ showLoading: false, silent: true });
      toast.success('Email confirmado.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Código inválido.');
    } finally {
      setLoading(false);
    }
  }

  async function cancel(id: string) {
    if (!window.confirm('Queres mesmo cancelar esta marcação?')) return;
    setActionId(id);
    try {
      const response = await fetch(`/api/customer-portal/appointments/${id}`, {
        method: 'DELETE',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.success !== true)
        throw new Error(data.error || 'Não foi possível cancelar.');

      const cancelledAt = new Date().toISOString();
      const current =
        upcoming.find((item) => item.id === id) ??
        past.find((item) => item.id === id);
      setUpcoming((items) => items.filter((item) => item.id !== id));
      if (current) {
        setPast((items) =>
          [
            ...items.filter((item) => item.id !== id),
            { ...current, status: 'cancelled', cancelledAt },
          ].sort(
            (a, b) =>
              new Date(b.dateHour).getTime() - new Date(a.dateHour).getTime(),
          ),
        );
      }
      setDetails(null);
      setLoadError(null);
      toast.success('Marcação cancelada. O estado já foi atualizado.');
      void load({ showLoading: false, silent: true });
    } catch (error) {
      void load({ showLoading: false, silent: true });
      toast.error(
        error instanceof Error ? error.message : 'Não foi possível cancelar.',
      );
    } finally {
      setActionId(null);
    }
  }

  async function getAvailability(
    item: Appointment,
    nextDate: string,
    nextServiceId = editServiceId,
    nextProfessionalId = editProfessionalId,
  ) {
    setAvailabilityLoading(true);
    setAvailabilityError(null);
    setAvailability(null);
    try {
      const params = new URLSearchParams({
        date: nextDate,
        serviceId: nextServiceId,
        professionalId: nextProfessionalId,
      });
      const response = await fetch(
        `/api/customer-portal/appointments/${item.id}?${params.toString()}`,
        { cache: 'no-store' },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(data.error || 'Não foi possível carregar os horários.');
      setAvailability({
        date: nextDate,
        availableSlots: data.availableSlots ?? [],
        closedDay: Boolean(data.closedDay),
        blockedIntervals: data.blockedIntervals ?? [],
      });
    } catch (error) {
      setAvailability(null);
      setAvailabilityError(
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar os horários.',
      );
    } finally {
      setAvailabilityLoading(false);
    }
  }

  async function openReschedule(item: Appointment) {
    setDetails(null);
    const initial = item.dateHour.slice(0, 10);
    const initialServiceId = item.serviceId ?? '';
    const initialProfessionalId = item.professionalId ?? '';
    setReschedule(item);
    setDate(initial);
    setEditServiceId(initialServiceId);
    setEditProfessionalId(initialProfessionalId);
    setServiceOptions([]);
    setProfessionalOptions([]);
    setAvailability(null);
    setAvailabilityError(null);
    setSelectedSlot(null);
    setAvailabilityLoading(true);
    try {
      const response = await fetch(
        `/api/customer-portal/appointments/${item.id}?options=1`,
        { cache: 'no-store' },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.success !== true)
        throw new Error(data.error || 'Não foi possível carregar os serviços e barbeiros.');
      setServiceOptions(Array.isArray(data.services) ? data.services : []);
      setProfessionalOptions(Array.isArray(data.professionals) ? data.professionals : []);
      await getAvailability(item, initial, initialServiceId, initialProfessionalId);
    } catch (error) {
      setAvailabilityError(error instanceof Error ? error.message : 'Não foi possível carregar as opções da marcação.');
    } finally {
      setAvailabilityLoading(false);
    }
  }

  async function rescheduleTo(slot: string) {
    if (!reschedule) return;
    setActionId(reschedule.id);
    let responseStatus = 0;
    try {
      const response = await fetch(
        `/api/customer-portal/appointments/${reschedule.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            date,
            slot,
            serviceId: editServiceId,
            professionalId: editProfessionalId,
          }),
        },
      );
      responseStatus = response.status;
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.success !== true || typeof data.dateHour !== 'string')
        throw new Error(data.error || 'Não foi possível confirmar o novo horário.');

      const updatedDateHour = data.dateHour as string;
      setUpcoming((items) =>
        items
          .map((item) =>
            item.id === reschedule.id
              ? {
                  ...item,
                  dateHour: updatedDateHour,
                  serviceId: data.serviceId ?? editServiceId,
                  serviceName: data.serviceName ?? item.serviceName,
                  servicePrice: Number(data.servicePrice ?? item.servicePrice),
                  professionalId: data.professionalId ?? editProfessionalId,
                  professionalName: data.professionalName ?? null,
                  durationMinutes: Number(data.durationMinutes ?? item.durationMinutes),
                }
              : item,
          )
          .sort(
            (a, b) =>
              new Date(a.dateHour).getTime() - new Date(b.dateHour).getTime(),
          ),
      );
      setDetails(null);
      setReschedule(null);
      setAvailability(null);
      setAvailabilityError(null);
      setSelectedSlot(null);
      setLoadError(null);
      toast.success('Marcação atualizada. O serviço, barbeiro e horário já estão atualizados.');
      void load({ showLoading: false, silent: true });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Não foi possível reagendar.',
      );
      void load({ showLoading: false, silent: true });
      if (responseStatus === 409) {
        setSelectedSlot(null);
        void getAvailability(reschedule, date);
      }
    } finally {
      setActionId(null);
    }
  }

  async function logout() {
    await fetch('/api/customer-portal/logout', { method: 'POST' });
    setSessionEmail(null);
    setUpcoming([]);
    setPast([]);
    setStep('email');
    setCode('');
    setDetails(null);
    setReschedule(null);
    setLoadError(null);
    setAvailabilityError(null);
    setServiceOptions([]);
    setProfessionalOptions([]);
    setEditServiceId('');
    setEditProfessionalId('');
  }

  return (
    <div className="min-h-screen overflow-x-clip text-zinc-100 antialiased">
      <main className="mx-auto w-full max-w-6xl px-4 pb-10 pt-6 sm:px-6 sm:pt-28 lg:px-8 lg:pt-32 [&_button:focus-visible]:outline-none [&_button:focus-visible]:ring-4 [&_button:focus-visible]:ring-emerald-300/50 [&_a:focus-visible]:outline-none [&_a:focus-visible]:ring-4 [&_a:focus-visible]:ring-emerald-300/50 [&_input:focus-visible]:outline-none [&_input:focus-visible]:ring-4 [&_input:focus-visible]:ring-emerald-300/30">
        <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 max-w-3xl">
            <Link
              href="/barbershops"
              className="text-base font-semibold uppercase tracking-[0.22em] text-zinc-300 hover:text-zinc-300"
            >
              Explorar barbearias
            </Link>
            <h1
              ref={bookingsHeadingRef}
              tabIndex={-1}
              className="mt-3 max-w-2xl text-[2.25rem] font-semibold leading-[0.98] tracking-[-0.055em] outline-none focus-visible:ring-2 focus-visible:ring-white/30 sm:text-5xl"
            >
              As tuas marcações, num só lugar.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-6 text-zinc-300 sm:text-base">
              Aqui podes consultar as próximas visitas, alterar uma marcação ou ver o histórico. É simples e seguro.
            </p>
          </div>
          {sessionEmail && (
            <button
              onClick={logout}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 self-start rounded-xl border border-white/10 bg-white/[0.03] px-4 text-base text-zinc-300 hover:bg-white/[0.06] sm:self-auto"
            >
              <LogOut className="size-4" /> Sair
            </button>
          )}
        </header>

        {sessionEmail && (
          <details className="mb-6 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025]">
            <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-4 py-3 text-base font-semibold text-zinc-200">
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="size-4 text-emerald-200" />
                Conta e segurança
              </span>
              <span className="text-base font-normal text-zinc-300">Acesso por email</span>
            </summary>
            <div className="space-y-3 border-t border-white/[0.07] px-4 py-4">
              <div>
                <p className="text-base font-semibold uppercase tracking-[0.16em] text-zinc-300">Email associado</p>
                <p className="mt-1 break-all text-base text-zinc-200">{sessionEmail}</p>
              </div>
              <AccountSecuritySettings
                locale="pt"
                emailConfirmationNextPath="/my-bookings"
                onSecurityChanged={async () => {
                  const revoke = await fetch('/api/customer-portal/security/revoke-sessions', {
                    method: 'POST',
                    cache: 'no-store',
                  });
                  const revokeData = await revoke.json().catch(() => ({}));
                  if (!revoke.ok)
                    throw new Error(revokeData.error || 'Não foi possível terminar as outras sessões.');
                  const session = await fetch('/api/customer-portal/session', {
                    method: 'POST',
                    cache: 'no-store',
                  });
                  const sessionData = await session.json().catch(() => ({}));
                  if (!session.ok)
                    throw new Error(sessionData.error || 'Não foi possível renovar a sessão do portal.');
                  await load({ showLoading: false, silent: true });
                }}
              />
            </div>
          </details>
        )}
        {!sessionEmail && loadError ? (
          <section
            className="glassmorphism rounded-[2rem] border border-rose-400/15 bg-rose-400/[0.035] p-6 sm:p-8"
            role="alert"
          >
            <p className="text-base font-semibold text-zinc-100">
              Não foi possível verificar a tua sessão.
            </p>
            <p className="mt-2 text-base leading-6 text-zinc-300">
              {loadError}. Tenta novamente antes de introduzires os teus dados.
            </p>
            <button
              type="button"
              onClick={() => void load({ showLoading: false })}
              disabled={refreshing}
              className="mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white px-4 text-base font-semibold text-zinc-950 disabled:opacity-50"
            >
              <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
              Tentar novamente
            </button>
          </section>
        ) : !sessionEmail ? (
          <section className="mx-auto grid max-w-2xl gap-4">
            <div className="rounded-3xl border border-white/15 bg-zinc-900 p-6 shadow-xl sm:p-9">
              {step === 'email' ? (
                <form onSubmit={requestCode} className="space-y-5">
                  <div className="flex size-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03]">
                    <Mail className="size-5 text-emerald-200" />
                  </div>
                  <div>
                    <p className="text-base font-semibold uppercase tracking-[0.2em] text-zinc-300">
                      Passo 1
                    </p>
                    <h2 className="mt-2 text-3xl font-semibold">
                      Introduz o teu email
                    </h2>
                    <p className="mt-1 text-base leading-6 text-zinc-300">
                      Usa o mesmo email que usaste numa marcação.
                    </p>
                  </div>
                  <label className="block">
                    <span className="mb-2 block text-base font-semibold text-zinc-100">Endereço de email</span>
                    <input
                      required
                      autoComplete="email"
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="nome@email.com"
                      className="h-14 w-full rounded-xl border-2 border-white/20 bg-zinc-900 px-4 text-lg text-white placeholder:text-zinc-400 outline-none focus:border-emerald-300 focus:ring-4 focus:ring-emerald-300/20"
                    />
                  </label>
                  <button
                    disabled={loading}
                    className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-emerald-200 px-5 text-lg font-bold text-zinc-950 transition hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300/40 disabled:opacity-50"
                  >
                    {loading ? 'A enviar…' : 'Enviar código'}
                    <ArrowRight className="size-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={verifyCode} className="space-y-5">
                  <div className="flex size-12 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10">
                    <ShieldCheck className="size-5 text-emerald-300" />
                  </div>
                  <div>
                    <p className="text-base font-semibold uppercase tracking-[0.2em] text-zinc-300">
                      Passo 2
                    </p>
                    <h2 className="mt-2 text-3xl font-semibold">
                      Confirma o teu email
                    </h2>
                    <p className="mt-1 text-base leading-6 text-zinc-300">
                      Se o endereço corresponder a uma conta elegível, vais receber um código em{' '}
                      <span className="text-zinc-200">{email}</span>. Verifica também o spam.
                    </p>
                  </div>
                  <label className="block">
                    <span className="mb-2 block text-base font-semibold text-zinc-100">Código de confirmação</span>
                    <input
                      required
                      autoFocus
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={10}
                      value={code}
                      onChange={(event) =>
                        setCode(
                          event.target.value.replace(/\D/g, '').slice(0, 10),
                        )
                      }
                      placeholder="00000000"
                      className="h-16 w-full rounded-xl border-2 border-white/20 bg-zinc-900 px-4 text-center text-3xl tracking-[0.3em] text-white outline-none focus:border-emerald-300 focus:ring-4 focus:ring-emerald-300/20"
                    />
                  </label>
                  <button
                    disabled={loading || code.length < 6}
                    className="min-h-14 w-full rounded-xl bg-emerald-200 px-5 text-lg font-bold text-zinc-950 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300/40 disabled:opacity-50"
                  >
                    {loading ? 'A confirmar…' : 'Confirmar email'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void requestCode()}
                    disabled={loading}
                    className="w-full text-base text-zinc-300 hover:text-zinc-200 disabled:opacity-50"
                  >
                    {loading ? 'A enviar…' : 'Não recebeste o código? Reenviar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('email');
                      setCode('');
                    }}
                    className="w-full text-base text-zinc-300 hover:text-zinc-300"
                  >
                    Usar outro email
                  </button>
                </form>
              )}
            </div>
            <aside className="rounded-3xl border border-white/15 bg-zinc-900 p-6 sm:p-9">
              <p className="text-base font-semibold uppercase tracking-[0.2em] text-zinc-300">
                Como funciona
              </p>
              <div className="mt-6 space-y-5">
                {[
                  'Introduz o email usado nas reservas.',
                  'Recebe um código único.',
                  'Consulta e gere as tuas marcações.',
                ].map((text, index) => (
                  <div key={text} className="flex gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-base font-semibold">
                      {index + 1}
                    </span>
                    <p className="text-base leading-6 text-zinc-300">{text}</p>
                  </div>
                ))}
              </div>
              <div className="mt-7 rounded-2xl border border-white/10 bg-black/20 p-4 text-base leading-5 text-zinc-300">
                Não precisas de criar uma conta. Basta indicares o email que usaste quando fizeste a marcação.
              </div>
            </aside>
          </section>
        ) : (
          <section className="space-y-6">
            <div className="flex flex-col gap-4 rounded-2xl border border-white/15 bg-zinc-900 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-base font-semibold uppercase tracking-[0.2em] text-emerald-300">
                  Área do cliente
                </p>
                <p className="mt-1 truncate text-base text-zinc-200">
                  {sessionEmail}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void load({ showLoading: false })}
                disabled={refreshing}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/10 px-3 text-base text-zinc-300 hover:bg-white/5 disabled:opacity-50"
              >
                <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                {refreshing ? 'A atualizar…' : 'Atualizar'}
              </button>
            </div>

            {loadError ? (
              <div
                className="flex flex-col gap-3 rounded-2xl border-2 border-amber-300/40 bg-amber-300/[0.08] p-4 sm:flex-row sm:items-center sm:justify-between"
                role="status"
              >
                <div className="flex items-start gap-3">
                  <Info className="mt-1 size-5 shrink-0 text-amber-200" aria-hidden="true" />
                  <p className="text-base leading-6 text-amber-50">
                    Não foi possível atualizar as marcações. Continuas a ver os últimos dados carregados.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void load({ showLoading: false })}
                  disabled={refreshing}
                  className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-amber-200/40 px-4 text-base font-bold text-amber-50 disabled:opacity-50"
                >
                  <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
                  Tentar novamente
                </button>
              </div>
            ) : null}

            <section aria-labelledby="customer-bookings-title" className="space-y-5">
              <div className="flex flex-col gap-4 rounded-3xl border border-emerald-200/25 bg-gradient-to-br from-emerald-300/[0.12] via-zinc-900 to-zinc-900 p-5 shadow-lg sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div className="flex items-start gap-4">
                  <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-emerald-200/30 bg-emerald-200/10 text-emerald-100">
                    <CalendarDays className="size-7" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-bold uppercase tracking-wider text-emerald-200">A tua área</p>
                    <h2 id="customer-bookings-title" className="mt-1 text-2xl font-bold text-white sm:text-3xl">
                      Olá! Vamos ver as tuas marcações?
                    </h2>
                    <p className="mt-2 text-base leading-6 text-zinc-200">
                      Consulta os teus horários ou marca a próxima visita.
                    </p>
                  </div>
                </div>
                <Link
                  href="/barbershops"
                  className="inline-flex min-h-14 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-200 px-5 text-lg font-bold text-zinc-950 transition hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200/40"
                >
                  <CalendarPlus className="size-5" aria-hidden="true" />
                  Nova marcação
                </Link>
              </div>

              <div className="rounded-3xl border border-white/15 bg-zinc-900 p-4 sm:p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-xl font-bold text-white">As tuas marcações</h3>
                    <p className="mt-1 text-base text-zinc-300">Escolhe o que queres consultar.</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 rounded-2xl bg-zinc-950 p-1.5" role="group" aria-label="Filtrar marcações">
                    <button
                      type="button"
                      aria-pressed={bookingTab === 'upcoming'}
                      onClick={() => setBookingTab('upcoming')}
                      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 text-base font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200/40 ${bookingTab === 'upcoming' ? 'bg-emerald-200 text-zinc-950 shadow' : 'text-zinc-200 hover:bg-white/10'}`}
                    >
                      <CalendarCheck2 className="size-5" aria-hidden="true" />
                      Próximas
                      <span className={`rounded-full px-2 py-0.5 text-sm ${bookingTab === 'upcoming' ? 'bg-zinc-950/10' : 'bg-white/10'}`}>{upcoming.length}</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={bookingTab === 'past'}
                      onClick={() => setBookingTab('past')}
                      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 text-base font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200/40 ${bookingTab === 'past' ? 'bg-sky-200 text-zinc-950 shadow' : 'text-zinc-200 hover:bg-white/10'}`}
                    >
                      <History className="size-5" aria-hidden="true" />
                      Anteriores
                      <span className={`rounded-full px-2 py-0.5 text-sm ${bookingTab === 'past' ? 'bg-zinc-950/10' : 'bg-white/10'}`}>{past.length}</span>
                    </button>
                  </div>
                </div>

                {loading ? (
                  <div className="mt-5 flex min-h-44 items-center justify-center gap-3 rounded-2xl border border-white/10 bg-zinc-950/60 text-base text-zinc-200" role="status" aria-live="polite">
                    <RefreshCw className="size-5 animate-spin text-emerald-200" aria-hidden="true" />
                    A carregar as tuas marcações…
                  </div>
                ) : bookingTab === 'upcoming' ? (
                  upcoming.length === 0 ? (
                    <div className="mt-5 rounded-2xl border-2 border-dashed border-emerald-200/25 bg-emerald-200/[0.04] px-5 py-10 text-center">
                      <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-emerald-200/10 text-emerald-100">
                        <Calendar className="size-7" aria-hidden="true" />
                      </span>
                      <h4 className="mt-4 text-xl font-bold text-white">Ainda não tens marcações futuras</h4>
                      <p className="mx-auto mt-2 max-w-md text-base leading-6 text-zinc-300">
                        Quando quiseres, escolhe uma barbearia e marca o dia e a hora que te dão mais jeito.
                      </p>
                      <Link
                        href="/barbershops"
                        className="mt-5 inline-flex min-h-14 items-center justify-center gap-2 rounded-xl bg-emerald-200 px-5 text-lg font-bold text-zinc-950 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200/40"
                      >
                        <CalendarPlus className="size-5" aria-hidden="true" />
                        Encontrar uma barbearia
                      </Link>
                    </div>
                  ) : (
                    <div className="mt-5 grid gap-4">
                      {upcoming.map((item) => (
                        <article key={item.id} className={`overflow-hidden rounded-2xl border-2 bg-zinc-950/70 p-4 sm:p-5 ${item.status === 'scheduled' ? 'border-emerald-300/40' : item.status === 'pending' ? 'border-amber-300/40' : 'border-white/15'}`}>
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <span className="text-sm font-bold uppercase tracking-wide text-zinc-300">{item.barbershopName}</span>
                            <span className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3 py-1 text-sm font-bold ${statusTone(item.status)}`}>
                              {item.status === 'scheduled' ? <CheckCircle2 className="size-4" aria-hidden="true" /> : item.status === 'pending' ? <Clock3 className="size-4" aria-hidden="true" /> : <Info className="size-4" aria-hidden="true" />}
                              {statusLabel(item.status)}
                            </span>
                          </div>
                          <h4 className="mt-3 text-2xl font-bold leading-tight text-white">{item.serviceName}</h4>
                          <div className="mt-4 grid gap-3 sm:grid-cols-2">
                            <div className="flex items-center gap-3 rounded-xl bg-sky-300/10 p-3">
                              <CalendarDays className="size-6 shrink-0 text-sky-200" aria-hidden="true" />
                              <div>
                                <p className="text-sm font-semibold text-sky-100">Dia e hora</p>
                                <p className="text-base font-bold text-white">{formatShortDate(item.dateHour)}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-3 rounded-xl bg-violet-300/10 p-3">
                              <Clock3 className="size-6 shrink-0 text-violet-200" aria-hidden="true" />
                              <div>
                                <p className="text-sm font-semibold text-violet-100">Duração e barbeiro</p>
                                <p className="text-base font-bold text-white">{item.durationMinutes} min · {item.professionalName || 'Qualquer barbeiro'}</p>
                              </div>
                            </div>
                            {item.barbershopAddress ? (
                              <div className="flex items-start gap-3 rounded-xl bg-amber-300/10 p-3 sm:col-span-2">
                                <MapPin className="mt-0.5 size-6 shrink-0 text-amber-200" aria-hidden="true" />
                                <div>
                                  <p className="text-sm font-semibold text-amber-100">Morada</p>
                                  <p className="text-base font-bold text-white">{item.barbershopAddress}</p>
                                </div>
                              </div>
                            ) : null}
                          </div>
                          <p className="mt-4 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-base leading-6 text-zinc-200">
                            {statusDescription(item.status)}
                          </p>
                          <div className="mt-4 grid gap-2 sm:grid-cols-2">
                            <button
                              type="button"
                              disabled={actionId === item.id}
                              onClick={() => openReschedule(item)}
                              className="inline-flex min-h-14 items-center justify-center gap-2 rounded-xl bg-emerald-200 px-4 text-lg font-bold text-zinc-950 transition hover:bg-emerald-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200/40"
                            >
                              <CalendarDays className="size-5" aria-hidden="true" />
                              Alterar marcação
                            </button>
                            <button
                              type="button"
                              disabled={actionId === item.id}
                              onClick={() => setDetails(item)}
                              className="inline-flex min-h-14 items-center justify-center gap-2 rounded-xl border-2 border-white/20 px-4 text-base font-bold text-white transition hover:bg-white/10 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200/40"
                            >
                              <Eye className="size-5" aria-hidden="true" />
                              Ver detalhes
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )
                ) : past.length === 0 ? (
                  <div className="mt-5 rounded-2xl border-2 border-dashed border-sky-200/25 bg-sky-200/[0.04] px-5 py-10 text-center">
                    <History className="mx-auto size-10 text-sky-100" aria-hidden="true" />
                    <h4 className="mt-3 text-xl font-bold text-white">Ainda não tens visitas anteriores</h4>
                    <p className="mt-2 text-base text-zinc-300">As marcações concluídas ou canceladas vão aparecer aqui.</p>
                  </div>
                ) : (
                  <div className="mt-5 grid gap-3">
                    {past.map((item) => (
                      <article key={item.id} className="flex flex-col gap-3 rounded-2xl border border-sky-200/20 bg-zinc-950/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="text-base font-bold text-white">{item.serviceName}</p>
                          <p className="mt-1 text-base text-zinc-300">{item.barbershopName} · {formatShortDate(item.dateHour)}</p>
                        </div>
                        <div className="flex items-center justify-between gap-3 sm:justify-end">
                          <span className={`rounded-full border px-3 py-1 text-sm font-bold ${statusTone(item.status)}`}>{statusLabel(item.status)}</span>
                          <button
                            type="button"
                            onClick={() => setDetails(item)}
                            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-white/20 px-4 text-base font-bold text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200/40"
                          >
                            <Eye className="size-5" aria-hidden="true" />
                            Detalhes
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="space-y-3" aria-label="Preferências e ferramentas">
              <h3 className="text-xl font-bold text-white">Mais opções</h3>
              <details className="overflow-hidden rounded-2xl border border-sky-200/25 bg-sky-200/[0.04]">
                <summary className="flex min-h-16 cursor-pointer items-center gap-3 px-4 py-3 text-left text-base font-bold text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200/40">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sky-200/10 text-sky-100">
                    <Bell className="size-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block">Lembretes e calendário</span>
                    <span className="mt-1 block text-sm font-normal text-zinc-300">Notificações, instalação no telemóvel e sincronização.</span>
                  </span>
                  <ChevronDown className="size-5 shrink-0 text-sky-100" aria-hidden="true" />
                </summary>
                <div className="border-t border-sky-200/15 p-3 sm:p-4">
                  <CustomerExperiencePanel />
                </div>
              </details>
              <details className="overflow-hidden rounded-2xl border border-violet-200/25 bg-violet-200/[0.04]">
                <summary className="flex min-h-16 cursor-pointer items-center gap-3 px-4 py-3 text-left text-base font-bold text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-200/40">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-violet-200/10 text-violet-100">
                    <ShieldCheck className="size-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block">A tua conta e segurança</span>
                    <span className="mt-1 block text-sm font-normal text-zinc-300">Email associado e opções de segurança.</span>
                  </span>
                  <ChevronDown className="size-5 shrink-0 text-violet-100" aria-hidden="true" />
                </summary>
                <div className="border-t border-violet-200/15 p-4">
                  <p className="mb-3 break-all text-base text-zinc-200">{sessionEmail}</p>
                  <AccountSecuritySettings
                    locale="pt"
                    emailConfirmationNextPath="/my-bookings"
                    onSecurityChanged={async () => {
                      const revoke = await fetch('/api/customer-portal/security/revoke-sessions', { method: 'POST', cache: 'no-store' });
                      const revokeData = await revoke.json().catch(() => ({}));
                      if (!revoke.ok) throw new Error(revokeData.error || 'Não foi possível terminar as outras sessões.');
                      const session = await fetch('/api/customer-portal/session', { method: 'POST', cache: 'no-store' });
                      const sessionData = await session.json().catch(() => ({}));
                      if (!session.ok) throw new Error(sessionData.error || 'Não foi possível renovar a sessão do portal.');
                      await load({ showLoading: false, silent: true });
                    }}
                  />
                </div>
              </details>
            </section>

            <LoyaltySummary />
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={logout}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/15 px-5 text-base font-semibold text-zinc-300 transition hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/20"
              >
                <LogOut className="size-5" aria-hidden="true" />
                Terminar sessão
              </button>
            </div>          </section>
        )}
      </main>

      {details && (
        <div
          ref={detailsDialogRef}
          tabIndex={-1}
          className="fixed inset-0 z-[220] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-appointment-details"
        >
          <div className="glassmorphism max-h-[82dvh] w-full overflow-y-auto rounded-t-[1.75rem] border border-white/10 bg-zinc-950/95 p-5 shadow-2xl sm:max-w-lg sm:rounded-[1.75rem] sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-base font-semibold uppercase tracking-[0.2em] text-emerald-300">
                  Detalhes da marcação
                </p>
                <h2
                  id="customer-appointment-details"
                  className="mt-2 text-3xl font-semibold"
                >
                  {details.serviceName}
                </h2>
                <p className="mt-1 text-base text-zinc-300">
                  {details.barbershopName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetails(null)}
                aria-label="Fechar detalhes"
                className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 text-zinc-300 hover:bg-white/5"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-6 grid gap-2.5">
              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                <p className="text-base text-zinc-300">Data e hora</p>
                <p className="mt-1 text-base font-medium text-zinc-100">
                  {formatDate(details.dateHour)}
                </p>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-3">
                <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                  <p className="text-base text-zinc-300">Duração</p>
                  <p className="mt-1 text-base font-medium text-zinc-100">
                    {details.durationMinutes} minutos
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                  <p className="text-base text-zinc-300">Preço</p>
                  <p className="mt-1 text-base font-medium text-zinc-100">
                    {details.servicePrice.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                  <p className="text-base text-zinc-300">Barbeiro</p>
                  <p className="mt-1 text-base font-medium text-zinc-100">
                    {details.professionalName || 'Qualquer barbeiro'}
                  </p>
                </div>
              </div>
              {details.barbershopAddress && (
                <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                  <p className="text-base text-zinc-300">Morada</p>
                  <p className="mt-1 text-base font-medium text-zinc-100">
                    {details.barbershopAddress}
                  </p>
                </div>
              )}
              <div className={`rounded-2xl border-2 p-4 ${statusTone(details.status)}`}>
                <p className="text-base font-medium opacity-80">Estado da marcação</p>
                <p className="mt-1 text-base font-semibold">
                  {statusLabel(details.status)}
                </p>
                <p className="mt-2 text-base leading-5 opacity-80">
                  {statusDescription(details.status)}
                </p>
              </div>
              {details.status === 'cancelled' && details.cancellationReason ? (
                <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                  <p className="text-base text-zinc-300">Motivo do cancelamento</p>
                  <p className="mt-1 text-base leading-6 text-zinc-200">
                    {details.cancellationReason}
                  </p>
                </div>
              ) : null}
              {details.status === 'cancelled' && details.cancelledAt ? (
                <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                  <p className="text-base text-zinc-300">Cancelada em</p>
                  <p className="mt-1 text-base text-zinc-200">
                    {formatDate(details.cancelledAt)}
                  </p>
                </div>
              ) : null}
            </div>
            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
              {details.status !== 'cancelled' &&
                details.status !== 'completed' && (
                  <>
                    <button
                      onClick={() => void cancel(details.id)}
                      disabled={actionId === details.id}
                      className="min-h-12 rounded-xl border border-red-500/20 bg-red-500/[0.05] px-4 text-base text-red-300 disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={() => openReschedule(details)}
                      disabled={actionId === details.id}
                      className="min-h-12 rounded-xl bg-white px-4 text-base font-semibold text-zinc-950 disabled:opacity-50"
                    >
                      Reagendar
                    </button>
                  </>
                )}
            </div>
          </div>
        </div>
      )}

      {reschedule && (
        <div className="fixed inset-0 z-[230] flex items-end justify-end bg-black/70 p-0 backdrop-blur-sm md:items-stretch">
          <button
            type="button"
            aria-label="Fechar painel de reagendamento"
            onClick={() => setReschedule(null)}
            className="absolute inset-0 cursor-default"
          />
          <div
            ref={rescheduleDialogRef}
            tabIndex={-1}
            className="glassmorphism relative z-10 flex h-[min(92dvh,52rem)] w-full max-w-2xl flex-col overflow-hidden rounded-t-[2rem] border border-white/15 bg-zinc-950/[0.98] shadow-2xl md:h-full md:rounded-l-[2rem] md:rounded-tr-none"
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-reschedule-title"
          >
            <header className="shrink-0 border-b border-white/10 bg-gradient-to-br from-emerald-400/[0.13] via-sky-400/[0.07] to-transparent px-5 pb-5 pt-4 sm:px-7 sm:pt-6">
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20 md:hidden" />
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="inline-flex items-center gap-2 rounded-full border border-emerald-300/30 bg-emerald-300/10 px-3 py-1 text-base font-bold uppercase tracking-[0.18em] text-emerald-100">
                    <CalendarDays className="size-3.5" aria-hidden="true" />
                    Reagendar marcação
                  </p>
                  <h2
                    id="customer-reschedule-title"
                    className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-3xl"
                  >
                    Escolhe um novo horário
                  </h2>
                  <p className="mt-1 text-base leading-6 text-zinc-300">
                    A disponibilidade é atualizada pela barbearia em tempo real.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReschedule(null)}
                  aria-label="Fechar reagendamento"
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.05] text-zinc-200 transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                >
                  <X className="size-5" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-5 grid gap-2 rounded-2xl border border-white/10 bg-black/20 p-3 sm:grid-cols-3">
                <div className="min-w-0">
                  <p className="text-base font-semibold uppercase tracking-wider text-zinc-300">Serviço</p>
                  <p className="mt-1 truncate text-base font-semibold text-white">{reschedule.serviceName}</p>
                </div>
                <div className="min-w-0 border-t border-white/10 pt-2 sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0">
                  <p className="text-base font-semibold uppercase tracking-wider text-zinc-300">Barbearia</p>
                  <p className="mt-1 truncate text-base font-semibold text-white">{reschedule.barbershopName}</p>
                </div>
                <div className="min-w-0 border-t border-white/10 pt-2 sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0">
                  <p className="text-base font-semibold uppercase tracking-wider text-zinc-300">Horário atual</p>
                  <p className="mt-1 text-base font-semibold text-emerald-100">{formatShortDate(reschedule.dateHour)}</p>
                </div>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7">
              <section className="mb-5 rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                <div className="mb-3">
                  <h3 className="text-base font-semibold text-white">Atualiza os detalhes da marcação</h3>
                  <p className="mt-1 text-base leading-5 text-zinc-300">Podes mudar o serviço e escolher outro barbeiro. Os horários serão recalculados para estas opções.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block min-w-0 text-base font-semibold text-zinc-200">
                    Serviço
                    <select
                      value={editServiceId}
                      disabled={availabilityLoading || actionId === reschedule.id}
                      onChange={(event) => {
                        const nextServiceId = event.target.value;
                        setEditServiceId(nextServiceId);
                        setSelectedSlot(null);
                        void getAvailability(reschedule, date, nextServiceId, editProfessionalId);
                      }}
                      className="mt-2 h-12 w-full min-w-0 rounded-xl border border-white/10 bg-zinc-900 px-3 text-base font-medium text-white outline-none focus:border-emerald-300/50 focus:ring-2 focus:ring-emerald-300/10 disabled:opacity-50"
                    >
                      {serviceOptions.map((service) => (
                        <option
                          key={service.id}
                          value={service.id}
                          disabled={!service.active && service.id !== editServiceId}
                        >
                          {service.name} · {service.price.toFixed(2)} € · {service.durationMinutes} min
                          {!service.active ? ' (indisponível)' : ''}
                        </option>
                      ))}
                    </select>
                    {serviceOptions.find((service) => service.id === editServiceId) ? (
                      <span className="mt-1.5 block text-base font-normal text-zinc-300">
                        {serviceOptions.find((service) => service.id === editServiceId)?.durationMinutes} min · {serviceOptions.find((service) => service.id === editServiceId)?.price.toFixed(2)} €
                      </span>
                    ) : null}
                  </label>
                  <label className="block min-w-0 text-base font-semibold text-zinc-200">
                    Barbeiro
                    <select
                      value={editProfessionalId}
                      disabled={availabilityLoading || actionId === reschedule.id}
                      onChange={(event) => {
                        const nextProfessionalId = event.target.value;
                        setEditProfessionalId(nextProfessionalId);
                        setSelectedSlot(null);
                        void getAvailability(reschedule, date, editServiceId, nextProfessionalId);
                      }}
                      className="mt-2 h-12 w-full min-w-0 rounded-xl border border-white/10 bg-zinc-900 px-3 text-base font-medium text-white outline-none focus:border-emerald-300/50 focus:ring-2 focus:ring-emerald-300/10 disabled:opacity-50"
                    >
                      <option value="">Qualquer barbeiro</option>
                      {professionalOptions.map((professional) => (
                        <option
                          key={professional.id}
                          value={professional.id}
                          disabled={!professional.active && professional.id !== editProfessionalId}
                        >
                          {professional.name}{!professional.active ? ' (indisponível)' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </section>
              <div className="grid gap-5 lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)]">
                <section className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="flex size-8 items-center justify-center rounded-xl bg-sky-300/15 text-sky-100">
                      <Calendar className="size-4" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-white">1. Escolhe o dia</h3>
                      <p className="text-base text-zinc-300">Seleciona uma data disponível.</p>
                    </div>
                  </div>
                  <label className="mt-4 block text-base font-semibold text-zinc-200">
                    Nova data
                    <input
                      data-dialog-initial-focus
                      type="date"
                      min={new Intl.DateTimeFormat('en-CA', {
                        timeZone: 'Europe/Lisbon',
                      }).format(new Date())}
                      value={date}
                      onChange={(event) => {
                        setDate(event.target.value);
                        setSelectedSlot(null);
                        setAvailability(null);
                        setAvailabilityError(null);
                        void getAvailability(reschedule, event.target.value);
                      }}
                      className="mt-2 h-12 w-full rounded-xl border border-sky-200/30 bg-sky-200/[0.07] px-3 text-base font-medium text-white outline-none transition focus:border-sky-200/70 focus:ring-2 focus:ring-sky-200/30"
                    />
                  </label>
                  <div className="mt-4 rounded-2xl border border-sky-200/15 bg-sky-200/[0.05] p-3">
                    <p className="text-base font-semibold text-sky-100">Dica</p>
                    <p className="mt-1 text-base leading-5 text-zinc-300">
                      Os horários apresentados respeitam os dias de folga e os bloqueios da barbearia.
                    </p>
                  </div>
                </section>

                <section className="min-w-0" aria-label="Horários disponíveis">
                  <div className="flex items-center gap-2">
                    <span className="flex size-8 items-center justify-center rounded-xl bg-emerald-300/15 text-emerald-100">
                      <Clock3 className="size-4" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-white">2. Escolhe o horário</h3>
                      <p className="text-base text-zinc-300">Toca num horário para o selecionar.</p>
                    </div>
                  </div>

                  {availabilityLoading ? (
                    <div className="mt-4 flex min-h-44 flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/[0.025] text-base text-zinc-300" role="status" aria-live="polite">
                      <RefreshCw className="mb-3 size-5 animate-spin text-sky-200" aria-hidden="true" />
                      A procurar horários…
                    </div>
                  ) : availabilityError ? (
                    <div className="mt-4 rounded-2xl border border-rose-300/40 bg-rose-300/[0.09] p-4" role="alert">
                      <p className="text-base leading-6 text-rose-100">{availabilityError}</p>
                      <button
                        type="button"
                        onClick={() => void getAvailability(reschedule, date)}
                        className="mt-3 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-rose-200/40 px-3 text-base font-semibold text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-200"
                      >
                        <RefreshCw className="size-3.5" aria-hidden="true" />
                        Tentar novamente
                      </button>
                    </div>
                  ) : availability?.closedDay ? (
                    <div className="mt-4 rounded-2xl border border-amber-300/40 bg-amber-300/[0.10] p-4 text-base leading-6 text-amber-100" role="status">
                      <strong className="block">Barbearia fechada</strong>
                      Escolhe outro dia para veres horários disponíveis.
                    </div>
                  ) : availability && availability.availableSlots.length > 0 ? (
                    <div className="mt-4">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <p className="text-base font-semibold text-zinc-200">Horários disponíveis</p>
                        <span className="rounded-full border border-emerald-300/30 bg-emerald-300/10 px-2.5 py-1 text-base font-bold text-emerald-100">
                          {availability.availableSlots.length} livres
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {availability.availableSlots.map((slot) => (
                          <button
                            key={slot}
                            type="button"
                            disabled={actionId === reschedule.id}
                            aria-pressed={selectedSlot === slot}
                            onClick={() => setSelectedSlot(slot)}
                            className={`min-h-12 rounded-xl border px-3 text-base font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 disabled:cursor-not-allowed disabled:opacity-50 ${selectedSlot === slot ? 'border-emerald-200 bg-emerald-200 text-zinc-950 shadow-[0_0_0_2px_rgba(167,243,208,0.16)]' : 'border-white/15 bg-white/[0.045] text-zinc-100 hover:border-emerald-200/60 hover:bg-emerald-200/[0.09]'}`}
                          >
                            {slot}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : availability ? (
                    <div className="mt-4 rounded-2xl border border-amber-300/25 bg-amber-300/[0.06] p-4 text-base leading-6 text-amber-100" role="status">
                      Não há horários disponíveis nesta data. Escolhe outro dia.
                    </div>
                  ) : (
                    <div className="mt-4 flex min-h-44 items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-4 text-center text-base text-zinc-300">
                      Seleciona uma data para consultar a disponibilidade.
                    </div>
                  )}
                </section>
              </div>
            </div>

            <footer className="shrink-0 border-t border-white/10 bg-zinc-950/95 px-5 py-4 sm:px-7">
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={() => setReschedule(null)}
                  className="min-h-12 rounded-xl border border-white/15 px-4 text-base font-semibold text-zinc-200 transition hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={() => selectedSlot && void rescheduleTo(selectedSlot)}
                  disabled={!selectedSlot || actionId === reschedule.id}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-200 to-sky-200 px-5 text-base font-bold text-zinc-950 shadow-[0_10px_30px_rgba(110,231,183,0.16)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  {actionId === reschedule.id ? (
                    <RefreshCw className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                  )}
                  {actionId === reschedule.id ? 'A confirmar…' : 'Confirmar novo horário'}
                </button>
              </div>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
