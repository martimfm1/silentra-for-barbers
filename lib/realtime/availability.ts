'use client';

import type { RealtimeChannel } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { getBarbershopAvailabilityTopic } from './topics';

export type AvailabilityRealtimeEvent = {
  changedAt: string;
};

type SubscribeOptions = {
  barbershopId: string;
  onEvent: (event: AvailabilityRealtimeEvent) => void;
  onStatus?: (status: string, error?: Error) => void;
};

function isAvailabilityRealtimeEvent(
  value: unknown,
): value is AvailabilityRealtimeEvent {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const payload = value as Record<string, unknown>;
  const allowedKeys = new Set(['changedAt', 'id']);
  if (Object.keys(payload).some((key) => !allowedKeys.has(key))) return false;

  // Supabase Realtime currently adds the internal realtime.messages.id to
  // the received payload for database Broadcasts. It is not an appointment
  // ID and is stripped before the event reaches UI callbacks.
  if (
    payload.id !== undefined &&
    (typeof payload.id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.id))
  ) {
    return false;
  }

  return (
    typeof payload.changedAt === 'string' &&
    Number.isFinite(Date.parse(payload.changedAt))
  );
}

/**
 * Subscribe to a read-only availability invalidation topic.
 *
 * Anonymous booking clients use a private channel with a narrowly scoped
 * SELECT policy for active public shops. They receive no appointment IDs or
 * customer data and have no INSERT policy to publish forged events.
 */
export function subscribeToBarbershopAvailabilityChanges({
  barbershopId,
  onEvent,
  onStatus,
}: SubscribeOptions): {
  channel: RealtimeChannel;
  unsubscribe: () => Promise<void>;
} {
  const supabase = createClient();
  let disposed = false;
  const channel = supabase
    .channel(getBarbershopAvailabilityTopic(barbershopId), {
      config: { private: true },
    })
    .on('broadcast', { event: 'availability.changed' }, (message) => {
      if (!isAvailabilityRealtimeEvent(message.payload)) return;
      const payload = message.payload as AvailabilityRealtimeEvent;
      onEvent({ changedAt: payload.changedAt });
    });

  // Private Broadcast authorization is evaluated when joining the channel.
  // Initialize the Realtime JWT explicitly first, including for anonymous
  // booking clients that have no persisted Supabase Auth session.
  void supabase.realtime
    .setAuth()
    .then(() => {
      if (disposed) return;
      channel.subscribe((status, error) => {
        onStatus?.(status, error instanceof Error ? error : undefined);
      });
    })
    .catch((error: unknown) => {
      if (disposed) return;
      onStatus?.(
        'CHANNEL_ERROR',
        error instanceof Error ? error : new Error('Realtime authorization setup failed.'),
      );
    });

  return {
    channel,
    unsubscribe: async () => {
      disposed = true;
      await supabase.removeChannel(channel);
    },
  };
}
