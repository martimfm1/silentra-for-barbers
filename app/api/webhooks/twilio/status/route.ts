import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  resolveTwilioAuthTokenForAccount,
  resolveTwilioSender,
} from '@/lib/notifications/twilio/sender';
import {
  sendSmsFallback,
  type AppointmentWhatsAppTemplate,
} from '@/lib/notifications/twilio/dispatch';
import { areTwilioNotificationsEnabled } from '@/lib/notifications/twilio/config';
import { BOOKING_POLICY_VERSION } from '@/lib/legal/additional-policies';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACCOUNT_SID_PATTERN = /^AC[0-9a-f]{32}$/i;
const MESSAGE_SID_PATTERN = /^(SM|MM)[0-9a-f]{32}$/i;

function verifyTwilioSignature(
  url: string,
  params: URLSearchParams,
  authToken: string,
  signature: string,
) {
  const keys = [...new Set([...params.keys()])].sort();
  let payload = url;
  for (const key of keys) {
    const values = params.getAll(key).sort();
    for (const value of values) payload += key + value;
  }

  const expected = createHmac('sha1', authToken)
    .update(payload, 'utf8')
    .digest('base64');
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(signature);
  return (
    expectedBuffer.length === suppliedBuffer.length &&
    timingSafeEqual(expectedBuffer, suppliedBuffer)
  );
}

function statusRank(status: string): number {
  switch (status) {
    case 'queued':
    case 'unknown':
      return 0;
    case 'sent':
      return 1;
    case 'undelivered':
    case 'failed':
    case 'cancelled':
      return 2;
    case 'delivered':
      return 3;
    case 'read':
      return 4;
    default:
      return 0;
  }
}

function mapProviderStatus(
  status: string,
):
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'undelivered'
  | 'failed'
  | 'cancelled'
  | 'unknown' {
  switch (status.toLowerCase()) {
    case 'accepted':
    case 'queued':
    case 'sending':
      return 'queued';
    case 'sent':
      return 'sent';
    case 'delivered':
      return 'delivered';
    case 'read':
      return 'read';
    case 'undelivered':
      return 'undelivered';
    case 'failed':
      return 'failed';
    case 'canceled':
    case 'cancelled':
      return 'cancelled';
    default:
      return 'unknown';
  }
}

