import { withApiObservability } from '@/lib/observability/api';
import {
  recordAppointmentActivity,
  noRecipientCustomerWebPushDelivery,
  unknownCustomerWebPushDelivery,
} from '@/lib/appointments/activity';
import { NextResponse } from 'next/server';
import { UUID_PATTERN, isValidDate } from '@/lib/validation';
import { readJsonObject } from '@/lib/security/request-validation';
import { hasBarbershopPlanFeature } from '@/lib/billing/runtime-plan-features';
import { resolveAccessPlanForUser } from '@/services/billing/plan-access.guard';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';
import {
  canAccessLocation,
  resolveLocationAccessScope,
} from '@/services/modules/location-authorization';
import {
  notifyBarberOfAppointmentChange,
  sendCustomerAppointmentRescheduledEmail,
} from '@/lib/email/appointment-change-notifications';
import { sendWebPushToCustomerEmail } from '@/lib/notifications/providers/push';
import { dispatchAppointmentWhatsApp } from '@/lib/notifications/twilio/dispatch';
import {
  classifyEmailDelivery,
  recordAppointmentNotificationDelivery,
  summarizeCustomerWebPushDelivery,
} from '@/lib/appointments/activity';
import { getReservedAppointmentMinutes } from '@/lib/bookings/appointment-capacity';
import {
  getZonedDayRange,
  getZonedNow,
  getZonedWeekday,
  toZonedDateTimeUtc,
} from '@/lib/bookings/time-zone';
import {
  appointmentsShareProfessionalCapacity,
  getDailySchedule,
  isSlotWithinDailySchedule,
  normalizeWeeklySchedule,
} from '@/lib/scheduling/weekly-schedule';

const ROLES = [
  'owner',
  'admin',
  'manager',
  'barber',
  'receptionist',
  'staff',
] as const;

function hasAgendaGrant(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const permissions = value as Record<string, unknown>;
  return permissions.agenda === true || permissions.appointments === true;
}

function minutes(value: string): number {
  const [hour, minute] = value.slice(0, 5).split(':').map(Number);
  return hour * 60 + minute;
}

