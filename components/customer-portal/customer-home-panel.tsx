'use client';

import Link from 'next/link';
import {
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock3,
  Gift,
  MapPin,
  Wallet,
} from 'lucide-react';

export type CustomerPortalAppointment = {
  id: string;
  dateHour: string;
  durationMinutes: number;
  status: string;
  serviceId: string | null;
  serviceIds?: string[];
  serviceNames?: string[];
  servicePrice: number;
  professionalId: string | null;
  bookingUrl?: string | null;
  customerReschedulesRemaining?: number | null;
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  paymentMethod?: string | null;
  paymentStatus?: string | null;
  paymentAmount?: number | null;
  paymentExpiresAt?: string | null;
  paymentReportedAt?: string | null;
  serviceName: string;
  professionalName: string | null;
  barbershopName: string;
  barbershopAddress: string | null;
};

type CustomerHomePanelProps = {
  email: string;
  loading: boolean;
  upcoming: CustomerPortalAppointment[];
  past: CustomerPortalAppointment[];
  paymentReportingId: string | null;
  onReportPayment: (appointment: CustomerPortalAppointment) => void;
  locale: 'pt' | 'en';
};

const formatDate = (value: string, locale: 'pt' | 'en') =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date(value));

export function CustomerHomePanel({
  email,
  loading,
  upcoming,
  past,
  paymentReportingId,
  onReportPayment,
  locale,
}: CustomerHomePanelProps) {
  const orderedUpcoming = upcoming
    .filter((item) => ['pending', 'scheduled'].includes(item.status))
    .slice()
    .sort(
      (a, b) =>
        new Date(a.dateHour).getTime() - new Date(b.dateHour).getTime(),
    );
  const nextAppointment =
    orderedUpcoming.find(
      (item) =>
        item.paymentMethod === 'mbway' &&
        item.paymentStatus === 'awaiting_review' &&
        !item.paymentReportedAt &&
        Boolean(item.paymentExpiresAt) &&
        new Date(item.paymentExpiresAt ?? '').getTime() > Date.now(),
    ) ?? orderedUpcoming[0] ?? null;
  const completed = past.filter((item) => item.status === 'completed').length;
  const pendingPayments = upcoming.filter(
    (item) =>
      item.paymentMethod === 'mbway' &&
      item.paymentStatus === 'awaiting_review',
  ).length;
  const canReportPayment = (item: CustomerPortalAppointment) =>
    item.paymentMethod === 'mbway' &&
    item.paymentStatus === 'awaiting_review' &&
    !item.paymentReportedAt &&
    Boolean(item.paymentExpiresAt) &&
    new Date(item.paymentExpiresAt ?? '').getTime() > Date.now() &&
    new Date(item.dateHour).getTime() > Date.now();

  const copy =
    locale === 'en'
      ? {
          eyebrow: 'YOUR SPACE',
          greeting: 'Welcome back',
          subtitle: 'Your bookings and barbershop experience, in one place.',
          next: 'Next appointment',
          noNext: 'Nothing booked yet',
          noNextHint: 'Find a barbershop and book the time that suits you.',
          explore: 'Explore barbershops',
          viewBookings: 'View bookings',
          total: 'Bookings',
          completed: 'Completed',
          pending: 'Pending payments',
          paymentPending: 'Payment waiting for you',
          paymentReported: 'Payment reported · waiting for barbershop review',
          paymentHint:
            'After paying through MB WAY, let the barbershop know so it can validate the payment.',
          report: 'I have made the payment',
          reporting: 'Sending…',
          duration: 'min',
          anyBarber: 'Any professional',
          quick: 'Quick access',
          points: 'Points and rewards',
          account: 'Account and preferences',
        }
      : {
          eyebrow: 'O TEU ESPAÇO',
          greeting: 'Bem-vindo de volta',
          subtitle: 'As tuas marcações e a tua experiência nas barbearias, num só lugar.',
          next: 'Próxima marcação',
          noNext: 'Ainda não tens marcações',
          noNextHint: 'Descobre uma barbearia e escolhe o horário ideal para ti.',
          explore: 'Explorar barbearias',
          viewBookings: 'Ver marcações',
          total: 'Marcações',
          completed: 'Concluídas',
          pending: 'Pagamentos pendentes',
          paymentPending: 'Pagamento por comunicar',
          paymentReported: 'Pagamento comunicado · à espera de validação da barbearia',
          paymentHint:
            'Depois de pagares por MB WAY, comunica o pagamento para a barbearia o poder validar.',
          report: 'Já efetuei o pagamento',
          reporting: 'A comunicar…',
          duration: 'min',
          anyBarber: 'Qualquer profissional',
          quick: 'Acesso rápido',
          points: 'Pontos e recompensas',
          account: 'Conta e preferências',
        };

  return (
    <section className="space-y-6" aria-labelledby="customer-home-title">
      <header className="space-y-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
          {copy.eyebrow}
        </p>
        <h2
          id="customer-home-title"
          className="text-2xl font-semibold tracking-[-0.045em] text-white sm:text-3xl"
        >
          {copy.greeting}
        </h2>
        <p className="max-w-2xl text-sm leading-6 text-zinc-400">
          {copy.subtitle}
        </p>
        <p className="truncate text-xs text-zinc-500">{email}</p>
      </header>

      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        {[
          {
            label: copy.total,
            value: upcoming.length + past.length,
            icon: CalendarDays,
          },
          { label: copy.completed, value: completed, icon: CheckCircle2 },
          { label: copy.pending, value: pendingPayments, icon: Wallet },
        ].map(({ label, value, icon: Icon }) => (
          <article
            key={label}
            className="rounded-2xl border border-white/[0.07] bg-[#171719] p-3.5 sm:p-5"
          >
            <div className="flex items-center gap-2 text-zinc-400">
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <p className="text-[10px] font-medium leading-4 sm:text-sm">
                {label}
              </p>
            </div>
            <p className="mt-3 text-2xl font-semibold tabular-nums text-white sm:text-3xl">
              {loading ? '—' : value}
            </p>
          </article>
        ))}
      </div>

      {nextAppointment ? (
        <article className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#171719]">
          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:p-6">
            <div className="flex size-14 shrink-0 flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#202023]">
              <span className="text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                {new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
                  month: 'short',
                })
                  .format(new Date(nextAppointment.dateHour))
                  .replace('.', '')}
              </span>
              <span className="mt-0.5 text-2xl font-semibold leading-none tabular-nums text-white">
                {new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
                  day: '2-digit',
                }).format(new Date(nextAppointment.dateHour))}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                {copy.next}
              </p>
              <h3 className="mt-2 text-lg font-semibold tracking-[-0.03em] text-white sm:text-xl">
                {nextAppointment.serviceName}
              </h3>
              <p className="mt-1 truncate text-sm text-zinc-300">
                {nextAppointment.barbershopName}
              </p>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Clock3 className="size-3.5" aria-hidden="true" />
                  {formatDate(nextAppointment.dateHour, locale)}
                </span>
                <span>
                  {nextAppointment.durationMinutes} {copy.duration} ·{' '}
                  {nextAppointment.professionalName || copy.anyBarber}
                </span>
                {nextAppointment.barbershopAddress ? (
                  <span className="inline-flex items-start gap-1.5">
                    <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    {nextAppointment.barbershopAddress}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {nextAppointment.paymentMethod === 'mbway' &&
          nextAppointment.paymentStatus === 'awaiting_review' ? (
            <div className="border-t border-white/[0.07] bg-[#202023] p-4 sm:px-6">
              {nextAppointment.paymentReportedAt ? (
                <p className="flex items-start gap-2 text-sm leading-6 text-zinc-200" role="status">
                  <Clock3 className="mt-0.5 size-4 shrink-0 text-emerald-300" aria-hidden="true" />
                  {copy.paymentReported}
                </p>
              ) : canReportPayment(nextAppointment) ? (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2">
                    <Wallet className="mt-0.5 size-4 shrink-0 text-emerald-300" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-semibold text-white">{copy.paymentPending}</p>
                      <p className="mt-1 text-xs leading-5 text-zinc-400">{copy.paymentHint}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onReportPayment(nextAppointment)}
                    disabled={paymentReportingId === nextAppointment.id}
                    className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 text-sm font-semibold text-[#09090B] transition-colors hover:bg-[#34D399] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                  >
                    {paymentReportingId === nextAppointment.id ? copy.reporting : copy.report}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2 border-t border-white/[0.07] p-4 sm:px-6">
            <Link
              href="/my-bookings/appointments"
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-[#202023] px-4 text-sm font-semibold text-zinc-100 transition-colors hover:bg-[#29292d] sm:flex-none"
            >
              {copy.viewBookings}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/barbershops"
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 text-sm font-semibold text-[#09090B] transition-colors hover:bg-[#34D399] sm:flex-none"
            >
              <CalendarPlus className="size-4" aria-hidden="true" />
              {copy.explore}
            </Link>
          </div>
        </article>
      ) : (
        <article className="rounded-2xl border border-white/[0.07] bg-[#171719] p-6 sm:p-8">
          <div className="flex size-11 items-center justify-center rounded-xl bg-[#202023] text-zinc-300">
            <CalendarDays className="size-5" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-lg font-semibold text-white">{copy.noNext}</h3>
          <p className="mt-1 max-w-lg text-sm leading-6 text-zinc-400">{copy.noNextHint}</p>
          <Link
            href="/barbershops"
            className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 text-sm font-semibold text-[#09090B] hover:bg-[#34D399]"
          >
            {copy.explore}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </article>
      )}

      <section aria-labelledby="customer-quick-links-title" className="space-y-3">
        <h3 id="customer-quick-links-title" className="text-sm font-semibold text-white">
          {copy.quick}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            href="/my-bookings/points"
            className="flex min-h-16 items-center gap-3 rounded-2xl border border-white/[0.07] bg-[#171719] p-4 transition-colors hover:bg-[#202023]"
          >
            <span className="flex size-10 items-center justify-center rounded-xl bg-[#202023] text-zinc-300">
              <Gift className="size-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 text-sm font-medium text-white">{copy.points}</span>
            <ArrowRight className="size-4 text-zinc-500" aria-hidden="true" />
          </Link>
          <Link
            href="/my-bookings/account"
            className="flex min-h-16 items-center gap-3 rounded-2xl border border-white/[0.07] bg-[#171719] p-4 transition-colors hover:bg-[#202023]"
          >
            <span className="flex size-10 items-center justify-center rounded-xl bg-[#202023] text-zinc-300">
              <Wallet className="size-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 text-sm font-medium text-white">{copy.account}</span>
            <ArrowRight className="size-4 text-zinc-500" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </section>
  );
}
