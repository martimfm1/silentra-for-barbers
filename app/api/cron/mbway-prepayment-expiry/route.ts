import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email/transport';
import { classifyEmailDelivery, recordAppointmentNotificationDelivery } from '@/lib/appointments/activity';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BATCH_SIZE = 100;
const MAX_EMAIL_ATTEMPTS = 5;
const RETRY_WINDOW_DAYS = 7;

function authorized(request: Request) {
  const secret = (
    process.env.BOOKING_OUTBOX_CRON_SECRET ?? process.env.CRON_SECRET
  )?.trim();
  return Boolean(
    secret &&
      (request.headers.get('authorization') === `Bearer ${secret}` ||
        request.headers.get('x-cron-secret') === secret),
  );
}

function formatDateTime(value: string, timeZone = 'Europe/Lisbon') {
  const date = new Date(value);
  return {
    date: new Intl.DateTimeFormat('pt-PT', {
      dateStyle: 'long',
      timeZone,
    }).format(date),
    time: new Intl.DateTimeFormat('pt-PT', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone,
    }).format(date),
  };
}

async function GET__unobserved(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const admin = createAdminClient();
  const startedAt = Date.now();
  try {
    // The RPC only expires requests whose payment was never reported.
    const { data: expiredCount, error: expiryError } = await admin.rpc(
      'expire_manual_mbway_prepayments',
    );
    if (expiryError) throw expiryError;

    // Paginate through recent expirations, skipping deliveries already accepted
    // or exhausted. This prevents the first page from starving older requests.
    const retrySince = new Date(
      Date.now() - RETRY_WINDOW_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();
    const completedIds = new Set<string>();
    const deliveryAttempts = new Map<string, number>();
    const appointments: Array<{
      id: string;
      barbershop_id: string;
      date_hour: string;
      manual_name: string | null;
      manual_email: string | null;
      client_id: string | null;
      payment_amount: number | null;
      payment_expires_at: string | null;
      service_price: number | null;
      appointment_service_items: { service_name: string; quantity: number | null; position: number | null }[];
      locations: { timezone: string | null } | { timezone: string | null }[] | null;
      services: { name: string | null; price: number | null } | { name: string | null; price: number | null }[] | null;
      barbershops: { name: string | null; address: string | null } | { name: string | null; address: string | null }[] | null;
      users: { name_complete: string | null; email: string | null } | { name_complete: string | null; email: string | null }[] | null;
    }> = [];
    let offset = 0;
    let hasMore = true;

    while (appointments.length < BATCH_SIZE && hasMore) {
      const { data: page, error: appointmentsError } = await admin
        .from('appointments')
        .select(
          'id,barbershop_id,date_hour,manual_name,manual_email,client_id,payment_amount,payment_expires_at,service_price,services(name,price),appointment_service_items(service_name,quantity,position),locations(timezone),barbershops(name,address),users!fk_appointments_user(name_complete,email)',
        )
        .eq('status', 'cancelled')
        .eq('payment_method', 'mbway')
        .eq('payment_status', 'expired')
        .is('payment_reported_at', null)
        .gte('payment_expires_at', retrySince)
        .order('payment_expires_at', { ascending: false })
        .range(offset, offset + BATCH_SIZE - 1);
      if (appointmentsError) throw appointmentsError;

      const rows = page ?? [];
      if (rows.length === 0) {
        hasMore = false;
        break;
      }

      const ids = rows.map((item) => item.id);
      if (ids.length > 0) {
        const { data: deliveries, error: deliveriesError } = await admin
          .from('audit_logs')
          .select('entity_id,metadata')
          .eq('entity_type', 'appointment')
          .eq('action', 'appointment.notification_delivery')
          .in('entity_id', ids);
        if (deliveriesError) throw deliveriesError;

        for (const delivery of deliveries ?? []) {
          const metadata =
            delivery.metadata && typeof delivery.metadata === 'object'
              ? (delivery.metadata as Record<string, unknown>)
              : {};
          if (
            metadata.notificationType === 'mbway_payment_expired' &&
            typeof delivery.entity_id === 'string'
          ) {
            deliveryAttempts.set(
              delivery.entity_id,
              Math.max(
                deliveryAttempts.get(delivery.entity_id) ?? 0,
                Number(metadata.notificationAttemptedCount ?? 0),
              ),
            );
            if (
              metadata.notificationStatus === 'accepted' ||
              metadata.notificationStatus === 'no_recipient'
            ) {
              completedIds.add(delivery.entity_id);
            }
          }
        }
      }

      for (const appointment of rows) {
        if (completedIds.has(appointment.id)) continue;
        if (
          (deliveryAttempts.get(appointment.id) ?? 0) >=
          MAX_EMAIL_ATTEMPTS
        ) {
          continue;
        }
        appointments.push(appointment);
        if (appointments.length >= BATCH_SIZE) break;
      }

      offset += rows.length;
      hasMore = rows.length === BATCH_SIZE;
    }
    let sent = 0;
    let failed = 0;
    let noRecipient = 0;
    for (const appointment of appointments) {
      if (completedIds.has(appointment.id)) continue;
      const previousAttempts = deliveryAttempts.get(appointment.id) ?? 0;
      if (previousAttempts >= MAX_EMAIL_ATTEMPTS) continue;

      const user = Array.isArray(appointment.users)
        ? appointment.users[0]
        : appointment.users;
      const shop = Array.isArray(appointment.barbershops)
        ? appointment.barbershops[0]
        : appointment.barbershops;
      const service = Array.isArray(appointment.services)
        ? appointment.services[0]
        : appointment.services;
      const location = Array.isArray(appointment.locations)
        ? appointment.locations[0]
        : appointment.locations;
      const serviceItems = (appointment.appointment_service_items ?? [])
        .slice()
        .sort((a, b) => Number(a.position ?? 0) - Number(b.position ?? 0));
      const serviceName = serviceItems.length
        ? serviceItems
            .map((item) => `${item.service_name}${Number(item.quantity ?? 1) > 1 ? ` × ${item.quantity}` : ''}`)
            .join(' + ')
        : service?.name?.trim() || 'Serviço';
      const recipient =
        appointment.manual_email?.trim().toLowerCase() ||
        user?.email?.trim().toLowerCase() ||
        '';
      const customerName =
        appointment.manual_name?.trim() ||
        user?.name_complete?.trim() ||
        'Cliente';
      const barbershopName = shop?.name?.trim() || 'A tua barbearia';
      const timeZone = location?.timezone || 'Europe/Lisbon';
      const { date, time } = formatDateTime(appointment.date_hour, timeZone);
      const deadline = appointment.payment_expires_at
        ? new Intl.DateTimeFormat('pt-PT', {
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
            timeZone,
          }).format(new Date(appointment.payment_expires_at))
        : '—';
      const servicePrice = Number(
        appointment.payment_amount ??
          appointment.service_price ??
          service?.price ??
          0,
      );
      const variables = {
        CUSTOMER_NAME: customerName,
        BARBERSHOP_NAME: barbershopName,
        SERVICE_NAME: serviceName,
        SERVICE_PRICE: new Intl.NumberFormat('pt-PT', {
          style: 'currency',
          currency: 'EUR',
        }).format(servicePrice),
        BOOKING_DATE: date,
        BOOKING_TIME: time,
        BARBERSHOP_ADDRESS: shop?.address?.trim() || '—',
        APPOINTMENT_ID: appointment.id,
        CUSTOMER_PORTAL_URL: 'https://barbers.silentra.me/my-bookings',
        PAYMENT_DEADLINE: deadline,
      };

      if (!recipient) {
        noRecipient += 1;
        await recordAppointmentNotificationDelivery(admin, {
          barbershopId: appointment.barbershop_id,
          appointmentId: appointment.id,
          channel: 'email',
          type: 'mbway_payment_expired',
          provider: 'resend',
          status: 'no_recipient',
        });
        continue;
      }

      let deliveryStatus: 'accepted' | 'failed' | 'unknown' = 'unknown';
      try {
        const result = await sendEmail({
          to: recipient,
          toName: customerName,
          subject: `O prazo de pagamento terminou — ${barbershopName}`,
          htmlContent: '<p>O pedido de pré-pagamento MB WAY expirou. Contacta a barbearia antes de efetuares outro pagamento.</p>',
          templateId: 'mbway-payment-expired',
          idempotencyKey: `mbway-expired-${appointment.id}`,
          templateVariables: variables,
        });
        deliveryStatus = classifyEmailDelivery(result);
        if (!result.success) {
          console.error('[MBWAY_PAYMENT_EXPIRED_EMAIL_FAILED]', {
            appointmentId: appointment.id,
            error: result.error,
          });
        }
      } catch (error) {
        deliveryStatus = 'unknown';
        console.error(
          '[MBWAY_PAYMENT_EXPIRED_EMAIL_ERROR]',
          error instanceof Error ? error.name : 'UNKNOWN',
        );
      }

      await recordAppointmentNotificationDelivery(admin, {
        barbershopId: appointment.barbershop_id,
        appointmentId: appointment.id,
        channel: 'email',
        type: 'mbway_payment_expired',
        provider: 'resend',
        status: deliveryStatus,
        attemptedCount: previousAttempts + 1,
        sentCount: deliveryStatus === 'accepted' ? 1 : 0,
        failedCount: deliveryStatus === 'failed' ? 1 : 0,
        errorCode:
          deliveryStatus === 'failed'
            ? 'EMAIL_SEND_FAILED'
            : deliveryStatus === 'unknown'
              ? 'EMAIL_OUTCOME_UNKNOWN'
              : null,
      });
      if (deliveryStatus === 'accepted') sent += 1;
      else failed += 1;
    }

    return NextResponse.json({
      success: true,
      expired: Number(expiredCount ?? 0),
      sent,
      failed,
      noRecipient,
      scanned: appointments.length,
      durationMs: Date.now() - startedAt,
    });
  } catch (error) {
    console.error(
      '[MBWAY_PREPAYMENT_EXPIRY_CRON_FAILED]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      { success: false, error: 'MB WAY expiry processing failed.' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/cron/mbway-prepayment-expiry',
  GET__unobserved,
);

// Supabase pg_cron invokes the same authenticated worker every five minutes.
export const POST = GET;
