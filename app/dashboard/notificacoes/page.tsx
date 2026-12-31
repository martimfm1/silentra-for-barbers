'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Bell,
  AlertTriangle,
  CalendarCheck,
  CalendarClock,
  CalendarX,
  Check,
  CheckCheck,
  CreditCard,
  MessageSquareText,
  RefreshCw,
  Star,
  Settings2,
  Wallet,
  RotateCcw,
  Ban,
  Clock3,
  BadgeCheck,
  TimerOff,
  RefreshCw as RefreshIcon,
} from 'lucide-react';
import {
  useDashboardNotifications,
  type DashboardNotification,
} from '@/app/dashboard/_components/DashboardNotificationsProvider';
import { useLanguage } from '@/context/LanguageContext';

type Filter = 'all' | 'unread';

function notificationCopy(
  notification: DashboardNotification,
  locale: 'pt' | 'en',
) {
  const rating =
    typeof notification.metadata.rating === 'number'
      ? notification.metadata.rating
      : null;
  const paymentStatus =
    typeof notification.metadata.paymentStatus === 'string'
      ? notification.metadata.paymentStatus
      : null;
  const customTitle =
    typeof notification.metadata.title === 'string'
      ? notification.metadata.title
      : null;
  const customDescription =
    typeof notification.metadata.description === 'string'
      ? notification.metadata.description
      : null;

  const copy = {
    pt: {
      'appointment.created': {
        title: 'Nova marcação',
        description: 'Foi criada uma nova marcação na tua agenda.',
        action: 'Ver agenda',
      },
      'appointment.payment_reported': {
        title: 'Pagamento MB WAY comunicado',
        description: 'Um cliente comunicou que efetuou o pagamento. Verifica a receção na conta MB WAY.',
        action: 'Validar pagamento',
      },
      'appointment.cancelled': {
        title: 'Marcação cancelada',
        description: 'Uma marcação da tua agenda foi cancelada.',
        action: 'Ver agenda',
      },
      'appointment.rescheduled': {
        title: 'Marcação reagendada',
        description: 'Uma marcação da tua agenda foi reagendada.',
        action: 'Ver agenda',
      },
      'review.received': {
        title: 'Nova avaliação',
        description: rating
          ? `Recebeste uma nova avaliação de ${rating} em 5 estrelas.`
          : 'Recebeste uma nova avaliação.',
        action: 'Ver avaliações',
      },
      'payment.received': {
        title: 'Pagamento recebido',
        description: 'Foi registado um novo pagamento no ponto de venda.',
        action: 'Ver vendas',
      },
      'payment.refunded': {
        title: 'Pagamento reembolsado',
        description: 'Um pagamento foi marcado como reembolsado.',
        action: 'Ver vendas',
      },
      'payment.voided': {
        title: 'Pagamento anulado',
        description: 'Um pagamento foi anulado no ponto de venda.',
        action: 'Ver vendas',
      },
      'payment.updated': {
        title: 'Pré-pagamento atualizado',
        description:
          paymentStatus === 'awaiting_review'
            ? 'Existe um pré-pagamento MB WAY à espera de validação.'
            : paymentStatus === 'confirmed'
              ? 'O pré-pagamento MB WAY foi confirmado.'
              : paymentStatus === 'rejected'
                ? 'O pré-pagamento MB WAY foi rejeitado.'
                : paymentStatus === 'expired'
                  ? 'O pré-pagamento MB WAY expirou.'
                  : 'O estado de um pré-pagamento foi atualizado.',
        action: 'Ver marcação',
      },
      'subscription.updated': {
        title: 'Plano atualizado',
        description: 'O estado do plano ou da subscrição foi atualizado.',
        action: 'Ver plano',
      },
      'special_hour.requested': {
        title: 'Pedido de horário especial',
        description: 'Um cliente pediu uma marcação fora do horário habitual.',
        action: 'Ver pedidos',
      },
      'special_hour.updated': {
        title: 'Pedido de horário especial atualizado',
        description: 'O estado de um pedido de horário especial foi alterado.',
        action: 'Ver pedidos',
      },
      'billing.alert': {
        title: customTitle || 'Atualização de faturação',
        description:
          customDescription || 'Existe uma atualização sobre a tua subscrição.',
        action: 'Ver faturação',
      },
      'platform.announcement': {
        title: customTitle || 'Comunicado Silentra',
        description: customDescription || 'Tens uma nova mensagem da Silentra.',
        action: 'Abrir dashboard',
      },
    },
    en: {
      'appointment.created': {
        title: 'New appointment',
        description: 'A new appointment was added to your calendar.',
        action: 'View calendar',
      },
      'appointment.payment_reported': {
        title: 'MB WAY payment reported',
        description: 'A customer reported making the payment. Check that the funds reached the MB WAY account.',
        action: 'Review payment',
      },
      'appointment.cancelled': {
        title: 'Appointment cancelled',
        description: 'An appointment in your calendar was cancelled.',
        action: 'View calendar',
      },
      'appointment.rescheduled': {
        title: 'Appointment rescheduled',
        description: 'An appointment in your calendar was rescheduled.',
        action: 'View calendar',
      },
      'review.received': {
        title: 'New review',
        description: rating
          ? `You received a new ${rating}-out-of-5-star review.`
          : 'You received a new review.',
        action: 'View reviews',
      },
      'payment.received': {
        title: 'Payment received',
        description: 'A new point-of-sale payment was recorded.',
        action: 'View sales',
      },
      'payment.refunded': {
        title: 'Payment refunded',
        description: 'A payment was marked as refunded.',
        action: 'View sales',
      },
      'payment.voided': {
        title: 'Payment voided',
        description: 'A point-of-sale payment was voided.',
        action: 'View sales',
      },
      'payment.updated': {
        title: 'Prepayment updated',
        description:
          paymentStatus === 'awaiting_review'
            ? 'An MB WAY prepayment is waiting for review.'
            : paymentStatus === 'confirmed'
              ? 'The MB WAY prepayment was confirmed.'
              : paymentStatus === 'rejected'
                ? 'The MB WAY prepayment was rejected.'
                : paymentStatus === 'expired'
                  ? 'The MB WAY prepayment expired.'
                  : 'A prepayment status was updated.',
        action: 'View appointment',
      },
      'subscription.updated': {
        title: 'Plan updated',
        description: 'Your plan or subscription status has changed.',
        action: 'View plan',
      },
      'special_hour.requested': {
        title: 'Special-hour request',
        description: 'A customer requested an appointment outside regular hours.',
        action: 'View requests',
      },
      'special_hour.updated': {
        title: 'Special-hour request updated',
        description: 'A special-hour request status has changed.',
        action: 'View requests',
      },
      'billing.alert': {
        title: customTitle || 'Billing update',
        description:
          customDescription || 'There is an update about your subscription.',
        action: 'View billing',
      },
      'platform.announcement': {
        title: customTitle || 'Silentra announcement',
        description:
          customDescription || 'You have a new message from Silentra.',
        action: 'Open dashboard',
      },
    },
  } as const;

  const text = copy[locale][notification.type];
  const customHref =
    typeof notification.metadata.href === 'string' &&
    notification.metadata.href.startsWith('/dashboard/') &&
    !notification.metadata.href.startsWith('//')
      ? notification.metadata.href
      : null;
  const href =
    notification.type === 'billing.alert'
      ? customHref || '/dashboard/billing'
      : notification.type === 'platform.announcement'
        ? customHref || '/dashboard'
        : notification.type.startsWith('special_hour.')
          ? '/dashboard/horarios-especiais'
          : notification.type === 'subscription.updated'
            ? '/dashboard/billing'
          : notification.type === 'review.received'
            ? '/dashboard/reviews'
            : notification.type === 'payment.received' ||
                notification.type === 'payment.refunded' ||
                notification.type === 'payment.voided'
              ? '/dashboard/pos'
              : notification.type === 'payment.updated' &&
                  notification.entity_id
                ? `/dashboard/agenda?appointment=${notification.entity_id}`
                : notification.entity_id
                  ? `/dashboard/agenda?appointment=${notification.entity_id}`
                  : '/dashboard/agenda';

  return { ...text, href };
}

