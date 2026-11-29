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
import { createClient } from '@/lib/supabase/client';
import { subscribeToDashboardNotifications } from '@/lib/realtime/notifications';

export type DashboardNotificationType =
  | 'appointment.created'
  | 'appointment.cancelled'
  | 'appointment.rescheduled'
  | 'review.received'
  | 'payment.received'
  | 'payment.refunded'
  | 'payment.voided'
  | 'payment.updated'
  | 'subscription.updated';

export type DashboardNotification = {
  id: string;
  type: DashboardNotificationType;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  read_at: string | null;
};

type DashboardNotificationsContextValue = {
  notifications: DashboardNotification[];
  unreadCount: number;
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  loadMore: () => Promise<void>;
  refresh: () => Promise<void>;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
};

const DashboardNotificationsContext =
  createContext<DashboardNotificationsContextValue | null>(null);

export function DashboardNotificationsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [userId, setUserId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<DashboardNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) return;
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

    if (listResult.error) {
      console.error(
        '[DASHBOARD_NOTIFICATIONS_LOAD_FAILED]',
        listResult.error.message,
      );
      return;
    }
    if (unreadResult.error) {
      console.error(
        '[DASHBOARD_NOTIFICATIONS_COUNT_FAILED]',
        unreadResult.error.message,
      );
    }

    setNotifications((listResult.data ?? []) as DashboardNotification[]);
    setHasMore((listResult.data?.length ?? 0) === 50);
    setUnreadCount(unreadResult.count ?? 0);
  }, [userId]);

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

    const load = async () => {
      if (!active) return;
      await refresh();
      if (active) setLoading(false);
    };

    void load();
    const subscription = subscribeToDashboardNotifications({
      userId,
      onEvent: () => {
        if (!active) return;
        if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = setTimeout(() => {
          refreshTimerRef.current = null;
          if (active) void refresh();
        }, 120);
      },
      onStatus: (status) => {
        if (active && status === 'SUBSCRIBED') void refresh();
      },
    });

    const handleFocus = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', handleFocus);

    return () => {
      active = false;
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
      document.removeEventListener('visibilitychange', handleFocus);
      void subscription.unsubscribe();
    };
  }, [userId, refresh]);

  const loadMore = useCallback(async () => {
    if (!userId || !hasMore || loadingMore || notifications.length === 0) return;
    const oldest = notifications[notifications.length - 1];
    if (!oldest) return;

    setLoadingMore(true);
    const supabase = createClient();
    const { data, error } = await supabase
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
        (notification) =>
          notification.id === notificationId && notification.read_at === null,
      );
      const readAt = new Date().toISOString();
      const supabase = createClient();
      const { error } = await supabase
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
    const supabase = createClient();
    const { error } = await supabase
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

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      loading,
      loadingMore,
      hasMore,
      loadMore,
      refresh,
      markAsRead,
      markAllAsRead,
    }),
    [notifications, unreadCount, loading, loadingMore, hasMore, loadMore, refresh, markAsRead, markAllAsRead],
  );

  return (
    <DashboardNotificationsContext.Provider value={value}>
      {children}
    </DashboardNotificationsContext.Provider>
  );
}

export function useDashboardNotifications() {
  const context = useContext(DashboardNotificationsContext);
  if (!context) {
    throw new Error(
      'useDashboardNotifications deve ser usado dentro do DashboardNotificationsProvider',
    );
  }
  return context;
}
