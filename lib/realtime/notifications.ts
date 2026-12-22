'use client';

import type { RealtimeChannel } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';

export type DashboardNotificationRealtimeEvent = {
  notificationId: string;
  type: string;
  entityId: string | null;
  createdAt: string;
  readAt?: string | null;
};

type SubscribeOptions = {
  userId: string;
  onEvent: (event: DashboardNotificationRealtimeEvent) => void;
  onStatus?: (status: string, error?: Error) => void;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isNotificationEvent(
  value: unknown,
): value is DashboardNotificationRealtimeEvent {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const payload = value as Record<string, unknown>;
  return (
    typeof payload.notificationId === 'string' &&
    UUID_PATTERN.test(payload.notificationId) &&
    typeof payload.type === 'string' &&
    (payload.entityId === null ||
      (typeof payload.entityId === 'string' &&
        UUID_PATTERN.test(payload.entityId))) &&
    typeof payload.createdAt === 'string' &&
    Number.isFinite(Date.parse(payload.createdAt)) &&
    (payload.readAt === undefined ||
      payload.readAt === null ||
      (typeof payload.readAt === 'string' &&
        Number.isFinite(Date.parse(payload.readAt))))
  );
}

export function subscribeToDashboardNotifications({
  userId,
  onEvent,
  onStatus,
}: SubscribeOptions): {
  channel: RealtimeChannel;
  unsubscribe: () => Promise<void>;
} {
  if (!UUID_PATTERN.test(userId)) {
    throw new Error('Invalid notification recipient id.');
  }

  const supabase = createClient();
  const channel = supabase
    .channel(`user:${userId}:notifications`, {
      config: { private: true },
    })
    .on('broadcast', { event: 'notification.created' }, (message) => {
      if (!isNotificationEvent(message.payload)) return;
      onEvent(message.payload);
    })
    .on('broadcast', { event: 'notification.read' }, (message) => {
      if (!isNotificationEvent(message.payload)) return;
      onEvent(message.payload);
    })
    .subscribe((status, error) => {
      onStatus?.(status, error instanceof Error ? error : undefined);
    });

  return {
    channel,
    unsubscribe: async () => {
      await supabase.removeChannel(channel);
    },
  };
}
