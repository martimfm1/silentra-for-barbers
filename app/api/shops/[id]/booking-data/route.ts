import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isValidDate, UUID_PATTERN } from '@/lib/validation';
import { isBeforeMinimumBookingNotice } from '@/lib/bookings/minimum-notice';
import { getReservedAppointmentMinutes } from '@/lib/bookings/appointment-capacity';
import { getLisbonDateTimeParts, getLisbonDayRange } from '@/lib/bookings/lisbon-time';
import {
  appointmentsShareProfessionalCapacity,
  getDailySchedule,
  isSlotWithinDailySchedule,
  normalizeWeeklySchedule,
  timeToMinutes as scheduleTimeToMinutes,
} from '@/lib/scheduling/weekly-schedule';

type AppointmentRow = {
  date_hour: string | null;
  duration_minutes: number | null;
  buffer_minutes: number | null;
  professional_id: string | null;
  status: string | null;
  payment_status?: string | null;
  payment_expires_at?: string | null;
  services?: { duration?: number | null; buffer_minutes?: number | null } | { duration?: number | null; buffer_minutes?: number | null }[] | null;
};
type ScheduleBlockRow = {
  id: string;
  professional_id: string | null;
  date: string | null;
  start_time: string | null;
  end_time: string | null;
  reason: string | null;
};
function timeToMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours * 60 + minutes;
}
function minutesToTime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}
function addDaysToDate(dateValue: string, days: number): string {
  const date = new Date(`${dateValue}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-');
}
function parseDateHour(
  value: string | null,
): { date: string; minutes: number } | null {
  return getLisbonDateTimeParts(value);
}
function overlaps(
  start: number,
  end: number,
  otherStart: number,
  otherEnd: number,
): boolean {
  return start < otherEnd && end > otherStart;
}
async function GET__unobserved(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: shopId } = await params;
    const { searchParams } = new URL(request.url);
    const date = searchParams.get('date');
    const serviceId = searchParams.get('serviceId');
    const requestedProfessionalId = searchParams.get('professionalId');
    const requestedLocationId = searchParams.get('locationId');
    const integrationKey = searchParams.get('integrationKey');
    if (
      requestedLocationId !== null &&
      requestedLocationId !== '' &&
      !UUID_PATTERN.test(requestedLocationId)
    ) {
      return NextResponse.json(
        { error: 'Localização inválida.' },
        { status: 400 },
      );
    }
    if (!UUID_PATTERN.test(shopId) || !date || !isValidDate(date))
      return NextResponse.json(
        { error: 'Indica uma data válida.' },
        { status: 400 },
      );
    if (requestedProfessionalId && !UUID_PATTERN.test(requestedProfessionalId))
      return NextResponse.json(
        { error: 'Profissional inválido.' },
        { status: 400 },
      );
    const availabilityOverview = searchParams.get('availabilityOverview') === '1';
    const availabilityEndDate = availabilityOverview
      ? addDaysToDate(date, 41)
      : date;

    const admin = createAdminClient();
    const { data: shopRecord, error: shopError } = await admin
      .from('shops')
      .select(
        `id, barbershop_id, barbershops (opening_time, closing_time, lunch_start, lunch_end, closed_days, weekly_schedule, minimum_booking_notice_minutes, phone, mbway_enabled, mbway_phone)`,
      )
      .eq('id', shopId)
      .single();
    if (shopError || !shopRecord) {
      console.error('[SHOP_FETCH_ERROR]', shopError?.code ?? 'NOT_FOUND');
      return NextResponse.json(
        { error: 'Barbearia não encontrada.' },
        { status: 404 },
      );
    }

    const barbershopId = shopRecord.barbershop_id;
    const relation = Array.isArray(shopRecord.barbershops)
      ? shopRecord.barbershops[0]
      : shopRecord.barbershops;
    if (!barbershopId || !relation)
      return NextResponse.json(
        { error: 'Configuração da barbearia indisponível.' },
        { status: 503 },
      );

    let integrationLocationIds: string[] | null = null;
    if (integrationKey !== null) {
      if (!UUID_PATTERN.test(integrationKey)) return NextResponse.json({ error: 'Integração inválida.' }, { status: 400 });
      const { data: integration, error: integrationError } = await admin.from('booking_integrations')
        .select('location_ids').eq('public_key', integrationKey).eq('shop_id', shopId)
        .eq('barbershop_id', barbershopId).eq('active', true).maybeSingle();
      if (integrationError || !integration) return NextResponse.json({ error: 'Integração indisponível.' }, { status: 404 });
      integrationLocationIds = Array.isArray(integration.location_ids) ? integration.location_ids : [];
    }

    const { data: activeLocations, error: locationsError } = await admin
      .from('locations')
      .select('id,name,slug,address,phone')
      .eq('parent_barbershop_id', barbershopId)
      .eq('active', true)
      .order('name')
      .limit(100);
    if (locationsError) {
      console.error('[BOOKING_LOCATIONS_ERROR]', locationsError.code ?? 'UNKNOWN');
      return NextResponse.json(
        { error: 'Não foi possível carregar as localizações.' },
        { status: 503 },
      );
    }

    const locations = (activeLocations ?? []).filter((location) =>
      integrationLocationIds === null || integrationLocationIds.length === 0 || integrationLocationIds.includes(location.id),
    );
    const effectiveLocationId =
      requestedLocationId ||
      (locations.length === 1 ? locations[0].id : null);
    if (
      effectiveLocationId &&
      !locations.some((location) => location.id === effectiveLocationId)
    ) {
      return NextResponse.json(
        { error: 'A localização selecionada não está disponível nesta barbearia.' },
        { status: 404 },
      );
    }

    let locationSettings: {
      restrict_services: boolean;
      restrict_professionals: boolean;
    } | null = null;
    let locationServiceIds: string[] = [];
    let locationProfessionalIds: string[] = [];

    if (effectiveLocationId) {
      const [
        locationSettingsResult,
        locationServicesResult,
        locationProfessionalsResult,
      ] = await Promise.all([
        admin
          .from('location_booking_settings')
          .select('restrict_services,restrict_professionals')
          .eq('barbershop_id', barbershopId)
          .eq('location_id', effectiveLocationId)
          .maybeSingle(),
        admin
          .from('location_booking_services')
          .select('service_id')
          .eq('barbershop_id', barbershopId)
          .eq('location_id', effectiveLocationId),
        admin
          .from('location_booking_professionals')
          .select('professional_id')
          .eq('barbershop_id', barbershopId)
          .eq('location_id', effectiveLocationId),
      ]);
      if (
        locationSettingsResult.error ||
        locationServicesResult.error ||
        locationProfessionalsResult.error
      ) {
        console.error('[BOOKING_LOCATION_AVAILABILITY_ERROR]', {
          settings: locationSettingsResult.error?.code ?? null,
          services: locationServicesResult.error?.code ?? null,
          professionals: locationProfessionalsResult.error?.code ?? null,
        });
        return NextResponse.json(
          { error: 'Não foi possível carregar a disponibilidade desta localização.' },
          { status: 503 },
        );
      }
      locationSettings = locationSettingsResult.data;
      locationServiceIds = (locationServicesResult.data ?? []).map(
        (item) => item.service_id,
      );
      locationProfessionalIds = (locationProfessionalsResult.data ?? []).map(
        (item) => item.professional_id,
      );
    }

    const requestedDayRange = getLisbonDayRange(date);
    const appointmentsStart = requestedDayRange.start;
    const appointmentsEnd = getLisbonDayRange(
      addDaysToDate(availabilityEndDate, 1),
    ).start;
    const [
      planResult,
      servicesResult,
      professionalsResult,
      professionalServiceAssignmentsResult,
      blocksResult,
      appointmentsResult,
    ] = await Promise.all([
      admin.rpc('get_effective_billing_plan_for_barbershop', {
        p_barbershop_id: barbershopId,
      }),
      admin
        .from('services')
        .select('*')
        .eq('barbershop_id', barbershopId)
        .eq('is_active', true),
      admin
        .from('professionals')
        .select('id, name, active, weekly_schedule, buffer_minutes')
        .eq('barbershop_id', barbershopId)
        .eq('active', true)
        .order('name', { ascending: true }),
      admin
        .from('professional_service_assignments')
        .select('professional_id, service_id')
        .eq('barbershop_id', barbershopId),
      availabilityOverview
        ? admin
            .from('schedule_blocks')
            .select('id, professional_id, date, start_time, end_time, reason')
            .eq('barbershop_id', barbershopId)
            .gte('date', date)
            .lte('date', availabilityEndDate)
            .order('start_time', { ascending: true })
        : admin
            .from('schedule_blocks')
            .select('id, professional_id, date, start_time, end_time, reason')
            .eq('barbershop_id', barbershopId)
            .eq('date', date)
            .order('start_time', { ascending: true }),
      availabilityOverview
        ? admin
            .from('appointments')
            .select(
              'date_hour, duration_minutes, buffer_minutes, professional_id, status, payment_status, payment_expires_at, services(duration,buffer_minutes)',
            )
            .eq('barbershop_id', barbershopId)
            .gte('date_hour', appointmentsStart)
            .lt('date_hour', appointmentsEnd)
            .in('status', ['pending', 'scheduled'])
        : admin
            .from('appointments')
            .select(
              'date_hour, duration_minutes, buffer_minutes, professional_id, status, payment_status, payment_expires_at, services(duration,buffer_minutes)',
            )
            .eq('barbershop_id', barbershopId)
            .gte('date_hour', appointmentsStart)
            .lt('date_hour', appointmentsEnd)
            .in('status', ['pending', 'scheduled']),
    ]);
    const effectivePlan = planResult.data;
    const resolvedPlan = ['free', 'pro', 'enterprise'].includes(
      String(effectivePlan ?? '').toLowerCase(),
    )
      ? (String(effectivePlan).toLowerCase() as 'free' | 'pro' | 'enterprise')
      : 'free';
    const { data: blockRows, error: blocksError } = blocksResult;
    const { data: appointments, error: appointmentsError } = appointmentsResult;
    const mbwayPhone = String(relation.mbway_phone ?? '').trim();
    const whatsappPhone = String(relation.phone ?? '').trim();
    const manualPrepaymentEnabled =
      relation.mbway_enabled === true &&
      ['pro', 'enterprise'].includes(
        String(effectivePlan ?? '').toLowerCase(),
      ) &&
      mbwayPhone.replace(/\D/g, '').length >= 9 &&
      whatsappPhone.replace(/\D/g, '').length >= 9;
    const manualPrepayment = {
      enabled: manualPrepaymentEnabled,
      // Payment destination numbers are returned only while the feature is
      // configured and available on this shop's current plan.
      mbwayPhone: manualPrepaymentEnabled ? mbwayPhone : '',
      whatsappPhone: manualPrepaymentEnabled ? whatsappPhone : '',
    };
    const shopSchedule = normalizeWeeklySchedule(
      relation.weekly_schedule,
      relation,
    );
    const minimumNoticeMinutes = Math.max(
      0,
      Math.min(43200, Number(relation.minimum_booking_notice_minutes ?? 0)),
    );
    const selectedWeekday = new Date(`${date}T12:00:00`).getDay();
    const shopDaySchedule = getDailySchedule(shopSchedule, selectedWeekday);

    if (servicesResult.error) {
      console.error(
        '[BOOKING_SERVICES_ERROR]',
        servicesResult.error.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível carregar os serviços.' },
        { status: 503 },
      );
    }
    let servicesData: any[] = servicesResult.data ?? [];
    if (servicesData.length === 0) {
      const legacy = await admin
        .from('services')
        .select('*')
        .eq('shop_id', shopId)
        .eq('is_active', true);
      if (legacy.error && legacy.error.code !== '42703')
        return NextResponse.json(
          { error: 'Não foi possível carregar os serviços.' },
          { status: 503 },
        );
      servicesData = legacy.data ?? [];
    }

    if (locationSettings?.restrict_services) {
      const allowedServiceIds = new Set(locationServiceIds);
      servicesData = servicesData.filter((service: any) =>
        allowedServiceIds.has(service.id),
      );
    }

    if (professionalsResult.error) {
      console.error(
        '[BOOKING_PROFESSIONALS_ERROR]',
        professionalsResult.error.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível carregar os barbeiros.' },
        { status: 503 },
      );
    }
    if (professionalServiceAssignmentsResult.error) {
      console.error('[BOOKING_PROFESSIONAL_SERVICE_ASSIGNMENTS_ERROR]', professionalServiceAssignmentsResult.error.code ?? 'UNKNOWN');
      return NextResponse.json(
        { error: 'Não foi possível validar os serviços disponíveis por profissional.' },
        { status: 503 },
      );
    }
    let professionalsData: any[] = professionalsResult.data ?? [];
    if (locationSettings?.restrict_professionals) {
      const allowedProfessionalIds = new Set(locationProfessionalIds);
      professionalsData = professionalsData.filter((professional: any) =>
        allowedProfessionalIds.has(professional.id),
      );
    }
    const allEligibleLocationProfessionals = [...professionalsData];
    const assignmentsByProfessional = new Map<string, Set<string>>();
    for (const assignment of professionalServiceAssignmentsResult.data ?? []) {
      const assigned = assignmentsByProfessional.get(assignment.professional_id) ?? new Set<string>();
      assigned.add(assignment.service_id);
      assignmentsByProfessional.set(assignment.professional_id, assigned);
    }
    if (serviceId && servicesData.some((service: any) => service.id === serviceId)) {
      professionalsData = professionalsData.filter((professional: any) => {
        const assignedServices = assignmentsByProfessional.get(professional.id);
        return !assignedServices || assignedServices.has(serviceId);
      });
    }
    if (
      requestedProfessionalId &&
      allEligibleLocationProfessionals.some((professional: any) => professional.id === requestedProfessionalId) &&
      !professionalsData.some((professional: any) => professional.id === requestedProfessionalId)
    ) {
      return NextResponse.json(
        { error: 'Este barbeiro não executa o serviço selecionado. Escolhe outro profissional.' },
        { status: 409 },
      );
    }
    const selectedProfessionalBuffer = requestedProfessionalId
      ? professionalsData.find((professional: any) => professional.id === requestedProfessionalId)?.buffer_minutes
      : null;
    const services = servicesData.map((service: any) => ({
      id: service.id,
      barbershopId: service.barbershop_id || service.shop_id || shopId,
      name: service.name || service.title || 'Serviço',
      price: Number(service.price || service.cost || 0),
      durationMinutes: Math.max(
        1,
        Number(service.duration || service.duration_minutes || 30),
      ),
      bufferMinutes: Math.max(0, Math.min(120, Number(selectedProfessionalBuffer ?? service.buffer_minutes ?? 0))),
      prepaymentEnabled: service.prepayment_enabled === true,
      prepaymentScope: service.prepayment_scope ?? 'all',
      prepaymentAmountType: service.prepayment_amount_type ?? 'full',
      prepaymentAmount: Number(service.prepayment_amount ?? 0),
    }));

    // Read only professional columns that exist in the tenant-scoped schema.
    // The nullable buffer override inherits the selected service when absent.
    const professionals = professionalsData.map((professional: any) => ({
      id: professional.id,
      name: professional.name || 'Barbeiro',
      role: 'Barbeiro Profissional',
      weekly_schedule: professional.weekly_schedule
        ? normalizeWeeklySchedule(professional.weekly_schedule)
        : shopSchedule,
    }));
    const professionalSchedules = new Map<string, ReturnType<typeof normalizeWeeklySchedule>>();
    for (const professional of professionalsData) {
      professionalSchedules.set(
        professional.id,
        professional.weekly_schedule
          ? normalizeWeeklySchedule(professional.weekly_schedule)
          : shopSchedule,
      );
    }
    if (
      requestedProfessionalId &&
      !professionals.some(
        (professional) => professional.id === requestedProfessionalId,
      )
    )
      return NextResponse.json(
        { error: 'O profissional selecionado não pertence a esta barbearia.' },
        { status: 400 },
      );

    if (blocksError && blocksError.code !== '42P01') {
      console.error('[BOOKING_BLOCKS_ERROR]', blocksError.code ?? 'UNKNOWN');
      return NextResponse.json(
        { error: 'Não foi possível carregar os horários bloqueados.' },
        { status: 503 },
      );
    }
    const blockedIntervals = ((blockRows ?? []) as ScheduleBlockRow[])
      .filter((block) => block.date === date)
      .map((block) => ({
        id: block.id,
        professionalId: block.professional_id,
        startTime: block.start_time ? block.start_time.slice(0, 5) : null,
        endTime: block.end_time ? block.end_time.slice(0, 5) : null,
        reason: block.reason?.trim() || 'Horário bloqueado',
        allDay: !block.start_time || !block.end_time,
      }));

    if (appointmentsError) {
      console.error(
        '[BOOKING_APPOINTMENTS_ERROR]',
        appointmentsError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível confirmar a agenda.' },
        { status: 503 },
      );
    }

    const now = new Date();
    const todayPortugal = now.toLocaleDateString('en-CA', {
      timeZone: 'Europe/Lisbon',
    });
    const timePortugal = now.toLocaleTimeString('pt-PT', {
      timeZone: 'Europe/Lisbon',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const isToday = date === todayPortugal;
    const currentMinutesNow = timeToMinutes(timePortugal);
    const selectedService = serviceId
      ? services.find((service) => service.id === serviceId)
      : services[0];
    const serviceDuration = Math.min(
      Math.max(Number(selectedService?.durationMinutes ?? 30), 1),
      1440,
    );
    const serviceBuffer = Math.max(0, Math.min(120, Number(selectedService?.bufferMinutes ?? 0)));
    const reservedDurationForProfessional = (professionalId: string) => {
      const professional = professionalsData.find((item: any) => item.id === professionalId);
      const effectiveBuffer = professional?.buffer_minutes == null
        ? serviceBuffer
        : Math.min(Math.max(Math.round(Number(professional.buffer_minutes) || 0), 0), 120);
      return serviceDuration + effectiveBuffer;
    };
    const activeAppointments = (
      (appointments ?? []) as AppointmentRow[]
    ).filter(
      (appointment) =>
        !(
          appointment.payment_status === 'awaiting_review' &&
          appointment.payment_expires_at &&
          new Date(appointment.payment_expires_at).getTime() <= Date.now()
        ),
    );
    const appointmentIntervals = activeAppointments
      .map((appointment) => {
        const parsed = parseDateHour(appointment.date_hour);
        if (!parsed || parsed.date !== date) return null;
        return {
          start: parsed.minutes,
          end: parsed.minutes + getReservedAppointmentMinutes(appointment),
          professionalId: appointment.professional_id,
        };
      })
      .filter(Boolean) as Array<{
      start: number;
      end: number;
      professionalId: string | null;
    }>;
    const isBlockedForProfessional = (
      slotStart: number,
      slotEnd: number,
      professionalId: string | null,
    ) =>
      blockedIntervals.some((block) => {
        if (block.professionalId && block.professionalId !== professionalId)
          return false;
        if (block.allDay) return true;
        return overlaps(
          slotStart,
          slotEnd,
          timeToMinutes(block.startTime!),
          timeToMinutes(block.endTime!),
        );
      });
    const isBookedForProfessional = (
      slotStart: number,
      slotEnd: number,
      professionalId: string | null,
    ) =>
      appointmentIntervals.some((appointment) => {
        if (professionalId)
          return (
            // Legacy/unassigned bookings reserve the time for every barber.
            // This mirrors create_booking_atomic, which treats NULL professional
            // assignments as conflicts for any requested professional.
            appointmentsShareProfessionalCapacity(
              professionalId,
              appointment.professionalId,
            ) && overlaps(slotStart, slotEnd, appointment.start, appointment.end)
          );
        return (
          appointment.professionalId === null &&
          overlaps(slotStart, slotEnd, appointment.start, appointment.end)
        );
      });
    const canProfessionalTakeSlot = (
      slotStart: number,
      slotEnd: number,
      professionalId: string,
    ) =>
      !isBlockedForProfessional(slotStart, slotEnd, professionalId) &&
      !isBookedForProfessional(slotStart, slotEnd, professionalId);
    const professionalAvailability: Record<string, string[]> =
      Object.fromEntries(
        professionals.map((professional) => [professional.id, []]),
      );

    for (const professional of professionals) {
      const reservedDuration = reservedDurationForProfessional(professional.id);
      const schedule = professionalSchedules.get(professional.id) ?? shopSchedule;
      const daySchedule = getDailySchedule(schedule, selectedWeekday);
      if (daySchedule.day_off) continue;

      for (const period of daySchedule.work_intervals) {
        const periodStart = scheduleTimeToMinutes(period.start);
        const periodEnd = scheduleTimeToMinutes(period.end);
        for (
          let slotStart = periodStart;
          slotStart + reservedDuration <= periodEnd;
          slotStart += 30
        ) {
          const slotEnd = slotStart + reservedDuration;
          if (
            (isToday && slotStart <= currentMinutesNow) ||
            isBeforeMinimumBookingNotice(
              date,
              minutesToTime(slotStart),
              minimumNoticeMinutes,
            ) ||
            !isSlotWithinDailySchedule(daySchedule, slotStart, slotEnd) ||
            !canProfessionalTakeSlot(slotStart, slotEnd, professional.id)
          ) {
            continue;
          }
          professionalAvailability[professional.id].push(
            minutesToTime(slotStart),
          );
        }
      }
    }

    const selectedProfessionalDay = requestedProfessionalId
      ? getDailySchedule(
          professionalSchedules.get(requestedProfessionalId) ?? shopSchedule,
          selectedWeekday,
        )
      : null;
    const isClosedDay = requestedProfessionalId
      ? selectedProfessionalDay?.day_off === true
      : professionals.length > 0
        ? professionals.every(
            (professional) =>
              getDailySchedule(
                professionalSchedules.get(professional.id) ?? shopSchedule,
                selectedWeekday,
              ).day_off,
          )
        : shopDaySchedule.day_off;
    const availableSlots = requestedProfessionalId
      ? (professionalAvailability[requestedProfessionalId] ?? [])
      : professionals.length > 0
        ? (professionalAvailability[professionals[0].id] ?? []).filter((slot) =>
            professionals.every((professional) =>
              (professionalAvailability[professional.id] ?? []).includes(slot),
            ),
          )
        : [];
    const visibleBlockedIntervals = requestedProfessionalId
      ? blockedIntervals.filter(
          (block) =>
            !block.professionalId ||
            block.professionalId === requestedProfessionalId,
        )
      : blockedIntervals;
    const isClosed =
      isClosedDay || professionals.length === 0 || availableSlots.length === 0;
    const dayAvailability: Record<
      string,
      { available: boolean; closedDay: boolean }
    > | undefined = availabilityOverview
      ? Object.fromEntries(
          Array.from({ length: 42 }, (_, index) => {
            const availabilityDate = addDaysToDate(date, index);
            const weekday = new Date(`${availabilityDate}T12:00:00`).getDay();
            const dateIsToday = availabilityDate === todayPortugal;
            const dayBlockedIntervals = (
              (blockRows ?? []) as ScheduleBlockRow[]
            )
              .filter((block) => block.date === availabilityDate)
              .map((block) => ({
                professionalId: block.professional_id,
                startTime: block.start_time ? block.start_time.slice(0, 5) : null,
                endTime: block.end_time ? block.end_time.slice(0, 5) : null,
                allDay: !block.start_time || !block.end_time,
              }));
            const dayAppointmentIntervals = activeAppointments
              .map((appointment) => {
                const parsed = parseDateHour(appointment.date_hour);
                if (!parsed || parsed.date !== availabilityDate) return null;
                return {
                  start: parsed.minutes,
                  end: parsed.minutes + getReservedAppointmentMinutes(appointment),
                  professionalId: appointment.professional_id,
                };
              })
              .filter(Boolean) as Array<{
              start: number;
              end: number;
              professionalId: string | null;
            }>;
            const dayIsBlocked = (
              slotStart: number,
              slotEnd: number,
              professionalId: string,
            ) =>
              dayBlockedIntervals.some((block) => {
                if (
                  block.professionalId &&
                  block.professionalId !== professionalId
                )
                  return false;
                if (block.allDay) return true;
                return overlaps(
                  slotStart,
                  slotEnd,
                  timeToMinutes(block.startTime!),
                  timeToMinutes(block.endTime!),
                );
              });
            const dayIsBooked = (
              slotStart: number,
              slotEnd: number,
              professionalId: string,
            ) =>
              dayAppointmentIntervals.some(
                (appointment) =>
                  appointmentsShareProfessionalCapacity(
                    professionalId,
                    appointment.professionalId,
                  ) &&
                  overlaps(
                    slotStart,
                    slotEnd,
                    appointment.start,
                    appointment.end,
                  ),
              );
            const daySlotsByProfessional: Record<string, string[]> = {};
            for (const item of professionals) {
              const reservedDuration = reservedDurationForProfessional(item.id);
              daySlotsByProfessional[item.id] = [];
              const schedule =
                professionalSchedules.get(item.id) ?? shopSchedule;
              const dailySchedule = getDailySchedule(schedule, weekday);
              if (dailySchedule.day_off) continue;

              for (const period of dailySchedule.work_intervals) {
                const periodStart = scheduleTimeToMinutes(period.start);
                const periodEnd = scheduleTimeToMinutes(period.end);
                for (
                  let slotStart = periodStart;
                  slotStart + reservedDuration <= periodEnd;
                  slotStart += 30
                ) {
                  const slotEnd = slotStart + reservedDuration;
                  if (
                    (dateIsToday && slotStart <= currentMinutesNow) ||
                    isBeforeMinimumBookingNotice(
                      availabilityDate,
                      minutesToTime(slotStart),
                      minimumNoticeMinutes,
                    ) ||
                    !isSlotWithinDailySchedule(
                      dailySchedule,
                      slotStart,
                      slotEnd,
                    ) ||
                    dayIsBlocked(slotStart, slotEnd, item.id) ||
                    dayIsBooked(slotStart, slotEnd, item.id)
                  )
                    continue;
                  daySlotsByProfessional[item.id].push(
                    minutesToTime(slotStart),
                  );
                }
              }
            }
            const selectedDayIsClosed = requestedProfessionalId
              ? getDailySchedule(
                  professionalSchedules.get(requestedProfessionalId) ??
                    shopSchedule,
                  weekday,
                ).day_off
              : professionals.length > 0
                ? professionals.every((item) =>
                    getDailySchedule(
                      professionalSchedules.get(item.id) ?? shopSchedule,
                      weekday,
                    ).day_off,
                  )
                : getDailySchedule(shopSchedule, weekday).day_off;
            const hasAvailableSlot = requestedProfessionalId
              ? (daySlotsByProfessional[requestedProfessionalId] ?? []).length > 0
              : professionals.some(
                  (item) => (daySlotsByProfessional[item.id] ?? []).length > 0,
                );
            return [
              availabilityDate,
              {
                available: hasAvailableSlot,
                closedDay: selectedDayIsClosed,
              },
            ] as const;
          }),
        )
      : undefined;
    return NextResponse.json(
      {
        plan: resolvedPlan,
        locations,
        selectedLocationId: effectiveLocationId,
        services,
        professionals,
        availableSlots,
        professionalAvailability,
        isClosed,
        closedDay: isClosedDay,
        blockedIntervals: visibleBlockedIntervals,
        selectedProfessionalId: requestedProfessionalId,
        manualPrepayment,
        ...(dayAvailability ? { dayAvailability } : {}),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[BOOKING_DATA_ERROR]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      {
        error: 'Não foi possível carregar a disponibilidade. Tenta novamente.',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability(
  '/api/shops/[id]/booking-data',
  GET__unobserved,
);
