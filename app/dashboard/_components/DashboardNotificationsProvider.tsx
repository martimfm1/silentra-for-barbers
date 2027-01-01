'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertCircle,
  BadgeCheck,
  Ban,
  CalendarClock,
  CalendarPlus,
  CalendarX,
  Clock3,
  CreditCard,
  RefreshCw,
  RotateCcw,
  Star,
  TimerOff,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { useLanguage } from '@/context/LanguageContext';
import { subscribeToDashboardNotifications } from '@/lib/realtime/notifications';

export type DashboardNotificationType =
  | 'appointment.created'
  | 'appointment.cancelled'
  | 'appointment.rescheduled'
  | 'appointment.payment_reported'
  | 'review.received'
  | 'payment.received'
  | 'payment.refunded'
  | 'payment.voided'
  | 'payment.updated'
  | 'subscription.updated'
  | 'special_hour.requested'
  | 'special_hour.updated'
  | 'billing.alert'
  | 'platform.announcement';

export type DashboardNotification = {
  id: string;
  type: DashboardNotificationType;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  read_at: string | null;
};

export type NotificationToastPreferences = {
  enabled: boolean;
  appointments: boolean;
  reviews: boolean;
  payments: boolean;
  subscription: boolean;
  billing: boolean;
  announcements: boolean;
};

const DEFAULT_TOAST_PREFERENCES: NotificationToastPreferences = {
  enabled: true,
  appointments: true,
  reviews: true,
  payments: true,
  subscription: true,
  billing: true,
  announcements: true,
};

type DashboardNotificationsContextValue = {
  notifications: DashboardNotification[];
  unreadCount: number;
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  toastPreferences: NotificationToastPreferences;
  updateToastPreferences: (
    patch: Partial<NotificationToastPreferences>,
  ) => void;
  loadMore: () => Promise<void>;
  refresh: () => Promise<void>;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
};

const DashboardNotificationsContext =
  createContext<DashboardNotificationsContextValue | null>(null);

function destination(item: DashboardNotification) {
  if (item.type === 'subscription.updated' || item.type === 'billing.alert') {
    const href = item.metadata.href;
    return typeof href === 'string' &&
      href.startsWith('/dashboard/') &&
      !href.startsWith('//')
      ? href
      : '/dashboard/billing';
  }
  if (item.type === 'platform.announcement') {
    if (
      item.metadata.announcementKind === 'product_update' &&
      typeof item.metadata.changelogSlug === 'string' &&
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.metadata.changelogSlug)
    ) {
      return `/changelog/${encodeURIComponent(item.metadata.changelogSlug)}`;
    }
    const href = item.metadata.href;
    return typeof href === 'string' &&
      href.startsWith('/dashboard/') &&
      !href.startsWith('//')
      ? href
      : '/dashboard';
  }
  if (item.type === 'review.received') return '/dashboard/reviews';
  if (item.type.startsWith('special_hour.'))
    return '/dashboard/horarios-especiais';
  if (
    ['payment.received', 'payment.refunded', 'payment.voided'].includes(
      item.type,
    )
  )
    return '/dashboard/pos';
  return item.entity_id
    ? `/dashboard/agenda?appointment=${item.entity_id}`
    : '/dashboard/agenda';
}

