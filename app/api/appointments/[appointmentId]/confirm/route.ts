import { withApiObservability } from '@/lib/observability/api';
import {
  classifyEmailDelivery,
  recordAppointmentActivity,
  recordAppointmentNotificationDelivery,
  summarizeCustomerWebPushDelivery,
  noRecipientCustomerWebPushDelivery,
  unknownCustomerWebPushDelivery,
} from '@/lib/appointments/activity';
import { NextResponse } from 'next/server';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';
import { sendBookingConfirmationEmail } from '@/lib/email/booking-confirmation';
import { sendWebPushToCustomerEmail } from '@/lib/notifications/providers/push';
import { dispatchAppointmentAutomations } from '@/lib/automations/dispatch-appointment';

const CONFIRM_ROLES = [
  'owner',
  'admin',
  'manager',
  'receptionist',
  'staff',
  'barber',
] as const;

function hasAgendaGrant(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const permissions = value as Record<string, unknown>;
  return permissions.agenda === true || permissions.appointments === true;
}

async function POST__unobserved(
  request: Request,
  context: { params: Promise<{ appointmentId: string }> },
) {
  try {
    const { appointmentId } = await context.params;
    const tenant = await requireTenantAuthorization(request, CONFIRM_ROLES);
    if (!tenant.ok) {
      return NextResponse.json(
        {
          success: false,
          error:
            tenant.status === 401
              ? 'Sessão inválida.'
              : 'Sem permissão para confirmar marcações.',
        },
        { status: tenant.status },
      );
    }
    if (tenant.role !== 'owner') {
      const { data: grant, error: grantError } = await tenant.admin
        .from('barbershop_member_permissions')
        .select('permissions')
        .eq('barbershop_id', tenant.barbershopId)
        .eq('user_id', tenant.userId)
        .maybeSingle();

      if (grantError) {
        console.error(
          '[APPOINTMENT_CONFIRM_PERMISSION_ERROR]',
          grantError.code ?? 'UNKNOWN',
        );
        return NextResponse.json(
          {
            success: false,
            error: 'Não foi possível validar as permissões da agenda.',
          },
          { status: 503 },
        );
      }

      let allowed = grant ? hasAgendaGrant(grant.permissions) : false;
      if (!grant) {
        const { data: legacyGrant, error: legacyError } = await tenant.admin
          .from('staff_permissions')
          .select('allowed')
          .eq('barbershop_id', tenant.barbershopId)
          .eq('user_id', tenant.userId)
          .in('permission', ['agenda', 'appointments'])
          .eq('allowed', true)
          .limit(1)
          .maybeSingle();

        if (legacyError) {
          console.error(
            '[APPOINTMENT_CONFIRM_LEGACY_PERMISSION_ERROR]',
            legacyError.code ?? 'UNKNOWN',
          );
          return NextResponse.json(
            {
              success: false,
              error: 'Não foi possível validar as permissões da agenda.',
            },
            { status: 503 },
          );
        }
        allowed = legacyGrant?.allowed === true;
      }

      if (!allowed) {
        return NextResponse.json(
          {
            success: false,
            error: 'Sem permissão para confirmar marcações.',
          },
          { status: 403 },
        );
      }
    }

    const { admin, barbershopId } = tenant;

    const { data: appointment, error: appointmentError } = await admin
      .from('appointments')
      .select(
        'id,status,barbershop_id,date_hour,duration_minutes,manual_name,manual_email,client_id,service_id,payment_status,payment_expires_at,payment_reported_at',
      )
      .eq('id', appointmentId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (appointmentError)
      return NextResponse.json(
        { success: false, error: 'Não foi possível consultar a marcação.' },
        { status: 503 },
      );
    if (!appointment)
      return NextResponse.json(
        { success: false, error: 'Marcação não encontrada.' },
        { status: 404 },
      );
    const isPrepaymentReview = appointment.payment_status === 'awaiting_review';
    const paymentWasReported = Boolean(appointment.payment_reported_at);
    const nowIso = new Date().toISOString();
    if (
      isPrepaymentReview &&
      !paymentWasReported &&
      appointment.payment_expires_at &&
      new Date(appointment.payment_expires_at).getTime() <= Date.now()
    ) {
      const { data: expiredAppointment, error: expiryError } = await admin
        .from('appointments')
        .update({
          status: 'cancelled',
          payment_status: 'expired',
          cancelled_at: nowIso,
          cancellation_reason:
            'Pré-pagamento MB WAY não comunicado dentro do prazo.',
          cancellation_actor: 'system',
          cancellation_actor_name: 'Sistema',
        })
        .eq('id', appointmentId)
        .eq('barbershop_id', barbershopId)
        .eq('status', 'pending')
        .is('payment_reported_at', null)
        .select('id')
        .maybeSingle();
      if (!expiryError && expiredAppointment) {
        await recordAppointmentActivity(admin, {
          barbershopId,
          appointmentId,
          event: 'cancelled',
          actorType: 'system',
          actorName: 'Sistema',
          metadata: {
            previousStatus: 'pending',
            newStatus: 'cancelled',
            reason: 'mbway_prepayment_expired',
          },
        });
      }
      return NextResponse.json(
        {
          success: false,
          error:
            'O prazo de 15 minutos terminou sem comunicação do pagamento. O horário foi libertado.',
        },
        { status: 409 },
      );
    }
    if (isPrepaymentReview && !paymentWasReported)
      return NextResponse.json(
        {
          success: false,
          error:
            'O cliente ainda não comunicou que efetuou o pagamento. Só podes validar depois dessa comunicação.',
        },
        { status: 409 },
      );
    if (
      isPrepaymentReview &&
      new Date(appointment.date_hour).getTime() <= Date.now()
    )
      return NextResponse.json(
        {
          success: false,
          error:
            'A hora da marcação já chegou. O pagamento já não pode ser validado por esta ação; resolve o pedido diretamente com o cliente.',
        },
        { status: 409 },
      );
    if (appointment.status !== 'pending')
      return NextResponse.json(
        {
          success: appointment.status === 'scheduled',
          error:
            appointment.status === 'scheduled'
              ? undefined
              : 'Esta marcação já foi processada.',
          alreadyConfirmed: appointment.status === 'scheduled',
          appointment:
            appointment.status === 'scheduled'
              ? {
                  id: appointment.id,
                  status: appointment.status,
                  date_hour: appointment.date_hour,
                }
              : undefined,
        },
        { status: appointment.status === 'scheduled' ? 200 : 409 },
      );

    const [
      { data: barbershop, error: barbershopError },
      { data: service, error: serviceError },
    ] = await Promise.all([
      admin
        .from('barbershops')
        .select('name,address')
        .eq('id', barbershopId)
        .maybeSingle(),
      appointment.service_id
        ? admin
            .from('services')
            .select('name,price')
            .eq('id', appointment.service_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (barbershopError || !barbershop)
      return NextResponse.json(
        {
          success: false,
          error: 'Não foi possível carregar os dados da barbearia.',
        },
        { status: 500 },
      );
    if (serviceError)
      console.error(
        '[APPOINTMENT_CONFIRM_SERVICE_ERROR]',
        serviceError.message,
      );

    let clientRelation: {
      name_complete?: string | null;
    } | null = null;
    if (appointment.client_id) {
      const { data: client, error: clientError } = await admin
        .from('users')
        .select('name_complete')
        .eq('id', appointment.client_id)
        .maybeSingle();
      if (clientError)
        console.error(
          '[APPOINTMENT_CONFIRM_CLIENT_ERROR]',
          clientError.message,
        );
      clientRelation = client;
    }

    let confirmationQuery = admin
      .from('appointments')
      .update({
        status: 'scheduled',
        ...(isPrepaymentReview
          ? {
              payment_status: 'confirmed',
              payment_reviewed_at: nowIso,
            }
          : {}),
      })
      .eq('id', appointmentId)
      .eq('barbershop_id', barbershopId)
      .eq('status', 'pending');
    if (isPrepaymentReview) {
      confirmationQuery = confirmationQuery
        .not('payment_reported_at', 'is', null)
        .gt('date_hour', nowIso);
    }
    const { data: confirmedAppointment, error: updateError } =
      await confirmationQuery
        .select('id,status,date_hour')
        .maybeSingle();
    if (updateError)
      return NextResponse.json(
        { success: false, error: 'Não foi possível confirmar a marcação.' },
        { status: 409 },
      );
    if (!confirmedAppointment)
      return NextResponse.json(
        {
          success: false,
          error: 'Esta marcação já foi processada por outro utilizador.',
          alreadyConfirmed: true,
        },
        { status: 409 },
      );

    await recordAppointmentActivity(admin, {
      barbershopId,
      appointmentId,
      event: 'confirmed',
      actorType: 'staff',
      actorId: tenant.userId,
      metadata: { previousStatus: 'pending', newStatus: 'scheduled' },
    });

    const recipientEmail =
      appointment.manual_email?.trim().toLowerCase() || null;
    const recipientName =
      appointment.manual_name?.trim() ||
      clientRelation?.name_complete?.trim() ||
      'Cliente';
    let emailSent = false;
    let emailError: string | null = null;
    let emailErrorCode: string | null = null;
    let emailDeliveryStatus:
      'accepted' | 'failed' | 'unknown' | 'no_recipient' = recipientEmail
      ? 'unknown'
      : 'no_recipient';

    if (recipientEmail) {
      try {
        const appointmentDate = new Date(appointment.date_hour);
        const localDate = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Europe/Lisbon',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(appointmentDate);
        const localTime = new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Europe/Lisbon',
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
        }).format(appointmentDate);
        const result = await sendBookingConfirmationEmail({
          to: recipientEmail,
          clientName: recipientName,
          serviceName: service?.name || 'Serviço',
          servicePrice: Number(service?.price),
          date: localDate,
          time: localTime,
          durationMinutes: Number(appointment.duration_minutes ?? 45),
          appointmentId: appointment.id,
          barbershopId: barbershopId,
          barbershopName: barbershop.name,
          barbershopAddress: barbershop.address || 'Endereço sob consulta',
        });
        emailSent = result.success;
        emailDeliveryStatus = classifyEmailDelivery(result);
        if (!result.success) {
          emailError = result.error;
          emailErrorCode = result.errorCode ?? 'EMAIL_SEND_FAILED';
        }
      } catch (emailException) {
        emailError =
          emailException instanceof Error
            ? emailException.message
            : String(emailException);
        emailErrorCode = 'EMAIL_OUTCOME_UNKNOWN';
        emailDeliveryStatus = 'unknown';
        console.error('[APPOINTMENT_CONFIRM_EMAIL_ERROR]', {
          error: emailError,
          notificationFailed: true,
        });
      }
    }

    let pushDelivery = recipientEmail
      ? unknownCustomerWebPushDelivery()
      : noRecipientCustomerWebPushDelivery();
    if (recipientEmail) {
      try {
        const pushResult = await sendWebPushToCustomerEmail(recipientEmail, {
          title: 'Marcação confirmada · ' + barbershop.name,
          body:
            (service?.name || 'Serviço') +
            ' · ' +
            new Intl.DateTimeFormat('pt-PT', {
              timeZone: 'Europe/Lisbon',
              dateStyle: 'medium',
              timeStyle: 'short',
            }).format(new Date(appointment.date_hour)),
          url: '/my-bookings',
          tag: 'customer-booking-' + appointment.id,
        });
        pushDelivery = summarizeCustomerWebPushDelivery(pushResult);
      } catch (pushError) {
        pushDelivery = unknownCustomerWebPushDelivery();
        console.error(
          '[APPOINTMENT_CONFIRM_CUSTOMER_PUSH_ERROR]',
          pushError instanceof Error ? pushError.name : 'UNKNOWN',
        );
      }
    }

    await recordAppointmentNotificationDelivery(admin, {
      barbershopId,
      appointmentId: appointment.id,
      channel: 'email',
      type: 'booking_confirmation',
      provider: 'resend',
      status: emailDeliveryStatus,
      attemptedCount: recipientEmail ? 1 : 0,
      sentCount: emailSent ? 1 : 0,
      failedCount: emailDeliveryStatus === 'failed' ? 1 : 0,
      errorCode: emailErrorCode,
    });
    await recordAppointmentNotificationDelivery(admin, {
      barbershopId,
      appointmentId: appointment.id,
      channel: 'push',
      type: 'booking_confirmation',
      provider: 'web_push',
      status: pushDelivery.status,
      attemptedCount: pushDelivery.attemptedCount,
      sentCount: pushDelivery.sentCount,
      failedCount: pushDelivery.failedCount,
      subscriptionCount: pushDelivery.subscriptionCount,
      errorCode: pushDelivery.errorCode,
    });

    // Normal bookings already dispatch booking_created when they are created.
    // Only MB WAY prepayments defer this event until the team validates payment.
    if (isPrepaymentReview) {
      void dispatchAppointmentAutomations('booking_created', {
        appointmentId: appointment.id,
        barbershopId: barbershopId,
        clientId: appointment.client_id,
        manualEmail: appointment.manual_email,
        manualName: appointment.manual_name,
        serviceName: service?.name,
      });
    }

    return NextResponse.json({
      success: true,
      appointment: confirmedAppointment,
      prepaymentConfirmed: isPrepaymentReview,
      emailSent,
      emailError,
      message: emailSent
        ? 'Marcação confirmada e e-mail enviado.'
        : recipientEmail
          ? 'Marcação confirmada, mas não foi possível enviar o e-mail.'
          : 'Marcação confirmada. O cliente não tem e-mail associado.',
    });
  } catch (error) {
    console.error(
      '[APPOINTMENT_CONFIRM_ERROR]',
      error instanceof Error ? error.message : 'unknown error',
    );
    return NextResponse.json(
      { success: false, error: 'Erro interno ao confirmar a marcação.' },
      { status: 500 },
    );
  }
}

export const POST = withApiObservability(
  '/api/appointments/[appointmentId]/confirm',
  POST__unobserved,
);