function NotificationIcon({
  notification,
}: {
  notification: DashboardNotification;
}) {
  const className = 'size-5';
  const status =
    typeof notification.metadata.paymentStatus === 'string'
      ? notification.metadata.paymentStatus
      : null;
  const type = notification.type;
  if (type.startsWith('special_hour.'))
    return <CalendarClock className={className} />;
  if (type === 'appointment.created')
    return <CalendarCheck className={className} />;
  if (type === 'appointment.payment_reported')
    return <BadgeCheck className={className} />;
  if (type === 'appointment.cancelled')
    return <CalendarX className={className} />;
  if (type === 'appointment.rescheduled')
    return <CalendarClock className={className} />;
  if (type === 'review.received') return <Star className={className} />;
  if (type === 'payment.received') return <Wallet className={className} />;
  if (type === 'payment.refunded') return <RotateCcw className={className} />;
  if (type === 'payment.voided') return <Ban className={className} />;
  if (type === 'payment.updated')
    return status === 'awaiting_review' ? (
      <Clock3 className={className} />
    ) : status === 'confirmed' ? (
      <BadgeCheck className={className} />
    ) : status === 'rejected' ? (
      <AlertTriangle className={className} />
    ) : status === 'expired' ? (
      <TimerOff className={className} />
    ) : (
      <CreditCard className={className} />
    );
  if (type === 'billing.alert') return <CreditCard className={className} />;
  if (type === 'platform.announcement') return <Bell className={className} />;
  return <RefreshIcon className={className} />;
}