function presentToast(item: DashboardNotification, locale: 'pt' | 'en') {
  const status =
    typeof item.metadata.paymentStatus === 'string'
      ? item.metadata.paymentStatus
      : null;
  const rating =
    typeof item.metadata.rating === 'number' ? item.metadata.rating : null;
  const en = locale === 'en';
  const messages: Record<DashboardNotificationType, [string, string]> = en
    ? {
        'appointment.created': [
          'New appointment',
          'A new booking was added to your calendar.',
        ],
        'appointment.cancelled': [
          'Appointment cancelled',
          'A booking in your calendar was cancelled.',
        ],
        'appointment.rescheduled': [
          'Appointment rescheduled',
          'A booking in your calendar has a new time.',
        ],
        'appointment.payment_reported': [
          'MB WAY payment reported',
          'A customer reported making the payment. Check that the funds reached your MB WAY account.',
        ],
        'review.received': [
          'New review',
          rating
            ? `You received a ${rating}/5 review.`
            : 'You received a new customer review.',
        ],
        'payment.received': ['Payment received', 'A new sale was recorded.'],
        'payment.refunded': [
          'Payment refunded',
          'A payment was marked as refunded.',
        ],
        'payment.voided': [
          'Payment voided',
          'A payment was voided in the point of sale.',
        ],
        'payment.updated': [
          status === 'awaiting_review'
            ? 'Prepayment needs review'
            : status === 'confirmed'
              ? 'Prepayment confirmed'
              : status === 'rejected'
                ? 'Prepayment rejected'
                : status === 'expired'
                  ? 'Prepayment expired'
                  : 'Prepayment updated',
          status === 'awaiting_review'
            ? 'An MB WAY prepayment is waiting for your confirmation.'
            : status === 'confirmed'
              ? 'The MB WAY prepayment was confirmed.'
              : status === 'rejected'
                ? 'The MB WAY prepayment was rejected.'
                : status === 'expired'
                  ? 'The MB WAY prepayment expired.'
                  : 'The prepayment status changed.',
        ],
        'subscription.updated': [
          'Plan updated',
          'Your subscription status has changed.',
        ],
        'special_hour.requested': [
          'Special-hour request',
          'A customer asked for an appointment outside regular hours.',
        ],
        'special_hour.updated': [
          'Special-hour request updated',
          'A special-hour request status has changed.',
        ],
        'billing.alert': [
          typeof item.metadata.title === 'string'
            ? item.metadata.title
            : 'Billing update',
          typeof item.metadata.description === 'string'
            ? item.metadata.description
            : 'There is an update about your subscription.',
        ],
        'platform.announcement': [
          typeof item.metadata.title === 'string'
            ? item.metadata.title
            : 'Silentra announcement',
          typeof item.metadata.description === 'string'
            ? item.metadata.description
            : 'You have a new message from Silentra.',
        ],
      }
    : {
        'appointment.created': [
          'Nova marcação',
          'Foi adicionada uma nova marcação à agenda.',
        ],
        'appointment.cancelled': [
          'Marcação cancelada',
          'Uma marcação da agenda foi cancelada.',
        ],
        'appointment.rescheduled': [
          'Marcação reagendada',
          'Uma marcação tem um novo horário.',
        ],
        'appointment.payment_reported': [
          'Pagamento MB WAY comunicado',
          'Um cliente comunicou que efetuou o pagamento. Verifica a receção na tua conta MB WAY.',
        ],
        'review.received': [
          'Nova avaliação',
          rating
            ? `Recebeste uma avaliação de ${rating}/5.`
            : 'Recebeste uma nova avaliação de um cliente.',
        ],
        'payment.received': [
          'Pagamento recebido',
          'Foi registada uma nova venda.',
        ],
        'payment.refunded': [
          'Pagamento reembolsado',
          'Um pagamento foi marcado como reembolsado.',
        ],
        'payment.voided': [
          'Pagamento anulado',
          'Um pagamento foi anulado no ponto de venda.',
        ],
        'payment.updated': [
          status === 'awaiting_review'
            ? 'Pré-pagamento por validar'
            : status === 'confirmed'
              ? 'Pré-pagamento confirmado'
              : status === 'rejected'
                ? 'Pré-pagamento rejeitado'
                : status === 'expired'
                  ? 'Pré-pagamento expirado'
                  : 'Pré-pagamento atualizado',
          status === 'awaiting_review'
            ? 'Tens um pré-pagamento MB WAY à espera de confirmação.'
            : status === 'confirmed'
              ? 'O pré-pagamento MB WAY foi confirmado.'
              : status === 'rejected'
                ? 'O pré-pagamento MB WAY foi rejeitado.'
                : status === 'expired'
                  ? 'O pré-pagamento MB WAY expirou.'
                  : 'O estado do pré-pagamento foi alterado.',
        ],
        'subscription.updated': [
          'Plano atualizado',
          'O estado do teu plano ou subscrição foi alterado.',
        ],
        'special_hour.requested': [
          'Pedido de horário especial',
          'Um cliente pediu uma marcação fora do horário habitual.',
        ],
        'special_hour.updated': [
          'Pedido de horário especial atualizado',
          'O estado de um pedido de horário especial foi alterado.',
        ],
        'billing.alert': [
          typeof item.metadata.title === 'string'
            ? item.metadata.title
            : 'Atualização de faturação',
          typeof item.metadata.description === 'string'
            ? item.metadata.description
            : 'Existe uma atualização sobre a tua subscrição.',
        ],
        'platform.announcement': [
          typeof item.metadata.title === 'string'
            ? item.metadata.title
            : 'Comunicado Silentra',
          typeof item.metadata.description === 'string'
            ? item.metadata.description
            : 'Tens uma nova mensagem da Silentra.',
        ],
      };
  const [title, description] = messages[item.type];
  const icon = item.type.startsWith('special_hour.') ? (
    <CalendarClock className="size-5" />
  ) : item.type === 'appointment.created' ? (
    <CalendarPlus className="size-5" />
  ) : item.type === 'appointment.cancelled' ? (
    <CalendarX className="size-5" />
  ) : item.type === 'appointment.rescheduled' ? (
    <CalendarClock className="size-5" />
  ) : item.type === 'appointment.payment_reported' ? (
    <BadgeCheck className="size-5" />
  ) : item.type === 'review.received' ? (
    <Star className="size-5" />
  ) : item.type === 'payment.received' ? (
    <Wallet className="size-5" />
  ) : item.type === 'payment.refunded' ? (
    <RotateCcw className="size-5" />
  ) : item.type === 'payment.voided' ? (
    <Ban className="size-5" />
  ) : item.type === 'payment.updated' ? (
    status === 'awaiting_review' ? (
      <Clock3 className="size-5" />
    ) : status === 'confirmed' ? (
      <BadgeCheck className="size-5" />
    ) : status === 'rejected' ? (
      <AlertCircle className="size-5" />
    ) : status === 'expired' ? (
      <TimerOff className="size-5" />
    ) : (
      <CreditCard className="size-5" />
    )
  ) : item.type === 'platform.announcement' ? (
    <AlertCircle className="size-5" />
  ) : (
    <RefreshCw className="size-5" />
  );
  const accent = item.type.startsWith('appointment.')
    ? 'border-white/10 bg-[#202020] text-zinc-200'
    : item.type === 'review.received'
      ? 'border-amber-400/25 bg-amber-400/10 text-amber-300'
      : item.type.startsWith('payment.')
        ? 'border-white/10 bg-[#202020] text-zinc-200'
        : item.type === 'platform.announcement'
          ? 'border-white/10 bg-[#202020] text-zinc-200'
          : 'border-[var(--border-subtle)] bg-[#202020] text-emerald-300';
  toast(title, {
    description,
    icon: (
      <span
        className={`grid size-9 shrink-0 place-items-center rounded-xl border ${accent}`}
      >
        {icon}
      </span>
    ),
    duration: 6200,
    action: {
      label: en ? 'Open' : 'Abrir',
      onClick: () => window.location.assign(destination(item)),
    },
    className: 'silentra-notification-toast',
  });
}

