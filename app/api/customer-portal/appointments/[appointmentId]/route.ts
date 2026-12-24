import { withApiObservability } from '@/lib/observability/api';
import { recordAppointmentActivity } from '@/lib/appointments/activity';
import { NextResponse } from 'next/server';
import { getPortalSession } from '@/lib/customer-booking-portal';
import { readJsonObject } from '@/lib/security/request-validation';
import { createAdminClient } from '@/lib/supabase/admin';
import { isBeforeMinimumBookingNotice } from '@/lib/bookings/minimum-notice';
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
import { dispatchAppointmentAutomations } from '@/lib/automations/dispatch-appointment';
import {
  notifyBarberOfAppointmentChange,
  sendCustomerAppointmentRescheduledEmail,
} from '@/lib/brevo/appointment-change-notifications';
import {
  isSafePublicBookingDate,
  isValidTime,
  UUID_PATTERN,
} from '@/lib/validation';
function timeToMinutes(value: string): number {
  const [hours, minutes] = value.slice(0, 5).split(':').map(Number);
  return hours * 60 + minutes;
}
function minutesToTime(value: number): string {
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}
function overlaps(
  start: number,
  end: number,
  otherStart: number,
  otherEnd: number,
): boolean {
  return start < otherEnd && end > otherStart;
}
function jsonError(error: string, status = 400) {
  return NextResponse.json(
    { success: false, error },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}
async function getAuthorizedAppointment(
  request: Request,
  appointmentId: string,
) {
  const session = await getPortalSession(request);
  if (!session || !UUID_PATTERN.test(appointmentId))
    return { session, appointment: null, admin: null };
  const admin = createAdminClient();
  const { data: appointment, error } = await admin
    .from('appointments')
    .select(
      `id,barbershop_id,location_id,date_hour,duration_minutes,buffer_minutes,customer_reschedule_count,status,manual_email,manual_name,client_id,professional_id,service_id,service_price,payment_status,payment_amount,barbershops(name,default_language,opening_time,closing_time,lunch_start,lunch_end,closed_days,weekly_schedule,time_limit_cancellation_hours,customer_reschedule_limit,minimum_booking_notice_minutes),services(id,name,price,duration,buffer_minutes,is_active),appointment_service_items(service_id,service_name,service_price,quantity,duration_minutes,buffer_minutes,position),professionals(id,name,active,weekly_schedule,buffer_minutes)`,
    )
    .eq('id', appointmentId)
    .maybeSingle();
  if (error || !appointment) return { session, appointment: null, admin };
  let ownsAppointment =
    Boolean(appointment.manual_email) &&
    session.emails.includes(appointment.manual_email.trim().toLowerCase());
  let clientName: string | null = null;
  if (appointment.client_id) {
    const { data: client, error: clientError } = await admin
      .from('users')
      .select('email,name_complete,auth_user_id')
      .eq('role', 'client')
      .eq('id', appointment.client_id)
      .maybeSingle();
    if (clientError && !ownsAppointment)
      throw new Error('CUSTOMER_LOOKUP_FAILED');
    if (!clientError) {
      clientName = client?.name_complete?.trim() || null;
      if (!ownsAppointment)
        ownsAppointment =
          client?.auth_user_id === session.authUserId ||
          session.emails.includes(client?.email?.trim().toLowerCase() ?? '');
    }
  }
  if (!ownsAppointment) return { session, appointment: null, admin };
  const { data: location, error: locationError } = appointment.location_id
    ? await admin
        .from('locations')
        .select(
          'id,name,address,timezone,weekly_schedule,opening_time,closing_time,lunch_start,lunch_end,closed_days,minimum_booking_notice_minutes,active',
        )
        .eq('id', appointment.location_id)
        .eq('parent_barbershop_id', appointment.barbershop_id)
        .maybeSingle()
    : { data: null, error: null };
  if (locationError || (appointment.location_id && !location))
    throw new Error('CUSTOMER_LOCATION_LOOKUP_FAILED');
  return {
    session,
    appointment: { ...appointment, location, client_name: clientName },
    admin,
  };
}
function getShop(appointment: any) {
  return Array.isArray(appointment.barbershops)
    ? appointment.barbershops[0]
    : appointment.barbershops;
}
async function getAvailability(
  admin: ReturnType<typeof createAdminClient>,
  appointment: any,
  date: string,
  serviceId: string = appointment.service_id,
  professionalId: string | null = appointment.professional_id,
) {
  const shop = getShop(appointment);
  const location = appointment.location;
  const timeZone = location?.timezone || 'Europe/Lisbon';
  const weekday =
    getZonedWeekday(date, timeZone) ?? new Date(`${date}T12:00:00`).getDay();
  const [{ data: service, error: serviceError }, professionalResult] =
    await Promise.all([
      admin
        .from('services')
        .select('id,duration,buffer_minutes,is_active')
        .eq('id', serviceId)
        .eq('barbershop_id', appointment.barbershop_id)
        .maybeSingle(),
      professionalId
        ? admin
            .from('professionals')
            .select('weekly_schedule,active,buffer_minutes')
            .eq('id', professionalId)
            .eq('barbershop_id', appointment.barbershop_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
  const professionalSchedule = professionalResult.data;
  if (
    serviceError ||
    !service ||
    (serviceId !== appointment.service_id && service.is_active !== true)
  )
    throw new Error('BOOKING_SERVICE_NOT_AVAILABLE');
  if (
    professionalResult.error ||
    (professionalId && !professionalSchedule) ||
    (professionalId &&
      professionalId !== appointment.professional_id &&
      professionalSchedule?.active !== true)
  )
    throw new Error('PROFESSIONAL_SCHEDULE_LOOKUP_FAILED');
  const serviceItems = (appointment.appointment_service_items ?? [])
    .slice()
    .sort((a: any, b: any) => a.position - b.position);
  const isMultiService = serviceItems.length > 1;
  const hasMultipleServiceUnits = isMultiService || serviceItems.some((item: any) => Number(item.quantity ?? 1) > 1);
  const serviceIds = serviceItems.map((item: any) => item.service_id);
  if (professionalId && isMultiService) {
    const { data: assignments, error: assignmentsError } = await admin
      .from('professional_service_assignments')
      .select('service_id')
      .eq('barbershop_id', appointment.barbershop_id)
      .eq('professional_id', professionalId);
    if (assignmentsError) throw new Error('PROFESSIONAL_SERVICE_LOOKUP_FAILED');
    const assignedIds = new Set(
      (assignments ?? []).map((item: any) => item.service_id),
    );
    if (
      assignedIds.size > 0 &&
      serviceIds.some((id: string) => !assignedIds.has(id))
    )
      throw new Error('PROFESSIONAL_SERVICE_NOT_ASSIGNED');
  }
  if (appointment.location_id && isMultiService) {
    const { data: locationAssignments, error: locationAssignmentsError } =
      await admin
        .from('location_services')
        .select('service_id')
        .eq('barbershop_id', appointment.barbershop_id)
        .eq('location_id', appointment.location_id)
        .in('service_id', serviceIds)
        .eq('active', true);
    if (
      locationAssignmentsError ||
      (locationAssignments ?? []).length !== serviceIds.length
    )
      throw new Error('BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION');
  }
  const durationMinutes =
    serviceId === appointment.service_id
      ? Math.max(
          1,
          Math.min(
            1440,
            Math.max(
              Number(appointment.duration_minutes ?? 0),
              Number(service.duration ?? 30),
            ),
          ),
        )
      : Math.max(1, Math.min(1440, Number(service.duration ?? 30)));
  const bundleBufferMinutes = serviceItems.length > 0
    ? serviceItems.reduce(
        (total: number, item: any) =>
          total + Math.max(0, Number(item.buffer_minutes ?? 0)) * Number(item.quantity ?? 1),
        0,
      )
    : Number(service.buffer_minutes ?? 0);
  const bufferMinutes =
    professionalSchedule?.buffer_minutes == null
      ? Math.max(0, Math.min(120, bundleBufferMinutes))
      : Math.max(
          0,
          Math.min(120, Number(professionalSchedule.buffer_minutes) || 0),
        );
  const duration = durationMinutes + bufferMinutes;
  const shopSchedule = normalizeWeeklySchedule(
    location?.weekly_schedule ?? shop?.weekly_schedule,
    location ?? shop ?? undefined,
  );
  const effectiveSchedule = professionalSchedule?.weekly_schedule
    ? normalizeWeeklySchedule(professionalSchedule.weekly_schedule)
    : shopSchedule;
  const daySchedule = getDailySchedule(effectiveSchedule, weekday);
  if (daySchedule.day_off)
    return {
      availableSlots: [],
      closedDay: true,
      blockedIntervals: [],
      durationMinutes,
      bufferMinutes,
    };
  const { data: blocks, error: blocksError } = await admin
    .from('schedule_blocks')
    .select('location_id,professional_id,start_time,end_time,reason')
    .eq('barbershop_id', appointment.barbershop_id)
    .eq('date', date)
    .order('start_time', { ascending: true });
  if (blocksError && blocksError.code !== '42P01')
    throw new Error('BLOCK_LOOKUP_FAILED');
  const visibleBlocks = (blocks ?? []).filter(
    (block: any) =>
      (!block.location_id || block.location_id === appointment.location_id) &&
      (!professionalId ||
        !block.professional_id ||
        block.professional_id === professionalId),
  );
  const dayRange = getZonedDayRange(date, timeZone);
  const appointmentsStart = new Date(
    new Date(dayRange.start).getTime() - 26 * 60 * 60_000,
  ).toISOString();
  const { data: existingAppointments, error: appointmentsError } = await admin
    .from('appointments')
    .select(
      'id,date_hour,duration_minutes,buffer_minutes,professional_id,services(duration,buffer_minutes)',
    )
    .eq('barbershop_id', appointment.barbershop_id)
    .gte('date_hour', appointmentsStart)
    .lt('date_hour', dayRange.end)
    .in('status', ['pending', 'scheduled'])
    .neq('id', appointment.id);
  if (appointmentsError) throw new Error('APPOINTMENT_LOOKUP_FAILED');
  const occupied = (existingAppointments ?? [])
    .filter((item: any) =>
      appointmentsShareProfessionalCapacity(
        professionalId,
        item.professional_id,
      ),
    )
    .map((item: any) => {
      const start = new Date(item.date_hour).getTime();
      return Number.isFinite(start)
        ? { start, end: start + getReservedAppointmentMinutes(item) * 60_000 }
        : null;
    })
    .filter(Boolean) as Array<{ start: number; end: number }>;
  const blockedIntervals = visibleBlocks.map((block: any) => ({
    startTime: block.start_time ? String(block.start_time).slice(0, 5) : null,
    endTime: block.end_time ? String(block.end_time).slice(0, 5) : null,
    reason:
      String(block.reason || 'Horário bloqueado').trim() || 'Horário bloqueado',
  }));
  const slots: string[] = [];
  for (const period of daySchedule.work_intervals) {
    const periodStart = timeToMinutes(period.start);
    const periodEnd = timeToMinutes(period.end);
    for (let start = periodStart; start + duration <= periodEnd; start += 30) {
      const end = start + duration;
      if (!isSlotWithinDailySchedule(daySchedule, start, end)) continue;
      if (
        visibleBlocks.some(
          (block: any) =>
            !block.start_time ||
            !block.end_time ||
            overlaps(
              start,
              end,
              timeToMinutes(block.start_time),
              timeToMinutes(block.end_time),
            ),
        )
      )
        continue;
      if (occupied.some((item) => overlaps(start, end, item.start, item.end)))
        continue;
      const candidateTime = minutesToTime(start);
      const candidateInstant = toZonedDateTimeUtc(
        date,
        candidateTime,
        timeZone,
      );
      if (!candidateInstant) continue;
      const candidateStart = candidateInstant.getTime();
      const candidateEnd = candidateStart + duration * 60_000;
      if (
        isBeforeMinimumBookingNotice(
          date,
          candidateTime,
          Number(
            location?.minimum_booking_notice_minutes ??
              shop?.minimum_booking_notice_minutes ??
              0,
          ),
          new Date(),
          timeZone,
        )
      )
        continue;
      if (
        occupied.some(
          (item) => candidateStart < item.end && candidateEnd > item.start,
        )
      )
        continue;
      slots.push(candidateTime);
    }
  }
  const zonedNow = getZonedNow(timeZone);
  if (date === zonedNow.date) {
    return {
      availableSlots: slots.filter(
        (slot) => timeToMinutes(slot) > zonedNow.minutes,
      ),
      closedDay: false,
      blockedIntervals,
      durationMinutes,
      bufferMinutes,
    };
  }
  return {
    availableSlots: slots,
    closedDay: false,
    blockedIntervals,
    durationMinutes,
    bufferMinutes,
  };
}

async function GET__unobserved(
  request: Request,
  { params }: { params: Promise<{ appointmentId: string }> },
) {
  try {
    const { appointmentId } = await params;
    const { session, appointment, admin } = await getAuthorizedAppointment(
      request,
      appointmentId,
    );
    if (!session)
      return jsonError('Sessão expirada. Confirma novamente o teu email.', 401);
    if (!appointment || !admin)
      return jsonError('Marcação não encontrada.', 404);
    if (!['pending', 'scheduled'].includes(appointment.status))
      return jsonError('Esta marcação já não pode ser reagendada.', 409);
    const { searchParams } = new URL(request.url);
    if (searchParams.get('options') === '1') {
      const [servicesResult, professionalsResult] = await Promise.all([
        admin
          .from('services')
          .select('id,name,price,duration,buffer_minutes,is_active')
          .eq('barbershop_id', appointment.barbershop_id)
          .eq('is_active', true)
          .order('name', { ascending: true }),
        admin
          .from('professionals')
          .select('id,name,active')
          .eq('barbershop_id', appointment.barbershop_id)
          .eq('active', true)
          .order('name', { ascending: true }),
      ]);
      if (servicesResult.error || professionalsResult.error)
        return jsonError(
          'Não foi possível carregar os serviços e barbeiros.',
          503,
        );
      const currentService = Array.isArray(appointment.services)
        ? appointment.services[0]
        : appointment.services;
      const currentProfessional = Array.isArray(appointment.professionals)
        ? appointment.professionals[0]
        : appointment.professionals;
      const services = (servicesResult.data ?? []).map((item) => ({
        id: item.id,
        name: item.name,
        price:
          item.id === appointment.service_id
            ? Number(appointment.service_price ?? item.price ?? 0)
            : Number(item.price ?? 0),
        durationMinutes:
          item.id === appointment.service_id
            ? Math.max(
                1,
                Number(appointment.duration_minutes ?? item.duration ?? 30),
              )
            : Math.max(1, Number(item.duration ?? 30)),
        bufferMinutes:
          item.id === appointment.service_id
            ? Math.max(
                0,
                Number(appointment.buffer_minutes ?? item.buffer_minutes ?? 0),
              )
            : Math.max(0, Number(item.buffer_minutes ?? 0)),
        active: true,
      }));
      if (
        currentService?.id &&
        !services.some((item) => item.id === currentService.id)
      ) {
        services.unshift({
          id: currentService.id,
          name: currentService.name ?? 'Serviço atual',
          price: Number(appointment.service_price ?? currentService.price ?? 0),
          durationMinutes: Math.max(
            1,
            Number(
              appointment.duration_minutes ?? currentService.duration ?? 30,
            ),
          ),
          bufferMinutes: Math.max(
            0,
            Number(
              appointment.buffer_minutes ?? currentService.buffer_minutes ?? 0,
            ),
          ),
          active: false,
        });
      }
      const serviceItems = (appointment.appointment_service_items ?? [])
        .slice()
        .sort((a: any, b: any) => a.position - b.position);
      let eligibleProfessionals = professionalsResult.data ?? [];
      if (serviceItems.length > 1 && eligibleProfessionals.length) {
        const { data: assignments, error: assignmentsError } = await admin
          .from('professional_service_assignments')
          .select('professional_id,service_id')
          .eq('barbershop_id', appointment.barbershop_id)
          .in(
            'professional_id',
            eligibleProfessionals.map((item) => item.id),
          );
        if (assignmentsError)
          return jsonError(
            'Não foi possível validar os serviços dos barbeiros.',
            503,
          );
        const professionalsWithAssignments = new Set(
          (assignments ?? []).map((item: any) => item.professional_id),
        );
        const assignedServicesByProfessional = new Map<string, Set<string>>();
        for (const assignment of assignments ?? []) {
          const assigned =
            assignedServicesByProfessional.get(assignment.professional_id) ??
            new Set<string>();
          assigned.add(assignment.service_id);
          assignedServicesByProfessional.set(
            assignment.professional_id,
            assigned,
          );
        }
        eligibleProfessionals = eligibleProfessionals.filter(
          (item) =>
            !professionalsWithAssignments.has(item.id) ||
            serviceItems.every((serviceItem: any) =>
              assignedServicesByProfessional
                .get(item.id)
                ?.has(serviceItem.service_id),
            ),
        );
      }
      const professionals = eligibleProfessionals.map((item) => ({
        id: item.id,
        name: item.name,
        active: true,
      }));
      if (
        currentProfessional?.id &&
        !professionals.some((item) => item.id === currentProfessional.id)
      ) {
        professionals.unshift({
          id: currentProfessional.id,
          name: currentProfessional.name ?? 'Barbeiro atual',
          active: false,
        });
      }
      return NextResponse.json(
        {
          success: true,
          services,
          professionals,
          multiService: serviceItems.length > 1 || serviceItems.some((item: any) => Number(item.quantity ?? 1) > 1),
          serviceIds: serviceItems.map((item: any) => item.service_id),
          serviceNames: serviceItems .map((item: any) => `${item.service_name}${Number(item.quantity ?? 1) > 1 ? ` × ${item.quantity}` : ''}`),
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const date = searchParams.get('date') || '';
    const serviceId = searchParams.get('serviceId') || appointment.service_id;
    const professionalParam = searchParams.get('professionalId');
    const professionalId =
      professionalParam === null
        ? appointment.professional_id
        : professionalParam || null;
    if (
      !isSafePublicBookingDate(date) ||
      !serviceId ||
      !UUID_PATTERN.test(serviceId) ||
      (professionalId && !UUID_PATTERN.test(professionalId))
    )
      return jsonError('Indica uma data, serviço e barbeiro válidos.');
    const availability = await getAvailability(
      admin,
      appointment,
      date,
      serviceId,
      professionalId,
    );
    return NextResponse.json(
      { success: true, date, serviceId, professionalId, ...availability },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error('[CUSTOMER_PORTAL_AVAILABILITY_ERROR]', error);
    return jsonError('Não foi possível validar a disponibilidade.', 503);
  }
}

async function DELETE__unobserved(
  request: Request,
  { params }: { params: Promise<{ appointmentId: string }> },
) {
  try {
    const { appointmentId } = await params;
    const { session, appointment, admin } = await getAuthorizedAppointment(
      request,
      appointmentId,
    );
    if (!session)
      return jsonError('Sessão expirada. Confirma novamente o teu email.', 401);
    if (!appointment || !admin)
      return jsonError('Marcação não encontrada.', 404);
    if (!['pending', 'scheduled'].includes(appointment.status))
      return jsonError('Esta marcação já não pode ser cancelada.', 409);
    const shop = getShop(appointment);
    const cancellationHours = Math.max(
      0,
      Number(shop?.time_limit_cancellation_hours ?? 24),
    );
    const appointmentTime = new Date(appointment.date_hour).getTime();
    if (!Number.isFinite(appointmentTime))
      return jsonError('Data da marcação inválida.', 409);
    if (Date.now() > appointmentTime - cancellationHours * 60 * 60 * 1000)
      return jsonError(
        `Esta marcação já está dentro do prazo mínimo de cancelamento (${cancellationHours}h). Contacta a barbearia para pedir ajuda.`,
        409,
      );
    const { data: updated, error } = await admin
      .from('appointments')
      .update({
        status: 'cancelled',
        cancelled_at: new Date().toISOString(),
        cancellation_reason: 'Cancelamento pelo cliente através do portal',
        cancellation_actor: 'customer',
        cancellation_actor_name: session.email,
      })
      .eq('id', appointment.id)
      .in('status', ['pending', 'scheduled'])
      .select('id')
      .maybeSingle();
    if (error) {
      console.error('[CUSTOMER_PORTAL_CANCEL_ERROR]', error);
      return jsonError('Não foi possível cancelar a marcação.', 503);
    }
    if (!updated)
      return jsonError(
        'A marcação já foi alterada. Atualiza a página e tenta novamente.',
        409,
      );
    const service = Array.isArray(appointment.services)
      ? appointment.services[0]
      : appointment.services;
    const timeZone = appointment.location?.timezone || 'Europe/Lisbon';
    const barberNotification = await notifyBarberOfAppointmentChange({
      event: 'cancelled',
      appointmentId: appointment.id,
      barbershopId: appointment.barbershop_id,
      professionalId: appointment.professional_id,
      customerName:
        appointment.manual_name?.trim() ||
        appointment.client_name ||
        session.email,
      serviceName: service?.name?.trim() || 'Serviço',
      dateHour: appointment.date_hour,
      timeZone,
    });
    await recordAppointmentActivity(admin, {
      barbershopId: appointment.barbershop_id,
      appointmentId: appointment.id,
      event: 'cancelled',
      actorType: 'customer',
      actorId: appointment.client_id,
      actorName:
        appointment.manual_name?.trim() || appointment.client_name || 'Cliente',
      metadata: {
        newStatus: 'cancelled',
        barberEmailsSent: barberNotification.emailsSent,
        barberEmailsFailed: barberNotification.emailsFailed,
        barberEmailsUnknown: barberNotification.emailsUnknown,
        barberEmailsAttempted: barberNotification.emailsAttempted,
        barberPushSent: barberNotification.pushSent,
        barberPushFailed: barberNotification.pushFailed,
        barberPushTargets: barberNotification.pushTargets,
        barberEmailStatus:
          barberNotification.emailsAttempted === 0
            ? 'no_target'
            : barberNotification.emailsUnknown > 0
              ? 'unknown'
              : barberNotification.emailsFailed > 0
                ? barberNotification.emailsSent > 0
                  ? 'partial'
                  : 'failed'
                : 'sent',
        barberPushStatus:
          barberNotification.pushSent > 0
            ? barberNotification.pushFailed > 0
              ? 'partial'
              : 'sent'
            : barberNotification.pushFailed > 0
              ? 'failed'
              : 'no_delivery',
      },
    });
    void dispatchAppointmentAutomations('booking_cancelled', {
      appointmentId: appointment.id,
      barbershopId: appointment.barbershop_id,
      clientId: appointment.client_id,
      manualEmail: appointment.manual_email,
      manualName: appointment.manual_name,
    });
    return NextResponse.json({
      success: true,
      barberNotificationSent:
        barberNotification.emailsSent > 0 || barberNotification.pushSent > 0,
    });
  } catch (error) {
    console.error('[CUSTOMER_PORTAL_CANCEL_CRITICAL]', error);
    return jsonError('Não foi possível cancelar a marcação.', 500);
  }
}

async function PATCH__unobserved(
  request: Request,
  { params }: { params: Promise<{ appointmentId: string }> },
) {
  try {
    const { appointmentId } = await params;
    if (!UUID_PATTERN.test(appointmentId))
      return jsonError('Identificador de marcação inválido.');

    const bodyResult = await readJsonObject(request, {
      maxBytes: 4 * 1024,
      allowedKeys: ['date', 'slot', 'serviceId', 'professionalId'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const date =
      typeof bodyResult.value.date === 'string' ? bodyResult.value.date : '';
    const slot =
      typeof bodyResult.value.slot === 'string'
        ? bodyResult.value.slot.slice(0, 5)
        : '';
    const requestedServiceId =
      typeof bodyResult.value.serviceId === 'string'
        ? bodyResult.value.serviceId
        : undefined;
    const requestedProfessionalId =
      typeof bodyResult.value.professionalId === 'string'
        ? bodyResult.value.professionalId
        : undefined;
    if (
      !isSafePublicBookingDate(date) ||
      !isValidTime(slot) ||
      (requestedServiceId && !UUID_PATTERN.test(requestedServiceId)) ||
      (requestedProfessionalId && !UUID_PATTERN.test(requestedProfessionalId))
    )
      return jsonError('Indica uma data, serviço e barbeiro válidos.');
    const { session, appointment, admin } = await getAuthorizedAppointment(
      request,
      appointmentId,
    );
    if (!session)
      return jsonError('Sessão expirada. Confirma novamente o teu email.', 401);
    if (!appointment || !admin)
      return jsonError('Marcação não encontrada.', 404);
    if (!['pending', 'scheduled'].includes(appointment.status))
      return jsonError('Esta marcação já não pode ser reagendada.', 409);
    if (appointment.location && appointment.location.active !== true)
      return jsonError(
        'Esta localização está arquivada e já não aceita reagendamentos.',
        409,
      );
    const timeZone = appointment.location?.timezone || 'Europe/Lisbon';
    const shop = getShop(appointment);
    const rescheduleLimit = Math.max(
      0,
      Number(shop?.customer_reschedule_limit ?? 0),
    );
    const rescheduleCount = Math.max(
      0,
      Number(appointment.customer_reschedule_count ?? 0),
    );
    if (rescheduleLimit > 0 && rescheduleCount >= rescheduleLimit) {
      return jsonError(
        'Já atingiste o limite de alterações online desta marcação. Contacta a barbearia para pedir outra alteração.',
        409,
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
    if (!nextServiceId) return jsonError('Seleciona um serviço válido.');
    if (
      ((appointment.appointment_service_items ?? []).length > 1 || (appointment.appointment_service_items ?? []).some((item: any) => Number(item.quantity ?? 1) > 1)) &&
      nextServiceId !== appointment.service_id
    )
      return jsonError(
        'Esta marcação inclui vários serviços. Para alterar os serviços, contacta a barbearia; podes continuar a alterar a data, hora ou profissional.',
        409,
      );
    const [{ data: nextService, error: nextServiceError }, professionalResult] =
      await Promise.all([
        admin
          .from('services')
          .select('id,name,price,duration,buffer_minutes,is_active')
          .eq('id', nextServiceId)
          .eq('barbershop_id', appointment.barbershop_id)
          .maybeSingle(),
        nextProfessionalId
          ? admin
              .from('professionals')
              .select('id,name,active')
              .eq('id', nextProfessionalId)
              .eq('barbershop_id', appointment.barbershop_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);
    const nextProfessional = professionalResult.data;
    const serviceChanged = nextServiceId !== appointment.service_id;
    const professionalChanged =
      nextProfessionalId !== appointment.professional_id;
    if (
      nextServiceError ||
      !nextService ||
      (serviceChanged && nextService.is_active !== true)
    )
      return jsonError('O serviço selecionado já não está disponível.', 409);
    if (
      professionalResult.error ||
      (nextProfessionalId && !nextProfessional) ||
      (professionalChanged && nextProfessional?.active !== true)
    )
      return jsonError('O barbeiro selecionado já não está disponível.', 409);
    if (appointment.location_id) {
      const [serviceAssignment, professionalAssignment] = await Promise.all([
        admin
          .from('location_services')
          .select('service_id')
          .eq('barbershop_id', appointment.barbershop_id)
          .eq('location_id', appointment.location_id)
          .eq('service_id', nextServiceId)
          .eq('active', true)
          .maybeSingle(),
        nextProfessionalId
          ? admin
              .from('professional_locations')
              .select('professional_id')
              .eq('barbershop_id', appointment.barbershop_id)
              .eq('location_id', appointment.location_id)
              .eq('professional_id', nextProfessionalId)
              .eq('active', true)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);
      if (serviceAssignment.error || professionalAssignment.error)
        return jsonError(
          'Não foi possível validar os serviços e profissionais desta localização.',
          503,
        );
      const bundleServiceIds =
        (appointment.appointment_service_items ?? []).length > 1
          ? (appointment.appointment_service_items ?? []).map(
              (item: any) => item.service_id,
            )
          : [nextServiceId];
      const {
        data: bundleLocationAssignments,
        error: bundleLocationAssignmentsError,
      } = await admin
        .from('location_services')
        .select('service_id')
        .eq('barbershop_id', appointment.barbershop_id)
        .eq('location_id', appointment.location_id)
        .in('service_id', bundleServiceIds)
        .eq('active', true);
      if (bundleLocationAssignmentsError)
        return jsonError(
          'Não foi possível validar os serviços desta localização.',
          503,
        );
      if (
        bundleLocationAssignments?.length !== bundleServiceIds.length ||
        (nextProfessionalId && !professionalAssignment.data)
      )
        return jsonError(
          'Um dos serviços ou o profissional não está disponível nesta localização.',
          409,
        );
    }
    if (
      nextProfessionalId &&
      (appointment.appointment_service_items ?? []).length > 1
    ) {
      const bundleServiceIds = (
        appointment.appointment_service_items ?? []
      ).map((item: any) => item.service_id);
      const { data: assignments, error: assignmentsError } = await admin
        .from('professional_service_assignments')
        .select('service_id')
        .eq('barbershop_id', appointment.barbershop_id)
        .eq('professional_id', nextProfessionalId);
      if (assignmentsError)
        return jsonError(
          'Não foi possível validar os serviços deste barbeiro.',
          503,
        );
      const assignedIds = new Set(
        (assignments ?? []).map((item: any) => item.service_id),
      );
      if (
        assignedIds.size > 0 &&
        bundleServiceIds.some((id: string) => !assignedIds.has(id))
      )
        return jsonError(
          'Este barbeiro não realiza todos os serviços desta marcação.',
          409,
        );
    }
    if (
      serviceChanged &&
      ['awaiting_review', 'confirmed'].includes(
        String(appointment.payment_status ?? ''),
      )
    )
      return jsonError(
        'Não é possível alterar o serviço enquanto existir um pagamento pendente ou confirmado associado. Contacta a barbearia para ajustar o pagamento.',
        409,
      );

    const minimumNoticeMinutes = Math.max(
      0,
      Math.min(
        43200,
        Number(
          appointment.location?.minimum_booking_notice_minutes ??
            shop?.minimum_booking_notice_minutes ??
            0,
        ),
      ),
    );
    const currentAppointmentTime = new Date(appointment.date_hour).getTime();
    if (
      minimumNoticeMinutes > 0 &&
      Number.isFinite(currentAppointmentTime) &&
      Date.now() > currentAppointmentTime - minimumNoticeMinutes * 60_000
    )
      return jsonError(
        'Já não podes alterar esta marcação dentro da antecedência mínima configurada.',
        409,
      );
    if (
      isBeforeMinimumBookingNotice(
        date,
        slot,
        minimumNoticeMinutes,
        new Date(),
        timeZone,
      )
    )
      return jsonError(
        'Este horário não respeita a antecedência mínima da barbearia. Escolhe um horário mais distante.',
        409,
      );
    const cancellationHours = Math.max(
      0,
      Number(shop?.time_limit_cancellation_hours ?? 24),
    );
    if (
      Date.now() >
      new Date(appointment.date_hour).getTime() -
        cancellationHours * 60 * 60 * 1000
    )
      return jsonError(
        `Esta marcação já está dentro do prazo mínimo de reagendamento (${cancellationHours}h). Contacta a barbearia.`,
        409,
      );
    const availability = await getAvailability(
      admin,
      appointment,
      date,
      nextServiceId,
      nextProfessionalId,
    );
    if (!availability.availableSlots.includes(slot)) {
      const slotStart = timeToMinutes(slot);
      const slotEnd =
        slotStart + availability.durationMinutes + availability.bufferMinutes;
      const block = availability.blockedIntervals.find(
        (item) =>
          item.startTime &&
          item.endTime &&
          overlaps(
            slotStart,
            slotEnd,
            timeToMinutes(item.startTime),
            timeToMinutes(item.endTime),
          ),
      );
      if (block)
        return jsonError(
          `${block.reason} (${block.startTime}–${block.endTime})`,
          409,
        );
      if (availability.closedDay)
        return jsonError('Este dia é de folga da barbearia.', 409);
      return jsonError('Este horário já não está disponível.', 409);
    }
    const newDateInstant = toZonedDateTimeUtc(date, slot, timeZone);
    if (!newDateInstant)
      return jsonError(
        'Esta hora local não existe devido à mudança de hora. Escolhe outra hora.',
        400,
      );
    const newDateHour = newDateInstant.toISOString();
    const serviceDuration = serviceChanged
      ? Math.max(
          1,
          Math.min(1440, Math.round(Number(nextService.duration ?? 30))),
        )
      : Math.max(
          1,
          Math.min(
            1440,
            Math.round(
              Math.max(
                Number(appointment.duration_minutes ?? 0),
                Number(nextService.duration ?? 30),
              ),
            ),
          ),
        );
    const serviceBuffer = availability.bufferMinutes;
    if (
      new Date(appointment.date_hour).getTime() ===
        new Date(newDateHour).getTime() &&
      nextServiceId === appointment.service_id &&
      nextProfessionalId === appointment.professional_id
    )
      return jsonError('A marcação já tem estes dados.', 409);
    const { data: updated, error: updateError } = await (admin as any).rpc(
      'reschedule_appointment_for_location_atomic',
      {
        p_appointment_id: appointment.id,
        p_barbershop_id: appointment.barbershop_id,
        p_expected_date_hour: appointment.date_hour,
        p_expected_location_id: appointment.location_id,
        p_location_id: appointment.location_id,
        p_date_hour: newDateHour,
        p_service_id: nextServiceId,
        p_professional_id: nextProfessionalId,
        p_duration_minutes: serviceDuration,
        p_buffer_minutes: serviceBuffer,
        p_service_price: serviceChanged
          ? Number(nextService.price ?? 0)
          : Number(appointment.service_price ?? nextService.price ?? 0),
        p_actor_id: appointment.client_id ?? null,
        p_reason: 'Reagendamento solicitado pelo cliente através do portal.',
        p_actor_type: 'customer',
        p_actor_name:
          appointment.manual_name?.trim() ||
          appointment.client_name ||
          session.email,
        p_expected_customer_reschedule_count: rescheduleCount,
      },
    );
    if (updateError) {
      if (
        updateError.code === '23505' ||
        updateError.code === '23P01' ||
        updateError.code === '40001'
      ) {
        return jsonError(
          'Este horário acabou de ser ocupado ou a marcação já foi alterada. Atualiza a página e tenta novamente.',
          409,
        );
      }
      console.error('[CUSTOMER_PORTAL_RESCHEDULE_ERROR]', updateError);
      return jsonError('Não foi possível reagendar a marcação.', 503);
    }
    if (!updated)
      return jsonError(
        'A marcação já foi alterada. Atualiza a página e tenta novamente.',
        409,
      );
    const service = Array.isArray(appointment.services)
      ? appointment.services[0]
      : appointment.services;
    const currentProfessional = Array.isArray(appointment.professionals)
      ? appointment.professionals[0]
      : appointment.professionals;
    const barberNotification = await notifyBarberOfAppointmentChange({
      event: 'rescheduled',
      actorSource: 'customer',
      excludeEmails: session.email ? [session.email] : [],
      appointmentId: appointment.id,
      barbershopId: appointment.barbershop_id,
      professionalId: nextProfessionalId,
      previousProfessionalId: appointment.professional_id,
      customerName:
        appointment.manual_name?.trim() ||
        appointment.client_name ||
        session.email,
      serviceName: String(nextService.name || 'Serviço').trim(),
      previousServiceName: String(service?.name || 'Serviço').trim(),
      previousProfessionalName: String(
        currentProfessional?.name || 'Sem preferência',
      ).trim(),
      professionalName: String(
        nextProfessional?.name || 'Sem preferência',
      ).trim(),
      previousDateHour: appointment.date_hour,
      newDateHour: updated.date_hour,
      timeZone,
      locationName: appointment.location?.name ?? undefined,
      locationAddress: appointment.location?.address ?? undefined,
      previousTimeZone: timeZone,
    });
    // The appointment change and actor metadata were committed by the RPC.
    // Keep delivery outcomes as a separate audit event, not a duplicate reschedule event.
    let customerNotificationSent = false;
    let customerNotificationStatus: 'no_recipient' | 'accepted' | 'failed' =
      session.email ? 'failed' : 'no_recipient';
    if (session.email) {
      try {
        const customerEmailResult =
          await sendCustomerAppointmentRescheduledEmail({
            to: session.email,
            customerName:
              appointment.manual_name?.trim() ||
              appointment.client_name ||
              'Cliente',
            barbershopName: String(shop?.name || 'A tua barbearia').trim(),
            serviceName: String(nextService.name || 'Serviço').trim(),
            previousServiceName: String(service?.name || 'Serviço').trim(),
            previousProfessionalName: String(
              currentProfessional?.name || 'Sem preferência',
            ).trim(),
            professionalName: String(
              nextProfessional?.name || 'Sem preferência',
            ).trim(),
            previousDateHour: appointment.date_hour,
            newDateHour: updated.date_hour,
            appointmentId: appointment.id,
            status: updated.status === 'scheduled' ? 'scheduled' : 'pending',
            language: shop?.default_language === 'en' ? 'en' : 'pt',
            timeZone,
            locationName: appointment.location?.name ?? undefined,
            locationAddress: appointment.location?.address ?? undefined,
          });
        customerNotificationSent = customerEmailResult.success;
        customerNotificationStatus = customerEmailResult.success
          ? 'accepted'
          : 'failed';
      } catch (emailError) {
        customerNotificationStatus = 'failed';
        console.error(
          '[CUSTOMER_PORTAL_RESCHEDULE_EMAIL_ERROR]',
          emailError instanceof Error ? emailError.name : 'UNKNOWN',
        );
      }
    }
    await recordAppointmentActivity(admin, {
      barbershopId: appointment.barbershop_id,
      appointmentId: appointment.id,
      event: 'notification_delivery',
      actorType: 'customer',
      actorId: appointment.client_id,
      actorName:
        appointment.manual_name?.trim() || appointment.client_name || 'Cliente',
      metadata: {
        barberEmailsSent: barberNotification.emailsSent,
        barberEmailsFailed: barberNotification.emailsFailed,
        barberEmailsUnknown: barberNotification.emailsUnknown,
        barberEmailsAttempted: barberNotification.emailsAttempted,
        barberPushSent: barberNotification.pushSent,
        barberPushFailed: barberNotification.pushFailed,
        barberPushTargets: barberNotification.pushTargets,
        barberEmailStatus:
          barberNotification.emailsAttempted === 0
            ? 'no_target'
            : barberNotification.emailsFailed > 0
              ? barberNotification.emailsSent > 0
                ? 'partial'
                : 'failed'
              : 'sent',
        barberPushStatus:
          barberNotification.pushSent > 0
            ? barberNotification.pushFailed > 0
              ? 'partial'
              : 'sent'
            : barberNotification.pushFailed > 0
              ? 'failed'
              : 'no_delivery',
        customerEmailStatus: customerNotificationStatus,
      },
    });
    return NextResponse.json({
      success: true,
      dateHour: updated.date_hour,
      serviceId: nextServiceId,
      professionalId: nextProfessionalId,
      serviceName:
        (appointment.appointment_service_items ?? [])
          .slice()
          .sort((a: any, b: any) => a.position - b.position)
           .map((item: any) => `${item.service_name}${Number(item.quantity ?? 1) > 1 ? ` × ${item.quantity}` : ''}`)
          .join(' + ') || nextService.name,
      servicePrice: Number(
        updated.service_price ??
          appointment.service_price ??
          nextService.price ??
          0,
      ),
      professionalName: nextProfessional?.name ?? null,
      locationId: appointment.location_id ?? null,
      locationName: appointment.location?.name ?? null,
      locationAddress: appointment.location?.address ?? null,
      durationMinutes: serviceDuration,
      barberNotificationSent:
        barberNotification.emailsSent > 0 || barberNotification.pushSent > 0,
      customerNotificationSent,
    });
  } catch (error) {
    console.error('[CUSTOMER_PORTAL_RESCHEDULE_CRITICAL]', error);
    return jsonError('Não foi possível reagendar a marcação.', 500);
  }
}

export const GET = withApiObservability(
  '/api/customer-portal/appointments/[appointmentId]',
  GET__unobserved,
);
export const DELETE = withApiObservability(
  '/api/customer-portal/appointments/[appointmentId]',
  DELETE__unobserved,
);
export const PATCH = withApiObservability(
  '/api/customer-portal/appointments/[appointmentId]',
  PATCH__unobserved,
);
