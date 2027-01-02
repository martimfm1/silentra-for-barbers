import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { hasValidCronSecret } from '@/lib/security/secret-comparison';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email/transport';
import { silentraEmail } from '@/lib/email/templates';
import { sendWebPushToCustomerEmail } from '@/lib/notifications/providers/push';
import {
  classifyEmailDelivery,
  recordAppointmentNotificationDelivery,
  summarizeCustomerWebPushDelivery,
  unknownCustomerWebPushDelivery,
} from '@/lib/appointments/activity';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BATCH_SIZE = 100;
const MAX_ATTEMPTS = 8;
const REMINDER_LEAD_MS: Record<'24h' | '2h', number> = {
  '24h': 24 * 60 * 60 * 1000,
  '2h': 2 * 60 * 60 * 1000,
};

function authorized(request: Request) {
  const secret = (
    process.env.BOOKING_OUTBOX_CRON_SECRET ?? process.env.CRON_SECRET
  )?.trim();
  if (!secret) return false;
  if (hasValidCronSecret(request, secret))
    return true;

  const timestamp = request.headers.get('x-reminder-timestamp') ?? '';
  const signature = request.headers.get('x-reminder-signature') ?? '';
  if (!/^\d{10}$/.test(timestamp) || !/^[a-f0-9]{64}$/i.test(signature))
    return false;
  const seconds = Number(timestamp);
  if (
    !Number.isSafeInteger(seconds) ||
    Math.abs(Date.now() / 1000 - seconds) > 300
  )
    return false;
  const expected = createHmac('sha256', secret)
    .update(`${timestamp}:appointment-reminders`)
    .digest();
  const supplied = Buffer.from(signature, 'hex');
  return (
    supplied.length === expected.length && timingSafeEqual(supplied, expected)
  );
}

function formatAppointmentDate(value: string, language: 'pt' | 'en') {
  const date = new Date(value);
  return {
    date: new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'pt-PT', {
      dateStyle: 'full',
      timeZone: 'Europe/Lisbon',
    }).format(date),
    time: new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'pt-PT', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: 'Europe/Lisbon',
    }).format(date),
  };
}

