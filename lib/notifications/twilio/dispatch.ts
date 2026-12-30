import 'server-only';

import { createHash } from 'node:crypto';
import { BOOKING_POLICY_VERSION } from '@/lib/legal/additional-policies';
import type { createAdminClient } from '@/lib/supabase/admin';
import {
  recordAppointmentNotificationDelivery,
  type AppointmentNotificationType,
} from '@/lib/appointments/activity';
import {
  areTwilioNotificationsEnabled,
  getTwilioNotificationsConfiguration,
  getTwilioStatusCallbackBase,
} from '@/lib/notifications/twilio/config';
import {
  asTwilioSubaccountCredentials,
  resolveTwilioSender,
} from '@/lib/notifications/twilio/sender';
import {
  sendTwilioSms,
  sendTwilioWhatsAppTemplate,
  type TwilioDeliveryResult,
} from '@/lib/notifications/providers/twilio';
import { countSmsSegments } from '@/lib/notifications/twilio/sms-segments';

type AdminClient = ReturnType<typeof createAdminClient>;

export type AppointmentWhatsAppTemplate =
  | 'booking_confirmation'
  | 'booking_request'
  | 'reminder_24h'
  | 'reminder_2h'
  | 'cancellation'
  | 'rescheduled';

function getAppointmentNotificationType(
  template: AppointmentWhatsAppTemplate,
): AppointmentNotificationType {
  switch (template) {
    case 'booking_request':
      return 'booking_request';
    case 'booking_confirmation':
      return 'booking_confirmation';
    case 'cancellation':
      return 'booking_cancellation';
    case 'rescheduled':
      return 'booking_reschedule';
    case 'reminder_24h':
    case 'reminder_2h':
      return 'appointment_reminder';
  }
}

export type AppointmentWhatsAppDispatchResult =
  | {
      status:
        | 'disabled'
        | 'not_configured'
        | 'consent_required'
        | 'duplicate'
        | 'sent'
        | 'unknown'
        | 'sms_fallback_sent'
        | 'sms_fallback_blocked';
    };

async function hasCurrentBookingCommunicationConsent(
  admin: AdminClient,
  barbershopId: string,
  appointmentId: string,
): Promise<boolean> {
  const { data, error } = await admin
    .from('audit_logs')
    .select('metadata')
    .eq('barbershop_id', barbershopId)
    .eq('entity_type', 'appointment')
    .eq('entity_id', appointmentId)
    .eq('action', 'appointment.created')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error('Could not verify the booking communication consent.');
  }
  if (!data?.metadata || typeof data.metadata !== 'object' || Array.isArray(data.metadata)) {
    return false;
  }

  const metadata = data.metadata as Record<string, unknown>;
  return (
    metadata.bookingTermsAccepted === true &&
    metadata.bookingTermsVersion === BOOKING_POLICY_VERSION &&
    typeof metadata.bookingTermsAcceptedAt === 'string' &&
    metadata.bookingTermsAcceptedAt.length > 0
  );
}

function getCentralTemplateContentSid(
  template: AppointmentWhatsAppTemplate,
  language: 'pt' | 'en',
) {
  const names: Record<AppointmentWhatsAppTemplate, string> = {
    booking_confirmation: 'BOOKING_CONFIRMATION',
    booking_request: 'BOOKING_REQUEST',
    reminder_24h: 'REMINDER_24H',
    reminder_2h: 'REMINDER_2H',
    cancellation: 'CANCELLATION',
    rescheduled: 'RESCHEDULED',
  };
  const key =
    `TWILIO_WHATSAPP_TEMPLATE_${names[template]}_${language.toUpperCase()}` as keyof NodeJS.ProcessEnv;
  return process.env[key]?.trim() || null;
}

function statusCallbackUrl(notificationId: string): string {
  const url = new URL(getTwilioStatusCallbackBase());
  url.searchParams.set('notification_id', notificationId);
  return url.toString();
}

function isE164(value: string) {
  return /^\+[1-9]\d{6,14}$/.test(value);
}

async function createMessageRecord(input: {
  admin: AdminClient;
  barbershopId: string;
  appointmentId: string;
  channel: 'whatsapp' | 'sms';
  idempotencyKey: string;
  templateKey?: string;
  templateLanguage?: 'pt' | 'en';
  templateContentSid?: string | null;
  senderMode: 'central' | 'custom';
  senderAccountSid: string;
  segmentCount?: number;
}) {
  const { data, error } = await input.admin
    .from('notification_messages')
    .insert({
      barbershop_id: input.barbershopId,
      appointment_id: input.appointmentId,
      channel: input.channel,
      idempotency_key: input.idempotencyKey,
      template_key: input.templateKey ?? null,
      template_language: input.templateLanguage ?? 'pt',
      booking_terms_version: BOOKING_POLICY_VERSION,
      template_content_sid: input.templateContentSid ?? null,
      sender_mode: input.senderMode,
      sender_account_sid: input.senderAccountSid,
      segment_count: input.segmentCount ?? 0,
      status: 'queued',
    })
    .select('id')
    .maybeSingle();

  if (!error && data?.id) return { id: String(data.id), duplicate: false };
  if (error?.code !== '23505') {
    throw new Error('Could not create the notification delivery record.');
  }

  const { data: existing, error: existingError } = await input.admin
    .from('notification_messages')
    .select('id')
    .eq('barbershop_id', input.barbershopId)
    .eq('channel', input.channel)
    .eq('idempotency_key', input.idempotencyKey)
    .maybeSingle();
  if (existingError || !existing?.id) {
    throw new Error('Could not resolve the existing notification delivery record.');
  }
  return { id: String(existing.id), duplicate: true };
}

