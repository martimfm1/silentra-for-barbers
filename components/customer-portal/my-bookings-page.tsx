'use client';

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
  History,
  CalendarPlus,
  CalendarCheck2,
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
import { useAnimeEnter } from '@/hooks/use-anime-enter';
import { useAnimePulse } from '@/hooks/use-anime-pulse';
import styles from './my-bookings-page.module.css';
import type { LucideIcon } from 'lucide-react';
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
  value === 'scheduled'
    ? 'border-[#36E6A0]/50 bg-[#36E6A0]/15 text-[#36E6A0]'
    : value === 'pending'
      ? 'border-amber-300/55 bg-amber-300/15 text-amber-100'
      : value === 'cancelled'
        ? 'border-rose-300/55 bg-rose-300/15 text-rose-100'
        : value === 'completed'
          ? 'border-white/10 bg-[#202020] text-zinc-200'
          : 'border-white/20 bg-[#202020] text-zinc-100';

const statusCardTone = (value: string) =>
  value === 'scheduled'
    ? 'border-l-4 border-l-[#36E6A0] border-white/[0.08] bg-[#191919]'
    : value === 'pending'
      ? 'border-l-4 border-l-amber-300 border-white/[0.08] bg-[#191919]'
      : value === 'cancelled'
        ? 'border-l-4 border-l-rose-400 border-white/[0.08] bg-[#191919]'
        : 'border-l-4 border-l-sky-400 border-white/[0.08] bg-[#191919]';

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
  icon: LucideIcon;
  label: string;
  tone: 'emerald' | 'sky';
  onSelect: () => void;
};

