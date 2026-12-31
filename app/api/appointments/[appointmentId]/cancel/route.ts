import { withApiObservability } from '@/lib/observability/api';
import {
  recordAppointmentActivity,
  noRecipientCustomerWebPushDelivery,
  unknownCustomerWebPushDelivery,
} from '@/lib/appointments/activity';
import { NextResponse } from 'next/server';
import { hasBarbershopPlanFeature } from '@/lib/billing/runtime-plan-features';
import { resolveAccessPlanForUser } from '@/services/billing/plan-access.guard';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';
import { dispatchAppointmentAutomations } from '@/lib/automations/dispatch-appointment';
import { sendAppointmentCancellationEmail } from '@/lib/email/appointment-cancellation';
import { sendEmail } from '@/lib/email/transport';
import { sendWebPushToCustomerEmail } from '@/lib/notifications/providers/push';
import {
  classifyEmailDelivery,
  recordAppointmentNotificationDelivery,
  summarizeCustomerWebPushDelivery,
} from '@/lib/appointments/activity';

const ROLES = [
  'owner',
  'admin',
  'manager',
  'barber',
  'receptionist',
  'staff',
] as const;

async function DELETE__unobserved(
  request: Request,
  context: { params: Promise<{ appointmentId: string }> },
) {
  try {
    const { appointmentId } = await context.params;
    const tenant = await requireTenantAuthorization(request, ROLES);
    if (!tenant.ok)
      return NextResponse.json(
        { success: false, error: 'Sem autorização para cancelar a marcação.' },
        { status: tenant.status },
      );

    if (tenant.role !== 'owner') {
      const { data: grant, error } = await tenant.admin
        .from('barbershop_member_permissions')
        .select('permissions')
        .eq('barbershop_id', tenant.barbershopId)
        .eq('user_id', tenant.userId)
        .maybeSingle();
      if (error)
        return NextResponse.json(
          { success: false, error: 'Não foi possível validar as permissões.' },
          { status: 503 },
        );

      const permissions =
        grant?.permissions && typeof grant.permissions === 'object'
          ? (grant.permissions as Record<string, unknown>)
          : {};
      let allowed =
        permissions.agenda === true || permissions.appointments === true;

      if (!grant) {
        const legacy = await tenant.admin
          .from('staff_permissions')
          .select('allowed')
          .eq('barbershop_id', tenant.barbershopId)
          .eq('user_id', tenant.userId)
          .in('permission', ['agenda', 'appointments'])
          .eq('allowed', true)
          .limit(1)
          .maybeSingle();
        if (legacy.error)
          return NextResponse.json(
            {
              success: false,
              error: 'Não foi possível validar as permissões.',
            },
            { status: 503 },
          );
        allowed = legacy.data?.allowed === true;
      }

      if (!allowed)
        return NextResponse.json(
          { success: false, error: 'Sem permissão para cancelar marcações.' },
          { status: 403 },
        );
    }

    const plan = await resolveAccessPlanForUser(tenant.userId);
    if (!await hasBarbershopPlanFeature(tenant.barbershopId, plan, 'appointments'))
      return NextResponse.json(
        { success: false, error: 'A agenda não está incluída no plano.' },
        { status: 403 },
      );

    const { data: currentAppointment, error: currentAppointmentError } =
      await tenant.admin
        .from('appointments')
        .select('status,date_hour,payment_status')
        .eq('id', appointmentId)
        .eq('barbershop_id', tenant.barbershopId)
        .in('status', ['pending', 'scheduled'])
        .maybeSingle();

    if (currentAppointmentError)
      return NextResponse.json(
        {
          success: false,
          error: 'Não foi possível consultar o estado do pagamento.',
        },
        { status: 503 },
      );

    const { data: cancellingUser } = await tenant.admin
      .from('users')
      .select('name_complete')
      .eq('id', tenant.userId)
      .eq('barbershop_id', tenant.barbershopId)
      .maybeSingle();

    const cancelledAt = new Date().toISOString();
    const isPrepaymentReview =
      currentAppointment?.payment_status === 'awaiting_review';
    const paymentReviewUpdate = isPrepaymentReview
      ? {
          payment_status: 'rejected',
          payment_reviewed_at: cancelledAt,
          cancellation_reason: 'Pré-pagamento MB WAY rejeitado pelo barbeiro.',
        }
      : {};

    const { data: appointment, error } = await tenant.admin
      .from('appointments')
      .update({
        status: 'cancelled',
        cancelled_at: cancelledAt,
        cancellation_actor: 'staff',
        cancellation_actor_name:
          cancellingUser?.name_complete?.trim() || tenant.role,
        ...paymentReviewUpdate,
      })
      .eq('id', appointmentId)
      .eq('barbershop_id', tenant.barbershopId)
      .in('status', ['pending', 'scheduled'])
      .select(
        'id,date_hour,client_id,manual_email,manual_name,service_id,professional_id,payment_status,payment_amount,service_price,appointment_service_items(service_name,quantity,position),locations(timezone)',
      )
      .maybeSingle();

    if (error)
      return NextResponse.json(
        { success: false, error: 'Não foi possível cancelar a marcação.' },
        { status: 503 },
      );
    if (!appointment)
      return NextResponse.json(
        { success: false, error: 'Marcação não encontrada ou já processada.' },
        { status: 409 },
      );

    await recordAppointmentActivity(tenant.admin, {
      barbershopId: tenant.barbershopId,
      appointmentId: appointment.id,
      event: 'cancelled',
      actorType: 'staff',
      actorId: tenant.userId,
      actorName: cancellingUser?.name_complete?.trim() || null,
      metadata: {
        previousStatus: currentAppointment?.status ?? null,
        newStatus: 'cancelled',
        from: currentAppointment?.date_hour ?? null,
      },
    });

    const [shopResult, serviceResult, professionalResult, clientResult] =
      await Promise.all([
        tenant.admin
          .from('barbershops')
          .select('name,address,default_language')
          .eq('id', tenant.barbershopId)
          .maybeSingle(),
        appointment.service_id
          ? tenant.admin
              .from('services')
              .select('name,price')
              .eq('id', appointment.service_id)
              .eq('barbershop_id', tenant.barbershopId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        appointment.professional_id
          ? tenant.admin
              .from('professionals')
              .select('name')
              .eq('id', appointment.professional_id)
              .eq('barbershop_id', tenant.barbershopId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        appointment.client_id
          ? tenant.admin
              .from('users')
              .select('name_complete')
              .eq('id', appointment.client_id)
              .eq('barbershop_id', tenant.barbershopId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);

    const customerEmail = appointment.manual_email?.trim().toLowerCase() || '';
    const customerName =
      appointment.manual_name?.trim() ||
      clientResult.data?.name_complete?.trim() ||
      'Cliente';
    const barbershopName = shopResult.data?.name?.trim() || 'A tua barbearia';
    const language = shopResult.data?.default_language === 'en' ? 'en' : 'pt';
    const serviceItems = (appointment.appointment_service_items ?? [])
      .slice()
      .sort((a: any, b: any) => Number(a.position ?? 0) - Number(b.position ?? 0));
    const serviceName = serviceItems.length
      ? serviceItems
          .map((item: any) => `${item.service_name}${Number(item.quantity ?? 1) > 1 ? ` × ${item.quantity}` : ''}`)
          .join(' + ')
      : serviceResult.data?.name?.trim() || 'Serviço';
    const location = Array.isArray(appointment.locations)
      ? appointment.locations[0]
      : appointment.locations;
    const bookingTimeZone = location?.timezone || 'Europe/Lisbon';

    const bookingDate = new Intl.DateTimeFormat('pt-PT', {
      dateStyle: 'long',
      timeZone: bookingTimeZone,
    }).format(new Date(appointment.date_hour));
    const bookingTime = new Intl.DateTimeFormat('pt-PT', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: bookingTimeZone,
    }).format(new Date(appointment.date_hour));
    const emailResult = customerEmail
      ? isPrepaymentReview
        ? await sendEmail({
            to: customerEmail,
            toName: customerName,
            subject: `Não foi possível validar o pagamento — ${barbershopName}`,
            htmlContent: '<p>O pagamento MB WAY não foi validado. Contacta a barbearia para esclarecer a situação.</p>',
            templateId: 'mbway-payment-rejected',
            idempotencyKey: `mbway-rejected-${appointment.id}`,
            templateVariables: {
              CUSTOMER_NAME: customerName,
              BARBERSHOP_NAME: barbershopName,
              SERVICE_NAME: serviceName,
              SERVICE_PRICE: new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(Number(appointment.payment_amount ?? appointment.service_price ?? serviceResult.data?.price ?? 0)),
              BOOKING_DATE: bookingDate,
              BOOKING_TIME: bookingTime,
              BARBERSHOP_ADDRESS: shopResult.data?.address?.trim() || '—',
              APPOINTMENT_ID: appointment.id,
              REJECTION_REASON:
                'Não foi possível confirmar a receção do pagamento na conta MB WAY da barbearia. Contacta diretamente a barbearia para esclarecer a situação. Não efetues outro pagamento antes de receberes instruções.',
            },
          })
        : await sendAppointmentCancellationEmail({
            to: customerEmail,
            clientName: customerName,
            serviceName,
            professionalName: professionalResult.data?.name?.trim() || null,
            dateHour: appointment.date_hour,
            appointmentId: appointment.id,
            barbershopName,
            language,
          })
      : null;

    let pushDelivery = customerEmail
      ? unknownCustomerWebPushDelivery()
      : noRecipientCustomerWebPushDelivery();
    if (customerEmail) {
      try {
        const pushResult = await sendWebPushToCustomerEmail(customerEmail, {
          title:
            language === 'en'
              ? 'Your appointment was cancelled'
              : 'A tua marcação foi cancelada',
          body:
            (serviceResult.data?.name?.trim() || 'Serviço') +
            ' · ' +
            new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'pt-PT', {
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
          '[APPOINTMENT_CANCELLATION_CUSTOMER_PUSH_ERROR]',
          pushError instanceof Error ? pushError.name : 'UNKNOWN',
        );
      }
    }

    const { data: cancellationActivity, error: cancellationActivityError } =
      await tenant.admin
        .from('audit_logs')
        .select('id,metadata')
        .eq('barbershop_id', tenant.barbershopId)
        .eq('entity_type', 'appointment')
        .eq('entity_id', appointment.id)
        .eq('action', 'appointment.cancelled')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

    if (cancellationActivityError) {
      console.error('[APPOINTMENT_CANCELLATION_ACTIVITY_LOOKUP_FAILED]', {
        code: cancellationActivityError.code ?? 'UNKNOWN',
      });
    } else if (cancellationActivity) {
      const { error: activityUpdateError } = await tenant.admin
        .from('audit_logs')
        .update({
          metadata: {
            ...((cancellationActivity.metadata ?? {}) as Record<
              string,
              unknown
            >),
            notificationSent: emailResult?.success ?? false,
            notificationSkipped: !customerEmail,
            notificationRetryCount: 0,
          },
        })
        .eq('id', cancellationActivity.id)
        .eq('barbershop_id', tenant.barbershopId);
      if (activityUpdateError) {
        console.error('[APPOINTMENT_CANCELLATION_ACTIVITY_UPDATE_FAILED]', {
          code: activityUpdateError.code ?? 'UNKNOWN',
        });
      }
    }

    await recordAppointmentNotificationDelivery(tenant.admin, {
      barbershopId: tenant.barbershopId,
      appointmentId: appointment.id,
      channel: 'email',
      type: 'booking_cancellation',
      provider: 'resend',
      status:
        customerEmail && emailResult
          ? classifyEmailDelivery(emailResult)
          : 'no_recipient',
      attemptedCount: customerEmail ? 1 : 0,
      sentCount: emailResult?.success ? 1 : 0,
      failedCount:
        customerEmail &&
        emailResult &&
        !emailResult.success &&
        classifyEmailDelivery(emailResult) === 'failed'
          ? 1
          : 0,
      errorCode:
        customerEmail && emailResult && !emailResult.success
          ? (emailResult.errorCode ?? 'EMAIL_SEND_FAILED')
          : null,
    });
    await recordAppointmentNotificationDelivery(tenant.admin, {
      barbershopId: tenant.barbershopId,
      appointmentId: appointment.id,
      channel: 'push',
      type: 'booking_cancellation',
      provider: 'web_push',
      status: pushDelivery.status,
      attemptedCount: pushDelivery.attemptedCount,
      sentCount: pushDelivery.sentCount,
      failedCount: pushDelivery.failedCount,
      subscriptionCount: pushDelivery.subscriptionCount,
      errorCode: pushDelivery.errorCode,
    });

    if (emailResult && !emailResult.success) {
      console.error('[APPOINTMENT_CANCELLATION_EMAIL_FAILED]', {
        appointmentId: appointment.id,
        reasonCode:
          'errorCode' in emailResult
            ? emailResult.errorCode
            : 'EMAIL_SEND_FAILED',
        hasRecipient: true,
        // Never log the recipient or a provider response that could contain PII.
      });
    }

    // Keep optional marketing automations separate from the mandatory
    // transactional cancellation notice sent above.
    void dispatchAppointmentAutomations('booking_cancelled', {
      appointmentId: appointment.id,
      barbershopId: tenant.barbershopId,
      clientId: appointment.client_id,
      manualEmail: appointment.manual_email,
      manualName: appointment.manual_name,
      serviceName: serviceResult.data?.name ?? null,
    });

    return NextResponse.json({
      success: true,
      emailSent: emailResult?.success ?? false,
      emailSkipped: !customerEmail,
      emailError:
        emailResult && !emailResult.success ? emailResult.error : null,
      appointment: {
        id: appointment.id,
        status: 'cancelled',
        prepaymentRejected: isPrepaymentReview,
      },
    });
  } catch (error) {
    console.error(
      '[MOBILE_APPOINTMENT_CANCEL_ERROR]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      { success: false, error: 'Erro interno ao cancelar a marcação.' },
      { status: 500 },
    );
  }
}

export const DELETE = withApiObservability(
  '/api/appointments/[appointmentId]/cancel',
  DELETE__unobserved,
);
