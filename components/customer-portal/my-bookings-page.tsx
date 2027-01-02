'use client';

import { formatDecimal } from '@/lib/format-decimal';
import { FormEvent, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  CalendarDays,
  Clock3,
  Eye,
  Info,
  LogOut,
  CalendarPlus,
  ChevronDown,
  MapPin,
  RefreshCw,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { AccountSecuritySettings } from '@/components/account/account-security-settings';
import { OTPInput } from '@/components/ui/otp-input';
import { LoyaltySummary } from '@/components/customer-portal/loyalty-summary';
import { CustomerBookingsNavigation } from '@/components/customer-portal/customer-bookings-navigation';
import { CustomerHomePanel } from '@/components/customer-portal/customer-home-panel';
import { CustomerHubPanel } from '@/components/customer-portal/customer-hub-panel';
import { CustomerExperiencePanel } from '@/components/customer-portal/customer-experience-panel';
import { CustomerBookingPreferences } from '@/components/customer-portal/booking-preferences';
import { CustomerCommunicationPreferences } from '@/components/customer-portal/communication-preferences';
import { useAccessibleDialog } from '@/hooks/useAccessibleDialog';
import { useLanguage } from '@/context/LanguageContext';
import { StatItem } from '@/components/ui/stat-item';
import {
  accountSelect,
  accountSubmit,
} from '@/components/auth/account-controls';
import {
  LightPanel,
  publicDark,
  publicH2,
  publicLink,
  publicPrimary,
} from '@/components/marketing/public-ui';
import { useAnimeEnter } from '@/hooks/use-anime-enter';
import { useAnimePulse } from '@/hooks/use-anime-pulse';
import styles from './my-bookings-page.module.css';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@/components/ui/drawer';

export type CustomerPortalSection =
  'home' | 'appointments' | 'points' | 'account';

type Appointment = {
  id: string;
  dateHour: string;
  durationMinutes: number;
  status: string;
  paymentMethod?: string | null;
  paymentStatus?: string | null;
  paymentAmount?: number | null;
  paymentExpiresAt?: string | null;
  paymentReportedAt?: string | null;
  serviceId: string | null;
  serviceIds?: string[];
  serviceNames?: string[];
  serviceName: string;
  servicePrice: number;
  professionalId: string | null;
  professionalName: string | null;
  barbershopName: string;
  barbershopAddress: string | null;
  bookingUrl?: string | null;
  customerReschedulesRemaining?: number | null;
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

const formatDate = (value: string, locale: 'pt' | 'en' = 'pt') =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date(value));
const formatShortDate = (value: string, locale: 'pt' | 'en' = 'pt') =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
const statusLabel = (value: string, translate: (key: string) => string) =>
  translate(`status.${value}`) || translate('status.unknown') || value;
const statusDescription = (value: string, translate: (key: string) => string) =>
  translate(`statusDescription.${value}`) ||
  translate('statusDescription.unknown');

const statusTone = (value: string) =>
  value === 'pending'
    ? 'text-[#FCD58A]'
    : value === 'cancelled'
      ? 'text-[#FDA4A4]'
      : 'text-[var(--text-primary)]';

type CustomerBookingArticleProps = {
  id?: string;
  className: string;
  children: ReactNode;
};

function CustomerBookingArticle({
  id,
  className,
  children,
}: CustomerBookingArticleProps) {
  const enterRef = useAnimeEnter<HTMLElement>();

  return (
    <article ref={enterRef} id={id} className={className}>
      {children}
    </article>
  );
}

type CustomerBookingTabButtonProps = {
  active: boolean;
  count: number;
  label: string;
  onSelect: () => void;
};

function CustomerBookingTabButton({
  active,
  count,
  label,
  onSelect,
}: CustomerBookingTabButtonProps) {
  const [interaction, setInteraction] = useState(0);
  const labelRef = useAnimePulse<HTMLSpanElement>(interaction);

  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => {
        setInteraction((current) => current + 1);
        onSelect();
      }}
      className={
        'inline-flex min-h-12 shrink-0 items-center gap-2 border-b-2 text-base font-medium transition-colors ' +
        (active
          ? 'border-[var(--color-primary)] text-[var(--text-primary)]'
          : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]')
      }
    >
      <span ref={labelRef} className="inline-block">
        {label}
      </span>
      <span className="tabular-nums text-[var(--text-secondary)]">{count}</span>
    </button>
  );
}