async function POST__unobserved(request: Request) {
  try {
    const contentType = request.headers.get('content-type')?.toLowerCase() ?? '';
    if (!contentType.includes('application/x-www-form-urlencoded')) {
      return NextResponse.json({ ok: false }, { status: 415 });
    }

    const rawBody = await request.text();
    if (rawBody.length > 32_000) {
      return NextResponse.json({ ok: false }, { status: 413 });
    }

    const params = new URLSearchParams(rawBody);
    const signature = request.headers.get('x-twilio-signature') ?? '';
    const notificationId = new URL(request.url).searchParams.get('notification_id') ?? '';
    const accountSid = params.get('AccountSid') ?? '';
    const messageSid = params.get('MessageSid') ?? '';
    const providerStatus = params.get('MessageStatus') ?? params.get('SmsStatus') ?? '';

    if (
      !UUID_PATTERN.test(notificationId) ||
      !ACCOUNT_SID_PATTERN.test(accountSid) ||
      !MESSAGE_SID_PATTERN.test(messageSid) ||
      !providerStatus ||
      !signature
    ) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const admin = createAdminClient();
    const authToken = await resolveTwilioAuthTokenForAccount(admin, accountSid);
    if (
      !authToken ||
      !verifyTwilioSignature(request.url, params, authToken, signature)
    ) {
      return NextResponse.json({ ok: false }, { status: 403 });
    }

    const { data: message, error: lookupError } = await admin
      .from('notification_messages')
      .select('id,barbershop_id,appointment_id,channel,idempotency_key,template_key,template_language,booking_terms_version,sender_account_sid,provider_message_sid,sms_fallback_attempted_at,status')
      .eq('id', notificationId)
      .eq('sender_account_sid', accountSid)
      .maybeSingle();

    if (lookupError) {
      return NextResponse.json({ ok: false }, { status: 503 });
    }
    if (!message) {
      return NextResponse.json({ ok: false }, { status: 404 });
    }
    if (message.provider_message_sid && message.provider_message_sid !== messageSid) {
      return NextResponse.json({ ok: false }, { status: 409 });
    }

    const normalizedStatus = mapProviderStatus(providerStatus);
    const errorCodeRaw = params.get('ErrorCode') ?? '';
    const errorCode = /^[0-9]{1,12}$/.test(errorCodeRaw) ? errorCodeRaw : null;
    const occurredAt =
      params.get('DateUpdated') ??
      params.get('RawDlrDoneDate') ??
      new Date().toISOString();
    const fingerprint = createHash('sha256')
      .update(
        [
          messageSid,
          providerStatus.toLowerCase(),
          errorCode ?? '',
          occurredAt,
        ].join(':'),
      )
      .digest('hex');

    const now = new Date().toISOString();
    const shouldAdvanceStatus =
      statusRank(normalizedStatus) >= statusRank(String(message.status ?? 'queued'));
    let statusAdvanced = false;

    if (shouldAdvanceStatus) {
      const { data: updatedMessage, error: updateError } = await admin
        .from('notification_messages')
        .update({
          provider_message_sid: messageSid,
          status: normalizedStatus,
          error_code: errorCode,
          ...(normalizedStatus === 'delivered' || normalizedStatus === 'read'
            ? { delivered_at: now }
            : {}),
          last_status_at: now,
          updated_at: now,
        })
        .eq('id', notificationId)
        .eq('sender_account_sid', accountSid)
        .eq('status', String(message.status ?? 'queued'))
        .select('id')
        .maybeSingle();

      if (updateError) {
        return NextResponse.json({ ok: false }, { status: 503 });
      }
      statusAdvanced = Boolean(updatedMessage?.id);
    }

    // Final WhatsApp delivery failures can use the Pro SMS fallback. Claim the
    // fallback atomically before making the external request so duplicate
    // Twilio callbacks can never send the same SMS twice.
    if (
      areTwilioNotificationsEnabled() &&
      statusAdvanced &&
      message.booking_terms_version === BOOKING_POLICY_VERSION &&
      message.channel === 'whatsapp' &&
      (normalizedStatus === 'undelivered' || normalizedStatus === 'failed') &&
      !message.sms_fallback_attempted_at
    ) {
      const { data: fallbackClaim, error: fallbackClaimError } = await admin
        .from('notification_messages')
        .update({ sms_fallback_attempted_at: now, updated_at: now })
        .eq('id', message.id)
        .is('sms_fallback_attempted_at', null)
        .select('id')
        .maybeSingle();

      if (fallbackClaimError) {
        return NextResponse.json({ ok: false }, { status: 503 });
      }

      if (fallbackClaim) {
        try {
          if (!message.appointment_id) {
            throw new Error('TWILIO_FALLBACK_APPOINTMENT_MISSING');
          }

          const { data: appointment, error: appointmentError } = await admin
            .from('appointments')
            .select(
              'id,barbershop_id,client_id,manual_phone,manual_name,date_hour,service_id,professional_id,status,services(name),professionals(name)',
            )
            .eq('id', message.appointment_id)
            .eq('barbershop_id', message.barbershop_id)
            .maybeSingle();

          if (appointmentError) throw appointmentError;
          if (!appointment) throw new Error('TWILIO_FALLBACK_APPOINTMENT_NOT_FOUND');

          const [
            { data: shop, error: shopError },
            { data: client, error: clientError },
          ] = await Promise.all([
            admin
              .from('barbershops')
              .select('name,address,default_language')
              .eq('id', message.barbershop_id)
              .maybeSingle(),
            appointment.client_id
              ? admin
                  .from('users')
                  .select('name_complete,num_phone')
                  .eq('id', appointment.client_id)
                  .eq('barbershop_id', message.barbershop_id)
                  .maybeSingle()
              : Promise.resolve({ data: null, error: null }),
          ]);
          if (shopError || clientError) throw shopError ?? clientError;

          const recipientPhone =
            appointment.manual_phone?.trim() || client?.num_phone?.trim() || '';
          if (recipientPhone) {
            const language = message.template_language === 'en' ? 'en' : 'pt';
            const shopName = shop?.name?.trim() || 'Silentra';
            const service = Array.isArray(appointment.services)
              ? appointment.services[0]
              : appointment.services;
            const serviceName = service?.name?.trim() || 'Marcação';
            const date = new Intl.DateTimeFormat(
              language === 'en' ? 'en-GB' : 'pt-PT',
              { timeZone: 'Europe/Lisbon', dateStyle: 'medium' },
            ).format(new Date(appointment.date_hour));
            const time = new Intl.DateTimeFormat(
              language === 'en' ? 'en-GB' : 'pt-PT',
              {
                timeZone: 'Europe/Lisbon',
                hour: '2-digit',
                minute: '2-digit',
                hourCycle: 'h23',
              },
            ).format(new Date(appointment.date_hour));

            const shopMessage =
              message.template_key === 'booking_confirmation'
                ? language === 'en'
                  ? `Your appointment at ${shopName} is confirmed: ${serviceName}, ${date} at ${time}.`
                  : `A tua marcação na ${shopName} foi confirmada: ${serviceName}, ${date} às ${time}.`
                : message.template_key === 'booking_request'
                  ? language === 'en'
                    ? `We received your booking request at ${shopName}: ${serviceName}, ${date} at ${time}. Please wait for confirmation.`
                    : `Recebemos o teu pedido de marcação na ${shopName}: ${serviceName}, ${date} às ${time}. Aguarda a confirmação.`
                  : message.template_key === 'cancellation'
                    ? language === 'en'
                      ? `Your appointment at ${shopName} for ${serviceName} on ${date} at ${time} has been cancelled.`
                      : `A tua marcação na ${shopName} de ${serviceName}, em ${date} às ${time}, foi cancelada.`
                    : message.template_key === 'rescheduled'
                      ? language === 'en'
                        ? `Your appointment at ${shopName} has been changed to ${date} at ${time}.`
                        : `A tua marcação na ${shopName} foi alterada para ${date} às ${time}.`
                      : message.template_key === 'reminder_2h'
                        ? language === 'en'
                          ? `Reminder: your appointment at ${shopName} is in about 2 hours: ${serviceName}, ${date} at ${time}.`
                          : `Lembrete: a tua marcação na ${shopName} é daqui a cerca de 2 horas: ${serviceName}, ${date} às ${time}.`
                        : language === 'en'
                          ? `Reminder from ${shopName}: ${serviceName}, ${date} at ${time}.`
                          : `Lembrete da ${shopName}: ${serviceName}, ${date} às ${time}.`;

            const sender = await resolveTwilioSender(admin, message.barbershop_id);
            if (sender) {
              await sendSmsFallback({
                admin,
                barbershopId: message.barbershop_id,
                appointmentId: appointment.id,
                phone: recipientPhone,
                body: shopMessage,
                idempotencyKey: message.idempotency_key,
                language,
                template: ([
                  'booking_confirmation',
                  'booking_request',
                  'reminder_24h',
                  'reminder_2h',
                  'cancellation',
                  'rescheduled',
                ].includes(String(message.template_key))
                  ? message.template_key
                  : 'reminder_24h') as AppointmentWhatsAppTemplate,
                sender,
              });
            }
          }
        } catch (fallbackError) {
          console.error('[TWILIO_DELIVERY_FALLBACK_ERROR]', {
            notificationId: message.id,
            error:
              fallbackError instanceof Error
                ? fallbackError.name
                : 'UNKNOWN',
          });
        }
      }
    }

    const { error: eventError } = await admin
      .from('notification_webhook_events')
      .insert({
        notification_message_id: message.id,
        event_fingerprint: fingerprint,
        provider_message_sid: messageSid,
        provider_status: normalizedStatus,
        error_code: errorCode,
      });
    if (eventError && eventError.code !== '23505') {
      return NextResponse.json({ ok: false }, { status: 503 });
    }

    return new NextResponse(null, { status: 204 });
  } catch {
    // Do not log request bodies, phone numbers, message contents or signatures.
    console.error('[TWILIO_STATUS_WEBHOOK_FAILED]');
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export const POST = withApiObservability(
  '/api/webhooks/twilio/status',
  POST__unobserved,
);
