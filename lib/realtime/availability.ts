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
  const channel = supabase
    .channel(getBarbershopAvailabilityTopic(barbershopId), {
      config: { private: true },
    })
    .on('broadcast', { event: 'availability.changed' }, (message) => {
      if (!isAvailabilityRealtimeEvent(message.payload)) return;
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