function CustomerBookingTabButton({
  active,
  count,
  icon: Icon,
  label,
  tone,
  onSelect,
}: CustomerBookingTabButtonProps) {
  const [interaction, setInteraction] = useState(0);
  const labelRef = useAnimePulse<HTMLSpanElement>(interaction);
  const activeClasses =
    tone === 'emerald'
      ? 'bg-[#36E6A0] text-zinc-950 shadow'
      : 'bg-[#36E6A0] text-[#101010] shadow-none';
  const focusClasses =
    tone === 'emerald'
      ? 'focus-visible:ring-[#36E6A0]/40'
      : 'focus-visible:ring-[#36E6A0]/40';

  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => {
        setInteraction((current) => current + 1);
        onSelect();
      }}
      className={
        'inline-flex min-h-12 items-center justify-center gap-2 rounded-md px-3 text-base font-semibold transition focus-visible:outline-none focus-visible:ring-4' +
        focusClasses +
        ' ' +
        (active ? activeClasses : 'text-zinc-200 hover:bg-[#202020]')
      }
    >
      <Icon className="size-5" aria-hidden="true" />
      <span ref={labelRef} className="inline-block">
        {label}
      </span>
      <span
        className={
          'rounded-full px-2 py-0.5 text-sm ' +
          (active ? 'bg-[#191919]/10' : 'bg-[#202020]')
        }
      >
        {count}
      </span>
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
        ' min-h-screen overflow-x-clip text-zinc-100 antialiased' +
        (sessionEmail
          ? ' lg:pl-[var(--customer-sidebar-width,16rem)] transition-[padding-left] duration-200 ease-out motion-reduce:transition-none'
          : '')
      }
    >
      <main
        className={
          'mx-auto w-full max-w-6xl px-4 ' +
          (sessionEmail ? 'pb-28 lg:pb-10' : 'pb-10') +
          ' pt-2 sm:px-6 sm:pt-4 lg:px-8 lg:pt-6 [&_button:focus-visible]:outline-none [&_button:focus-visible]:ring-4 [&_button:focus-visible]:ring-[#36E6A0]/50 [&_a:focus-visible]:outline-none [&_a:focus-visible]:ring-4 [&_a:focus-visible]:ring-[#36E6A0]/50 [&_input:focus-visible]:outline-none [&_input:focus-visible]:ring-4 [&_input:focus-visible]:ring-[#36E6A0]/30'
        }
      >
        <header className="mb-8 flex flex-col gap-5 border-b border-white/[0.06] pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <div className="min-w-0 max-w-3xl">
              <h1
                ref={bookingsHeadingRef}
                tabIndex={-1}
                className="mt-2 text-[2rem] font-semibold leading-[1.08] tracking-[-0.045em] text-white outline-none focus-visible:ring-2 focus-visible:ring-white/30 sm:text-4xl"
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
              <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400 sm:text-[15px]">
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
          {section === 'home' || section === 'appointments' ? (
            <Link
              href="/barbershops"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md bg-[#36E6A0] px-4 text-sm font-semibold text-zinc-950 transition-all duration-200 hover:bg-[#36E6A0] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#36E6A0]/40"
            >
              <CalendarPlus className="size-4" aria-hidden="true" />
              {copy('newBooking')}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          ) : null}
        </header>

        {!sessionEmail && loadError ? (
          <section
            className=" rounded-[2rem] border border-rose-400/15 bg-rose-400/[0.035] p-6 sm:p-8"
            role="alert"
          >
            <p className="text-base font-semibold text-zinc-100">
              {copy('sessionErrorTitle')}
            </p>
            <p className="mt-2 text-base leading-6 text-zinc-300">
              {copy('sessionErrorDescription', { message: loadError })}
            </p>
            <button
              type="button"
              onClick={() => void load({ showLoading: false })}
              disabled={refreshing}
              className="mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-[#36E6A0] px-4 text-base font-semibold text-[#101010] disabled:opacity-50"
            >
              <RefreshCw
                className={refreshing ? 'size-4 animate-spin' : 'size-4'}
              />
              {copy('retry')}
            </button>
          </section>
        ) : !sessionEmail ? (
          <section className="mx-auto grid max-w-5xl gap-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(18rem,0.9fr)] lg:items-stretch">
            <div className="silentra-panel">
              {step === 'email' ? (
                <form onSubmit={requestCode} className="space-y-5">
                  <div>
                    <p className="text-xs font-semibold text-zinc-400">
                      {copy('stepOne')}
                    </p>
                    <h2 className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-white sm:text-[1.75rem]">
                      {copy('emailHeading')}
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-zinc-400">
                      {copy('emailDescription')}
                    </p>
                  </div>
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-zinc-200">
                      {copy('emailField')}
                    </span>
                    <input
                      required
                      autoComplete="email"
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="nome@email.com"
                      className="h-12 w-full rounded-md border border-white/[0.08] bg-[#202020] px-4 text-base text-white placeholder:text-zinc-400 outline-none transition focus:border-[#36E6A0]/40 focus:ring-2 focus:ring-[#36E6A0]/15"
                    />
                  </label>
                  <button
                    disabled={loading}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-[#36E6A0] px-5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-[#36E6A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0]/40 disabled:opacity-50"
                  >
                    {loading ? copy('sendingCode') : copy('sendCode')}
                    <ArrowRight className="size-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={verifyCode} className="space-y-5">
                  <div>
                    <p className="text-base font-semibold text-zinc-300">
                      {copy('stepTwo')}
                    </p>
                    <h2 className="mt-2 text-3xl font-semibold">
                      {copy('verifyHeading')}
                    </h2>
                    <p className="mt-1 text-base leading-6 text-zinc-300">
                      {copy('verificationDescription', { email })}
                    </p>
                  </div>
                  <label className="block">
                    <span className="mb-2 block text-base font-semibold text-zinc-100">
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
                    className="min-h-12 w-full rounded-md bg-[#36E6A0] px-5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-[#36E6A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0]/40 disabled:opacity-50"
                  >
                    {loading ? copy('confirming') : copy('confirmEmail')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void requestCode()}
                    disabled={loading}
                    className="w-full text-base text-zinc-300 hover:text-zinc-200 disabled:opacity-50"
                  >
                    {loading ? copy('sendingCode') : copy('resendCode')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('email');
                      setCode('');
                    }}
                    className="w-full text-base text-zinc-300 hover:text-zinc-300"
                  >
                    {copy('useAnotherEmail')}
                  </button>
                </form>
              )}
            </div>
            <aside className="silentra-panel">
              <p className="text-base font-semibold text-zinc-300">
                {copy('howWorks')}
              </p>
              <div className="mt-6 space-y-5">
                {[
                  'instructionEmail',
                  'instructionCode',
                  'instructionBookings',
                ].map((text, index) => (
                  <div key={text} className="flex gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#202020] text-base font-semibold">
                      {index + 1}
                    </span>
                    <p className="text-base leading-6 text-zinc-300">
                      {copy(text)}
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-7 rounded-2xl border border-[#36E6A0]/[0.08] bg-[#36E6A0]/[0.035] p-4 text-sm leading-6 text-zinc-300">
                {copy('noAccountRequired')}
              </div>
            </aside>
          </section>
        ) : (
          <section className="space-y-6">
            <div className="silentra-panel flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-base font-semibold text-zinc-400">
                  {copy('clientArea')}
                </p>
                <p className="mt-1 truncate text-base text-zinc-200">
                  {sessionEmail}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void load({ showLoading: false })}
                disabled={refreshing}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-white/[0.07] bg-[#202020] px-3 text-sm font-medium text-zinc-300 transition-colors hover:bg-[#202020] disabled:opacity-50"
              >
                <RefreshCw
                  className={refreshing ? 'size-3.5 animate-spin' : 'size-3.5'}
                />
                {refreshing ? copy('refreshing') : copy('refresh')}
              </button>
            </div>
            {loadError ? (
              <div
                className="flex flex-col gap-3 rounded-2xl border-2 border-amber-300/40 bg-amber-300/[0.08] p-4 sm:flex-row sm:items-center sm:justify-between"
                role="status"
              >
                <div className="flex items-start gap-3">
                  <Info
                    className="mt-1 size-5 shrink-0 text-amber-200"
                    aria-hidden="true"
                  />
                  <p className="text-base leading-6 text-amber-50">
                    {copy('staleDataError')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void load({ showLoading: false })}
                  disabled={refreshing}
                  className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-md border-2 border-amber-200/40 px-4 text-base font-semibold text-amber-50 disabled:opacity-50"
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
                  className="grid grid-cols-3 gap-2.5 sm:gap-3"
                  aria-label={copy('bookingSummary')}
                >
                  <article className="silentra-panel">
                    <div className="flex items-center gap-2 text-zinc-400">
                      <CalendarDays
                        className="size-4 text-zinc-400"
                        aria-hidden="true"
                      />
                      <p className="text-xs font-medium sm:text-sm">
                        {copy('summaryTotal')}
                      </p>
                    </div>
                    <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums text-white sm:text-3xl">
                      {loading ? '—' : totalCount}
                    </p>
                    <p className="mt-1 hidden text-xs text-zinc-400 sm:block">
                      {locale === 'en'
                        ? 'All your appointments'
                        : 'Todas as tuas marcações'}
                    </p>
                  </article>
                  <article className="silentra-panel">
                    <div className="flex items-center gap-2 text-zinc-400">
                      <CheckCircle2
                        className="size-4 text-[#36E6A0]"
                        aria-hidden="true"
                      />
                      <p className="text-xs font-medium sm:text-sm">
                        {copy('summaryCompleted')}
                      </p>
                    </div>
                    <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums text-white sm:text-3xl">
                      {loading ? '—' : completedCount}
                    </p>
                    <p className="mt-1 hidden text-xs text-zinc-400 sm:block">
                      {locale === 'en'
                        ? 'Visits completed'
                        : 'Visitas realizadas'}
                    </p>
                  </article>
                  <article className="silentra-panel">
                    <div className="flex items-center gap-2 text-zinc-400">
                      <History
                        className="size-4 text-zinc-400"
                        aria-hidden="true"
                      />
                      <p className="text-xs font-medium sm:text-sm">
                        {copy('summaryCancelled')}
                      </p>
                    </div>
                    <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums text-white sm:text-3xl">
                      {loading ? '—' : cancelledCount}
                    </p>
                    <p className="mt-1 hidden text-xs text-zinc-400 sm:block">
                      {locale === 'en'
                        ? 'Appointments cancelled'
                        : 'Marcações canceladas'}
                    </p>
                  </article>
                </div>

                <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_19rem] xl:items-start">
                  <div className="min-w-0">
                    <div className="silentra-panel silentra-panel-flush">
                      <div className="border-b border-white/[0.055] px-4 py-5 sm:px-5">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <h2
                              id="customer-bookings-title"
                              className="text-lg font-semibold tracking-[-0.03em] text-white sm:text-xl"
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
                          <p className="text-xs leading-5 text-zinc-400 sm:text-sm">
                            {copy('bookingListDescription')}
                          </p>
                        </div>
                        <div
                          className="mt-5 grid grid-cols-2 gap-1.5 rounded-2xl border border-white/[0.045] bg-[#202020] p-1.5 sm:grid-cols-4"
                          role="group"
                          aria-label={copy('filterBookings')}
                        >
                          <CustomerBookingTabButton
                            active={bookingTab === 'upcoming'}
                            count={confirmedBookings.length}
                            icon={CalendarCheck2}
                            label={copy('upcoming')}
                            tone="emerald"
                            onSelect={() => setBookingTab('upcoming')}
                          />
                          <CustomerBookingTabButton
                            active={bookingTab === 'pending'}
                            count={pendingBookings.length}
                            icon={Clock3}
                            label={locale === 'en' ? 'Pending' : 'A aguardar'}
                            tone="emerald"
                            onSelect={() => setBookingTab('pending')}
                          />
                          <CustomerBookingTabButton
                            active={bookingTab === 'completed'}
                            count={completedBookings.length}
                            icon={CheckCircle2}
                            label={copy('status.completed')}
                            tone="sky"
                            onSelect={() => setBookingTab('completed')}
                          />
                          <CustomerBookingTabButton
                            active={bookingTab === 'cancelled'}
                            count={cancelledBookings.length}
                            icon={History}
                            label={copy('status.cancelled')}
                            tone="sky"
                            onSelect={() => setBookingTab('cancelled')}
                          />
                        </div>
                      </div>

                      {loading ? (
                        <div
                          className="grid gap-3 p-4 sm:p-5"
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
                                  <div className="h-5 w-2/3 animate-pulse rounded-lg bg-[#202020]" />
                                  <div className="h-3 w-1/2 animate-pulse rounded-full bg-[#202020]" />
                                </div>
                                <div className="hidden h-10 w-24 animate-pulse rounded-md bg-[#202020] sm:block" />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : visibleBookings.length === 0 ? (
                        <div className="px-5 py-12 text-center sm:px-8">
                          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-white/[0.06] bg-[#202020] text-[#36E6A0]">
                            {bookingTab === 'upcoming' ? (
                              <Calendar className="size-6" aria-hidden="true" />
                            ) : bookingTab === 'pending' ? (
                              <Clock3 className="size-6" aria-hidden="true" />
                            ) : bookingTab === 'completed' ? (
                              <CheckCircle2
                                className="size-6"
                                aria-hidden="true"
                              />
                            ) : (
                              <History className="size-6" aria-hidden="true" />
                            )}
                          </span>
                          <h3 className="mt-4 text-base font-semibold text-white">
                            {bookingTab === 'upcoming' ||
                            bookingTab === 'pending'
                              ? copy('noUpcomingTitle')
                              : copy('noPastTitle')}
                          </h3>
                          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-400">
                            {bookingTab === 'upcoming' ||
                            bookingTab === 'pending'
                              ? copy('noUpcomingDescription')
                              : copy('noPastDescription')}
                          </p>
                          {bookingTab === 'upcoming' ||
                          bookingTab === 'pending' ? (
                            <Link
                              href="/barbershops"
                              className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#36E6A0] px-4 text-sm font-semibold text-zinc-950 transition-colors hover:bg-[#36E6A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0]/40"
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
                        <div className="grid gap-3 p-3 sm:p-4">
                          {visibleBookings.map((item) => {
                            const isActive =
                              bookingTab === 'upcoming' ||
                              bookingTab === 'pending';
                            const appointmentDate = new Date(item.dateHour);
                            return (
                              <CustomerBookingArticle
                                key={item.id}
                                id={'customer-appointment-' + item.id}
                                className="group rounded-2xl border border-white/[0.065] bg-[#191919] p-4 transition-colors duration-200 hover:border-[#36E6A0]/15 hover:bg-[#202020] sm:p-5"
                              >
                                <div className="grid gap-4 sm:grid-cols-[3.5rem_minmax(0,1fr)_auto] sm:items-center">
                                  <div className="flex size-14 shrink-0 flex-col items-center justify-center rounded-2xl border border-[#36E6A0]/15 bg-[#36E6A0]/[0.045]">
                                    <span className="text-xs font-semibold text-zinc-400">
                                      {new Intl.DateTimeFormat(dateLocale, {
                                        month: 'short',
                                      })
                                        .format(appointmentDate)
                                        .replace('.', '')}
                                    </span>
                                    <span className="mt-0.5 text-2xl font-semibold leading-none tabular-nums text-white">
                                      {new Intl.DateTimeFormat(dateLocale, {
                                        day: '2-digit',
                                      }).format(appointmentDate)}
                                    </span>
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <p className="max-w-full truncate text-xs font-medium text-zinc-400">
                                        {item.barbershopName}
                                      </p>
                                      <span
                                        className={
                                          'inline-flex min-h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold ' +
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
                                    <h3 className="mt-1.5 truncate text-base font-semibold tracking-[-0.025em] text-white sm:text-lg">
                                      {item.serviceName}
                                    </h3>
                                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5 text-xs text-zinc-400">
                                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                                        <Clock3
                                          className="size-3.5 text-zinc-400"
                                          aria-hidden="true"
                                        />
                                        {formatShortDate(item.dateHour, locale)}
                                      </span>
                                      <span className="inline-flex items-center gap-1.5">
                                        <CalendarDays
                                          className="size-3.5 text-zinc-400"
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
                                            className="size-3.5 shrink-0 text-zinc-400"
                                            aria-hidden="true"
                                          />
                                          <span className="truncate">
                                            {item.barbershopAddress}
                                          </span>
                                        </span>
                                      ) : null}
                                    </div>
                                    <p className="mt-2 text-xs leading-5 text-zinc-400">
                                      {statusDescription(item.status, copy)}
                                    </p>
                                  </div>
                                  <div className="flex flex-wrap gap-2 border-t border-white/[0.055] pt-3 sm:justify-end sm:border-0 sm:pt-0">
                                    {isActive &&
                                    item.customerReschedulesRemaining !== 0 ? (
                                      <button
                                        type="button"
                                        disabled={actionId === item.id}
                                        onClick={() =>
                                          void openReschedule(item)
                                        }
                                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md bg-[#36E6A0] px-3 text-xs font-semibold text-zinc-950 transition-colors hover:bg-[#36E6A0] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0]/40 sm:flex-none"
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
                                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md bg-[#36E6A0] px-3 text-xs font-semibold text-zinc-950 transition-colors hover:bg-[#36E6A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0]/40 sm:flex-none"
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
                                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md border border-white/[0.07] bg-[#202020] px-3 text-xs font-semibold text-zinc-200 transition-colors hover:bg-[#202020] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0]/30 sm:flex-none"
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
                                  <div className="mt-4 flex flex-col gap-3 border-t border-white/[0.06] pt-3 sm:flex-row sm:items-center sm:justify-between">
                                    {item.paymentReportedAt ? (
                                      <p
                                        className="flex items-start gap-2 text-xs leading-5 text-zinc-300"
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
                                        <p className="text-sm font-semibold text-white">
                                          {locale === 'en'
                                            ? 'MB WAY payment'
                                            : 'Pagamento MB WAY'}
                                        </p>
                                        <p className="mt-1 text-xs leading-5 text-zinc-400">
                                          {locale === 'en'
                                            ? 'Already paid? Let the barbershop know so it can validate the payment.'
                                            : 'Já pagaste? Comunica o pagamento para a barbearia o poder validar.'}
                                        </p>
                                      </div>
                                    ) : (
                                      <p className="text-xs leading-5 text-zinc-400">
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
                                        className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-md bg-[#36E6A0] px-4 text-xs font-semibold text-[#101010] transition-colors hover:bg-[#36E6A0] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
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
                                  <p className="mt-3 text-xs leading-5 text-amber-200/80">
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
                      <article className="silentra-panel relative isolate">
                        <div className="flex flex-col gap-4">
                          <div className="flex min-w-0 items-start gap-4">
                            <div className="flex size-[4.25rem] shrink-0 flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#202020] text-center ">
                              <span className="text-xs font-semibold text-[#36E6A0]">
                                {new Intl.DateTimeFormat(dateLocale, {
                                  month: 'short',
                                })
                                  .format(new Date(nextAppointment.dateHour))
                                  .replace('.', '')}
                              </span>
                              <span className="mt-0.5 text-3xl font-semibold leading-none tabular-nums text-white">
                                {new Intl.DateTimeFormat(dateLocale, {
                                  day: '2-digit',
                                }).format(new Date(nextAppointment.dateHour))}
                              </span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-xs font-semibold text-zinc-400">
                                  {copy('nextAppointment')}
                                </p>
                                <span
                                  className={
                                    'inline-flex min-h-6 items-center rounded-full border px-2.5 text-xs font-semibold ' +
                                    statusTone(nextAppointment.status)
                                  }
                                >
                                  {statusLabel(nextAppointment.status, copy)}
                                </span>
                              </div>
                              <h2 className="mt-2 text-xl font-semibold tracking-[-0.035em] text-white sm:text-2xl">
                                {nextAppointment.serviceName}
                              </h2>
                              <p className="mt-1 truncate text-sm text-zinc-300">
                                {nextAppointment.barbershopName}
                              </p>
                              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-zinc-300 sm:text-sm">
                                <span className="inline-flex items-center gap-2 tabular-nums">
                                  <CalendarDays
                                    className="size-4 text-[#36E6A0]"
                                    aria-hidden="true"
                                  />
                                  {formatShortDate(
                                    nextAppointment.dateHour,
                                    locale,
                                  )}
                                </span>
                                <span className="inline-flex items-center gap-2">
                                  <Clock3
                                    className="size-4 text-[#36E6A0]"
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
                                      className="mt-0.5 size-4 shrink-0 text-[#36E6A0]"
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
                          <div className="grid shrink-0 grid-cols-2 gap-2 sm:w-40 sm:grid-cols-1">
                            <button
                              type="button"
                              onClick={() => setDetails(nextAppointment)}
                              disabled={actionId === nextAppointment.id}
                              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-white/[0.08] bg-[#202020] px-3 text-xs font-semibold text-zinc-100 transition-colors hover:bg-[#202020] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0]/40"
                            >
                              <Eye className="size-4" aria-hidden="true" />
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
                              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#36E6A0] px-3 text-xs font-semibold text-zinc-950 transition-colors hover:bg-[#36E6A0] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0]/40"
                            >
                              <CalendarDays
                                className="size-4"
                                aria-hidden="true"
                              />
                              {copy('reschedule')}
                            </button>
                          </div>
                        </div>
                        <p className="mt-4 border-t border-white/[0.055] pt-3 text-xs leading-5 text-zinc-400">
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
                <div>
                  <h2 className="text-lg font-semibold tracking-[-0.03em] text-white">
                    {locale === 'en'
                      ? 'Account & preferences'
                      : 'Conta e preferências'}
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-zinc-400 sm:text-sm">
                    {locale === 'en'
                      ? 'Quick access to your details, communication, reminders and security.'
                      : 'Acede rapidamente aos teus dados, comunicações, lembretes e segurança.'}
                  </p>
                </div>
                <div className="grid gap-3 lg:grid-cols-2">
                  <details className="group overflow-hidden rounded-2xl border border-white/[0.055] bg-[#191919] transition-colors hover:border-[#36E6A0]/15">
                    <summary className="flex min-h-[4.5rem] cursor-pointer items-center gap-3 px-4 py-3 text-left text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0]/40">
                      <span className="min-w-0 flex-1">
                        <span className="block">
                          {copy('bookingPreferences')}
                        </span>
                        <span className="mt-1 block text-xs font-normal leading-5 text-zinc-400">
                          {copy('bookingPreferencesDescription')}
                        </span>
                      </span>
                      <ChevronDown
                        className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="border-t border-white/[0.05] p-3 sm:p-4">
                      <CustomerBookingPreferences />
                    </div>
                  </details>
                  <details className="group overflow-hidden rounded-2xl border border-white/[0.055] bg-[#191919] transition-colors hover:border-[#36E6A0]/15">
                    <summary className="flex min-h-[4.5rem] cursor-pointer items-center gap-3 px-4 py-3 text-left text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0]/40">
                      <span className="min-w-0 flex-1">
                        <span className="block">
                          {copy('communicationPreferences')}
                        </span>
                        <span className="mt-1 block text-xs font-normal leading-5 text-zinc-400">
                          {copy('communicationPreferencesDescription')}
                        </span>
                      </span>
                      <ChevronDown
                        className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="border-t border-white/[0.05] p-3 sm:p-4">
                      <CustomerCommunicationPreferences />
                    </div>
                  </details>
                  <details className="group overflow-hidden rounded-2xl border border-white/[0.055] bg-[#191919] transition-colors hover:border-[#36E6A0]/15">
                    <summary className="flex min-h-[4.5rem] cursor-pointer items-center gap-3 px-4 py-3 text-left text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0]/40">
                      <span className="min-w-0 flex-1">
                        <span className="block">
                          {copy('remindersPreferences')}
                        </span>
                        <span className="mt-1 block text-xs font-normal leading-5 text-zinc-400">
                          {copy('remindersPreferencesDescription')}
                        </span>
                      </span>
                      <ChevronDown
                        className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="border-t border-white/[0.05] p-3 sm:p-4">
                      <CustomerExperiencePanel />
                    </div>
                  </details>
                  <details className="group overflow-hidden rounded-2xl border border-white/[0.055] bg-[#191919] transition-colors hover:border-[#36E6A0]/15">
                    <summary className="flex min-h-[4.5rem] cursor-pointer items-center gap-3 px-4 py-3 text-left text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0]/40">
                      <span className="min-w-0 flex-1">
                        <span className="block">
                          {copy('securityPreferences')}
                        </span>
                        <span className="mt-1 block text-xs font-normal leading-5 text-zinc-400">
                          {copy('securityPreferencesDescription')}
                        </span>
                      </span>
                      <ChevronDown
                        className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="border-t border-white/[0.05] p-4">
                      <p className="mb-3 break-all text-sm text-zinc-400">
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
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-white/15 px-5 text-base font-semibold text-zinc-300 transition hover:bg-[#202020] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/20"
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
          className="fixed inset-0 z-[220] flex items-end justify-center bg-black/70 p-0  sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-appointment-details"
        >
          <div className="w-full max-h-[min(92dvh,52rem)] overflow-y-auto rounded-t-3xl border border-white/[0.08] bg-[#191919] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]  sm:max-w-xl sm:rounded-2xl sm:p-6">
            <header className="flex items-start justify-between gap-4 border-b border-white/[0.07] pb-5">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-400">
                  {copy('detailsTitle')}
                </p>
                <h2
                  id="customer-appointment-details"
                  className="mt-2 text-xl font-semibold tracking-[-0.03em] text-white sm:text-2xl"
                >
                  {details.serviceName}
                </h2>
                <p className="mt-1 text-sm text-zinc-400">
                  {details.barbershopName}
                </p>
                <span
                  className={
                    'mt-3 inline-flex min-h-7 items-center rounded-full border px-3 text-xs font-semibold ' +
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
                className="flex size-11 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-[#202020] text-zinc-300 transition-colors hover:bg-[#202020] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0]/40"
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
                    <p className="text-xs text-zinc-400">
                      {copy('dateAndTime')}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {formatDate(details.dateHour, locale)}
                    </p>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <div className="silentra-tile">
                  <p className="text-xs text-zinc-400">{copy('duration')}</p>
                  <p className="mt-1 text-sm font-semibold text-zinc-100">
                    {copy('minutes', { count: details.durationMinutes })}
                  </p>
                </div>
                <div className="silentra-tile">
                  <p className="text-xs text-zinc-400">{copy('price')}</p>
                  <p className="mt-1 text-sm font-semibold tabular-nums text-zinc-100">
                    {details.servicePrice.toLocaleString(dateLocale, {
                      style: 'currency',
                      currency: 'EUR',
                    })}
                  </p>
                </div>
                <div className="silentra-tile col-span-2 sm:col-span-1">
                  <p className="text-xs text-zinc-400">{copy('barber')}</p>
                  <p className="mt-1 text-sm font-semibold text-zinc-100">
                    {details.professionalName || copy('anyBarber')}
                  </p>
                </div>
              </div>
              {details.barbershopAddress ? (
                <div className="silentra-tile">
                  <p className="text-xs text-zinc-400">{copy('address')}</p>
                  <p className="mt-1 text-sm font-medium text-zinc-200">
                    {details.barbershopAddress}
                  </p>
                </div>
              ) : null}
              <div
                className={'rounded-md border p-4' + statusTone(details.status)}
              >
                <p className="text-xs font-semibold opacity-80">
                  {copy('bookingStatus')}
                </p>
                <p className="mt-1 text-sm font-semibold">
                  {statusLabel(details.status, copy)}
                </p>
                <p className="mt-2 text-sm leading-5 opacity-80">
                  {statusDescription(details.status, copy)}
                </p>
              </div>
              {details.paymentMethod === 'mbway' &&
              details.paymentStatus === 'awaiting_review' ? (
                <div className="silentra-panel">
                  <p className="text-xs font-semibold text-zinc-200">
                    {locale === 'en'
                      ? 'MB WAY prepayment'
                      : 'Pré-pagamento MB WAY'}
                  </p>
                  {details.paymentReportedAt ? (
                    <>
                      <p className="mt-2 text-sm font-semibold text-white">
                        {locale === 'en'
                          ? 'Payment reported · waiting for barber review'
                          : 'Pagamento comunicado · à espera de validação'}
                      </p>
                      <p className="mt-1 text-sm leading-6 text-zinc-300">
                        {locale === 'en'
                          ? 'Your time slot remains reserved. The barber can validate the payment until the appointment start time.'
                          : 'A tua vaga continua reservada. O barbeiro pode validar o pagamento até à hora de início da marcação.'}
                      </p>
                      {new Date(details.dateHour).getTime() <= Date.now() ? (
                        <p className="mt-2 text-sm leading-6 text-amber-200">
                          {locale === 'en'
                            ? 'The appointment time has arrived. Contact the barbershop to resolve the pending review.'
                            : 'A hora da marcação já chegou. Contacta a barbearia para resolver a validação pendente.'}
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <p className="mt-2 text-sm font-semibold text-white">
                        {locale === 'en'
                          ? 'Waiting for payment'
                          : 'À espera do pagamento'}
                      </p>
                      <p className="mt-1 text-sm leading-6 text-zinc-300">
                        {locale === 'en'
                          ? 'You have 15 minutes from the request to pay and report the payment. If you do not report it in time, the request expires and the slot is released.'
                          : 'Tens 15 minutos desde a criação do pedido para pagar e comunicar o pagamento. Se não o comunicares dentro do prazo, o pedido expira e o horário é libertado.'}
                      </p>
                      {details.paymentExpiresAt ? (
                        <p className="mt-2 text-xs text-zinc-400">
                          {locale === 'en'
                            ? 'Payment deadline:'
                            : 'Prazo para pagamento:'}{' '}
                          <span className="font-semibold tabular-nums text-zinc-200">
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
                          className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-md bg-[#36E6A0] px-4 text-sm font-semibold text-zinc-950 transition-colors hover:bg-[#36E6A0] disabled:opacity-50"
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
                  <p className="text-xs text-zinc-400">
                    {copy('cancellationReason')}
                  </p>
                  <p className="mt-1 text-sm leading-6 text-zinc-200">
                    {details.cancellationReason}
                  </p>
                </div>
              ) : null}
              {details.status === 'cancelled' && details.cancelledAt ? (
                <div className="silentra-tile">
                  <p className="text-xs text-zinc-400">{copy('cancelledAt')}</p>
                  <p className="mt-1 text-sm text-zinc-200">
                    {formatDate(details.cancelledAt, locale)}
                  </p>
                </div>
              ) : null}
            </section>
            {details.status !== 'cancelled' &&
            details.status !== 'completed' ? (
              <footer className="mt-5 flex flex-col-reverse gap-2 border-t border-white/[0.07] pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => void cancel(details.id)}
                  disabled={actionId === details.id}
                  className="min-h-11 rounded-md border border-rose-400/20 bg-rose-400/[0.045] px-4 text-sm font-semibold text-rose-200 transition-colors hover:bg-rose-400/[0.09] disabled:opacity-50"
                >
                  {copy('cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => openReschedule(details)}
                  disabled={actionId === details.id}
                  className="min-h-11 rounded-md bg-[#36E6A0] px-4 text-sm font-semibold text-zinc-950 transition-colors hover:bg-[#36E6A0] disabled:opacity-50"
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
              ' mx-auto flex h-[min(94svh,52rem)] max-h-[94svh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border-white/10 bg-[#191919] text-zinc-100 sm:h-[min(88dvh,52rem)] sm:max-h-[88dvh] sm:rounded-2xl'
            }
          >
            <header className="shrink-0 border-b border-white/10 px-4 py-4 sm:px-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-400">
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
                    className="mt-1 text-xs text-zinc-400"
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
                  className="flex size-11 shrink-0 items-center justify-center rounded-md border border-white/10 bg-[#202020] hover:bg-[#202020] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0]"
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
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays
                    className="size-3.5 text-zinc-400"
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
                  className="mb-4 rounded-md border border-rose-400/25 bg-rose-400/[0.06] p-3 text-sm text-rose-100"
                  role="alert"
                >
                  <p>{availabilityError}</p>
                  <button
                    type="button"
                    onClick={() => void getAvailability(reschedule, date)}
                    className="mt-3 min-h-11 rounded-md border border-rose-200/30 px-3 text-sm font-semibold"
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
                      className="silentra-tile flex items-center gap-2 text-xs text-zinc-400"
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
                          'flex min-h-14 items-center justify-between rounded-md border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0]' +
                          (!editProfessionalId
                            ? 'border-[#36E6A0]/40 bg-[#36E6A0]/[0.08]'
                            : 'border-white/10 bg-[#202020] hover:border-white/20')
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
                            'flex min-h-14 items-center justify-between rounded-md border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0] disabled:cursor-not-allowed disabled:opacity-40' +
                            (editProfessionalId === professional.id
                              ? 'border-[#36E6A0]/40 bg-[#36E6A0]/[0.08]'
                              : 'border-white/10 bg-[#202020] hover:border-white/20')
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
                        className="min-h-12 w-full rounded-md border border-white/10 bg-[#191919] px-3 text-base text-zinc-100 outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0]"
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
                        <p className="mt-2 text-xs text-zinc-400">
                          {locale === 'pt'
                            ? 'Esta marcação inclui vários serviços. Podes alterar o horário e o profissional; para mudar os serviços, contacta a barbearia.'
                            : 'This booking includes multiple services. You can change the time and professional; contact the shop to change the services.'}
                        </p>
                      ) : null}
                      {serviceOptions.find(
                        (service) => service.id === editServiceId,
                      ) ? (
                        <p className="mt-2 text-xs text-zinc-400">
                          {
                            serviceOptions.find(
                              (service) => service.id === editServiceId,
                            )?.durationMinutes
                          }{' '}
                          min ·{' '}
                          {serviceOptions
                            .find((service) => service.id === editServiceId)
                            ?.price.toFixed(2)}{' '}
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
                        className="min-h-11 rounded-md border border-white/10 bg-[#202020] px-3 text-xs font-semibold text-[#36E6A0] hover:bg-[#202020]"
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
                                ' py-3 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0] ' +
                                (active
                                  ? 'border-[#36E6A0]/40 bg-[#36E6A0]/[0.08]'
                                  : 'border-white/10 bg-[#202020] hover:border-white/20')
                              }
                            >
                              <span className="block truncate whitespace-nowrap text-xs leading-3 font-semibold tracking-tight text-zinc-400">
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
                              <span className="mt-1 block text-xs text-zinc-400">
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
                    <p className="mt-2 text-xs text-zinc-400">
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
                      <p className="mt-1 text-xs text-zinc-400">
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
                    <span className="text-xs text-zinc-300">
                      {availability?.availableSlots.length ?? 0}{' '}
                      {copy('availableSlots')}
                    </span>
                  </div>

                  {availabilityLoading ? (
                    <div
                      className="flex min-h-40 flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#202020] text-sm text-zinc-400"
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
                      className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.05] p-4 text-sm text-amber-100"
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
                            'min-h-12 rounded-md border px-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36E6A0]' +
                            (selectedSlot === slot
                              ? 'border-[#36E6A0] bg-[#36E6A0] text-zinc-950'
                              : 'border-white/10 bg-[#202020] text-zinc-100 hover:border-white/20')
                          }
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                  ) : availability ? (
                    <div
                      className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.05] p-4 text-sm text-amber-100"
                      role="status"
                    >
                      {copy('noSlotsAvailable')}
                    </div>
                  ) : (
                    <div className="silentra-empty text-sm text-zinc-400">
                      {copy('failedLoadSlots')}
                    </div>
                  )}
                </section>
              )}
            </div>

            <footer className="shrink-0 border-t border-white/10 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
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
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-[#36E6A0] px-5 text-sm font-semibold text-zinc-950 transition hover:bg-[#36E6A0] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {copy('showAvailableTimes')}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              ) : (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setRescheduleStep(1)}
                    className="min-h-11 w-full rounded-md border border-white/10 bg-[#202020] px-4 text-sm font-semibold text-zinc-200"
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
                    className="flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-[#36E6A0] px-5 text-sm font-semibold text-zinc-950 transition hover:bg-[#36E6A0] disabled:cursor-not-allowed disabled:opacity-40"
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
