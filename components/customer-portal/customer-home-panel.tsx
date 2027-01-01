'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { LightPanel, publicDark } from '@/components/marketing/public-ui';
import { StatItem } from '@/components/ui/stat-item';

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
      (a, b) => new Date(a.dateHour).getTime() - new Date(b.dateHour).getTime(),
    );
  const nextAppointment =
    orderedUpcoming.find(
      (item) =>
        item.paymentMethod === 'mbway' &&
        item.paymentStatus === 'awaiting_review',
    ) ??
    orderedUpcoming[0] ??
    null;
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
          next: 'Next appointment',
          noNext: 'Nothing booked yet',
          noNextHint: 'Find a barbershop and book the time that suits you.',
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
          next: 'Próxima marcação',
          noNext: 'Ainda não tens marcações',
          noNextHint:
            'Descobre uma barbearia e escolhe o horário ideal para ti.',
          viewBookings: 'Ver marcações',
          total: 'Marcações',
          completed: 'Concluídas',
          pending: 'Pagamentos pendentes',
          paymentPending: 'Pagamento por comunicar',
          paymentReported:
            'Pagamento comunicado · à espera de validação da barbearia',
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

  const isMbwayPending =
    nextAppointment?.paymentMethod === 'mbway' &&
    nextAppointment.paymentStatus === 'awaiting_review';

  return (
    <section className="space-y-12" aria-labelledby="customer-home-title">
      <LightPanel>
        <h2
          id="customer-home-title"
          className="text-lg font-medium text-[#5C5C5C]"
        >
          {nextAppointment ? copy.next : copy.noNext}
        </h2>
        {nextAppointment ? (
          <>
            <div className="mt-5 grid gap-6 lg:grid-cols-[auto_1fr] lg:gap-14">
              <p className="text-[clamp(5rem,16vw,9rem)] font-semibold leading-[0.85] tabular-nums tracking-[-0.07em]">
                {new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
                  day: 'numeric',
                }).format(new Date(nextAppointment.dateHour))}
              </p>
              <div className="min-w-0 self-end">
                <h3 className="text-3xl font-semibold tracking-[-0.05em] sm:text-4xl">
                  {nextAppointment.serviceName}
                </h3>
                <p className="mt-2 text-lg">
                  {formatDate(nextAppointment.dateHour, locale)}
                </p>
                <p className="mt-3 text-base leading-relaxed text-[#5C5C5C]">
                  {nextAppointment.barbershopName}
                  {nextAppointment.barbershopAddress
                    ? `, ${nextAppointment.barbershopAddress}`
                    : ''}
                  <br />
                  {nextAppointment.durationMinutes} {copy.duration},{' '}
                  {nextAppointment.professionalName || copy.anyBarber}
                </p>
              </div>
            </div>

            {isMbwayPending &&
            (nextAppointment.paymentReportedAt ||
              canReportPayment(nextAppointment)) ? (
              <div className="mt-8 flex flex-col gap-4 border-t border-[#D4D4D4] pt-6 sm:flex-row sm:items-center sm:justify-between">
                {nextAppointment.paymentReportedAt ? (
                  <p className="text-lg" role="status">
                    {copy.paymentReported}
                  </p>
                ) : (
                  <>
                    <div>
                      <p className="text-lg font-semibold">
                        {copy.paymentPending}
                      </p>
                      <p className="mt-1 max-w-xl text-base leading-relaxed text-[#5C5C5C]">
                        {copy.paymentHint}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onReportPayment(nextAppointment)}
                      disabled={paymentReportingId === nextAppointment.id}
                      className={`${publicDark} shrink-0 disabled:opacity-60`}
                    >
                      {paymentReportingId === nextAppointment.id
                        ? copy.reporting
                        : copy.report}
                    </button>
                  </>
                )}
              </div>
            ) : null}
          </>
        ) : (
          <p className="mt-3 max-w-xl text-2xl font-semibold leading-snug tracking-[-0.04em] sm:text-3xl">
            {copy.noNextHint}
          </p>
        )}
      </LightPanel>

      <div className="silentra-stats">
        <StatItem
          label={copy.total}
          value={loading ? '…' : upcoming.length + past.length}
        />
        <StatItem label={copy.completed} value={loading ? '…' : completed} />
        <StatItem
          label={copy.pending}
          value={loading ? '…' : pendingPayments}
          attention={pendingPayments > 0 ? 'warning' : undefined}
        />
      </div>

      <nav
        aria-label={copy.quick}
        className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]"
      >
        {[
          ['/my-bookings/appointments', copy.viewBookings],
          ['/my-bookings/points', copy.points],
          ['/my-bookings/account', copy.account],
        ].map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="flex min-h-16 items-center justify-between gap-4 text-xl font-semibold tracking-[-0.03em] outline-none transition-colors hover:text-[var(--color-primary)] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
          >
            {label}
            <ChevronRight
              className="size-5 text-[var(--text-secondary)]"
              aria-hidden="true"
            />
          </Link>
        ))}
      </nav>
    </section>
  );
}