async function GET__unobserved(request: Request) {
  if (!authorized(request))
    return NextResponse.json(
      { ok: false, error: 'Unauthorized' },
      { status: 401 },
    );

  const admin = createAdminClient();
  const startedAt = Date.now();
  const requestId = crypto.randomUUID();

  try {
    const { error: recoveryError } = await admin.rpc(
      'recover_stale_appointment_reminders',
    );
    if (recoveryError) throw recoveryError;
    const { data: events, error } = await admin.rpc(
      'claim_appointment_reminder_events',
      {
        p_batch_size: BATCH_SIZE,
      },
    );
    if (error) throw error;

    let sent = 0;
    let deduplicated = 0;
    let skipped = 0;
    let failed = 0;

    for (const event of events ?? []) {
      try {
        const { data: appointment, error: appointmentError } = await admin
          .from('appointments')
          .select(
            'id,barbershop_id,client_id,status,date_hour,manual_name,manual_email,services(name,duration),professionals(name)',
          )
          .eq('id', event.appointment_id)
          .eq('barbershop_id', event.barbershop_id)
          .maybeSingle();
        if (appointmentError) throw appointmentError;

        const complete = async (lastError: string | null = null) => {
          const { error: updateError } = await admin
            .from('appointment_reminder_outbox')
            .update({
              status: 'completed',
              completed_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              locked_at: null,
              last_error: lastError,
            })
            .eq('id', event.id)
            .eq('status', 'processing');
          if (updateError) throw updateError;
        };

        const reminderType = event.reminder_type === '2h' ? '2h' : '24h';
        const reminderLeadMs = REMINDER_LEAD_MS[reminderType];
        if (
          !appointment ||
          appointment.status !== 'scheduled' ||
          Math.abs(
            new Date(appointment.date_hour).getTime() -
              new Date(event.scheduled_for).getTime() -
              reminderLeadMs,
          ) > 1000
        ) {
          await complete();
          skipped += 1;
          continue;
        }

        const [
          { data: shop, error: shopError },
          { data: plan, error: planError },
        ] = await Promise.all([
          admin
            .from('barbershops')
            .select(
              'name,address,phone,default_language,auto_reminders,auto_reminders_two_hours',
            )
            .eq('id', event.barbershop_id)
            .maybeSingle(),
          admin.rpc('get_effective_billing_plan_for_barbershop', {
            p_barbershop_id: event.barbershop_id,
          }),
        ]);
        if (shopError || planError) throw shopError ?? planError;
        const { data: client, error: clientError } = appointment.client_id
          ? await admin
              .from('users')
              .select('name_complete')
              .eq('id', appointment.client_id)
              .eq('barbershop_id', event.barbershop_id)
              .maybeSingle()
          : { data: null, error: null };
        if (clientError) throw clientError;
        if (
          shop?.auto_reminders !== true ||
          (reminderType === '2h' && shop.auto_reminders_two_hours !== true) ||
          !['pro', 'team', 'enterprise'].includes(String(plan ?? '').toLowerCase())
        ) {
          await complete();
          skipped += 1;
          continue;
        }

        const recipient = appointment.manual_email?.trim().toLowerCase() || '';
        if (!recipient) {
          await recordAppointmentNotificationDelivery(admin, {
            barbershopId: event.barbershop_id,
            appointmentId: appointment.id,
            channel: 'email',
            type: 'appointment_reminder',
            provider: 'resend',
            status: 'no_recipient',
          });
          await recordAppointmentNotificationDelivery(admin, {
            barbershopId: event.barbershop_id,
            appointmentId: appointment.id,
            channel: 'push',
            type: 'appointment_reminder',
            provider: 'web_push',
            status: 'no_recipient',
          });
          await complete();
          skipped += 1;
          continue;
        }

        const language = shop.default_language === 'en' ? 'en' : 'pt';
        const date = formatAppointmentDate(appointment.date_hour, language);
        const service = Array.isArray(appointment.services)
          ? appointment.services[0]
          : appointment.services;
        const professional = Array.isArray(appointment.professionals)
          ? appointment.professionals[0]
          : appointment.professionals;
        const name =
          appointment.manual_name?.trim() ||
          client?.name_complete?.trim() ||
          (language === 'en' ? 'there' : 'Cliente');
        const shopName = shop.name?.trim() || 'Silentra';
        const isEnglish = language === 'en';
        const isTwoHourReminder = reminderType === '2h';
        const t = (pt: string, en: string) => (isEnglish ? en : pt);
        const reminderWindow = isTwoHourReminder
          ? t('2 horas', '2 hours')
          : t('24 horas', '24 hours');
        const result = await sendEmail({
          to: recipient,
          toName: name,
          senderName: shopName,
          barbershopId: event.barbershop_id,
          ...silentraEmail(
            'appointment-reminder',
            {
              CUSTOMER_NAME: name,
              BARBERSHOP_NAME: shopName,
              SERVICE_NAME: service?.name ?? t('Marcação', 'Appointment'),
              PROFESSIONAL_NAME:
                professional?.name ?? t('A definir', 'Any professional'),
              BOOKING_DATE: date.date,
              BOOKING_TIME: date.time,
              BARBERSHOP_ADDRESS:
                shop.address ??
                t('Contacta a barbearia.', 'Contact the barbershop.'),
              REMINDER_MESSAGE: t(
                `A tua marcação é daqui a ${isTwoHourReminder ? 'cerca de ' : ''}${reminderWindow}.`,
                `Your appointment is in ${isTwoHourReminder ? 'about ' : ''}${reminderWindow}.`,
              ),
              REMINDER_WINDOW: reminderWindow,
            },
            { language },
          ),
          // The outbox event UUID is stable across worker retries. Resend
          // deduplicates this exact email request for its 30-minute TTL.
          idempotencyKey: event.id,
        });
        if (!result.success) {
          await recordAppointmentNotificationDelivery(admin, {
            barbershopId: event.barbershop_id,
            appointmentId: appointment.id,
            channel: 'email',
            type: 'appointment_reminder',
            provider: 'resend',
            status: classifyEmailDelivery(result),
            attemptedCount: 1,
            failedCount: classifyEmailDelivery(result) === 'failed' ? 1 : 0,
            errorCode: result.errorCode ?? 'EMAIL_SEND_FAILED',
          });
          throw new Error(result.error || 'Email delivery failed');
        }

        await recordAppointmentNotificationDelivery(admin, {
          barbershopId: event.barbershop_id,
          appointmentId: appointment.id,
          channel: 'email',
          type: 'appointment_reminder',
          provider: 'resend',
          status: 'accepted',
          attemptedCount: 1,
          sentCount: 1,
        });

        // Persist delivery before the best-effort push. This prevents a push
        // failure from replaying a successfully accepted transactional email.
        await complete();
        if (result.deduplicated) deduplicated += 1;
        else sent += 1;

        let pushDelivery = unknownCustomerWebPushDelivery();
        try {
          const pushResult = await sendWebPushToCustomerEmail(recipient, {
            title: isEnglish ? 'Appointment reminder' : 'Lembrete de marcação',
            body:
              (service?.name || (isEnglish ? 'Appointment' : 'Marcação')) +
              ' · ' +
              date.date +
              ' · ' +
              date.time,
            url: '/my-bookings',
            tag: 'appointment-reminder-' + appointment.id + '-' + reminderType,
          });
          pushDelivery = summarizeCustomerWebPushDelivery(pushResult);
        } catch (pushError) {
          pushDelivery = unknownCustomerWebPushDelivery();
          console.error(
            '[CUSTOMER_APPOINTMENT_REMINDER_PUSH_ERROR]',
            pushError instanceof Error ? pushError.name : 'UNKNOWN',
          );
        }
        await recordAppointmentNotificationDelivery(admin, {
          barbershopId: event.barbershop_id,
          appointmentId: appointment.id,
          channel: 'push',
          type: 'appointment_reminder',
          provider: 'web_push',
          status: pushDelivery.status,
          attemptedCount: pushDelivery.attemptedCount,
          sentCount: pushDelivery.sentCount,
          failedCount: pushDelivery.failedCount,
          subscriptionCount: pushDelivery.subscriptionCount,
          errorCode: pushDelivery.errorCode,
        });
      } catch (error) {
        failed += 1;
        const attempts = Number(event.attempts ?? 1);
        const exhausted = attempts >= MAX_ATTEMPTS;
        const delayMinutes = Math.min(360, 2 ** Math.min(attempts, 8));
        const message =
          error instanceof Error
            ? error.message.slice(0, 500)
            : 'Unknown reminder worker error';
        const { error: updateError } = await admin
          .from('appointment_reminder_outbox')
          .update({
            status: exhausted ? 'failed' : 'pending',
            available_at: new Date(
              Date.now() + delayMinutes * 60_000,
            ).toISOString(),
            last_error: message,
            locked_at: null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', event.id)
          .eq('status', 'processing');
        if (updateError)
          console.error('[APPOINTMENT_REMINDER_RETRY_UPDATE_FAILED]', {
            requestId,
            eventId: event.id,
            code: updateError.code,
          });
      }
    }

    const result = {
      ok: failed === 0,
      requestId,
      claimed: events?.length ?? 0,
      sent,
      deduplicated,
      skipped,
      failed,
      durationMs: Date.now() - startedAt,
    };
    console.info('[APPOINTMENT_REMINDERS_CRON]', result);
    return NextResponse.json(result, {
      status: failed === 0 ? 200 : 207,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('[APPOINTMENT_REMINDERS_CRON_FAILED]', {
      requestId,
      error: error instanceof Error ? error.message : 'UNKNOWN',
    });
    return NextResponse.json(
      { ok: false, requestId, error: 'Appointment reminder worker failed' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability(
  '/api/cron/appointment-reminders',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/cron/appointment-reminders',
  GET__unobserved,
);