async function PATCH__unobserved(
  request: Request,
  context: { params: Promise<{ appointmentId: string }> },
) {
  try {
    const { appointmentId } = await context.params;
    if (!UUID_PATTERN.test(appointmentId)) {
      return NextResponse.json(
        { success: false, error: 'Identificador de marcação inválido.' },
        { status: 400 },
      );
    }

    const tenant = await requireTenantAuthorization(request, ROLES);
    if (!tenant.ok) {
      return NextResponse.json(
        {
          success: false,
          error:
            tenant.status === 401
              ? 'Sessão inválida.'
              : 'Sem permissão para alterar marcações.',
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
      if (grantError)
        return NextResponse.json(
          {
            success: false,
            error: 'Não foi possível validar as permissões da agenda.',
          },
          { status: 503 },
        );
      let allowed = grant ? hasAgendaGrant(grant.permissions) : false;
      if (!grant) {
        const { data: legacy, error } = await tenant.admin
          .from('staff_permissions')
          .select('allowed')
          .eq('barbershop_id', tenant.barbershopId)
          .eq('user_id', tenant.userId)
          .in('permission', ['agenda', 'appointments'])
          .eq('allowed', true)
          .limit(1)
          .maybeSingle();
        if (error)
          return NextResponse.json(
            {
              success: false,
              error: 'Não foi possível validar as permissões da agenda.',
            },
            { status: 503 },
          );
        allowed = legacy?.allowed === true;
      }
      if (!allowed)
        return NextResponse.json(
          { success: false, error: 'Sem permissão para alterar marcações.' },
          { status: 403 },
        );
    }
    const plan = await resolveAccessPlanForUser(tenant.userId);
    if (!await hasBarbershopPlanFeature(tenant.barbershopId, plan, 'appointments'))
      return NextResponse.json(
        {
          success: false,
          error: 'A agenda não está incluída no plano desta barbearia.',
        },
        { status: 403 },
      );

    const bodyResult = await readJsonObject(request, {
      maxBytes: 2048,
      allowedKeys: [
        'date',
        'time',
        'serviceId',
        'professionalId',
        'locationId',
        'reason',
      ],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const date =
      typeof bodyResult.value.date === 'string' ? bodyResult.value.date : '';
    const time =
      typeof bodyResult.value.time === 'string' ? bodyResult.value.time : '';
    const requestedServiceId =
      typeof bodyResult.value.serviceId === 'string'
        ? bodyResult.value.serviceId
        : undefined;
    const requestedProfessionalId =
      typeof bodyResult.value.professionalId === 'string'
        ? bodyResult.value.professionalId
        : undefined;
    const hasRequestedLocation = Object.prototype.hasOwnProperty.call(
      bodyResult.value,
      'locationId',
    );
    const requestedLocationId = hasRequestedLocation
      ? bodyResult.value.locationId === null
        ? null
        : typeof bodyResult.value.locationId === 'string'
          ? bodyResult.value.locationId.trim()
          : undefined
      : undefined;
    const reason =
      typeof bodyResult.value.reason === 'string'
        ? bodyResult.value.reason.trim().slice(0, 500)
        : '';
    if (
      !isValidDate(date) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
      (requestedServiceId && !UUID_PATTERN.test(requestedServiceId)) ||
      (requestedProfessionalId &&
        !UUID_PATTERN.test(requestedProfessionalId)) ||
      (hasRequestedLocation &&
        requestedLocationId !== null &&
        (typeof requestedLocationId !== 'string' ||
          !UUID_PATTERN.test(requestedLocationId))) ||
      (hasRequestedLocation && requestedLocationId === undefined)
    ) {
      return NextResponse.json(
        { success: false, error: 'Indica uma data e hora válidas.' },
        { status: 400 },
      );
    }

    const { admin, barbershopId } = tenant;
    const { data: appointment, error: appointmentError } = await admin
      .from('appointments')
      .select(
        'id,status,date_hour,duration_minutes,buffer_minutes,location_id,professional_id,service_id,service_price,manual_email,manual_name,manual_phone,client_id,payment_status,payment_amount,services(id,name,price,duration,buffer_minutes),appointment_service_items(service_id,service_name,service_price,duration_minutes,buffer_minutes,position),professionals(id,name,active,weekly_schedule,buffer_minutes)',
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

    const { data: sourceLocation, error: sourceLocationError } =
      appointment.location_id
        ? await admin
            .from('locations')
            .select(
              'id,name,address,timezone,weekly_schedule,opening_time,closing_time,lunch_start,lunch_end,closed_days,active,booking_enabled',
            )
            .eq('id', appointment.location_id)
            .eq('parent_barbershop_id', barbershopId)
            .maybeSingle()
        : { data: null, error: null };
    if (sourceLocationError || (appointment.location_id && !sourceLocation))
      return NextResponse.json(
        {
          success: false,
          error: 'Não foi possível validar a localização da marcação.',
        },
        { status: 503 },
      );

    const nextLocationId =
      requestedLocationId === undefined
        ? appointment.location_id
        : requestedLocationId;
    if (nextLocationId !== appointment.location_id && reason.length < 3) {
      return NextResponse.json(
        {
          success: false,
          error: 'Indica o motivo da transferência entre localizações.',
        },
        { status: 400 },
      );
    }
    if (nextLocationId === null && appointment.location_id !== null) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Uma marcação associada a uma unidade não pode ser transferida para o âmbito global.',
        },
        { status: 409 },
      );
    }
    const { data: targetLocation, error: targetLocationError } = nextLocationId
      ? await admin
          .from('locations')
          .select(
            'id,name,address,timezone,weekly_schedule,opening_time,closing_time,lunch_start,lunch_end,closed_days,active,booking_enabled',
          )
          .eq('id', nextLocationId)
          .eq('parent_barbershop_id', barbershopId)
          .maybeSingle()
      : { data: null, error: null };
    if (targetLocationError || (nextLocationId && !targetLocation))
      return NextResponse.json(
        {
          success: false,
          error: 'A localização de destino não pertence a esta organização.',
        },
        { status: 409 },
      );

    const locationScope = await resolveLocationAccessScope(
      admin,
      barbershopId,
      tenant.userId,
      tenant.role,
    );
    if (
      tenant.role !== 'owner' &&
      (!canAccessLocation(locationScope, appointment.location_id ?? null) ||
        !canAccessLocation(locationScope, nextLocationId ?? null))
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Não tens permissões sobre a localização de origem ou destino.',
        },
        { status: 403 },
      );
    }
    const timeZone = targetLocation?.timezone || 'Europe/Lisbon';

    // Completed appointments are historical records. Correct their actual
    // service details without applying future-slot availability rules or
    // sending customer/barber reschedule notifications.
    if (appointment.status === 'completed') {
      if (nextLocationId !== appointment.location_id) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Não é possível transferir uma marcação concluída; apenas corrigir os seus dados históricos.',
          },
          { status: 409 },
        );
      }
      const correctedDateHour =
        toZonedDateTimeUtc(date, time, timeZone)?.toISOString() ?? null;
      if (!correctedDateHour) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Esta hora local não existe devido à mudança de hora. Escolhe outra hora.',
          },
          { status: 400 },
        );
      }

      const nextServiceId =
        requestedServiceId === undefined
          ? appointment.service_id
          : requestedServiceId || null;
      const nextProfessionalId =
        requestedProfessionalId === undefined
          ? appointment.professional_id
          : requestedProfessionalId || null;
      if (!nextServiceId) {
        return NextResponse.json(
          { success: false, error: 'Seleciona um serviço válido.' },
          { status: 400 },
        );
      }
      const completedBundleItems = (appointment.appointment_service_items ?? [])
        .slice()
        .sort((x: any, y: any) => x.position - y.position);
      if (
        completedBundleItems.length > 1 &&
        nextServiceId !== appointment.service_id
      )
        return NextResponse.json(
          {
            success: false,
            error:
              'Esta marcação inclui vários serviços. Não é possível alterar apenas um deles.',
          },
          { status: 409 },
        );

      const [
        { data: selectedService, error: selectedServiceError },
        professionalResult,
      ] = await Promise.all([
        admin
          .from('services')
          .select('id,name,price,duration,buffer_minutes,is_active')
          .eq('id', nextServiceId)
          .eq('barbershop_id', barbershopId)
          .maybeSingle(),
        nextProfessionalId
          ? admin
              .from('professionals')
              .select('id,name,active,buffer_minutes')
              .eq('id', nextProfessionalId)
              .eq('barbershop_id', barbershopId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);
      const selectedProfessional = professionalResult.data;
      const serviceChanged = nextServiceId !== appointment.service_id;
      const professionalChanged =
        nextProfessionalId !== appointment.professional_id;

      if (
        selectedServiceError ||
        !selectedService ||
        (serviceChanged && selectedService.is_active !== true)
      ) {
        return NextResponse.json(
          {
            success: false,
            error: 'O serviço selecionado já não está disponível.',
          },
          { status: 409 },
        );
      }
      if (nextProfessionalId && completedBundleItems.length > 1) {
        const bundleServiceIds = completedBundleItems.map(
          (item: any) => item.service_id,
        );
        const { data: assignments, error: assignmentsError } = await admin
          .from('professional_service_assignments')
          .select('service_id')
          .eq('barbershop_id', barbershopId)
          .eq('professional_id', nextProfessionalId);
        if (assignmentsError)
          return NextResponse.json(
            {
              success: false,
              error: 'Não foi possível validar os serviços deste barbeiro.',
            },
            { status: 503 },
          );
        const assignedIds = new Set(
          (assignments ?? []).map((item: any) => item.service_id),
        );
        if (
          assignedIds.size > 0 &&
          bundleServiceIds.some((id: string) => !assignedIds.has(id))
        )
          return NextResponse.json(
            {
              success: false,
              error:
                'Este barbeiro não realiza todos os serviços desta marcação.',
            },
            { status: 409 },
          );
      }
      if (
        professionalResult.error ||
        (nextProfessionalId && !selectedProfessional) ||
        (professionalChanged && selectedProfessional?.active !== true)
      ) {
        return NextResponse.json(
          {
            success: false,
            error: 'O barbeiro selecionado já não está disponível.',
          },
          { status: 409 },
        );
      }

      const durationMinutes = Math.max(
        1,
        Math.min(
          1440,
          Math.round(
            Number(
              serviceChanged
                ? (selectedService.duration ?? 30)
                : (appointment.duration_minutes ??
                    selectedService.duration ??
                    30),
            ),
          ),
        ),
      );
      const serviceBufferMinutes =
        completedBundleItems.length > 1
          ? Math.min(
              120,
              completedBundleItems.reduce(
                (total: number, item: any) =>
                  total + Math.max(0, Number(item.buffer_minutes ?? 0)),
                0,
              ),
            )
          : Math.max(
              0,
              Math.min(
                120,
                Math.round(Number(selectedService.buffer_minutes ?? 0)),
              ),
            );
      const bufferMinutes =
        selectedProfessional?.buffer_minutes == null
          ? serviceBufferMinutes
          : Math.max(
              0,
              Math.min(
                120,
                Math.round(Number(selectedProfessional.buffer_minutes) || 0),
              ),
            );

      let correction = admin
        .from('appointments')
        .update({
          date_hour: correctedDateHour,
          service_id: nextServiceId,
          professional_id: nextProfessionalId,
          duration_minutes: durationMinutes,
          buffer_minutes: bufferMinutes,
          ...(serviceChanged
            ? { service_price: Number(selectedService.price ?? 0) }
            : {}),
        })
        .eq('id', appointmentId)
        .eq('barbershop_id', barbershopId)
        .eq('status', 'completed')
        .eq('date_hour', appointment.date_hour);
      correction = appointment.service_id
        ? correction.eq('service_id', appointment.service_id)
        : correction.is('service_id', null);
      correction = appointment.professional_id
        ? correction.eq('professional_id', appointment.professional_id)
        : correction.is('professional_id', null);

      const { data: updated, error: updateError } = await correction
        .select(
          'id,date_hour,status,service_id,professional_id,service_price,duration_minutes,buffer_minutes',
        )
        .maybeSingle();

      if (updateError) {
        console.error(
          '[COMPLETED_APPOINTMENT_CORRECTION_ERROR]',
          updateError.code ?? 'UNKNOWN',
        );
        return NextResponse.json(
          { success: false, error: 'Não foi possível corrigir o atendimento.' },
          { status: 503 },
        );
      }
      if (!updated) {
        return NextResponse.json(
          {
            success: false,
            error:
              'O atendimento já foi alterado. Atualiza a agenda e tenta novamente.',
          },
          { status: 409 },
        );
      }

      const previousService = Array.isArray(appointment.services)
        ? appointment.services[0]
        : appointment.services;
      const previousProfessional = Array.isArray(appointment.professionals)
        ? appointment.professionals[0]
        : appointment.professionals;

      await recordAppointmentActivity(admin, {
        barbershopId,
        appointmentId,
        event: 'corrected',
        actorType: 'staff',
        actorId: tenant.userId,
        metadata: {
          from: appointment.date_hour,
          to: correctedDateHour,
          previousServiceId: appointment.service_id,
          serviceId: nextServiceId,
          previousServiceName: String(
            previousService?.name || 'Serviço',
          ).trim(),
          serviceName:
            (appointment.appointment_service_items ?? [])
              .slice()
              .sort((a: any, b: any) => a.position - b.position)
              .map((item: any) => item.service_name)
              .join(' + ') || String(selectedService.name || 'Serviço').trim(),
          previousProfessionalId: appointment.professional_id,
          professionalId: nextProfessionalId,
          previousProfessionalName: String(
            previousProfessional?.name || 'Sem preferência',
          ).trim(),
          professionalName: String(
            selectedProfessional?.name || 'Sem preferência',
          ).trim(),
          completedAppointmentCorrected: true,
        },
      });

      return NextResponse.json(
        {
          success: true,
          corrected: true,
          appointment: updated,
          notificationSent: false,
          notificationSkipped: false,
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (
      targetLocation &&
      (targetLocation.active !== true ||
        targetLocation.booking_enabled === false)
    )
      return NextResponse.json(
        {
          success: false,
          error:
            'A localização de destino está arquivada ou não aceita marcações.',
        },
        { status: 409 },
      );
    if (!['pending', 'scheduled'].includes(appointment.status))
      return NextResponse.json(
        {
          success: false,
          error: 'Só podes remarcar marcações pendentes ou confirmadas.',
        },
        { status: 409 },
      );

    const todayParts = getZonedNow(timeZone);
    if (
      date < todayParts.date ||
      (date === todayParts.date && time <= todayParts.time)
    ) {
      return NextResponse.json(
        { success: false, error: 'A nova data tem de estar no futuro.' },
        { status: 400 },
      );
    }
    const newDateHour =
      toZonedDateTimeUtc(date, time, timeZone)?.toISOString() ?? null;
    if (!newDateHour) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Esta hora local não existe devido à mudança de hora. Escolhe outro horário.',
        },
        { status: 400 },
      );
    }
    const nextServiceId =
      requestedServiceId === undefined
        ? appointment.service_id
        : requestedServiceId || null;
    const nextProfessionalId =
      requestedProfessionalId === undefined
        ? appointment.professional_id
        : requestedProfessionalId || null;
    if (!nextServiceId) {
      return NextResponse.json(
        { success: false, error: 'Seleciona um serviço válido.' },
        { status: 400 },
      );
    }
    const bundleItems = (appointment.appointment_service_items ?? [])
      .slice()
      .sort((x: any, y: any) => x.position - y.position);
    if (bundleItems.length > 1 && nextServiceId !== appointment.service_id)
      return NextResponse.json(
        {
          success: false,
          error:
            'Esta marcação inclui vários serviços. Não é possível alterar apenas um deles.',
        },
        { status: 409 },
      );

    const [
      { data: selectedService, error: selectedServiceError },
      professionalResult,
    ] = await Promise.all([
      admin
        .from('services')
        .select('id,name,price,duration,buffer_minutes,is_active')
        .eq('id', nextServiceId)
        .eq('barbershop_id', barbershopId)
        .maybeSingle(),
      nextProfessionalId
        ? admin
            .from('professionals')
            .select('id,name,active,weekly_schedule,buffer_minutes')
            .eq('id', nextProfessionalId)
            .eq('barbershop_id', barbershopId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    const selectedProfessional = professionalResult.data;
    const serviceChanged = nextServiceId !== appointment.service_id;
    const professionalChanged =
      nextProfessionalId !== appointment.professional_id;
    if (
      selectedServiceError ||
      !selectedService ||
      (serviceChanged && selectedService.is_active !== true)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'O serviço selecionado já não está disponível.',
        },
        { status: 409 },
      );
    }
    if (nextProfessionalId && bundleItems.length > 1) {
      const bundleServiceIds = bundleItems.map((item: any) => item.service_id);
      const { data: assignments, error: assignmentsError } = await admin
        .from('professional_service_assignments')
        .select('service_id')
        .eq('barbershop_id', barbershopId)
        .eq('professional_id', nextProfessionalId);
      if (assignmentsError)
        return NextResponse.json(
          {
            success: false,
            error: 'Não foi possível validar os serviços deste barbeiro.',
          },
          { status: 503 },
        );
      const assignedIds = new Set(
        (assignments ?? []).map((item: any) => item.service_id),
      );
      if (
        assignedIds.size > 0 &&
        bundleServiceIds.some((id: string) => !assignedIds.has(id))
      )
        return NextResponse.json(
          {
            success: false,
            error:
              'Este barbeiro não realiza todos os serviços desta marcação.',
          },
          { status: 409 },
        );
    }
    if (
      professionalResult.error ||
      (nextProfessionalId && !selectedProfessional) ||
      (professionalChanged && selectedProfessional?.active !== true)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'O barbeiro selecionado já não está disponível.',
        },
        { status: 409 },
      );
    }
    if (nextLocationId) {
      const [serviceAssignment, professionalAssignment] = await Promise.all([
        admin
          .from('location_services')
          .select('service_id')
          .eq('barbershop_id', barbershopId)
          .eq('location_id', nextLocationId)
          .in(
            'service_id',
            bundleItems.length > 1
              ? bundleItems.map((item: any) => item.service_id)
              : [nextServiceId],
          )
          .eq('active', true),
        nextProfessionalId
          ? admin
              .from('professional_locations')
              .select('professional_id')
              .eq('barbershop_id', barbershopId)
              .eq('location_id', nextLocationId)
              .eq('professional_id', nextProfessionalId)
              .eq('active', true)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);
      if (serviceAssignment.error || professionalAssignment.error)
        return NextResponse.json(
          {
            success: false,
            error:
              'Não foi possível validar os serviços e profissionais desta localização.',
          },
          { status: 503 },
        );
      const expectedLocationServiceCount =
        bundleItems.length > 1 ? bundleItems.length : 1;
      if (
        (serviceAssignment.data?.length ?? 0) !==
          expectedLocationServiceCount ||
        (nextProfessionalId && !professionalAssignment.data)
      )
        return NextResponse.json(
          {
            success: false,
            error:
              'O serviço ou profissional não está disponível nesta localização.',
          },
          { status: 409 },
        );
    }

    if (
      serviceChanged &&
      ['awaiting_review', 'confirmed'].includes(
        String(appointment.payment_status ?? ''),
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Não é possível alterar o serviço enquanto existir um pagamento pendente ou confirmado associado. Contacta a barbearia para ajustar o pagamento.',
        },
        { status: 409 },
      );
    }

    const durationMinutes = serviceChanged
      ? Math.max(
          1,
          Math.min(1440, Math.round(Number(selectedService.duration ?? 30))),
        )
      : Math.max(
          1,
          Math.min(
            1440,
            Math.round(
              Math.max(
                Number(appointment.duration_minutes ?? 0),
                Number(selectedService.duration ?? 30),
              ),
            ),
          ),
        );
    const serviceBufferMinutes =
      bundleItems.length > 1
        ? Math.min(
            120,
            bundleItems.reduce(
              (total: number, item: any) =>
                total + Math.max(0, Number(item.buffer_minutes ?? 0)),
              0,
            ),
          )
        : Math.max(
            0,
            Math.min(
              120,
              Math.round(Number(selectedService.buffer_minutes ?? 0)),
            ),
          );
    const bufferMinutes =
      selectedProfessional?.buffer_minutes == null
        ? serviceBufferMinutes
        : Math.max(
            0,
            Math.min(
              120,
              Math.round(Number(selectedProfessional.buffer_minutes) || 0),
            ),
          );
    const startMinutes = minutes(time);
    const reservedMinutes = durationMinutes + bufferMinutes;
    const endMinutes =
      startMinutes + Math.max(reservedMinutes, durationMinutes + bufferMinutes);

    const [
      { data: shop, error: shopError },
      { data: blocks, error: blocksError },
      { data: others, error: othersError },
      { data: professionalSchedule, error: professionalScheduleError },
    ] = await Promise.all([
      admin
        .from('barbershops')
        .select(
          'name,address,default_language,opening_time,closing_time,lunch_start,lunch_end,closed_days,weekly_schedule',
        )
        .eq('id', barbershopId)
        .maybeSingle(),
      admin
        .from('schedule_blocks')
        .select('location_id,professional_id,start_time,end_time,reason')
        .eq('barbershop_id', barbershopId)
        .eq('date', date),
      (() => {
        const bounds = getZonedDayRange(date, timeZone);
        const startWithOverlap = new Date(
          new Date(bounds.start).getTime() - 26 * 60 * 60_000,
        ).toISOString();
        return admin
          .from('appointments')
          .select(
            'id,date_hour,duration_minutes,buffer_minutes,professional_id,location_id,services(duration,buffer_minutes)',
          )
          .eq('barbershop_id', barbershopId)
          .gte('date_hour', startWithOverlap)
          .lt('date_hour', bounds.end)
          .in('status', ['pending', 'scheduled'])
          .neq('id', appointmentId);
      })(),
      nextProfessionalId
        ? admin
            .from('professionals')
            .select('weekly_schedule')
            .eq('id', nextProfessionalId)
            .eq('barbershop_id', barbershopId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (
      shopError ||
      blocksError ||
      othersError ||
      professionalScheduleError ||
      (nextProfessionalId && !professionalSchedule)
    )
      return NextResponse.json(
        {
          success: false,
          error: 'Não foi possível validar a disponibilidade.',
        },
        { status: 503 },
      );

    const shopSchedule = normalizeWeeklySchedule(
      targetLocation?.weekly_schedule ?? shop?.weekly_schedule,
      targetLocation ?? shop ?? undefined,
    );
    const effectiveSchedule = professionalSchedule?.weekly_schedule
      ? normalizeWeeklySchedule(professionalSchedule.weekly_schedule)
      : shopSchedule;
    const weekday =
      getZonedWeekday(date, timeZone) ?? new Date(`${date}T12:00:00`).getDay();
    const daySchedule = getDailySchedule(effectiveSchedule, weekday);
    if (daySchedule.day_off)
      return NextResponse.json(
        { success: false, error: 'O barbeiro está de folga neste dia.' },
        { status: 409 },
      );
    if (!isSlotWithinDailySchedule(daySchedule, startMinutes, endMinutes))
      return NextResponse.json(
        {
          success: false,
          error:
            'O horário está fora dos períodos de trabalho ou coincide com uma pausa.',
        },
        { status: 409 },
      );

    const block = (blocks ?? []).find(
      (item) =>
        (!item.location_id || item.location_id === nextLocationId) &&
        (!nextProfessionalId ||
          !item.professional_id ||
          item.professional_id === nextProfessionalId) &&
        (!item.start_time ||
          !item.end_time ||
          (startMinutes < minutes(item.end_time) &&
            endMinutes > minutes(item.start_time))),
    );
    if (block)
      return NextResponse.json(
        {
          success: false,
          error: String(block.reason || 'O horário está bloqueado.'),
        },
        { status: 409 },
      );
    const candidateStartMs = new Date(newDateHour).getTime();
    const candidateEndMs = candidateStartMs + reservedMinutes * 60_000;
    const conflict = (others ?? []).some((item) => {
      if (
        !appointmentsShareProfessionalCapacity(
          nextProfessionalId,
          item.professional_id,
        )
      )
        return false;
      const otherStartMs = new Date(item.date_hour).getTime();
      if (!Number.isFinite(otherStartMs)) return false;
      const otherEndMs =
        otherStartMs + getReservedAppointmentMinutes(item) * 60_000;
      return candidateStartMs < otherEndMs && candidateEndMs > otherStartMs;
    });
    if (conflict)
      return NextResponse.json(
        {
          success: false,
          error: 'Este horário já está ocupado. Escolhe outro.',
        },
        { status: 409 },
      );

    if (
      newDateHour === appointment.date_hour &&
      nextServiceId === appointment.service_id &&
      nextProfessionalId === appointment.professional_id &&
      nextLocationId === appointment.location_id
    ) {
      return NextResponse.json(
        { success: true, unchanged: true, appointment },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (reason.length < 3) {
      return NextResponse.json(
        { success: false, error: 'Indica o motivo da alteração da marcação.' },
        { status: 400 },
      );
    }

    const { data: updated, error: updateError } = await (admin as any).rpc(
      'reschedule_appointment_for_location_atomic',
      {
        p_appointment_id: appointmentId,
        p_barbershop_id: barbershopId,
        p_expected_date_hour: appointment.date_hour,
        p_expected_location_id: appointment.location_id,
        p_location_id: nextLocationId,
        p_date_hour: newDateHour,
        p_service_id: nextServiceId,
        p_professional_id: nextProfessionalId,
        p_duration_minutes: durationMinutes,
        p_buffer_minutes: bufferMinutes,
        p_service_price: serviceChanged
          ? Number(selectedService.price ?? 0)
          : Number(appointment.service_price ?? selectedService.price ?? 0),
        p_actor_id: tenant.userId,
        p_reason:
          reason ||
          (nextLocationId !== appointment.location_id
            ? 'Transferência entre localizações solicitada pela equipa.'
            : null),
        p_actor_type: 'staff',
        p_actor_name: null,
        p_expected_customer_reschedule_count: null,
      },
    );
    if (updateError) {
      if (
        updateError.code === '23P01' ||
        updateError.code === '23505' ||
        updateError.code === '40001' ||
        [
          'APPOINTMENT_CHANGED',
          'BOOKING_CONFLICT',
          'SCHEDULE_BLOCK_OVERLAPS_APPOINTMENT',
        ].includes(String(updateError.message ?? ''))
      )
        return NextResponse.json(
          {
            success: false,
            error: 'Este horário acabou de ser ocupado. Escolhe outro.',
          },
          { status: 409 },
        );
      console.error(
        '[PRO_APPOINTMENT_RESCHEDULE_ERROR]',
        updateError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { success: false, error: 'Não foi possível remarcar a marcação.' },
        { status: updateError.code === '22023' ? 409 : 503 },
      );
    }
    if (!updated)
      return NextResponse.json(
        {
          success: false,
          error:
            'A marcação já foi alterada. Atualiza a agenda e tenta novamente.',
        },
        { status: 409 },
      );
    const [{ data: client }] = await Promise.all([
      appointment.client_id
        ? admin
            .from('users')
            .select('name_complete,email,num_phone')
            .eq('id', appointment.client_id)
            .eq('barbershop_id', barbershopId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

    const previousService = Array.isArray(appointment.services)
      ? appointment.services[0]
      : appointment.services;
    const previousProfessional = Array.isArray(appointment.professionals)
      ? appointment.professionals[0]
      : appointment.professionals;
    const recipientEmail =
      appointment.manual_email?.trim().toLowerCase() ||
      client?.email?.trim().toLowerCase() ||
      '';
    const recipientName =
      appointment.manual_name?.trim() ||
      client?.name_complete?.trim() ||
      'Cliente';
    const recipientPhone =
      appointment.manual_phone?.trim() || client?.num_phone?.trim() || '';
    if (recipientPhone) {
      const language = shop?.default_language === 'en' ? 'en' : 'pt';
      const serviceName =
        (appointment.appointment_service_items ?? [])
          .slice()
          .sort((a: any, b: any) => a.position - b.position)
          .map((item: any) => item.service_name)
          .join(' + ') || String(selectedService.name || 'Serviço').trim();
      const newBookingDate = new Intl.DateTimeFormat(
        language === 'en' ? 'en-GB' : 'pt-PT',
        { timeZone, dateStyle: 'medium' },
      ).format(new Date(updated.date_hour));
      const newBookingTime = new Intl.DateTimeFormat(
        language === 'en' ? 'en-GB' : 'pt-PT',
        { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
      ).format(new Date(updated.date_hour));
      try {
        await dispatchAppointmentWhatsApp({
          admin,
          barbershopId,
          appointmentId: appointment.id,
          phone: recipientPhone,
          template: 'rescheduled',
          language,
          templateVariables: {
            '1': recipientName,
            '2': serviceName,
            '3': String(selectedProfessional?.name || 'Sem preferência'),
            '4': newBookingDate,
            '5': newBookingTime,
            '6': String(shop?.name || 'A tua barbearia').trim(),
            '7': targetLocation?.address ?? shop?.address ?? '',
          },
          smsFallbackBody:
            language === 'en'
              ? `Your appointment at ${String(shop?.name || 'the barbershop').trim()} has been changed to ${newBookingDate} at ${newBookingTime}.`
              : `A tua marcação na ${String(shop?.name || 'barbearia').trim()} foi alterada para ${newBookingDate} às ${newBookingTime}.`,
          idempotencyKey: `booking-rescheduled:${appointment.id}:${updated.date_hour}:${nextServiceId}:${nextProfessionalId ?? 'none'}:${nextLocationId ?? 'none'}`,
        });
      } catch (notificationError) {
        console.error('[APPOINTMENT_RESCHEDULE_TWILIO_ERROR]', {
          appointmentId: appointment.id,
          error:
            notificationError instanceof Error
              ? notificationError.name
              : 'UNKNOWN',
        });
      }
    }
    let notificationSent = false;
    let emailDeliveryStatus:
      'accepted' | 'failed' | 'unknown' | 'no_recipient' = recipientEmail
      ? 'unknown'
      : 'no_recipient';
    let emailDeliveryErrorCode: string | null = null;
    let pushDelivery = recipientEmail
      ? unknownCustomerWebPushDelivery()
      : noRecipientCustomerWebPushDelivery();
    if (recipientEmail) {
      try {
        const emailResult = await sendCustomerAppointmentRescheduledEmail({
          to: recipientEmail,
          customerName: recipientName,
          barbershopName: String(shop?.name || 'A tua barbearia').trim(),
          locationName: targetLocation?.name ?? undefined,
          locationAddress: targetLocation?.address ?? undefined,
          previousLocationName: sourceLocation?.name ?? undefined,
          previousTimeZone: sourceLocation?.timezone || 'Europe/Lisbon',
          serviceName:
            (appointment.appointment_service_items ?? [])
              .slice()
              .sort((a: any, b: any) => a.position - b.position)
              .map((item: any) => item.service_name)
              .join(' + ') || String(selectedService.name || 'Serviço').trim(),
          previousServiceName: String(
            previousService?.name || 'Serviço',
          ).trim(),
          previousProfessionalName: String(
            previousProfessional?.name || 'Sem preferência',
          ).trim(),
          professionalName: String(
            selectedProfessional?.name || 'Sem preferência',
          ).trim(),
          previousDateHour: appointment.date_hour,
          newDateHour: updated.date_hour,
          appointmentId: appointment.id,
          status: updated.status === 'scheduled' ? 'scheduled' : 'pending',
          language: shop?.default_language === 'en' ? 'en' : 'pt',
          timeZone,
        });
        notificationSent = emailResult.success;
        emailDeliveryStatus = classifyEmailDelivery(emailResult);
        if (!emailResult.success)
          emailDeliveryErrorCode = emailResult.errorCode ?? 'EMAIL_SEND_FAILED';
      } catch (emailError) {
        emailDeliveryErrorCode = 'EMAIL_OUTCOME_UNKNOWN';
        emailDeliveryStatus = 'unknown';
        console.error(
          '[PRO_APPOINTMENT_RESCHEDULE_EMAIL_ERROR]',
          emailError instanceof Error ? emailError.name : 'UNKNOWN',
        );
      }
      if (!notificationSent)
        console.error('[PRO_APPOINTMENT_RESCHEDULE_EMAIL_FAILED]');
      try {
        const pushResult = await sendWebPushToCustomerEmail(recipientEmail, {
          title:
            shop?.default_language === 'en'
              ? 'Your appointment was changed'
              : 'A tua marcação foi alterada',
          body: [
            String(selectedService.name || 'Serviço'),
            String(selectedProfessional?.name || 'Sem preferência'),
            targetLocation?.name,
            targetLocation?.address,
            new Intl.DateTimeFormat(
              shop?.default_language === 'en' ? 'en-GB' : 'pt-PT',
              {
                timeZone,
                dateStyle: 'medium',
                timeStyle: 'short',
              },
            ).format(new Date(updated.date_hour)),
          ]
            .filter(Boolean)
            .join(' · '),
          url: '/my-bookings',
          tag: 'customer-booking-' + appointment.id,
        });
        pushDelivery = summarizeCustomerWebPushDelivery(pushResult);
      } catch (pushError) {
        pushDelivery = unknownCustomerWebPushDelivery();
        console.error(
          '[PRO_APPOINTMENT_RESCHEDULE_PUSH_ERROR]',
          pushError instanceof Error ? pushError.name : 'UNKNOWN',
        );
      }
    }

    const barberNotification = await notifyBarberOfAppointmentChange({
      event: 'rescheduled',
      actorSource: 'staff',
      excludeEmails: recipientEmail ? [recipientEmail] : [],
      appointmentId,
      barbershopId,
      professionalId: nextProfessionalId,
      previousProfessionalId: appointment.professional_id,
      customerName: recipientName,
      serviceName:
        (appointment.appointment_service_items ?? [])
          .slice()
          .sort((a: any, b: any) => a.position - b.position)
          .map((item: any) => item.service_name)
          .join(' + ') || String(selectedService.name || 'Serviço').trim(),
      previousServiceName: String(previousService?.name || 'Serviço').trim(),
      previousProfessionalName: String(
        previousProfessional?.name || 'Sem preferência',
      ).trim(),
      professionalName: String(
        selectedProfessional?.name || 'Sem preferência',
      ).trim(),
      locationName: targetLocation?.name ?? undefined,
      locationAddress: targetLocation?.address ?? undefined,
      previousLocationName: sourceLocation?.name ?? undefined,
      previousTimeZone: sourceLocation?.timezone || 'Europe/Lisbon',
      previousDateHour: appointment.date_hour,
      newDateHour: updated.date_hour,
      timeZone,
    });

    // The appointment update and its audit event were committed atomically by
    // reschedule_appointment_for_location_atomic. Only delivery outcomes are
    // appended here, after the external providers return their result.
    await recordAppointmentNotificationDelivery(admin, {
      barbershopId,
      appointmentId,
      channel: 'email',
      type: 'booking_reschedule',
      provider: 'resend',
      status: emailDeliveryStatus,
      attemptedCount: recipientEmail ? 1 : 0,
      sentCount: notificationSent ? 1 : 0,
      failedCount: emailDeliveryStatus === 'failed' ? 1 : 0,
      errorCode: emailDeliveryErrorCode,
    });
    await recordAppointmentNotificationDelivery(admin, {
      barbershopId,
      appointmentId,
      channel: 'push',
      type: 'booking_reschedule',
      provider: 'web_push',
      status: pushDelivery.status,
      attemptedCount: pushDelivery.attemptedCount,
      sentCount: pushDelivery.sentCount,
      failedCount: pushDelivery.failedCount,
      subscriptionCount: pushDelivery.subscriptionCount,
      errorCode: pushDelivery.errorCode,
    });
    return NextResponse.json(
      {
        success: true,
        appointment: {
          ...updated,
          service_id: nextServiceId,
          professional_id: nextProfessionalId,
          location_id: nextLocationId,
          location_name: targetLocation?.name ?? null,
          location_address: targetLocation?.address ?? null,
          service_name:
            (appointment.appointment_service_items ?? [])
              .slice()
              .sort((a: any, b: any) => a.position - b.position)
              .map((item: any) => item.service_name)
              .join(' + ') || selectedService.name,
          professional_name: selectedProfessional?.name ?? null,
          service_price: Number(
            updated.service_price ??
              (serviceChanged
                ? (selectedService.price ?? 0)
                : (appointment.service_price ?? selectedService.price ?? 0)),
          ),
          duration_minutes: durationMinutes,
          buffer_minutes: bufferMinutes,
        },
        notificationSent,
        notificationSkipped: !recipientEmail,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[PRO_APPOINTMENT_RESCHEDULE_CRITICAL]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      { success: false, error: 'Erro interno ao remarcar a marcação.' },
      { status: 500 },
    );
  }
}

export const PATCH = withApiObservability(
  '/api/appointments/[appointmentId]/reschedule',
  PATCH__unobserved,
);