function category(
  type: DashboardNotificationType,
):
  | 'appointments'
  | 'reviews'
  | 'payments'
  | 'subscription'
  | 'billing'
  | 'announcements' {
  if (type.startsWith('appointment.') || type.startsWith('special_hour.'))
    return 'appointments';
  if (type === 'review.received') return 'reviews';
  if (type.startsWith('payment.')) return 'payments';
  if (type === 'billing.alert') return 'billing';
  if (type === 'platform.announcement') return 'announcements';
  return 'subscription';
}

function loadPreferences(userId: string): NotificationToastPreferences {
  try {
    const raw = window.localStorage.getItem(
      `silentra:notification-toasts:${userId}`,
    );
    const value = raw
      ? (JSON.parse(raw) as Partial<NotificationToastPreferences>)
      : {};
    return {
      enabled: typeof value.enabled === 'boolean' ? value.enabled : true,
      appointments:
        typeof value.appointments === 'boolean' ? value.appointments : true,
      reviews: typeof value.reviews === 'boolean' ? value.reviews : true,
      payments: typeof value.payments === 'boolean' ? value.payments : true,
      subscription:
        typeof value.subscription === 'boolean' ? value.subscription : true,
      billing: typeof value.billing === 'boolean' ? value.billing : true,
      announcements:
        typeof value.announcements === 'boolean' ? value.announcements : true,
    };
  } catch {
    return DEFAULT_TOAST_PREFERENCES;
  }
}