async function updateMessageRecord(
  admin: AdminClient,
  id: string,
  result: TwilioDeliveryResult,
  audit: {
    barbershopId: string;
    appointmentId: string;
    channel: 'whatsapp' | 'sms';
    type: AppointmentNotificationType;
  },
  segmentCount = 0,
) {
  const now = new Date().toISOString();
  const status =
    result.status === 'accepted'
      ? 'accepted'
      : result.status === 'unknown'
        ? 'unknown'
        : 'failed';
  const { error } = await admin
    .from('notification_messages')
    .update({
      status,
      provider_message_sid:
        result.status === 'accepted' ? result.messageSid : null,
      error_code:
        'errorCode' in result ? result.errorCode.slice(0, 80) : null,
      segment_count: segmentCount,
      accepted_at: result.status === 'accepted' ? now : null,
      last_status_at: now,
      updated_at: now,
    })
    .eq('id', id)
    .eq('status', 'queued');
  if (error) {
    throw new Error('Could not update the notification delivery record.');
  }

  await recordAppointmentNotificationDelivery(admin, {
    barbershopId: audit.barbershopId,
    appointmentId: audit.appointmentId,
    channel: audit.channel,
    type: audit.type,
    provider: 'twilio',
    status:
      result.status === 'accepted'
        ? 'accepted'
        : result.status === 'unknown'
          ? 'unknown'
          : 'failed',
    attemptedCount: 1,
    sentCount: result.status === 'accepted' ? 1 : 0,
    failedCount: result.status === 'rejected' ? 1 : 0,
    errorCode: 'errorCode' in result ? result.errorCode : null,
  });
}

function resolveSmsFallbackSender(
  whatsappSender: NonNullable<Awaited<ReturnType<typeof resolveTwilioSender>>>,
) {
  if (whatsappSender.smsFrom || whatsappSender.smsMessagingServiceSid) {
    return whatsappSender;
  }

  const central = getTwilioNotificationsConfiguration();
  if (
    central.accountSid &&
    central.authToken &&
    (central.smsFrom || central.smsMessagingServiceSid)
  ) {
    return {
      mode: 'central' as const,
      accountSid: central.accountSid,
      authToken: central.authToken,
      whatsappFrom: central.whatsappFrom,
      whatsappTemplates: {},
      smsFrom: central.smsFrom,
      smsMessagingServiceSid: central.smsMessagingServiceSid,
    };
  }

  return whatsappSender;
}

