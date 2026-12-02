'use client';

import type { RealtimeChannel } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { getBarbershopAppointmentsTopic } from './topics';

export type AppointmentRealtimeOperation = 'INSERT' | 'UPDATE' | 'DELETE';

export type AppointmentRealtimeEvent = {
  appointmentId: string;
  operation: AppointmentRealtimeOperation;
  occurredAt: string;
};

type SubscribeOptions = {
  barbershopId: string;
  onEvent: (event: AppointmentRealtimeEvent) => void;
  onStatus?: (status: string, error?: Error) => void;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isAppointmentRealtimeEvent(value: unknown): value is AppointmentRealtimeEvent {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;

  const payload = value as Record<string, unknown>;
  return (
    typeof payload.appointmentId === 'string' &&
    UUID_PATTERN.test(payload.appointmentId) &&
    (payload.operation === 'INSERT' ||
      payload.operation === 'UPDATE' ||
      payload.operation === 'DELETE') &&
    typeof payload.occurredAt === 'string' &&
    Number.isFinite(Date.parse(payload.occurredAt))
  );
}

/**
 * Subscribe to minimal appointment invalidation events for one tenant.
 *
 * The database remains the source of truth: consumers should refetch their
 * authorized data after receiving an event instead of trusting event payloads
 * as complete appointment records.
 *
 * This helper intentionally uses a private channel. The matching
 * realtime.messages RLS policy and database broadcaster are included in the
 * same migration as this feature and must be deployed with the consumer.
 */
export function subscribeToBarbershopAppointmentChanges({
  barbershopId,
  onEvent,
  onStatus,
}: SubscribeOptions): {
  channel: RealtimeChannel;
  unsubscribe: () => Promise<void>;
} {
  const supabase = createClient();
  const channel = supabase
    .channel(getBarbershopAppointmentsTopic(barbershopId), {
      config: { private: true },
    })
    .on('broadcast', { event: 'appointment.changed' }, (message) => {
      if (!isAppointmentRealtimeEvent(message.payload)) return;
      // Supabase may add transport envelope metadata; expose only the
      // validated application fields to dashboard consumers.
      onEvent({
        appointmentId: message.payload.appointmentId,
        operation: message.payload.operation,
        occurredAt: message.payload.occurredAt,
      });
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
