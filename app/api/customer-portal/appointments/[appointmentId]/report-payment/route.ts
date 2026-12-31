import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { getPortalSession } from '@/lib/customer-booking-portal';
import { createAdminClient } from '@/lib/supabase/admin';
import { recordAppointmentActivity, recordAppointmentNotificationDelivery, classifyEmailDelivery } from '@/lib/appointments/activity';
import { sendEmail } from '@/lib/email/transport';
import { notifyBarbersOfReportedMbwayPayment } from '@/lib/email/mbway-payment-reported-notification';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function POST__unobserved(
  request: Request,
  context: { params: Promise<{ appointmentId: string }> },
) {
  const session = await getPortalSession(request);
  if (!session) {
    return NextResponse.json(
      { success: false, error: 'Sessão expirada. Confirma novamente o teu email.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const { appointmentId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(appointmentId)) {
    return NextResponse.json({ success: false, error: 'Identificador de marcação inválido.' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: appointment, error: appointmentError } = await admin
    .from('appointments')
    .select('id,barbershop_id,professional_id,location_id,status,date_hour,manual_email,manual_name,client_id,service_id,service_price,payment_method,payment_status,payment_amount,payment_expires_at,payment_reported_at,services(name,price),appointment_service_items(service_name,quantity,position),barbershops(name,address,default_language)')
    .eq('id', appointmentId)
    .maybeSingle();

  if (appointmentError) {
    console.error('[CUSTOMER_MBWAY_REPORT_LOOKUP_FAILED]', appointmentError.code ?? 'UNKNOWN');
    return NextResponse.json({ success: false, error: 'Não foi possível consultar a marcação.' }, { status: 503 });
  }
  if (!appointment) {
    return NextResponse.json({ success: false, error: 'Marcação não encontrada.' }, { status: 404 });
  }

  let ownsAppointment = Boolean(
    appointment.manual_email &&
    session.emails.includes(String(appointment.manual_email).trim().toLowerCase()),
  );
  let clientEmail: string | null = null;
  let clientName: string | null = null;
  if (appointment.client_id) {
    const { data: client, error: clientError } = await admin
      .from('users')
      .select('email,name_complete,auth_user_id')
      .eq('id', appointment.client_id)
      .eq('role', 'client')
      .maybeSingle();
    if (clientError && !ownsAppointment) {
      return NextResponse.json({ success: false, error: 'Não foi possível validar a titularidade da marcação.' }, { status: 503 });
    }
    if (!clientError && client) {
      clientEmail = typeof client.email === 'string' ? client.email.trim().toLowerCase() : null;
      clientName = client.name_complete?.trim() || null;
      if (!ownsAppointment) {
        ownsAppointment =
          client.auth_user_id === session.authUserId ||
          session.emails.includes(clientEmail ?? '');
      }
    }
  }
  if (!ownsAppointment) {
    return NextResponse.json({ success: false, error: 'Não tens autorização para atualizar esta marcação.' }, { status: 403 });
  }

  if (appointment.payment_method !== 'mbway' || appointment.payment_status !== 'awaiting_review' || appointment.status !== 'pending') {
    return NextResponse.json({ success: false, error: 'Esta marcação já não está à espera de comunicação de pagamento.' }, { status: 409 });
  }
  if (appointment.payment_reported_at) {
    return NextResponse.json({
      success: true,
      alreadyReported: true,
      paymentReportedAt: appointment.payment_reported_at,
      message: 'Já registámos a comunicação do teu pagamento. Aguarda a validação da barbearia.',
    }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const paymentExpiresAt = appointment.payment_expires_at ? new Date(appointment.payment_expires_at) : null;
  if (!paymentExpiresAt || paymentExpiresAt.getTime() <= now.getTime()) {
    // The database function only expires unreported requests and is idempotent.
    await admin.rpc('expire_manual_mbway_prepayments');
    return NextResponse.json({
      success: false,
      code: 'MBWAY_PAYMENT_WINDOW_EXPIRED',
      error: 'O prazo de 15 minutos terminou. O pedido já não pode ser recuperado automaticamente. Contacta a barbearia antes de efetuares outro pagamento.',
    }, { status: 409 });
  }
  if (new Date(appointment.date_hour).getTime() <= now.getTime()) {
    return NextResponse.json({
      success: false,
      code: 'MBWAY_BOOKING_START_PASSED',
      error: 'A hora desta marcação já chegou. Contacta diretamente a barbearia para resolver a situação.',
    }, { status: 409 });
  }

  const { data: updated, error: updateError } = await admin
    .from('appointments')
    .update({ payment_reported_at: nowIso })
    .eq('id', appointmentId)
    .eq('barbershop_id', appointment.barbershop_id)
    .eq('status', 'pending')
    .eq('payment_method', 'mbway')
    .eq('payment_status', 'awaiting_review')
    .is('payment_reported_at', null)
    .gt('payment_expires_at', nowIso)
    .gt('date_hour', nowIso)
    .select('id,payment_reported_at')
    .maybeSingle();

  if (updateError) {
    console.error('[CUSTOMER_MBWAY_REPORT_UPDATE_FAILED]', updateError.code ?? 'UNKNOWN');
    return NextResponse.json({ success: false, error: 'Não foi possível registar a comunicação do pagamento.' }, { status: 503 });
  }
  if (!updated) {
    const { data: latest } = await admin
      .from('appointments')
      .select('status,payment_status,payment_reported_at')
      .eq('id', appointmentId)
      .maybeSingle();
    if (latest?.payment_reported_at) {
      return NextResponse.json({
        success: true,
        alreadyReported: true,
        paymentReportedAt: latest.payment_reported_at,
        message: 'Já registámos a comunicação do teu pagamento. Aguarda a validação da barbearia.',
      }, { headers: { 'Cache-Control': 'no-store' } });
    }
    return NextResponse.json({
      success: false,
      error: 'O prazo de pagamento terminou ou a marcação já foi atualizada. Contacta a barbearia para esclarecer a situação.',
    }, { status: 409 });
  }

  const customerName = appointment.manual_name?.trim() || clientName || 'Cliente';
  const customerEmail = appointment.manual_email?.trim().toLowerCase() || clientEmail || session.email;
  const shop = Array.isArray(appointment.barbershops) ? appointment.barbershops[0] : appointment.barbershops;
  const service = Array.isArray(appointment.services) ? appointment.services[0] : appointment.services;
  const serviceItems = (appointment.appointment_service_items ?? [])
    .slice()
    .sort((a: any, b: any) => Number(a.position ?? 0) - Number(b.position ?? 0));
  const serviceName = serviceItems.length
    ? serviceItems.map((item: any) => `${item.service_name}${Number(item.quantity ?? 1) > 1 ? ` × ${item.quantity}` : ''}`).join(' + ')
    : service?.name || 'Serviço';
  const date = new Date(appointment.date_hour);
  const dateLabel = new Intl.DateTimeFormat('pt-PT', { dateStyle: 'long', timeZone: 'Europe/Lisbon' }).format(date);
  const timeLabel = new Intl.DateTimeFormat('pt-PT', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Lisbon' }).format(date);
  const price = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(Number(appointment.payment_amount ?? appointment.service_price ?? service?.price ?? 0));
  const barbershopName = shop?.name?.trim() || 'A tua barbearia';

  await recordAppointmentActivity(admin, {
    barbershopId: appointment.barbershop_id,
    appointmentId,
    event: 'payment_reported',
    actorType: 'customer',
    actorId: appointment.client_id ?? null,
    actorName: customerName,
    metadata: {
      paymentReportedAt: nowIso,
      paymentMethod: 'mbway',
      paymentAmount: Number(appointment.payment_amount ?? 0),
    },
  });

  let deliveryStatus: 'accepted' | 'failed' | 'unknown' = 'failed';
  if (customerEmail) {
    try {
      const result = await sendEmail({
        to: customerEmail,
        toName: customerName,
        subject: `Recebemos a tua comunicação de pagamento — ${barbershopName}`,
        htmlContent: '<p>Recebemos a tua comunicação de pagamento MB WAY. Aguarda a validação da barbearia.</p>',
        templateId: 'mbway-payment-reported',
        idempotencyKey: `mbway-reported-${appointmentId}`,
        templateVariables: {
          CUSTOMER_NAME: customerName,
          BARBERSHOP_NAME: barbershopName,
          SERVICE_NAME: serviceName,
          SERVICE_PRICE: price,
          BOOKING_DATE: dateLabel,
          BOOKING_TIME: timeLabel,
          BARBERSHOP_ADDRESS: shop?.address?.trim() || '—',
          APPOINTMENT_ID: appointmentId,
          CUSTOMER_PORTAL_URL: `https://barbers.silentra.me/my-bookings/appointments?appointmentId=${encodeURIComponent(appointmentId)}`,
          PAYMENT_REPORTED_AT: new Intl.DateTimeFormat('pt-PT', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Lisbon' }).format(now),
        },
      });
      deliveryStatus = classifyEmailDelivery(result);
      if (!result.success) {
        console.error('[MBWAY_PAYMENT_REPORTED_EMAIL_FAILED]', { appointmentId, error: result.error });
      }
    } catch (error) {
      deliveryStatus = 'unknown';
      console.error('[MBWAY_PAYMENT_REPORTED_EMAIL_ERROR]', error instanceof Error ? error.name : 'UNKNOWN');
    }
  }

  await notifyBarbersOfReportedMbwayPayment({
    appointmentId,
    barbershopId: appointment.barbershop_id,
    professionalId: appointment.professional_id ?? null,
    locationId: appointment.location_id ?? null,
    customerName,
    serviceName,
    dateHour: appointment.date_hour,
    amount: Number(appointment.payment_amount ?? appointment.service_price ?? service?.price ?? 0),
    address: shop?.address?.trim() || null,
  });

  await recordAppointmentNotificationDelivery(admin, {
    barbershopId: appointment.barbershop_id,
    appointmentId,
    channel: 'email',
    type: 'mbway_payment_reported',
    provider: 'resend',
    status: customerEmail ? deliveryStatus : 'no_recipient',
    attemptedCount: customerEmail ? 1 : 0,
    sentCount: customerEmail && deliveryStatus === 'accepted' ? 1 : 0,
    failedCount: customerEmail && deliveryStatus === 'failed' ? 1 : 0,
    errorCode: deliveryStatus === 'failed' ? 'EMAIL_SEND_FAILED' : null,
  });

  return NextResponse.json({
    success: true,
    paymentReportedAt: updated.payment_reported_at,
    message: 'Pagamento comunicado com sucesso. A tua vaga continua reservada até à hora da marcação enquanto a barbearia valida o pagamento.',
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export const POST = withApiObservability(
  '/api/customer-portal/appointments/[appointmentId]/report-payment',
  POST__unobserved,
);