export async function sendSmsFallback(input: {
  admin: AdminClient;
  barbershopId: string;
  appointmentId: string;
  phone: string;
  body: string;
  idempotencyKey: string;
  template: AppointmentWhatsAppTemplate;
  language: 'pt' | 'en';
  sender: NonNullable<Awaited<ReturnType<typeof resolveTwilioSender>>>;
}): Promise<AppointmentWhatsAppDispatchResult> {
  if (!areTwilioNotificationsEnabled()) return { status: 'disabled' };
  const { data: plan, error: planError } = await input.admin.rpc(
    'get_effective_billing_plan_for_barbershop',
    { p_barbershop_id: input.barbershopId },
  );
  if (planError || plan !== 'pro') return { status: 'sms_fallback_blocked' };

  const smsSender = resolveSmsFallbackSender(input.sender);
  const segments = countSmsSegments(input.body);
  if (segments < 1 || segments > 100) {
    return { status: 'sms_fallback_blocked' };
  }

  // Credit-ledger RPC references are bounded to 160 chars. Hash the stable
  // booking event key so even long reschedule identifiers remain valid.
  const smsKey = `sms:${createHash('sha256')
    .update(`${input.barbershopId}:${input.idempotencyKey}`)
    .digest('hex')}`;
  const message = await createMessageRecord({
    admin: input.admin,
    barbershopId: input.barbershopId,
    appointmentId: input.appointmentId,
    channel: 'sms',
    idempotencyKey: smsKey,
    templateKey: input.template,
    templateLanguage: input.language,
    senderMode: smsSender.mode,
    senderAccountSid: smsSender.accountSid,
    segmentCount: segments,
  });
  if (message.duplicate) {
    return { status: 'duplicate' };
  }

  const { data: creditRows, error: creditError } = await input.admin.rpc(
    'consume_notification_sms_credits',
    {
      p_barbershop_id: input.barbershopId,
      p_segments: segments,
      p_idempotency_key: smsKey,
    },
  );
  if (creditError) throw new Error('Could not reserve SMS credits.');
  const credit = Array.isArray(creditRows) ? creditRows[0] : creditRows;
  if (!credit || credit.consumed !== true) {
    await input.admin
      .from('notification_messages')
      .update({
        status: 'failed',
        error_code: 'SMS_CREDITS_EXHAUSTED',
        last_status_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', message.id);
    return { status: 'sms_fallback_blocked' };
  }

  const callback = statusCallbackUrl(message.id);
  const credentials = asTwilioSubaccountCredentials(smsSender);
  const result = await sendTwilioSms({
    to: input.phone,
    body: input.body,
    from: smsSender.smsFrom ?? undefined,
    messagingServiceSid: smsSender.smsMessagingServiceSid ?? undefined,
    subaccount: credentials,
    statusCallback: callback,
  });
  await updateMessageRecord(
    input.admin,
    message.id,
    result,
    {
      barbershopId: input.barbershopId,
      appointmentId: input.appointmentId,
      channel: 'sms',
      type: getAppointmentNotificationType(input.template),
    },
    segments,
  );

  if (
    result.status === 'rejected' ||
    result.status === 'not_configured' ||
    result.status === 'disabled'
  ) {
    const { error } = await input.admin.rpc('refund_notification_sms_credits', {
      p_barbershop_id: input.barbershopId,
      p_idempotency_key: smsKey,
    });
    if (error) throw new Error('Could not refund rejected SMS credits.');
    return { status: 'sms_fallback_blocked' };
  }

  if (result.status === 'accepted') return { status: 'sms_fallback_sent' };
  return { status: 'unknown' };
}

/**
 * Sends an approved WhatsApp Utility template. A definite WhatsApp rejection
 * may fall back to SMS, but only Pro shops with available SMS credits qualify.
 * Network-ambiguous outcomes never trigger SMS, avoiding duplicate delivery.
 */
export async function dispatchAppointmentWhatsApp(input: {
  admin: AdminClient;
  barbershopId: string;
  appointmentId: string;
  phone: string | null | undefined;
  template: AppointmentWhatsAppTemplate;
  language: 'pt' | 'en';
  templateVariables: Record<string, string>;
  smsFallbackBody: string;
  idempotencyKey: string;
}): Promise<AppointmentWhatsAppDispatchResult> {
  if (!areTwilioNotificationsEnabled()) return { status: 'disabled' };
  if (
    !(await hasCurrentBookingCommunicationConsent(
      input.admin,
      input.barbershopId,
      input.appointmentId,
    ))
  ) {
    return { status: 'consent_required' };
  }

  const phone = input.phone?.trim() ?? '';
  if (!isE164(phone)) return { status: 'not_configured' };

  const sender = await resolveTwilioSender(input.admin, input.barbershopId);
  if (!sender || !sender.whatsappFrom) return { status: 'not_configured' };

  const contentSid =
    sender.mode === 'custom'
      ? sender.whatsappTemplates[`${input.template}_${input.language}`] ?? null
      : getCentralTemplateContentSid(input.template, input.language);

  if (!contentSid || !/^HX[a-f0-9]{32}$/i.test(contentSid)) {
    // A missing/unfinished WhatsApp template is a configuration problem, not
    // a delivery failure. Never silently turn it into a billable SMS.
    return { status: 'not_configured' };
  }

  const message = await createMessageRecord({
    admin: input.admin,
    barbershopId: input.barbershopId,
    appointmentId: input.appointmentId,
    channel: 'whatsapp',
    idempotencyKey: input.idempotencyKey,
    templateKey: input.template,
    templateLanguage: input.language,
    templateContentSid: contentSid,
    senderMode: sender.mode,
    senderAccountSid: sender.accountSid,
  });
  if (message.duplicate) return { status: 'duplicate' };

  const result = await sendTwilioWhatsAppTemplate({
    to: phone,
    contentSid,
    contentVariables: input.templateVariables,
    from: sender.whatsappFrom ?? undefined,
    subaccount: asTwilioSubaccountCredentials(sender),
    statusCallback: statusCallbackUrl(message.id),
  });
  await updateMessageRecord(
    input.admin,
    message.id,
    result,
    {
      barbershopId: input.barbershopId,
      appointmentId: input.appointmentId,
      channel: 'whatsapp',
      type: getAppointmentNotificationType(input.template),
    },
  );

  if (result.status === 'accepted') return { status: 'sent' };
  if (result.status === 'unknown') return { status: 'unknown' };

  return sendSmsFallback({
    admin: input.admin,
    barbershopId: input.barbershopId,
    appointmentId: input.appointmentId,
    phone,
    body: input.smsFallbackBody,
    idempotencyKey: input.idempotencyKey,
    template: input.template,
    language: input.language,
    sender,
  });
}