export default function NotificationsPage() {
  const { locale } = useLanguage();
  const language = locale === 'en' ? 'en' : 'pt';
  const {
    notifications,
    unreadCount,
    loading,
    loadingMore,
    hasMore,
    loadMore,
    refresh,
    markAsRead,
    markAllAsRead,
    toastPreferences,
    updateToastPreferences,
  } = useDashboardNotifications();
  const [filter, setFilter] = useState<Filter>('all');

  const visibleNotifications = useMemo(
    () =>
      filter === 'unread'
        ? notifications.filter((notification) => !notification.read_at)
        : notifications,
    [filter, notifications],
  );

  const copy =
    language === 'en'
      ? {
          eyebrow: 'INBOX',
          title: 'Notifications',
          description: 'Important activity from your barbershop, in one place.',
          all: 'All',
          unread: 'Unread',
          markAll: 'Mark all as read',
          empty: 'You are all caught up.',
          emptyUnread: 'There are no unread notifications.',
          loading: 'Loading notifications…',
          refresh: 'Refresh',
          loadMore: 'Load older notifications',
          unreadLabel: 'Unread',
          readLabel: 'Read',
        }
      : {
          eyebrow: 'CENTRO DE NOTIFICAÇÕES',
          title: 'Notificações',
          description: 'A atividade importante da tua barbearia, num só lugar.',
          all: 'Todas',
          unread: 'Por ler',
          markAll: 'Marcar todas como lidas',
          empty: 'Está tudo em dia.',
          emptyUnread: 'Não tens notificações por ler.',
          loading: 'A carregar notificações…',
          refresh: 'Atualizar',
          loadMore: 'Carregar notificações anteriores',
          unreadLabel: 'Por ler',
          readLabel: 'Lida',
        };

  const formatDate = (value: string) =>
    new Intl.DateTimeFormat(language === 'pt' ? 'pt-PT' : 'en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value));

  return (
    <section className="mx-auto w-full max-w-4xl space-y-6 px-1 sm:px-2">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-300">
            {copy.eyebrow}
          </p>
          <div className="mt-2 flex items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-300">
              <Bell className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                {copy.title}
              </h1>
              <p className="mt-1 text-sm text-zinc-400">{copy.description}</p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-[#202020] px-3 text-sm text-zinc-300 transition hover:bg-[#292929] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            {copy.refresh}
          </button>
          <button
            type="button"
            onClick={() => void markAllAsRead()}
            disabled={unreadCount === 0}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-3 text-sm font-medium text-emerald-200 transition hover:bg-emerald-400/15 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <CheckCheck className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">{copy.markAll}</span>
            <span className="sm:hidden">
              {language === 'pt' ? 'Ler todas' : 'Read all'}
            </span>
          </button>
        </div>
      </header>

      <details className="group overflow-hidden rounded-2xl border border-white/[0.08] bg-[#191919]">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm text-zinc-200 marker:hidden [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-white/10 bg-[#202020] text-zinc-300">
              <Settings2 className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block font-medium">
                {language === 'pt'
                  ? 'Definições de notificações'
                  : 'Notification settings'}
              </span>
              <span className="mt-0.5 block text-xs text-zinc-400">
                {language === 'pt'
                  ? 'Controla os avisos rápidos que aparecem no ecrã'
                  : 'Control which quick alerts appear on screen'}
              </span>
            </span>
          </span>
          <span className="text-xs text-zinc-400 transition-transform group-open:rotate-180">
            ⌄
          </span>
        </summary>
        <div className="grid gap-1 border-t border-white/[0.07] p-3 sm:grid-cols-2">
          {(
            [
              [
                'enabled',
                language === 'pt' ? 'Mostrar toasts' : 'Show toast alerts',
                language === 'pt'
                  ? 'Ativa ou desativa todos os avisos rápidos.'
                  : 'Enable or disable all quick alerts.',
              ],
              [
                'appointments',
                language === 'pt' ? 'Marcações' : 'Appointments',
                language === 'pt'
                  ? 'Novas marcações, cancelamentos e reagendamentos.'
                  : 'New bookings, cancellations and reschedules.',
              ],
              [
                'reviews',
                language === 'pt' ? 'Avaliações' : 'Reviews',
                language === 'pt'
                  ? 'Quando um cliente deixa uma avaliação.'
                  : 'When a customer leaves a review.',
              ],
              [
                'payments',
                language === 'pt' ? 'Pagamentos' : 'Payments',
                language === 'pt'
                  ? 'Vendas, reembolsos, anulações e pré-pagamentos.'
                  : 'Sales, refunds, voids and prepayments.',
              ],
              [
                'subscription',
                language === 'pt'
                  ? 'Plano e subscrição'
                  : 'Plan and subscription',
                language === 'pt'
                  ? 'Alterações ao estado do teu plano.'
                  : 'Changes to your plan status.',
              ],
              [
                'billing',
                language === 'pt' ? 'Alertas de faturação' : 'Billing alerts',
                language === 'pt'
                  ? 'Renovações, pagamentos e avisos de fim de subscrição.'
                  : 'Renewals, payments and subscription expiry alerts.',
              ],
              [
                'announcements',
                language === 'pt'
                  ? 'Comunicados Silentra'
                  : 'Silentra announcements',
                language === 'pt'
                  ? 'Mensagens enviadas pela equipa Silentra.'
                  : 'Messages sent by the Silentra team.',
              ],
            ] as const
          ).map(([key, title, description]) => (
            <label
              key={key}
              className="notification-preference-option flex w-full min-w-0 cursor-pointer items-start gap-3 rounded-xl px-3 py-3 transition hover:bg-[#202020]"
            >
              <input
                type="checkbox"
                checked={toastPreferences[key]}
                disabled={key !== 'enabled' && !toastPreferences.enabled}
                onChange={(event) =>
                  updateToastPreferences({
                    [key]: event.target.checked,
                  } as Parameters<typeof updateToastPreferences>[0])
                }
                className="!size-4 !min-w-4 !max-w-4 mt-0.5 flex-none accent-emerald-400"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-zinc-200">
                  {title}
                </span>
                <span className="mt-0.5 block text-xs leading-5 text-zinc-400">
                  {description}
                </span>
              </span>
            </label>
          ))}
        </div>
      </details>

      <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
        <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#191919] p-1">
          {(['all', 'unread'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              aria-pressed={filter === value}
              className={`min-h-11 rounded-lg px-3 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                filter === value
                  ? 'bg-[#292929] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {value === 'all' ? copy.all : copy.unread}
              {value === 'unread' && unreadCount > 0 ? (
                <span className="ml-2 rounded-full bg-emerald-400/15 px-1.5 py-0.5 text-[10px] text-emerald-200">
                  {unreadCount}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        <span className="text-xs tabular-nums text-zinc-400">
          {visibleNotifications.length} / {notifications.length}
        </span>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-white/[0.07] bg-[#191919] px-5 py-12 text-center text-sm text-zinc-400">
          {copy.loading}
        </div>
      ) : visibleNotifications.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-[#191919] px-5 py-14 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl border border-white/10 bg-[#202020] text-zinc-400">
            <MessageSquareText className="size-5" aria-hidden="true" />
          </span>
          <p className="mt-4 text-sm font-medium text-zinc-200">
            {filter === 'unread' ? copy.emptyUnread : copy.empty}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#191919]">
          {visibleNotifications.map((notification) => {
            const item = notificationCopy(notification, language);
            const unread = !notification.read_at;
            return (
              <article
                key={notification.id}
                className={`relative flex min-w-0 gap-3 border-b border-white/[0.06] p-4 last:border-b-0 sm:gap-4 sm:p-5 ${
                  unread ? 'bg-emerald-400/[0.035]' : ''
                }`}
              >
                <span
                  className={`mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl border ${
                    unread
                      ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300'
                      : 'border-white/[0.08] bg-[#202020] text-zinc-400'
                  }`}
                >
                  <NotificationIcon notification={notification} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-zinc-100">
                      {item.title}
                    </h2>
                    {unread ? (
                      <span className="rounded-full bg-emerald-400/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                        {copy.unreadLabel}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm leading-6 text-zinc-400">
                    {item.description}
                  </p>
                  <p className="mt-2 text-xs text-zinc-400">
                    {formatDate(notification.created_at)}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <Link
                      href={item.href}
                      onClick={() => {
                        if (unread) void markAsRead(notification.id);
                      }}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-white/10 bg-[#202020] px-3 text-xs font-medium text-zinc-200 transition hover:bg-[#292929] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    >
                      {item.action}
                    </Link>
                    {unread ? (
                      <button
                        type="button"
                        onClick={() => void markAsRead(notification.id)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs text-zinc-400 transition hover:text-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                      >
                        <Check className="size-3.5" aria-hidden="true" />
                        {language === 'pt'
                          ? 'Marcar como lida'
                          : 'Mark as read'}
                      </button>
                    ) : null}
                  </div>
                </div>
                {unread ? (
                  <span
                    className="mt-2 size-2 shrink-0 rounded-full bg-emerald-400"
                    aria-label={copy.unreadLabel}
                  />
                ) : null}
              </article>
            );
          })}
        </div>
      )}
      {!loading && hasMore ? (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={loadingMore}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-[#202020] px-4 text-sm text-zinc-300 transition hover:bg-[#292929] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <RefreshCw
              className={`size-4 ${loadingMore ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {copy.loadMore}
          </button>
        </div>
      ) : null}
    </section>
  );
}
