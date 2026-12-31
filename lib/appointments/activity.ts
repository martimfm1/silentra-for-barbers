import type { createAdminClient } from '@/lib/supabase/admin';

type AdminClient = ReturnType<typeof createAdminClient>;

export type AppointmentActivityActor = 'staff' | 'customer' | 'system';

export type AppointmentActivityEvent =
  | 'created'
  | 'confirmed'
  | 'rescheduled'
  | 'cancelled'
  | 'completed'
  | 'corrected'
  | 'payment_reported'
  | 'notification_delivery';

export async function recordAppointmentActivity(
  admin: AdminClient,
  input: {
    barbershopId: string;
    appointmentId: string;
    event: AppointmentActivityEvent;
    actorType: AppointmentActivityActor;
    actorId?: string | null;
    actorName?: string | null;
    metadata?: Record<string, string | number | boolean | null>;
  },
): Promise<void> {
  try {
    const { error } = await admin.from('audit_logs').insert({
      action: `appointment.${input.event}`,
      entity_type: 'appointment',
      entity_id: input.appointmentId,
      barbershop_id: input.barbershopId,
      actor_id: input.actorId ?? null,
      actor_type: input.actorType,
      actor_name: input.actorName?.trim().slice(0, 120) || null,
      metadata: input.metadata ?? {},
    });

    if (error) {
      console.error('[APPOINTMENT_ACTIVITY_WRITE_FAILED]', {
        event: input.event,
        code: error.code ?? 'UNKNOWN',
      });
    }
  } catch (error) {
    // An audit outage must not turn a successfully changed booking into an API failure.
    console.error('[APPOINTMENT_ACTIVITY_WRITE_FAILED]', {
      event: input.event,
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
  }
}

export type AppointmentNotificationChannel = 'email' | 'push';
export type AppointmentNotificationStatus =
  | 'accepted'
  | 'failed'
  | 'partial'
  | 'no_recipient'
  | 'not_configured'
  | 'no_subscriptions'
  | 'deferred'
  | 'unknown';
export type AppointmentNotificationType =
  | 'booking_request'
  | 'mbway_payment_request'
  | 'mbway_payment_reported'
  | 'mbway_payment_reported_barber'
  | 'mbway_payment_expired'
  | 'booking_confirmation'
  | 'booking_cancellation'
  | 'booking_reschedule'
  | 'appointment_reminder'
  | 'manual_push';

export type CustomerWebPushDeliverySummary = {
  status: AppointmentNotificationStatus;
  attemptedCount: number;
  sentCount: number;
  failedCount: number;
  subscriptionCount: number | null;
  errorCode: string | null;
};

export function classifyEmailDelivery(result: {
  success: boolean;
  errorCode?: string;
}): 'accepted' | 'failed' | 'unknown' {
  if (result.success) return 'accepted';
  const errorCode = result.errorCode ?? '';
  const httpStatus = Number(
    /^RESEND_HTTP_([0-9]{3})$/.exec(errorCode)?.[1] ?? 0,
  );
  if (
    errorCode === 'RESEND_NETWORK_ERROR' ||
    errorCode === 'RESEND_IDEMPOTENCY_CONCURRENT' ||
    !errorCode ||
    httpStatus === 408 ||
    httpStatus >= 500
  ) {
    return 'unknown';
  }
  return 'failed';
}

export function summarizeCustomerWebPushDelivery(result: {
  sent: number;
  failed: number;
  configured: boolean;
  subscriptions: number | null;
  attempted: number;
  lookupFailed?: boolean;
}): CustomerWebPushDeliverySummary {
  const sentCount = Math.max(0, Number(result.sent) || 0);
  const failedCount = Math.max(0, Number(result.failed) || 0);
  const attemptedCount = Math.max(0, Number(result.attempted) || 0);
  let status: AppointmentNotificationStatus;

  if (!result.configured) status = 'not_configured';
  else if (result.lookupFailed) status = 'failed';
  else if (result.subscriptions === 0) status = 'no_subscriptions';
  else if (sentCount > 0 && failedCount > 0) status = 'partial';
  else if (sentCount > 0) status = 'accepted';
  else if (failedCount > 0) status = 'failed';
  else status = 'no_subscriptions';

  return {
    status,
    attemptedCount,
    sentCount,
    failedCount,
    subscriptionCount: result.subscriptions,
    errorCode: result.lookupFailed ? 'PUSH_SUBSCRIPTION_LOOKUP_FAILED' : null,
  };
}

export async function recordAppointmentNotificationDelivery(
  admin: AdminClient,
  input: {
    barbershopId: string;
    appointmentId: string;
    channel: AppointmentNotificationChannel;
    type: AppointmentNotificationType;
    status: AppointmentNotificationStatus;
    provider: 'resend' | 'web_push';
    attemptedCount?: number;
    sentCount?: number;
    failedCount?: number;
    subscriptionCount?: number | null;
    errorCode?: string | null;
  },
): Promise<void> {
  const safeErrorCode =
    input.errorCode && /^[A-Z0-9_]{1,80}$/.test(input.errorCode)
      ? input.errorCode
      : null;

  await recordAppointmentActivity(admin, {
    barbershopId: input.barbershopId,
    appointmentId: input.appointmentId,
    event: 'notification_delivery',
    actorType: 'system',
    metadata: {
      notificationChannel: input.channel,
      notificationType: input.type,
      notificationStatus: input.status,
      notificationProvider: input.provider,
      notificationAttemptedCount: Math.max(
        0,
        Number(input.attemptedCount ?? 0) || 0,
      ),
      notificationSentCount: Math.max(0, Number(input.sentCount ?? 0) || 0),
      notificationFailedCount: Math.max(0, Number(input.failedCount ?? 0) || 0),
      notificationSubscriptionCount:
        input.subscriptionCount === null ||
        input.subscriptionCount === undefined
          ? null
          : Math.max(0, Number(input.subscriptionCount) || 0),
      notificationErrorCode: safeErrorCode,
      notificationAt: new Date().toISOString(),
    },
  });
}

export function unknownCustomerWebPushDelivery(): CustomerWebPushDeliverySummary {
  return {
    status: 'unknown',
    attemptedCount: 0,
    sentCount: 0,
    failedCount: 0,
    subscriptionCount: null,
    errorCode: 'PUSH_DELIVERY_OUTCOME_UNKNOWN',
  };
}

export function noRecipientCustomerWebPushDelivery(): CustomerWebPushDeliverySummary {
  return {
    status: 'no_recipient',
    attemptedCount: 0,
    sentCount: 0,
    failedCount: 0,
    subscriptionCount: null,
    errorCode: null,
  };
}
