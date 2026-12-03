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

  // Supabase Realtime adds its internal realtime.messages.id to database
  // Broadcast payloads. This is not an appointment ID and is stripped before
  // the event reaches UI callbacks.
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
 * Subscribe to a public, read-only-in-effect availability invalidation topic.
 *
 * Customer booking does not require an account, so the topic must be public:
 * Supabase private Broadcast channels require an authenticated identity and
 * cannot deliver to anonymous booking visitors. The only server-originated
 * payload is a timestamp hint; clients always refetch authoritative slots
 * from the booking API. Forged/replayed hints cannot create or change bookings.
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
  const channel = supabase
    .channel(getBarbershopAvailabilityTopic(barbershopId), {
      config: { private: false },
    })
    .on('broadcast', { event: 'availability.changed' }, (message) => {
      if (!isAvailabilityRealtimeEvent(message.payload)) return;
      const payload = message.payload as AvailabilityRealtimeEvent;
      onEvent({ changedAt: payload.changedAt });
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