export function DashboardNotificationsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { locale } = useLanguage();
  const [userId, setUserId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<DashboardNotification[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toastPreferences, setToastPreferences] = useState(
    DEFAULT_TOAST_PREFERENCES,
  );
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshSequenceRef = useRef(0);
  const toastPreferencesRef = useRef(toastPreferences);
  const localeRef = useRef(locale);
  const hydratedRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    toastPreferencesRef.current = toastPreferences;
  }, [toastPreferences]);
  useEffect(() => {
    localeRef.current = locale;
  }, [locale]);

  const refresh = useCallback(
    async (options?: { notify?: boolean }) => {
      if (!userId) return;
      const requestId = ++refreshSequenceRef.current;
      const supabase = createClient();
      const [listResult, unreadResult] = await Promise.all([
        supabase
          .from('dashboard_notifications')
          .select('id,type,entity_id,metadata,created_at,read_at')
          .eq('recipient_user_id', userId)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(50),
        supabase
          .from('dashboard_notifications')
          .select('id', { count: 'exact', head: true })
          .eq('recipient_user_id', userId)
          .is('read_at', null),
      ]);
      if (requestId !== refreshSequenceRef.current) return;
      if (listResult.error) {
        console.error(
          '[DASHBOARD_NOTIFICATIONS_LOAD_FAILED]',
          listResult.error.message,
        );
        return;
      }
      if (unreadResult.error)
        console.error(
          '[DASHBOARD_NOTIFICATIONS_COUNT_FAILED]',
          unreadResult.error.message,
        );
      const next = (listResult.data ?? []) as DashboardNotification[];
      if (
        options?.notify &&
        hydratedRef.current &&
        toastPreferencesRef.current.enabled
      ) {
        const fresh = next
          .filter((item) => !seenIdsRef.current.has(item.id))
          .reverse();
        fresh.forEach((item) => seenIdsRef.current.add(item.id));
        for (const item of fresh.slice(-3)) {
          if (toastPreferencesRef.current[category(item.type)])
            presentToast(item, localeRef.current === 'en' ? 'en' : 'pt');
        }
      } else {
        next.forEach((item) => seenIdsRef.current.add(item.id));
      }
      hydratedRef.current = true;
      setNotifications(next);
      setHasMore(next.length === 50);
      setUnreadCount(unreadResult.count ?? 0);
    },
    [userId],
  );

  useEffect(() => {
    if (!userId) return;
    setToastPreferences(loadPreferences(userId));
    hydratedRef.current = false;
    seenIdsRef.current.clear();
  }, [userId]);

  const updateToastPreferences = useCallback(
    (patch: Partial<NotificationToastPreferences>) => {
      setToastPreferences((current) => {
        const next = { ...current, ...patch };
        if (userId) {
          try {
            window.localStorage.setItem(
              `silentra:notification-toasts:${userId}`,
              JSON.stringify(next),
            );
          } catch {
            /* Keep the current-session preference if storage is unavailable. */
          }
        }
        return next;
      });
    },
    [userId],
  );

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    void supabase.auth.getUser().then(({ data, error }) => {
      if (!active) return;
      if (error || !data.user) {
        setUserId(null);
        setNotifications([]);
        setUnreadCount(0);
        setLoading(false);
        return;
      }
      setUserId(data.user.id);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setLoading(true);
    void refresh().then(() => {
      if (active) setLoading(false);
    });
    const subscription = subscribeToDashboardNotifications({
      userId,
      onEvent: () => {
        if (!active) return;
        if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = setTimeout(() => {
          refreshTimerRef.current = null;
          if (active) void refresh({ notify: true });
        }, 180);
      },
      onStatus: (status) => {
        if (active && status === 'SUBSCRIBED') void refresh();
      },
    });
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
      document.removeEventListener('visibilitychange', handleVisibility);
      void subscription.unsubscribe();
    };
  }, [userId, refresh]);

  const loadMore = useCallback(async () => {
    if (!userId || !hasMore || loadingMore || notifications.length === 0)
      return;
    const oldest = notifications[notifications.length - 1];
    if (!oldest) return;
    setLoadingMore(true);
    const { data, error } = await createClient()
      .from('dashboard_notifications')
      .select('id,type,entity_id,metadata,created_at,read_at')
      .eq('recipient_user_id', userId)
      .or(
        `created_at.lt.${oldest.created_at},and(created_at.eq.${oldest.created_at},id.lt.${oldest.id})`,
      )
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(50);
    if (error) {
      console.error('[DASHBOARD_NOTIFICATIONS_MORE_FAILED]', error.message);
      setLoadingMore(false);
      return;
    }
    const nextPage = (data ?? []) as DashboardNotification[];
    setNotifications((current) => [...current, ...nextPage]);
    setHasMore(nextPage.length === 50);
    setLoadingMore(false);
  }, [userId, hasMore, loadingMore, notifications]);

  const markAsRead = useCallback(
    async (notificationId: string) => {
      if (!userId) return;
      const wasUnread = notifications.some(
        (item) => item.id === notificationId && item.read_at === null,
      );
      const readAt = new Date().toISOString();
      const { error } = await createClient()
        .from('dashboard_notifications')
        .update({ read_at: readAt })
        .eq('id', notificationId)
        .eq('recipient_user_id', userId);
      if (error) {
        console.error('[DASHBOARD_NOTIFICATION_READ_FAILED]', error.message);
        return;
      }
      setNotifications((current) =>
        current.map((item) =>
          item.id === notificationId ? { ...item, read_at: readAt } : item,
        ),
      );
      if (wasUnread) setUnreadCount((current) => Math.max(0, current - 1));
    },
    [userId, notifications],
  );

  const markAllAsRead = useCallback(async () => {
    if (!userId) return;
    const readAt = new Date().toISOString();
    const { error } = await createClient()
      .from('dashboard_notifications')
      .update({ read_at: readAt })
      .eq('recipient_user_id', userId)
      .is('read_at', null);
    if (error) {
      console.error('[DASHBOARD_NOTIFICATIONS_READ_ALL_FAILED]', error.message);
      return;
    }
    setNotifications((current) =>
      current.map((item) =>
        item.read_at ? item : { ...item, read_at: readAt },
      ),
    );
    setUnreadCount(0);
  }, [userId]);

  const refreshVisible = useCallback(() => refresh(), [refresh]);
  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      loading,
      loadingMore,
      hasMore,
      toastPreferences,
      updateToastPreferences,
      loadMore,
      refresh: refreshVisible,
      markAsRead,
      markAllAsRead,
    }),
    [
      notifications,
      unreadCount,
      loading,
      loadingMore,
      hasMore,
      toastPreferences,
      updateToastPreferences,
      loadMore,
      refreshVisible,
      markAsRead,
      markAllAsRead,
    ],
  );

  return (
    <DashboardNotificationsContext.Provider value={value}>
      {children}
    </DashboardNotificationsContext.Provider>
  );
}

export function useDashboardNotifications() {
  const context = useContext(DashboardNotificationsContext);
  if (!context)
    throw new Error(
      'useDashboardNotifications deve ser usado dentro do DashboardNotificationsProvider',
    );
  return context;
}