export function MyBookingsPage({
  section,
  initialEmail = '',
  initialAppointmentId,
}: {
  section: CustomerPortalSection;
  initialEmail?: string;
  initialAppointmentId?: string;
}) {
  const router = useRouter();
  const portalPath =
    section === 'appointments'
      ? '/my-bookings/appointments'
      : section === 'points'
        ? '/my-bookings/points'
        : section === 'account'
          ? '/my-bookings/account'
          : '/my-bookings';
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [upcoming, setUpcoming] = useState<Appointment[]>([]);
  const [bookingTab, setBookingTab] = useState<
    'upcoming' | 'pending' | 'completed' | 'cancelled'
  >('upcoming');
  const [past, setPast] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const [paymentReportingId, setPaymentReportingId] = useState<string | null>(
    null,
  );
  const [details, setDetails] = useState<Appointment | null>(null);
  const [reschedule, setReschedule] = useState<Appointment | null>(null);
  const detailsDialogRef = useRef<HTMLDivElement | null>(null);
  const [rescheduleStep, setRescheduleStep] = useState<1 | 2>(1);
  const [calendarExpanded, setCalendarExpanded] = useState(false);
  const bookingsHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const deepLinkHandledRef = useRef(false);
  useAccessibleDialog({
    open: Boolean(details),
    dialogRef: detailsDialogRef,
    onClose: () => setDetails(null),
  });
  const [date, setDate] = useState('');
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(
    null,
  );
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [serviceOptions, setServiceOptions] = useState<ServiceOption[]>([]);
  const [professionalOptions, setProfessionalOptions] = useState<
    ProfessionalOption[]
  >([]);
  const [editServiceId, setEditServiceId] = useState('');
  const [editProfessionalId, setEditProfessionalId] = useState('');
  const { locale, t } = useLanguage();
  const copy = (key: string, variables?: Record<string, unknown>) =>
    t(`customerBookings.${key}`, variables);
  const dateLocale = locale === 'en' ? 'en-GB' : 'pt-PT';
  const nextAppointment =
    upcoming
      .filter(
        (item) => item.status === 'scheduled' || item.status === 'pending',
      )
      .slice()
      .sort(
        (a, b) =>
          new Date(a.dateHour).getTime() - new Date(b.dateHour).getTime(),
      )[0] ?? null;
  const totalCount = upcoming.length + past.length;
  const completedCount = past.filter(
    (item) => item.status === 'completed',
  ).length;
  const cancelledCount = past.filter(
    (item) => item.status === 'cancelled',
  ).length;
  const confirmedBookings = upcoming
    .filter((item) => item.status !== 'pending')
    .slice()
    .sort(
      (a, b) => new Date(a.dateHour).getTime() - new Date(b.dateHour).getTime(),
    );
  const pendingBookings = upcoming
    .filter((item) => item.status === 'pending')
    .slice()
    .sort(
      (a, b) => new Date(a.dateHour).getTime() - new Date(b.dateHour).getTime(),
    );
  const completedBookings = past
    .filter((item) => item.status === 'completed')
    .slice()
    .sort(
      (a, b) => new Date(b.dateHour).getTime() - new Date(a.dateHour).getTime(),
    );
  const cancelledBookings = past
    .filter((item) => item.status === 'cancelled')
    .slice()
    .sort(
      (a, b) => new Date(b.dateHour).getTime() - new Date(a.dateHour).getTime(),
    );
  const visibleBookings =
    bookingTab === 'upcoming'
      ? confirmedBookings
      : bookingTab === 'pending'
        ? pendingBookings
        : bookingTab === 'completed'
          ? completedBookings
          : cancelledBookings;

  async function load(
    options: { showLoading?: boolean; silent?: boolean } = {},
  ) {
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
        if (
          sessionResponse.status === 403 &&
          sessionData.code === 'MFA_REQUIRED'
        ) {
          router.push('/auth/mfa?next=' + encodeURIComponent(portalPath));
          return true;
        }
        if (sessionResponse.ok) {
          const retry = await fetch('/api/customer-portal/appointments', {
            cache: 'no-store',
            headers: { Accept: 'application/json' },
          });
          const retryData = await retry.json().catch(() => ({}));
          if (!retry.ok) throw new Error(retryData.error || copy('loadFailed'));
          setSessionEmail(retryData.email ?? null);
          const nextUpcoming = retryData.upcoming ?? [];
          setUpcoming(nextUpcoming);
          if (
            bookingTab === 'upcoming' &&
            nextUpcoming.some(
              (item: Appointment) =>
                item.status === 'pending' &&
                item.paymentMethod === 'mbway' &&
                item.paymentStatus === 'awaiting_review',
            )
          )
            setBookingTab('pending');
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
      if (!response.ok) throw new Error(data.error || copy('loadFailed'));
      setSessionEmail(data.email ?? null);
      const nextUpcoming = data.upcoming ?? [];
      setUpcoming(nextUpcoming);
      if (
        bookingTab === 'upcoming' &&
        nextUpcoming.some(
          (item: Appointment) =>
            item.status === 'pending' &&
            item.paymentMethod === 'mbway' &&
            item.paymentStatus === 'awaiting_review',
        )
      )
        setBookingTab('pending');
      setPast(data.past ?? []);
      setLoadError(null);
      return true;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : copy('loadFailed');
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

  useEffect(() => {
    if (!initialAppointmentId || !sessionEmail || deepLinkHandledRef.current)
      return;
    const appointment = [...upcoming, ...past].find(
      (item) => item.id === initialAppointmentId,
    );
    if (!appointment) return;
    deepLinkHandledRef.current = true;
    setBookingTab(
      appointment.status === 'pending'
        ? 'pending'
        : appointment.status === 'completed'
          ? 'completed'
          : appointment.status === 'cancelled'
            ? 'cancelled'
            : 'upcoming',
    );
    window.requestAnimationFrame(() => {
      document
        .getElementById('customer-appointment-' + initialAppointmentId)
        ?.scrollIntoView({
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)')
            .matches
            ? 'auto'
            : 'smooth',
          block: 'center',
        });
    });
  }, [initialAppointmentId, sessionEmail, upcoming, past]);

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
        throw new Error(data.error || copy('requestCodeFailed'));
      setStep('code');
      toast.success(copy('codeDeliveryNotice'));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : copy('requestCodeFailed'),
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
      if (!response.ok) throw new Error(data.error || copy('invalidCode'));
      setCode('');
      if (data.mfaRequired) {
        router.push('/auth/mfa?next=' + encodeURIComponent(portalPath));
        return;
      }
      const sessionResponse = await fetch('/api/customer-portal/session', {
        method: 'POST',
        cache: 'no-store',
      });
      const sessionData = await sessionResponse.json().catch(() => ({}));
      if (
        sessionResponse.status === 403 &&
        sessionData.code === 'MFA_REQUIRED'
      ) {
        router.push('/auth/mfa?next=%2Fmy-bookings');
        return;
      }
      if (!sessionResponse.ok)
        throw new Error(sessionData.error || copy('sessionStartFailed'));
      await load({ showLoading: false, silent: true });
      toast.success(copy('emailVerified'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : copy('invalidCode'));
    } finally {
      setLoading(false);
    }
  }

  async function reportMbwayPayment(item: Appointment) {
    if (paymentReportingId) return;
    setPaymentReportingId(item.id);
    try {
      const response = await fetch(
        `/api/customer-portal/appointments/${item.id}/report-payment`,
        { method: 'POST', headers: { Accept: 'application/json' } },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.success !== true)
        throw new Error(
          data.error ||
            (locale === 'en'
              ? 'Could not report the payment.'
              : 'Não foi possível comunicar o pagamento.'),
        );
      setDetails((current) =>
        current?.id === item.id
          ? {
              ...current,
              paymentReportedAt:
                data.paymentReportedAt ?? current.paymentReportedAt,
            }
          : current,
      );
      await load({ showLoading: false, silent: true });
      toast.success(
        locale === 'en'
          ? 'Payment reported. The barber will review it.'
          : 'Pagamento comunicado. A barbearia irá validar a receção.',
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : locale === 'en'
            ? 'Could not report the payment.'
            : 'Não foi possível comunicar o pagamento.',
      );
      void load({ showLoading: false, silent: true });
    } finally {
      setPaymentReportingId(null);
    }
  }

  async function cancel(id: string) {
    if (!window.confirm(copy('confirmCancel'))) return;
    setActionId(id);
    try {
      const response = await fetch(`/api/customer-portal/appointments/${id}`, {
        method: 'DELETE',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.success !== true)
        throw new Error(data.error || copy('cancelFailed'));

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
      toast.success(copy('cancelSuccess'));
      void load({ showLoading: false, silent: true });
    } catch (error) {
      void load({ showLoading: false, silent: true });
      toast.error(
        error instanceof Error ? error.message : copy('cancelFailed'),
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
        throw new Error(data.error || copy('availabilityFailed'));
      setAvailability({
        date: nextDate,
        availableSlots: data.availableSlots ?? [],
        closedDay: Boolean(data.closedDay),
        blockedIntervals: data.blockedIntervals ?? [],
      });
    } catch (error) {
      setAvailability(null);
      setAvailabilityError(
        error instanceof Error ? error.message : copy('availabilityFailed'),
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
    setRescheduleStep(1);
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
        throw new Error(data.error || copy('optionsFailed'));
      setServiceOptions(Array.isArray(data.services) ? data.services : []);
      setProfessionalOptions(
        Array.isArray(data.professionals) ? data.professionals : [],
      );
      await getAvailability(
        item,
        initial,
        initialServiceId,
        initialProfessionalId,
      );
    } catch (error) {
      setAvailabilityError(
        error instanceof Error
          ? error.message
          : copy('optionsUnexpectedFailed'),
      );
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
      if (
        !response.ok ||
        data.success !== true ||
        typeof data.dateHour !== 'string'
      )
        throw new Error(data.error || copy('rescheduleFailed'));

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
                  durationMinutes: Number(
                    data.durationMinutes ?? item.durationMinutes,
                  ),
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
      toast.success(copy('rescheduleSuccess'));
      void load({ showLoading: false, silent: true });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : copy('rescheduleFailed'),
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
    setBookingTab('upcoming');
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
    <div
      className={
        'customer-bookings-page ' +
        styles.root +
        ' min-h-screen overflow-x-clip text-[var(--text-primary)] antialiased' +
        (sessionEmail
          ? ' lg:pl-[var(--customer-sidebar-width,16rem)] transition-[padding-left] duration-200 ease-out motion-reduce:transition-none'
          : '')
      }
    >
      <main
        className={
          'mx-auto w-full max-w-7xl! px-4 pt-8 sm:pt-12 ' +
          (sessionEmail ? 'pb-28 lg:pb-10' : 'pb-10') +
          ' sm:px-6 lg:px-8 [&_button:focus-visible]:outline-none [&_button:focus-visible]:ring-2 [&_button:focus-visible]:ring-[#36E6A0]/50 [&_a:focus-visible]:outline-none [&_a:focus-visible]:ring-2 [&_a:focus-visible]:ring-[#36E6A0]/50 [&_input:focus-visible]:outline-none [&_input:focus-visible]:ring-2 [&_input:focus-visible]:ring-[#36E6A0]/30'
        }
      >
        <header className="mb-12 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between sm:mb-16">
          <div className="flex min-w-0 items-start gap-4">
            <div className="min-w-0 max-w-3xl">
              <h1
                ref={bookingsHeadingRef}
                tabIndex={-1}
                className="text-balance text-[clamp(2.5rem,7vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.055em] outline-none"
              >
                {section === 'home'
                  ? locale === 'en'
                    ? 'Your space'
                    : 'O teu espaço'
                  : section === 'appointments'
                    ? copy('pageTitle')
                    : section === 'points'
                      ? locale === 'en'
                        ? 'Points and rewards'
                        : 'Pontos e recompensas'
                      : locale === 'en'
                        ? 'Account and preferences'
                        : 'Conta e preferências'}
              </h1>
              <p className="mt-5 max-w-2xl text-pretty text-lg leading-relaxed text-[var(--text-secondary)]">
                {section === 'home'
                  ? locale === 'en'
                    ? 'Your bookings and barbershop experience, in one place.'
                    : 'As tuas marcações e a tua experiência nas barbearias, num só lugar.'
                  : section === 'appointments'
                    ? copy('pageDescription')
                    : section === 'points'
                      ? locale === 'en'
                        ? 'Keep track of your loyalty balance, visits and rewards.'
                        : 'Acompanha o teu saldo de pontos, visitas e recompensas.'
                      : locale === 'en'
                        ? 'Manage your personal details, preferences and account security.'
                        : 'Gere os teus dados pessoais, preferências e segurança da conta.'}
              </p>
            </div>
          </div>
          {sessionEmail &&
          (section === 'home' || section === 'appointments') ? (
            <Link href="/barbershops" className={`${publicPrimary} shrink-0`}>
              {copy('newBooking')}
            </Link>
          ) : null}
        </header>

        {!sessionEmail && loadError ? (
          <section
            className="max-w-xl border-t border-[var(--border-strong)] pt-6"
            role="alert"
          >
            <h2 className="text-2xl font-semibold tracking-[-0.035em]">
              {copy('sessionErrorTitle')}
            </h2>
            <p className="mt-2 text-base leading-relaxed text-[var(--text-secondary)]">
              {copy('sessionErrorDescription', { message: loadError })}
            </p>
            <button
              type="button"
              onClick={() => void load({ showLoading: false })}
              disabled={refreshing}
              className={`${publicPrimary} mt-6 disabled:opacity-60`}
            >
              {copy('retry')}
            </button>
          </section>
        ) : !sessionEmail ? (
          <section className="grid gap-12 border-t border-[var(--border-subtle)] pt-10 lg:grid-cols-2 lg:gap-20">
            {step === 'email' ? (
              <form onSubmit={requestCode} className="max-w-lg space-y-6">
                <div>
                  <h2 className={publicH2}>{copy('emailHeading')}</h2>
                  <p className="mt-3 text-base leading-relaxed text-[var(--text-secondary)]">
                    {copy('emailDescription')}
                  </p>
                </div>
                <label className="block">
                  <span className="mb-2 block text-base font-medium">
                    {copy('emailField')}
                  </span>
                  <input
                    required
                    autoComplete="email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="nome@email.com"
                    className={accountSelect}
                  />
                </label>
                <button disabled={loading} className={accountSubmit}>
                  {loading ? copy('sendingCode') : copy('sendCode')}
                </button>
              </form>
            ) : (
              <form onSubmit={verifyCode} className="max-w-lg space-y-6">
                <div>
                  <h2 className={publicH2}>{copy('verifyHeading')}</h2>
                  <p className="mt-3 text-base leading-relaxed text-[var(--text-secondary)]">
                    {copy('verificationDescription', { email })}
                  </p>
                </div>
                <label className="block">
                  <span className="mb-2 block text-base font-medium">
                    {copy('codeField')}
                  </span>
                  <OTPInput
                    value={code}
                    onChange={setCode}
                    autoFocus
                    ariaLabel={copy('codeField')}
                    length={8}
                  />
                </label>
                <button
                  disabled={loading || code.length !== 8}
                  className={accountSubmit}
                >
                  {loading ? copy('confirming') : copy('confirmEmail')}
                </button>
                <div className="flex flex-wrap gap-x-8 gap-y-2">
                  <button
                    type="button"
                    onClick={() => void requestCode()}
                    disabled={loading}
                    className={`${publicLink} min-h-11 disabled:opacity-60`}
                  >
                    {loading ? copy('sendingCode') : copy('resendCode')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('email');
                      setCode('');
                    }}
                    className={`${publicLink} min-h-11`}
                  >
                    {copy('useAnotherEmail')}
                  </button>
                </div>
              </form>
            )}
            <LightPanel className="self-start">
              <h2 className="text-2xl font-semibold tracking-[-0.04em]">
                {copy('howWorks')}
              </h2>
              <ol className="mt-5 divide-y divide-[#D4D4D4] border-y border-[#D4D4D4]">
                {[
                  'instructionEmail',
                  'instructionCode',
                  'instructionBookings',
                ].map((text, index) => (
                  <li key={text} className="flex gap-5 py-4 text-lg">
                    <span className="tabular-nums text-[#5C5C5C]">
                      {index + 1}
                    </span>
                    {copy(text)}
                  </li>
                ))}
              </ol>
              <p className="mt-5 text-base leading-relaxed text-[#5C5C5C]">
                {copy('noAccountRequired')}
              </p>
            </LightPanel>
          </section>
        ) : (
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-[var(--border-subtle)] pt-4 text-base">
              <p className="min-w-0 truncate text-[var(--text-secondary)]">
                {sessionEmail}
              </p>
              <button
                type="button"
                onClick={() => void load({ showLoading: false })}
                disabled={refreshing}
                className={`${publicLink} min-h-11 disabled:opacity-60`}
              >
                {refreshing ? copy('refreshing') : copy('refresh')}
              </button>
            </div>
            {loadError ? (
              <div
                className="flex flex-col gap-3 rounded-2xl border-2 border-[var(--border-subtle)] bg-[#202020] p-4 sm:flex-row sm:items-center sm:justify-between"
                role="status"
              >
                <div className="flex items-start gap-3">
                  <Info
                    className="mt-1 size-5 shrink-0 text-[#FCD58A]"
                    aria-hidden="true"
                  />
                  <p className="text-base leading-6 text-[#FCD58A]">
                    {copy('staleDataError')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void load({ showLoading: false })}
                  disabled={refreshing}
                  className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border-2 border-[var(--border-subtle)] px-4 text-base font-semibold text-[#FCD58A] disabled:opacity-50"
                >
                  <RefreshCw
                    className={refreshing ? 'size-4 animate-spin' : 'size-4'}
                    aria-hidden="true"
                  />
                  {copy('retry')}
                </button>
              </div>
            ) : null}
            {section === 'home' ? (
              <CustomerHomePanel
                email={sessionEmail}
                loading={loading}
                upcoming={upcoming}
                past={past}
                paymentReportingId={paymentReportingId}
                onReportPayment={reportMbwayPayment}
                locale={locale}
              />
            ) : null}
            {section === 'appointments' ? (
              <section
                aria-labelledby="customer-bookings-title"
                className="space-y-6"
              >
                <div
                  className="silentra-stats"
                  role="group"
                  aria-label={copy('bookingSummary')}
                >
                  <StatItem
                    label={copy('summaryTotal')}
                    value={loading ? '…' : totalCount}
                  />
                  <StatItem
                    label={copy('summaryCompleted')}
                    value={loading ? '…' : completedCount}
                  />
                  <StatItem
                    label={copy('summaryCancelled')}
                    value={loading ? '…' : cancelledCount}
                  />
                </div>

                <div className="grid min-w-0 gap-12 pt-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start xl:gap-16">
                  <div className="min-w-0">
                    <div className="silentra-panel silentra-panel-flush">
                      <div className="border-b border-[var(--border-subtle)]">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <h2
                              id="customer-bookings-title"
                              className="text-2xl font-semibold tracking-[-0.04em] sm:text-3xl"
                            >
                              {copy('bookingListTitle')}
                            </h2>
                            {refreshing ? (
                              <RefreshCw
                                className="size-3.5 animate-spin text-[#36E6A0]"
                                aria-hidden="true"
                              />
                            ) : null}
                          </div>
                          <p className="text-sm leading-5 text-[var(--text-secondary)] sm:text-sm">
                            {copy('bookingListDescription')}
                          </p>
                        </div>
                        <div
                          className="mt-5 flex gap-7 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                          role="group"
                          aria-label={copy('filterBookings')}
                        >
                          <CustomerBookingTabButton
                            active={bookingTab === 'upcoming'}
                            count={confirmedBookings.length}
                            label={copy('upcoming')}
                            onSelect={() => setBookingTab('upcoming')}
                          />
                          <CustomerBookingTabButton
                            active={bookingTab === 'pending'}
                            count={pendingBookings.length}
                            label={locale === 'en' ? 'Pending' : 'A aguardar'}
                            onSelect={() => setBookingTab('pending')}
                          />
                          <CustomerBookingTabButton
                            active={bookingTab === 'completed'}
                            count={completedBookings.length}
                            label={copy('status.completed')}
                            onSelect={() => setBookingTab('completed')}
                          />
                          <CustomerBookingTabButton
                            active={bookingTab === 'cancelled'}
                            count={cancelledBookings.length}
                            label={copy('status.cancelled')}
                            onSelect={() => setBookingTab('cancelled')}
                          />
                        </div>
                      </div>

                      {loading ? (
                        <div
                          className="divide-y divide-[var(--border-subtle)]"
                          role="status"
                          aria-live="polite"
                          aria-label={copy('loadingBookings')}
                        >
                          {Array.from({ length: 3 }).map((_, index) => (
                            <div key={index} className="silentra-panel">
                              <div className="flex items-center gap-3">
                                <div className="size-14 motion-safe:animate-pulse rounded-2xl bg-[#202020]" />
                                <div className="min-w-0 flex-1 space-y-2">
                                  <div className="h-3 w-28 animate-pulse rounded-full bg-[#202020]" />
                                  <div className="h-5 w-2/3 animate-pulse rounded-[var(--silentra-radius-control)] bg-[#202020]" />
                                  <div className="h-3 w-1/2 animate-pulse rounded-full bg-[#202020]" />
                                </div>
                                <div className="hidden h-10 w-24 animate-pulse rounded-[var(--silentra-radius-control)] bg-[#202020] sm:block" />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : visibleBookings.length === 0 ? (
                        <div className="max-w-xl py-8">
                          <h3 className="text-xl font-semibold tracking-[-0.03em]">
                            {bookingTab === 'upcoming' ||
                            bookingTab === 'pending'
                              ? copy('noUpcomingTitle')
                              : copy('noPastTitle')}
                          </h3>
                          <p className="mt-2 max-w-md text-base leading-6 text-[var(--text-secondary)]">
                            {bookingTab === 'upcoming' ||
                            bookingTab === 'pending'
                              ? copy('noUpcomingDescription')
                              : copy('noPastDescription')}
                          </p>
                          {bookingTab === 'upcoming' ||
                          bookingTab === 'pending' ? (
                            <Link
                              href="/barbershops"
                              className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-4 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#9AF2C7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                            >
                              <CalendarPlus
                                className="size-4"
                                aria-hidden="true"
                              />
                              {copy('findBarbershop')}
                              <ArrowRight
                                className="size-4"
                                aria-hidden="true"
                              />
                            </Link>
                          ) : null}
                        </div>
                      ) : (
                        <div className="divide-y divide-[var(--border-subtle)]">
                          {visibleBookings.map((item) => {
                            const isActive =
                              bookingTab === 'upcoming' ||
                              bookingTab === 'pending';
                            const appointmentDate = new Date(item.dateHour);
                            return (
                              <CustomerBookingArticle
                                key={item.id}
                                id={'customer-appointment-' + item.id}
                                className="py-6"
                              >
                                <div className="grid gap-4 sm:grid-cols-[3.5rem_minmax(0,1fr)_auto] sm:items-center">
                                  <div className="flex size-14 shrink-0 flex-col justify-center">
                                    <span className="text-sm font-semibold text-[var(--text-secondary)]">
                                      {new Intl.DateTimeFormat(dateLocale, {
                                        month: 'short',
                                      })
                                        .format(appointmentDate)
                                        .replace('.', '')}
                                    </span>
                                    <span className="mt-0.5 text-2xl font-semibold leading-none tabular-nums text-[var(--text-primary)]">
                                      {new Intl.DateTimeFormat(dateLocale, {
                                        day: '2-digit',
                                      }).format(appointmentDate)}
                                    </span>
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <p className="max-w-full truncate text-sm font-medium text-[var(--text-secondary)]">
                                        {item.barbershopName}
                                      </p>
                                      <span
                                        className={
                                          'inline-flex items-center gap-1.5 text-sm font-medium ' +
                                          statusTone(item.status)
                                        }
                                      >
                                        {item.status === 'scheduled' ? (
                                          <CheckCircle2
                                            className="size-3"
                                            aria-hidden="true"
                                          />
                                        ) : item.status === 'pending' ? (
                                          <Clock3
                                            className="size-3"
                                            aria-hidden="true"
                                          />
                                        ) : item.status === 'cancelled' ? (
                                          <X
                                            className="size-3"
                                            aria-hidden="true"
                                          />
                                        ) : (
                                          <CheckCircle2
                                            className="size-3"
                                            aria-hidden="true"
                                          />
                                        )}
                                        {statusLabel(item.status, copy)}
                                      </span>
                                    </div>
                                    <h3 className="mt-1.5 truncate text-base font-semibold tracking-[-0.025em] text-[var(--text-primary)] sm:text-lg">
                                      {item.serviceName}
                                    </h3>
                                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5 text-sm text-[var(--text-secondary)]">
                                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                                        <Clock3
                                          className="size-3.5 text-[var(--text-secondary)]"
                                          aria-hidden="true"
                                        />
                                        {formatShortDate(item.dateHour, locale)}
                                      </span>
                                      <span className="inline-flex items-center gap-1.5">
                                        <CalendarDays
                                          className="size-3.5 text-[var(--text-secondary)]"
                                          aria-hidden="true"
                                        />
                                        {copy('minutesShort', {
                                          count: item.durationMinutes,
                                        })}{' '}
                                        ·{' '}
                                        {item.professionalName ||
                                          copy('anyBarber')}
                                      </span>
                                      {item.barbershopAddress ? (
                                        <span className="inline-flex min-w-0 items-center gap-1.5">
                                          <MapPin
                                            className="size-3.5 shrink-0 text-[var(--text-secondary)]"
                                            aria-hidden="true"
                                          />
                                          <span className="truncate">
                                            {item.barbershopAddress}
                                          </span>
                                        </span>
                                      ) : null}
                                    </div>
                                    <p className="mt-2 text-sm leading-5 text-[var(--text-secondary)]">
                                      {statusDescription(item.status, copy)}
                                    </p>
                                  </div>
                                  <div className="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3 sm:justify-end sm:border-0 sm:pt-0">
                                    {isActive &&
                                    item.customerReschedulesRemaining !== 0 ? (
                                      <button
                                        type="button"
                                        disabled={actionId === item.id}
                                        onClick={() =>
                                          void openReschedule(item)
                                        }
                                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-3 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#9AF2C7] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] sm:flex-none"
                                      >
                                        <CalendarDays
                                          className="size-3.5"
                                          aria-hidden="true"
                                        />
                                        {copy('changeAppointment')}
                                      </button>
                                    ) : null}
                                    {!isActive && item.bookingUrl ? (
                                      <Link
                                        href={item.bookingUrl}
                                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-3 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#9AF2C7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] sm:flex-none"
                                      >
                                        <CalendarPlus
                                          className="size-3.5"
                                          aria-hidden="true"
                                        />
                                        {copy('bookAgain')}
                                      </Link>
                                    ) : null}
                                    <button
                                      type="button"
                                      disabled={actionId === item.id}
                                      onClick={() => setDetails(item)}
                                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-3 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[#202020] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] sm:flex-none"
                                    >
                                      <Eye
                                        className="size-3.5"
                                        aria-hidden="true"
                                      />
                                      {copy('viewDetails')}
                                    </button>
                                  </div>
                                </div>
                                {isActive &&
                                item.paymentMethod === 'mbway' &&
                                item.paymentStatus === 'awaiting_review' ? (
                                  <div className="mt-4 flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-3 sm:flex-row sm:items-center sm:justify-between">
                                    {item.paymentReportedAt ? (
                                      <p
                                        className="flex items-start gap-2 text-sm leading-5 text-[var(--text-primary)]"
                                        role="status"
                                        aria-live="polite"
                                      >
                                        <Clock3
                                          className="mt-0.5 size-4 shrink-0 text-[#36E6A0]"
                                          aria-hidden="true"
                                        />
                                        {locale === 'en'
                                          ? 'Payment reported · waiting for barbershop review'
                                          : 'Pagamento comunicado · à espera de validação da barbearia'}
                                      </p>
                                    ) : item.paymentExpiresAt &&
                                      new Date(
                                        item.paymentExpiresAt,
                                      ).getTime() > Date.now() &&
                                      new Date(item.dateHour).getTime() >
                                        Date.now() ? (
                                      <div className="min-w-0">
                                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                                          {locale === 'en'
                                            ? 'MB WAY payment'
                                            : 'Pagamento MB WAY'}
                                        </p>
                                        <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
                                          {locale === 'en'
                                            ? 'Already paid? Let the barbershop know so it can validate the payment.'
                                            : 'Já pagaste? Comunica o pagamento para a barbearia o poder validar.'}
                                        </p>
                                      </div>
                                    ) : (
                                      <p className="text-sm leading-5 text-[var(--text-secondary)]">
                                        {locale === 'en'
                                          ? 'The payment window has ended. Contact the barbershop for help.'
                                          : 'O prazo de pagamento terminou. Contacta a barbearia para obter ajuda.'}
                                      </p>
                                    )}
                                    {!item.paymentReportedAt &&
                                    item.paymentExpiresAt &&
                                    new Date(item.paymentExpiresAt).getTime() >
                                      Date.now() &&
                                    new Date(item.dateHour).getTime() >
                                      Date.now() ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void reportMbwayPayment(item)
                                        }
                                        disabled={
                                          paymentReportingId === item.id
                                        }
                                        className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-4 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#9AF2C7] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                                      >
                                        {paymentReportingId === item.id
                                          ? locale === 'en'
                                            ? 'Sending…'
                                            : 'A comunicar…'
                                          : locale === 'en'
                                            ? 'I have made the payment'
                                            : 'Já efetuei o pagamento'}
                                      </button>
                                    ) : null}
                                  </div>
                                ) : null}
                                {isActive &&
                                item.customerReschedulesRemaining === 0 ? (
                                  <p className="mt-3 text-sm leading-5 text-[#FCD58A]">
                                    {copy('rescheduleLimitReached')}
                                  </p>
                                ) : null}
                              </CustomerBookingArticle>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                  <aside
                    className="min-w-0 space-y-4 xl:sticky xl:top-6"
                    aria-label={copy('nextAppointment')}
                  >
                    {nextAppointment ? (
                      <article className="rounded-3xl bg-[#F5F5F5] p-6 text-[#101010]">
                        <div className="flex flex-col gap-4">
                          <div className="flex min-w-0 flex-col gap-4">
                            <div className="flex shrink-0 flex-col">
                              <span className="text-base text-[#5C5C5C]">
                                {new Intl.DateTimeFormat(dateLocale, {
                                  month: 'short',
                                })
                                  .format(new Date(nextAppointment.dateHour))
                                  .replace('.', '')}
                              </span>
                              <span className="mt-1 text-6xl tracking-[-0.06em] font-semibold leading-none tabular-nums text-[#101010]">
                                {new Intl.DateTimeFormat(dateLocale, {
                                  day: '2-digit',
                                }).format(new Date(nextAppointment.dateHour))}
                              </span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-base text-[#5C5C5C]">
                                  {copy('nextAppointment')}
                                </p>
                                <span
                                  className={
                                    'text-sm font-medium ' + 'text-[#5C5C5C]'
                                  }
                                >
                                  {statusLabel(nextAppointment.status, copy)}
                                </span>
                              </div>
                              <h2 className="mt-2 text-xl font-semibold tracking-[-0.035em] text-[#101010] sm:text-2xl">
                                {nextAppointment.serviceName}
                              </h2>
                              <p className="mt-1 truncate text-base text-[#101010]">
                                {nextAppointment.barbershopName}
                              </p>
                              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-base text-[#101010]">
                                <span className="inline-flex items-center gap-2 tabular-nums">
                                  <CalendarDays
                                    className="size-4 text-[#5C5C5C]"
                                    aria-hidden="true"
                                  />
                                  {formatShortDate(
                                    nextAppointment.dateHour,
                                    locale,
                                  )}
                                </span>
                                <span className="inline-flex items-center gap-2">
                                  <Clock3
                                    className="size-4 text-[#5C5C5C]"
                                    aria-hidden="true"
                                  />
                                  {copy('minutesShort', {
                                    count: nextAppointment.durationMinutes,
                                  })}{' '}
                                  ·{' '}
                                  {nextAppointment.professionalName ||
                                    copy('anyBarber')}
                                </span>
                                {nextAppointment.barbershopAddress ? (
                                  <span className="inline-flex items-start gap-2">
                                    <MapPin
                                      className="mt-0.5 size-4 shrink-0 text-[#5C5C5C]"
                                      aria-hidden="true"
                                    />
                                    <span>
                                      {nextAppointment.barbershopAddress}
                                    </span>
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                            <button
                              type="button"
                              onClick={() => setDetails(nextAppointment)}
                              disabled={actionId === nextAppointment.id}
                              className="min-h-11 font-medium text-[#101010] underline decoration-[#8A8A8A] underline-offset-4 hover:decoration-[#101010]"
                            >
                              {copy('viewDetails')}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void openReschedule(nextAppointment)
                              }
                              disabled={
                                actionId === nextAppointment.id ||
                                nextAppointment.customerReschedulesRemaining ===
                                  0
                              }
                              className={`${publicDark} disabled:opacity-50`}
                            >
                              {copy('reschedule')}
                            </button>
                          </div>
                        </div>
                        <p className="mt-5 border-t border-[#D4D4D4] pt-4 text-base leading-relaxed text-[#5C5C5C]">
                          {copy('nextAppointmentHint')}
                        </p>
                      </article>
                    ) : null}
                  </aside>
                </div>
              </section>
            ) : null}
            {section === 'account' ? (
              <section
                id="customer-account"
                className="scroll-mt-24 space-y-4"
                aria-label={copy('moreOptions')}
              >
                <div className="grid">
                  <details className="group border-t border-[var(--border-subtle)] last:border-b">
                    <summary className="flex min-h-20 cursor-pointer list-none items-center gap-4 py-5 text-left text-xl font-semibold tracking-[-0.03em] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0 flex-1">
                        <span className="block">
                          {copy('bookingPreferences')}
                        </span>
                        <span className="mt-1 block text-base font-normal leading-relaxed tracking-normal text-[var(--text-secondary)]">
                          {copy('bookingPreferencesDescription')}
                        </span>
                      </span>
                      <ChevronDown
                        className="size-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-200 group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="max-w-3xl pb-10 pt-2">
                      <CustomerBookingPreferences />
                    </div>
                  </details>
                  <details className="group border-t border-[var(--border-subtle)] last:border-b">
                    <summary className="flex min-h-20 cursor-pointer list-none items-center gap-4 py-5 text-left text-xl font-semibold tracking-[-0.03em] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0 flex-1">
                        <span className="block">
                          {copy('communicationPreferences')}
                        </span>
                        <span className="mt-1 block text-base font-normal leading-relaxed tracking-normal text-[var(--text-secondary)]">
                          {copy('communicationPreferencesDescription')}
                        </span>
                      </span>
                      <ChevronDown
                        className="size-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-200 group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="max-w-3xl pb-10 pt-2">
                      <CustomerCommunicationPreferences />
                    </div>
                  </details>
                  <details className="group border-t border-[var(--border-subtle)] last:border-b">
                    <summary className="flex min-h-20 cursor-pointer list-none items-center gap-4 py-5 text-left text-xl font-semibold tracking-[-0.03em] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0 flex-1">
                        <span className="block">
                          {copy('remindersPreferences')}
                        </span>
                        <span className="mt-1 block text-base font-normal leading-relaxed tracking-normal text-[var(--text-secondary)]">
                          {copy('remindersPreferencesDescription')}
                        </span>
                      </span>
                      <ChevronDown
                        className="size-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-200 group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="max-w-3xl pb-10 pt-2">
                      <CustomerExperiencePanel />
                    </div>
                  </details>
                  <details className="group border-t border-[var(--border-subtle)] last:border-b">
                    <summary className="flex min-h-20 cursor-pointer list-none items-center gap-4 py-5 text-left text-xl font-semibold tracking-[-0.03em] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0 flex-1">
                        <span className="block">
                          {copy('securityPreferences')}
                        </span>
                        <span className="mt-1 block text-base font-normal leading-relaxed tracking-normal text-[var(--text-secondary)]">
                          {copy('securityPreferencesDescription')}
                        </span>
                      </span>
                      <ChevronDown
                        className="size-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-200 group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="max-w-3xl pb-10 pt-2">
                      <p className="mb-3 break-all text-sm text-[var(--text-secondary)]">
                        {sessionEmail}
                      </p>
                      <AccountSecuritySettings
                        locale={locale}
                        emailConfirmationNextPath={portalPath}
                        onSecurityChanged={async () => {
                          const revoke = await fetch(
                            '/api/customer-portal/security/revoke-sessions',
                            { method: 'POST', cache: 'no-store' },
                          );
                          const revokeData = await revoke
                            .json()
                            .catch(() => ({}));
                          if (!revoke.ok)
                            throw new Error(
                              revokeData.error || copy('securityRevokeFailed'),
                            );
                          const session = await fetch(
                            '/api/customer-portal/session',
                            { method: 'POST', cache: 'no-store' },
                          );
                          const sessionData = await session
                            .json()
                            .catch(() => ({}));
                          if (!session.ok)
                            throw new Error(
                              sessionData.error || copy('sessionRenewFailed'),
                            );
                          await load({ showLoading: false, silent: true });
                        }}
                      />
                    </div>
                  </details>
                </div>
              </section>
            ) : null}
            {section === 'points' ? (
              <div id="customer-loyalty" className="scroll-mt-24 space-y-5">
                <CustomerHubPanel />
                <LoyaltySummary />
              </div>
            ) : null}
            {section === 'account' ? (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-5 text-base font-semibold text-[var(--text-primary)] transition hover:bg-[#202020] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                >
                  <LogOut className="size-5" aria-hidden="true" />
                  {copy('logout')}
                </button>
              </div>
            ) : null}
          </section>
        )}
      </main>

      <CustomerBookingsNavigation authenticated={Boolean(sessionEmail)} />

      {details && (
        <div
          ref={detailsDialogRef}
          tabIndex={-1}
          className="fixed inset-0 z-[220] flex items-end justify-center bg-[#000000b3] p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-appointment-details"
        >
          <div className="w-full max-h-[min(92dvh,52rem)] overflow-y-auto rounded-t-3xl border border-[var(--border-subtle)] bg-[#191919] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-xl sm:rounded-2xl sm:p-6">
            <header className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--text-secondary)]">
                  {copy('detailsTitle')}
                </p>
                <h2
                  id="customer-appointment-details"
                  className="mt-2 text-xl font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-2xl"
                >
                  {details.serviceName}
                </h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  {details.barbershopName}
                </p>
                <span
                  className={
                    'mt-2 block text-base font-medium ' +
                    statusTone(details.status)
                  }
                >
                  {statusLabel(details.status, copy)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDetails(null)}
                aria-label={copy('closeDetails')}
                className="flex size-11 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] text-[var(--text-primary)] transition-colors hover:bg-[#202020] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </header>
            <section
              className="mt-5 space-y-3"
              aria-label={copy('dateAndTime')}
            >
              <div className="silentra-panel">
                <div className="flex items-center gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-[var(--text-secondary)]">
                      {copy('dateAndTime')}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                      {formatDate(details.dateHour, locale)}
                    </p>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <div className="silentra-tile">
                  <p className="text-sm text-[var(--text-secondary)]">
                    {copy('duration')}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                    {copy('minutes', { count: details.durationMinutes })}
                  </p>
                </div>
                <div className="silentra-tile">
                  <p className="text-sm text-[var(--text-secondary)]">
                    {copy('price')}
                  </p>
                  <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                    {details.servicePrice.toLocaleString(dateLocale, {
                      style: 'currency',
                      currency: 'EUR',
                    })}
                  </p>
                </div>
                <div className="silentra-tile col-span-2 sm:col-span-1">
                  <p className="text-sm text-[var(--text-secondary)]">
                    {copy('barber')}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                    {details.professionalName || copy('anyBarber')}
                  </p>
                </div>
              </div>
              {details.barbershopAddress ? (
                <div className="silentra-tile">
                  <p className="text-sm text-[var(--text-secondary)]">
                    {copy('address')}
                  </p>
                  <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                    {details.barbershopAddress}
                  </p>
                </div>
              ) : null}
              <div
                className={
                  'border-t border-[var(--border-subtle)] pt-4 ' +
                  statusTone(details.status)
                }
              >
                <p className="text-sm font-semibold ">
                  {copy('bookingStatus')}
                </p>
                <p className="mt-1 text-sm font-semibold">
                  {statusLabel(details.status, copy)}
                </p>
                <p className="mt-2 text-sm leading-5 ">
                  {statusDescription(details.status, copy)}
                </p>
              </div>
              {details.paymentMethod === 'mbway' &&
              details.paymentStatus === 'awaiting_review' ? (
                <div className="silentra-panel">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {locale === 'en'
                      ? 'MB WAY prepayment'
                      : 'Pré-pagamento MB WAY'}
                  </p>
                  {details.paymentReportedAt ? (
                    <>
                      <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
                        {locale === 'en'
                          ? 'Payment reported · waiting for barber review'
                          : 'Pagamento comunicado · à espera de validação'}
                      </p>
                      <p className="mt-1 text-sm leading-6 text-[var(--text-primary)]">
                        {locale === 'en'
                          ? 'Your time slot remains reserved. The barber can validate the payment until the appointment start time.'
                          : 'A tua vaga continua reservada. O barbeiro pode validar o pagamento até à hora de início da marcação.'}
                      </p>
                      {new Date(details.dateHour).getTime() <= Date.now() ? (
                        <p className="mt-2 text-sm leading-6 text-[#FCD58A]">
                          {locale === 'en'
                            ? 'The appointment time has arrived. Contact the barbershop to resolve the pending review.'
                            : 'A hora da marcação já chegou. Contacta a barbearia para resolver a validação pendente.'}
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
                        {locale === 'en'
                          ? 'Waiting for payment'
                          : 'À espera do pagamento'}
                      </p>
                      <p className="mt-1 text-sm leading-6 text-[var(--text-primary)]">
                        {locale === 'en'
                          ? 'You have 15 minutes from the request to pay and report the payment. If you do not report it in time, the request expires and the slot is released.'
                          : 'Tens 15 minutos desde a criação do pedido para pagar e comunicar o pagamento. Se não o comunicares dentro do prazo, o pedido expira e o horário é libertado.'}
                      </p>
                      {details.paymentExpiresAt ? (
                        <p className="mt-2 text-sm text-[var(--text-secondary)]">
                          {locale === 'en'
                            ? 'Payment deadline:'
                            : 'Prazo para pagamento:'}{' '}
                          <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                            {new Intl.DateTimeFormat(dateLocale, {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            }).format(new Date(details.paymentExpiresAt))}
                          </span>
                        </p>
                      ) : null}
                      {details.paymentExpiresAt &&
                      new Date(details.paymentExpiresAt).getTime() >
                        Date.now() &&
                      new Date(details.dateHour).getTime() > Date.now() ? (
                        <button
                          type="button"
                          onClick={() => void reportMbwayPayment(details)}
                          disabled={paymentReportingId === details.id}
                          className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-4 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#9AF2C7] disabled:opacity-50"
                        >
                          {paymentReportingId === details.id
                            ? locale === 'en'
                              ? 'Sending…'
                              : 'A comunicar…'
                            : locale === 'en'
                              ? 'I have made the payment'
                              : 'Já efetuei o pagamento'}
                        </button>
                      ) : null}
                    </>
                  )}
                </div>
              ) : null}
              {details.status === 'cancelled' && details.cancellationReason ? (
                <div className="silentra-tile">
                  <p className="text-sm text-[var(--text-secondary)]">
                    {copy('cancellationReason')}
                  </p>
                  <p className="mt-1 text-sm leading-6 text-[var(--text-primary)]">
                    {details.cancellationReason}
                  </p>
                </div>
              ) : null}
              {details.status === 'cancelled' && details.cancelledAt ? (
                <div className="silentra-tile">
                  <p className="text-sm text-[var(--text-secondary)]">
                    {copy('cancelledAt')}
                  </p>
                  <p className="mt-1 text-sm text-[var(--text-primary)]">
                    {formatDate(details.cancelledAt, locale)}
                  </p>
                </div>
              ) : null}
            </section>
            {details.status !== 'cancelled' &&
            details.status !== 'completed' ? (
              <footer className="mt-5 flex flex-col-reverse gap-2 border-t border-[var(--border-subtle)] pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => void cancel(details.id)}
                  disabled={actionId === details.id}
                  className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm font-semibold text-[#FDA4A4] transition-colors hover:bg-[#202020] disabled:opacity-50"
                >
                  {copy('cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => openReschedule(details)}
                  disabled={actionId === details.id}
                  className="min-h-11 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-4 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#9AF2C7] disabled:opacity-50"
                >
                  {copy('reschedule')}
                </button>
              </footer>
            ) : null}
          </div>
        </div>
      )}

      <Drawer
        open={Boolean(reschedule)}
        onOpenChange={(open) => {
          if (!open) setReschedule(null);
        }}
      >
        {reschedule ? (
          <DrawerContent
            className={
              styles.drawer +
              ' mx-auto flex h-[min(94svh,52rem)] max-h-[94svh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border-[var(--border-subtle)] bg-[#191919] text-[var(--text-primary)] sm:h-[min(88dvh,52rem)] sm:max-h-[88dvh] sm:rounded-2xl'
            }
          >
            <header className="shrink-0 border-b border-[var(--border-subtle)] px-4 py-4 sm:px-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text-secondary)]">
                    {copy('drawerTitle')}
                  </p>
                  <DrawerTitle
                    id="customer-reschedule-title"
                    className="mt-1 text-lg font-semibold"
                  >
                    {rescheduleStep === 1
                      ? reschedule.barbershopName
                      : copy('chooseNewTime')}
                  </DrawerTitle>
                  <DrawerDescription
                    id="customer-reschedule-description"
                    className="mt-1 text-sm text-[var(--text-secondary)]"
                  >
                    {rescheduleStep === 1
                      ? copy('updateBookingDescription')
                      : copy('chooseNewTimeDescription')}
                  </DrawerDescription>
                </div>
                <button
                  type="button"
                  onClick={() => setReschedule(null)}
                  aria-label={copy('closeReschedule')}
                  className="flex size-11 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] hover:bg-[#202020] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                >
                  <X className="size-5" aria-hidden="true" />
                </button>
              </div>
              <div
                className="mt-4 grid grid-cols-2 gap-1.5"
                aria-label={copy('rescheduleStep', { step: rescheduleStep })}
              >
                {[1, 2].map((item) => (
                  <span
                    key={item}
                    className={
                      'h-1 rounded-full ' +
                      (rescheduleStep >= item ? 'bg-[#36E6A0]' : 'bg-[#202020]')
                    }
                  />
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays
                    className="size-3.5 text-[var(--text-secondary)]"
                    aria-hidden="true"
                  />
                  {copy('currentBookingDate')}{' '}
                  {formatShortDate(reschedule.dateHour, locale)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock3
                    className="size-3.5 text-[#36E6A0]"
                    aria-hidden="true"
                  />
                  {reschedule.serviceName}
                </span>
              </div>
            </header>

            <div
              data-booking-scroll-area
              className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-4 pb-5 pt-5 [-webkit-overflow-scrolling:touch] sm:px-5"
            >
              {availabilityError ? (
                <div
                  className="mb-4 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] p-3 text-sm text-[#FDA4A4]"
                  role="alert"
                >
                  <p>{availabilityError}</p>
                  <button
                    type="button"
                    onClick={() => void getAvailability(reschedule, date)}
                    className="mt-3 min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 text-sm font-semibold"
                  >
                    {copy('retry')}
                  </button>
                </div>
              ) : null}

              {rescheduleStep === 1 ? (
                <section
                  className="space-y-6"
                  aria-label={copy('updateBookingDescription')}
                >
                  {availabilityLoading && serviceOptions.length === 0 ? (
                    <div
                      className="silentra-tile flex items-center gap-2 text-sm text-[var(--text-secondary)]"
                      role="status"
                    >
                      <RefreshCw
                        className="size-4 animate-spin"
                        aria-hidden="true"
                      />
                      {copy('loadingServices')}
                    </div>
                  ) : null}

                  <div>
                    <div className="mb-3 flex items-center gap-2">
                      <Calendar
                        className="size-4 text-[#36E6A0]"
                        aria-hidden="true"
                      />
                      <h3 className="text-sm font-semibold">
                        {copy('chooseBarber')}
                      </h3>
                    </div>
                    <div className="grid gap-2">
                      <button
                        type="button"
                        aria-pressed={!editProfessionalId}
                        onClick={() => {
                          setEditProfessionalId('');
                          setSelectedSlot(null);
                          void getAvailability(
                            reschedule,
                            date,
                            editServiceId,
                            '',
                          );
                        }}
                        className={
                          'flex min-h-14 items-center justify-between rounded-[var(--silentra-radius-control)] border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ' +
                          (!editProfessionalId
                            ? 'border-[var(--border-subtle)] bg-[#202020]'
                            : 'border-[var(--border-subtle)] bg-[#202020] hover:border-[var(--border-subtle)]')
                        }
                      >
                        <span className="text-sm font-semibold">
                          {copy('anyBarber')}
                        </span>
                        {!editProfessionalId ? (
                          <CheckCircle2
                            className="size-5 text-[#36E6A0]"
                            aria-hidden="true"
                          />
                        ) : null}
                      </button>
                      {professionalOptions.map((professional) => (
                        <button
                          key={professional.id}
                          type="button"
                          disabled={
                            !professional.active &&
                            professional.id !== editProfessionalId
                          }
                          aria-pressed={editProfessionalId === professional.id}
                          onClick={() => {
                            setEditProfessionalId(professional.id);
                            setSelectedSlot(null);
                            void getAvailability(
                              reschedule,
                              date,
                              editServiceId,
                              professional.id,
                            );
                          }}
                          className={
                            'flex min-h-14 items-center justify-between rounded-[var(--silentra-radius-control)] border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-40 ' +
                            (editProfessionalId === professional.id
                              ? 'border-[var(--border-subtle)] bg-[#202020]'
                              : 'border-[var(--border-subtle)] bg-[#202020] hover:border-[var(--border-subtle)]')
                          }
                        >
                          <span className="text-sm font-semibold">
                            {professional.name}
                            {!professional.active
                              ? ` · ${copy('unavailable')}`
                              : ''}
                          </span>
                          {editProfessionalId === professional.id ? (
                            <CheckCircle2
                              className="size-5 text-[#36E6A0]"
                              aria-hidden="true"
                            />
                          ) : null}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-3 flex items-center gap-2">
                      <Calendar
                        className="size-4 text-[#36E6A0]"
                        aria-hidden="true"
                      />
                      <h3 className="text-sm font-semibold">
                        {copy('chooseService')}
                      </h3>
                    </div>
                    <div className="silentra-panel">
                      <select
                        value={editServiceId}
                        onChange={(event) => {
                          const nextServiceId = event.target.value;
                          setEditServiceId(nextServiceId);
                          setSelectedSlot(null);
                          if (nextServiceId)
                            void getAvailability(
                              reschedule,
                              date,
                              nextServiceId,
                              editProfessionalId,
                            );
                          else setAvailability(null);
                        }}
                        aria-label={copy('serviceSelectionLabel')}
                        disabled={(reschedule.serviceIds?.length ?? 0) > 1}
                        className="min-h-12 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#191919] px-3 text-base text-[var(--text-primary)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                      >
                        <option value="">{copy('selectService')}</option>
                        {serviceOptions.map((service) => (
                          <option
                            key={service.id}
                            value={service.id}
                            disabled={
                              !service.active && service.id !== editServiceId
                            }
                          >
                            {service.name} · {service.durationMinutes} min ·{' '}
                            {service.price.toLocaleString(dateLocale, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}{' '}
                            €
                          </option>
                        ))}
                      </select>
                      {(reschedule.serviceIds?.length ?? 0) > 1 ? (
                        <p className="mt-2 text-sm text-[var(--text-secondary)]">
                          {locale === 'pt'
                            ? 'Esta marcação inclui vários serviços. Podes alterar o horário e o profissional; para mudar os serviços, contacta a barbearia.'
                            : 'This booking includes multiple services. You can change the time and professional; contact the shop to change the services.'}
                        </p>
                      ) : null}
                      {serviceOptions.find(
                        (service) => service.id === editServiceId,
                      ) ? (
                        <p className="mt-2 text-sm text-[var(--text-secondary)]">
                          {
                            serviceOptions.find(
                              (service) => service.id === editServiceId,
                            )?.durationMinutes
                          }{' '}
                          min ·{' '}
                          {formatDecimal(
                            serviceOptions.find(
                              (service) => service.id === editServiceId,
                            )?.price ?? 0,
                            locale,
                            2,
                          )}{' '}
                          €
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div>
                    <div className="mb-3 flex items-center gap-2">
                      <CalendarDays
                        className="size-4 text-[#36E6A0]"
                        aria-hidden="true"
                      />
                      <h3 className="text-sm font-semibold">
                        {copy('chooseDay')}
                      </h3>
                    </div>
                    <div className="mb-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setCalendarExpanded((value) => !value)}
                        aria-expanded={calendarExpanded}
                        className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-3 text-sm font-semibold text-[#36E6A0] hover:bg-[#202020]"
                      >
                        {calendarExpanded ? copy('viewLess') : copy('viewMore')}
                      </button>
                    </div>
                    <div
                      className={
                        calendarExpanded
                          ? 'grid grid-cols-7 gap-1 pb-2'
                          : 'flex snap-x gap-2 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
                      }
                    >
                      {Array.from(
                        { length: calendarExpanded ? 42 : 7 },
                        (_, index) => {
                          const day = new Date();
                          day.setHours(12, 0, 0, 0);
                          day.setDate(day.getDate() + index);
                          const dayValue = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
                          const active = date === dayValue;
                          return (
                            <button
                              key={dayValue}
                              type="button"
                              aria-pressed={active}
                              onClick={() => {
                                setDate(dayValue);
                                setSelectedSlot(null);
                                void getAvailability(reschedule, dayValue);
                              }}
                              className={
                                'min-w-0 snap-start rounded-2xl border ' +
                                (calendarExpanded ? 'w-full px-1' : 'px-2.5') +
                                ' py-3 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ' +
                                (active
                                  ? 'border-[var(--border-subtle)] bg-[#202020]'
                                  : 'border-[var(--border-subtle)] bg-[#202020] hover:border-[var(--border-subtle)]')
                              }
                            >
                              <span className="block truncate whitespace-nowrap text-sm leading-3 font-semibold tracking-tight text-[var(--text-secondary)]">
                                {index === 0
                                  ? copy('today')
                                  : day
                                      .toLocaleDateString(dateLocale, {
                                        weekday: 'short',
                                      })
                                      .replace('.', '')
                                      .toUpperCase()}
                              </span>
                              <span className="mt-1 block text-xl font-semibold">
                                {day.getDate()}
                              </span>
                              <span className="mt-1 block text-sm text-[var(--text-secondary)]">
                                {day
                                  .toLocaleDateString(dateLocale, {
                                    month: 'short',
                                  })
                                  .replace('.', '')}
                              </span>
                            </button>
                          );
                        },
                      )}
                    </div>
                    <p className="mt-2 text-sm text-[var(--text-secondary)]">
                      {calendarExpanded
                        ? copy('monthViewActive')
                        : copy('calendarHint')}
                    </p>
                  </div>
                </section>
              ) : (
                <section className="space-y-5" aria-label={copy('chooseTime')}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold">
                        {copy('chooseTime')}
                      </h3>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        {new Date(`${date}T12:00:00`)
                          .toLocaleDateString(dateLocale, {
                            weekday: 'long',
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                          })
                          .replace(/\s+de\s+/gi, ' ')}
                      </p>
                    </div>
                    <span className="text-sm text-[var(--text-primary)]">
                      {availability?.availableSlots.length ?? 0}{' '}
                      {copy('availableSlots')}
                    </span>
                  </div>

                  {availabilityLoading ? (
                    <div
                      className="flex min-h-40 flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[#202020] text-sm text-[var(--text-secondary)]"
                      role="status"
                      aria-live="polite"
                    >
                      <RefreshCw
                        className="mb-2 size-5 animate-spin text-[#36E6A0]"
                        aria-hidden="true"
                      />
                      {copy('searchingAvailability')}
                    </div>
                  ) : availability?.closedDay ? (
                    <div
                      className="rounded-2xl border border-[var(--border-subtle)] bg-[#202020] p-4 text-sm text-[#FCD58A]"
                      role="status"
                    >
                      {copy('barbershopClosed')}
                    </div>
                  ) : availability && availability.availableSlots.length ? (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-3">
                      {availability.availableSlots.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          aria-pressed={selectedSlot === slot}
                          onClick={() => setSelectedSlot(slot)}
                          className={
                            'min-h-12 rounded-[var(--silentra-radius-control)] border px-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ' +
                            (selectedSlot === slot
                              ? 'border-[var(--border-subtle)] bg-[#36E6A0] text-[#101010]'
                              : 'border-[var(--border-subtle)] bg-[#202020] text-[var(--text-primary)] hover:border-[var(--border-subtle)]')
                          }
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                  ) : availability ? (
                    <div
                      className="rounded-2xl border border-[var(--border-subtle)] bg-[#202020] p-4 text-sm text-[#FCD58A]"
                      role="status"
                    >
                      {copy('noSlotsAvailable')}
                    </div>
                  ) : (
                    <div className="silentra-empty text-sm text-[var(--text-secondary)]">
                      {copy('failedLoadSlots')}
                    </div>
                  )}
                </section>
              )}
            </div>

            <footer className="shrink-0 border-t border-[var(--border-subtle)] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
              {rescheduleStep === 1 ? (
                <button
                  type="button"
                  disabled={
                    !editServiceId || !date || actionId === reschedule.id
                  }
                  onClick={() => {
                    setRescheduleStep(2);
                    setSelectedSlot(null);
                    void getAvailability(reschedule, date);
                  }}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-5 text-sm font-semibold text-[#101010] transition hover:bg-[#9AF2C7] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {copy('showAvailableTimes')}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              ) : (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setRescheduleStep(1)}
                    className="min-h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm font-semibold text-[var(--text-primary)]"
                  >
                    {copy('backToDetails')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      selectedSlot && void rescheduleTo(selectedSlot)
                    }
                    disabled={
                      !selectedSlot ||
                      availabilityLoading ||
                      actionId === reschedule.id
                    }
                    className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-5 text-sm font-semibold text-[#101010] transition hover:bg-[#9AF2C7] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {actionId === reschedule.id ? (
                      <RefreshCw
                        className="size-4 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <CheckCircle2 className="size-4" aria-hidden="true" />
                    )}
                    {actionId === reschedule.id
                      ? copy('confirmingBooking')
                      : copy('confirmNewBooking')}
                  </button>
                </div>
              )}
            </footer>
          </DrawerContent>
        ) : null}
      </Drawer>
    </div>
  );
}
