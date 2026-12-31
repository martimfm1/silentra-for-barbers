import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';
import { isValidDate, UUID_PATTERN } from '@/lib/validation';
import { getReservedAppointmentMinutes } from '@/lib/bookings/appointment-capacity';
import {
  getZonedDateTimeParts,
  getZonedDayRange,
  getZonedWeekday,
  isValidTimeZone,
  toZonedDateTimeUtc,
} from '@/lib/bookings/time-zone';
import {
  canAccessLocation,
  resolveLocationAccessScope,
} from '@/services/modules/location-authorization';
import {
  appointmentsShareProfessionalCapacity,
  getDailySchedule,
  isSlotWithinDailySchedule,
  normalizeWeeklySchedule,
  timeToMinutes,
  type LegacyScheduleInput,
  type WeeklySchedule,
} from '@/lib/scheduling/weekly-schedule';

type AppointmentRow = {
  date_hour: string | null;
  duration_minutes: number | null;
  buffer_minutes: number | null;
  professional_id: string | null;
  status: 'pending' | 'scheduled' | string | null;
  payment_status?: string | null;
  payment_expires_at?: string | null;
  payment_reported_at?: string | null;
  manual_name?: string | null;
  services?:
    | {
        name?: string | null;
        duration?: number | string | null;
        buffer_minutes?: number | string | null;
      }
    | {
        name?: string | null;
        duration?: number | string | null;
        buffer_minutes?: number | string | null;
      }[]
    | null;
  users?:
    | { name_complete?: string | null }
    | { name_complete?: string | null }[]
    | null;
};

type ScheduleBlockRow = {
  id: string;
  professional_id: string | null;
  date: string | null;
  start_time: string | null;
  end_time: string | null;
  reason: string | null;
  location_id?: string | null;
};

type SlotStatus = 'available' | 'booked' | 'blocked' | 'break' | 'past';

type AvailabilitySlot = {
  time: string;
  endTime: string;
  status: SlotStatus;
  detail: string | null;
};

function addDaysToDate(dateValue: string, days: number) {
  const date = new Date(`${dateValue}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

function minutesToTime(totalMinutes: number) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function overlaps(
  start: number,
  end: number,
  otherStart: number,
  otherEnd: number,
) {
  return start < otherEnd && end > otherStart;
}

const AVAILABILITY_ROLES = [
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

async function authorizeAgenda(request: Request, barbershopId: string) {
  const tenant = await requireTenantAuthorization(request, AVAILABILITY_ROLES);
  if (!tenant.ok) return { ok: false as const, status: tenant.status };

  if (tenant.barbershopId !== barbershopId) {
    return { ok: false as const, status: 403 };
  }

  if (tenant.role !== 'owner' && tenant.role !== 'admin') {
    const { data: grant, error: grantError } = await tenant.admin
      .from('barbershop_member_permissions')
      .select('permissions')
      .eq('barbershop_id', tenant.barbershopId)
      .eq('user_id', tenant.userId)
      .maybeSingle();

    if (grantError) {
      console.error(
        '[MANUAL_BOOKING_AVAILABILITY_PERMISSION_ERROR]',
        grantError.code ?? 'UNKNOWN',
      );
      return { ok: false as const, status: 503 };
    }

    let allowed = grant ? hasAgendaGrant(grant.permissions) : false;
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
      if (legacy.error) {
        console.error(
          '[MANUAL_BOOKING_AVAILABILITY_LEGACY_PERMISSION_ERROR]',
          legacy.error.code ?? 'UNKNOWN',
        );
        return { ok: false as const, status: 503 };
      }
      allowed = legacy.data?.allowed === true;
    }

    if (!allowed) return { ok: false as const, status: 403 };
  }

  return {
    ok: true as const,
    admin: tenant.admin,
    userId: tenant.userId,
    role: tenant.role,
  };
}

function getAppointmentDescription(appointment: AppointmentRow, start: number) {
  const service = Array.isArray(appointment.services)
    ? appointment.services[0]
    : appointment.services;
  const user = Array.isArray(appointment.users)
    ? appointment.users[0]
    : appointment.users;
  const customerName =
    appointment.manual_name?.trim() || user?.name_complete?.trim() || 'Cliente';
  const serviceName = service?.name?.trim();
  const statusLabel =
    appointment.status === 'pending' ? 'Pendente' : 'Confirmada';

  return [`${minutesToTime(start)}`, customerName, serviceName, statusLabel]
    .filter(Boolean)
    .join(' · ');
}

async function GET__unobserved(
  request: Request,
  { params }: { params: Promise<{ barbershopId: string }> },
) {
  try {
    const { barbershopId } = await params;
    if (!UUID_PATTERN.test(barbershopId)) {
      return NextResponse.json(
        { error: 'Identificador inválido.' },
        { status: 400 },
      );
    }

    const access = await authorizeAgenda(request, barbershopId);
    if (!access.ok) {
      return NextResponse.json(
        {
          error:
            'Não tem permissão para consultar a disponibilidade da agenda.',
        },
        { status: access.status },
      );
    }
    const admin = access.admin;

    const { searchParams } = new URL(request.url);
    const fromDate = searchParams.get('fromDate') ?? '';
    const selectedDate = searchParams.get('selectedDate') ?? fromDate;
    const serviceId = searchParams.get('serviceId') ?? '';
    const professionalId = searchParams.get('professionalId') ?? '';
    const locationId = searchParams.get('locationId') ?? '';

    if (
      !isValidDate(fromDate) ||
      !isValidDate(selectedDate) ||
      !UUID_PATTERN.test(serviceId) ||
      !UUID_PATTERN.test(professionalId) ||
      (locationId && !UUID_PATTERN.test(locationId))
    ) {
      return NextResponse.json(
        { error: 'Escolhe uma localização, serviço, barbeiro e data válidos.' },
        { status: 400 },
      );
    }

    let location: {
      id: string;
      name: string;
      timezone: string | null;
      weekly_schedule: unknown;
      opening_time: string | null;
      closing_time: string | null;
      lunch_start: string | null;
      lunch_end: string | null;
      closed_days: string | null;
      booking_enabled: boolean | null;
    } | null = null;
    let timeZone = 'Europe/Lisbon';
    if (!locationId) {
      const { data: activeLocations, error: activeLocationsError } = await admin
        .from('locations')
        .select('id')
        .eq('parent_barbershop_id', barbershopId)
        .eq('active', true)
        .limit(1);
      if (activeLocationsError) throw activeLocationsError;
      if ((activeLocations ?? []).length > 0) {
        return NextResponse.json(
          {
            code: 'BOOKING_LOCATION_REQUIRED',
            error: 'Seleciona a localização da marcação.',
          },
          { status: 409 },
        );
      }
    }
    if (locationId) {
      const locationScope = await resolveLocationAccessScope(
        admin,
        barbershopId,
        access.userId,
        access.role,
      );
      if (!canAccessLocation(locationScope, locationId)) {
        return NextResponse.json(
          { error: 'Não tens acesso a esta localização.' },
          { status: 403 },
        );
      }
      const locationResult = await admin
        .from('locations')
        .select(
          'id,name,timezone,weekly_schedule,opening_time,closing_time,lunch_start,lunch_end,closed_days,booking_enabled,active',
        )
        .eq('id', locationId)
        .eq('parent_barbershop_id', barbershopId)
        .eq('active', true)
        .maybeSingle();
      if (locationResult.error) throw locationResult.error;
      if (!locationResult.data) {
        return NextResponse.json(
          { error: 'A localização não existe ou está arquivada.' },
          { status: 404 },
        );
      }
      if (locationResult.data.booking_enabled === false) {
        return NextResponse.json(
          { error: 'Esta localização não aceita novas marcações.' },
          { status: 409 },
        );
      }
      if (
        !locationResult.data.timezone ||
        !isValidTimeZone(locationResult.data.timezone)
      ) {
        return NextResponse.json(
          { error: 'A localização não tem um fuso horário válido.' },
          { status: 409 },
        );
      }
      location = locationResult.data;
      timeZone = locationResult.data.timezone;
    }

    const dates = Array.from({ length: 42 }, (_, index) =>
      addDaysToDate(fromDate, index),
    );
    if (!dates.includes(selectedDate)) {
      return NextResponse.json(
        { error: 'A data selecionada está fora do período disponível.' },
        { status: 400 },
      );
    }
    const lastDate = dates[dates.length - 1];
    const firstRange = getZonedDayRange(fromDate, timeZone);
    const lastRange = getZonedDayRange(lastDate, timeZone);
    const appointmentQueryStart = new Date(
      new Date(firstRange.start).getTime() - 27 * 60 * 60 * 1000,
    ).toISOString();

    let blocksQuery = admin
      .from('schedule_blocks')
      .select(
        'id, professional_id, location_id, date, start_time, end_time, reason',
      )
      .eq('barbershop_id', barbershopId)
      .gte('date', fromDate)
      .lte('date', lastDate)
      .order('start_time', { ascending: true });
    if (locationId) {
      blocksQuery = blocksQuery.or(
        `location_id.is.null,location_id.eq.${locationId}`,
      );
    }

    const [
      barbershopResult,
      serviceResult,
      professionalResult,
      blocksResult,
      appointmentsResult,
    ] = await Promise.all([
      admin
        .from('barbershops')
        .select(
          'weekly_schedule, opening_time, closing_time, lunch_start, lunch_end, closed_days',
        )
        .eq('id', barbershopId)
        .maybeSingle(),
      admin
        .from('services')
        .select('id, duration, buffer_minutes')
        .eq('id', serviceId)
        .eq('barbershop_id', barbershopId)
        .eq('is_active', true)
        .maybeSingle(),
      admin
        .from('professionals')
        .select('id, name, active, weekly_schedule, buffer_minutes')
        .eq('id', professionalId)
        .eq('barbershop_id', barbershopId)
        .eq('active', true)
        .maybeSingle(),
      blocksQuery,
      admin
        .from('appointments')
        .select(
          'date_hour, duration_minutes, buffer_minutes, professional_id, location_id, status, payment_status, payment_expires_at, payment_reported_at, manual_name, services(name,duration,buffer_minutes), users!fk_appointments_user(name_complete)',
        )
        .eq('barbershop_id', barbershopId)
        .gte('date_hour', appointmentQueryStart)
        .lt('date_hour', lastRange.end)
        .in('status', ['pending', 'scheduled']),
    ]);

    if (barbershopResult.error || !barbershopResult.data) {
      console.error(
        '[MANUAL_BOOKING_AVAILABILITY_BARBERSHOP_ERROR]',
        barbershopResult.error?.code ?? 'NOT_FOUND',
      );
      return NextResponse.json(
        { error: 'Não foi possível carregar o horário da barbearia.' },
        { status: 503 },
      );
    }
    if (serviceResult.error || !serviceResult.data) {
      return NextResponse.json(
        { error: 'O serviço selecionado já não está disponível.' },
        { status: 404 },
      );
    }
    if (professionalResult.error || !professionalResult.data) {
      return NextResponse.json(
        { error: 'O barbeiro selecionado já não está disponível.' },
        { status: 404 },
      );
    }
    const { data: serviceAssignments, error: serviceAssignmentsError } =
      await admin
        .from('professional_service_assignments')
        .select('service_id')
        .eq('barbershop_id', barbershopId)
        .eq('professional_id', professionalId);
    if (locationId) {
      const [serviceLocationAssignment, professionalLocationAssignment] =
        await Promise.all([
          admin
            .from('location_services')
            .select('service_id')
            .eq('barbershop_id', barbershopId)
            .eq('location_id', locationId)
            .eq('service_id', serviceId)
            .eq('active', true)
            .maybeSingle(),
          admin
            .from('professional_locations')
            .select('professional_id')
            .eq('barbershop_id', barbershopId)
            .eq('location_id', locationId)
            .eq('professional_id', professionalId)
            .eq('active', true)
            .maybeSingle(),
        ]);
      if (
        serviceLocationAssignment.error ||
        professionalLocationAssignment.error
      ) {
        return NextResponse.json(
          {
            error:
              'Não foi possível validar a equipa e os serviços desta localização.',
          },
          { status: 503 },
        );
      }
      if (
        !serviceLocationAssignment.data ||
        !professionalLocationAssignment.data
      ) {
        return NextResponse.json(
          {
            error:
              'O profissional ou o serviço não está associado a esta localização.',
          },
          { status: 409 },
        );
      }
    }
    if (serviceAssignmentsError) {
      console.error(
        '[MANUAL_BOOKING_PROFESSIONAL_SERVICES_ERROR]',
        serviceAssignmentsError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível validar os serviços deste barbeiro.' },
        { status: 503 },
      );
    }
    if (
      (serviceAssignments ?? []).length > 0 &&
      !(serviceAssignments ?? []).some(
        (assignment) => assignment.service_id === serviceId,
      )
    ) {
      return NextResponse.json(
        {
          error:
            'Este barbeiro não executa o serviço selecionado. Escolhe outro profissional.',
        },
        { status: 409 },
      );
    }
    if (blocksResult.error && blocksResult.error.code !== '42P01') {
      console.error(
        '[MANUAL_BOOKING_AVAILABILITY_BLOCKS_ERROR]',
        blocksResult.error.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível carregar os bloqueios da agenda.' },
        { status: 503 },
      );
    }
    if (appointmentsResult.error) {
      console.error(
        '[MANUAL_BOOKING_AVAILABILITY_APPOINTMENTS_ERROR]',
        appointmentsResult.error.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível confirmar as marcações existentes.' },
        { status: 503 },
      );
    }

    const branchScheduleSource = location
      ? {
          weekly_schedule:
            location.weekly_schedule ?? barbershopResult.data?.weekly_schedule,
          opening_time:
            location.opening_time ?? barbershopResult.data?.opening_time,
          closing_time:
            location.closing_time ?? barbershopResult.data?.closing_time,
          lunch_start:
            location.lunch_start ?? barbershopResult.data?.lunch_start,
          lunch_end: location.lunch_end ?? barbershopResult.data?.lunch_end,
          closed_days:
            location.closed_days ?? barbershopResult.data?.closed_days,
        }
      : barbershopResult.data;
    const barbershopSchedule = normalizeWeeklySchedule(
      branchScheduleSource?.weekly_schedule,
      branchScheduleSource as LegacyScheduleInput,
    );
    const professional = professionalResult.data;
    const professionalSchedule: WeeklySchedule = professional.weekly_schedule
      ? normalizeWeeklySchedule(professional.weekly_schedule)
      : barbershopSchedule;
    const serviceDuration = Math.min(
      Math.max(Math.round(Number(serviceResult.data.duration ?? 30) || 30), 1),
      1440,
    );
    const serviceBuffer = Math.min(
      Math.max(
        Math.round(Number(serviceResult.data.buffer_minutes ?? 0) || 0),
        0,
      ),
      120,
    );
    const effectiveBuffer =
      professional.buffer_minutes == null
        ? serviceBuffer
        : Math.min(
            Math.max(Math.round(Number(professional.buffer_minutes) || 0), 0),
            120,
          );
    const reservedDuration = serviceDuration + effectiveBuffer;
    const nowTimestamp = Date.now();
    const blocks = (blocksResult.data ?? []) as ScheduleBlockRow[];
    const activeAppointments = (
      (appointmentsResult.data ?? []) as AppointmentRow[]
    ).filter(
      (appointment) =>
        !(
          appointment.payment_status === 'awaiting_review' &&
          appointment.payment_expires_at &&
          !appointment.payment_reported_at &&
          new Date(appointment.payment_expires_at).getTime() <= nowTimestamp
        ),
    );
    const appointmentIntervals = activeAppointments
      .map((appointment) => {
        if (!appointment.date_hour) return null;
        const start = new Date(appointment.date_hour).getTime();
        if (!Number.isFinite(start)) return null;
        return {
          appointment,
          start,
          end: start + getReservedAppointmentMinutes(appointment) * 60_000,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const getSlotsForDate = (
      date: string,
    ): {
      dayOff: boolean;
      workingIntervals: Array<{ start: string; end: string }>;
      breakIntervals: Array<{ start: string; end: string }>;
      slots: AvailabilitySlot[];
    } => {
      const weekday = getZonedWeekday(date, timeZone);
      if (weekday === null) {
        return {
          dayOff: true,
          workingIntervals: [],
          breakIntervals: [],
          slots: [],
        };
      }
      const daySchedule = getDailySchedule(professionalSchedule, weekday);
      const dayOff =
        daySchedule.day_off || daySchedule.work_intervals.length === 0;
      if (dayOff) {
        return {
          dayOff: true,
          workingIntervals: daySchedule.work_intervals,
          breakIntervals: daySchedule.break_intervals,
          slots: [],
        };
      }

      const dayBlocks = blocks.filter(
        (block) =>
          block.date === date &&
          (!block.professional_id || block.professional_id === professionalId),
      );
      const dayAppointments = appointmentIntervals;

      const slots: AvailabilitySlot[] = [];
      for (const interval of daySchedule.work_intervals) {
        const intervalStart = timeToMinutes(interval.start);
        const intervalEnd = timeToMinutes(interval.end);
        for (
          let slotStart = intervalStart;
          slotStart + reservedDuration <= intervalEnd;
          slotStart += 30
        ) {
          const slotEnd = slotStart + reservedDuration;
          const slotStartInstant = toZonedDateTimeUtc(
            date,
            minutesToTime(slotStart),
            timeZone,
          );
          if (!slotStartInstant) {
            slots.push({
              time: minutesToTime(slotStart),
              endTime: minutesToTime(slotEnd),
              status: 'blocked',
              detail: 'Hora local inexistente devido à mudança da hora.',
            });
            continue;
          }
          const slotEndInstant =
            slotStartInstant.getTime() + reservedDuration * 60_000;
          if (!isSlotWithinDailySchedule(daySchedule, slotStart, slotEnd)) {
            const overlappingBreak = daySchedule.break_intervals.find((pause) =>
              overlaps(
                slotStart,
                slotEnd,
                timeToMinutes(pause.start),
                timeToMinutes(pause.end),
              ),
            );
            if (overlappingBreak) {
              slots.push({
                time: minutesToTime(slotStart),
                endTime: minutesToTime(slotEnd),
                status: 'break',
                detail: `${overlappingBreak.start}–${overlappingBreak.end}`,
              });
            }
            continue;
          }

          const collidingAppointments = dayAppointments.filter(
            (item) =>
              appointmentsShareProfessionalCapacity(
                professionalId,
                item.appointment.professional_id,
              ) &&
              slotStartInstant.getTime() < item.end &&
              slotEndInstant > item.start,
          );
          if (collidingAppointments.length > 0) {
            slots.push({
              time: minutesToTime(slotStart),
              endTime: minutesToTime(slotEnd),
              status: 'booked',
              detail: collidingAppointments
                .slice(0, 2)
                .map((item) =>
                  getAppointmentDescription(
                    item.appointment,
                    getZonedDateTimeParts(item.appointment.date_hour, timeZone)
                      ?.minutes ?? 0,
                  ),
                )
                .join(' / '),
            });
            continue;
          }

          const collidingBlock = dayBlocks.find((block) => {
            if (!block.start_time || !block.end_time) return true;
            return overlaps(
              slotStart,
              slotEnd,
              timeToMinutes(block.start_time.slice(0, 5)),
              timeToMinutes(block.end_time.slice(0, 5)),
            );
          });
          if (collidingBlock) {
            slots.push({
              time: minutesToTime(slotStart),
              endTime: minutesToTime(slotEnd),
              status: 'blocked',
              detail: collidingBlock.reason?.trim() || 'Horário bloqueado',
            });
            continue;
          }

          if (slotStartInstant.getTime() <= nowTimestamp) {
            slots.push({
              time: minutesToTime(slotStart),
              endTime: minutesToTime(slotEnd),
              status: 'past',
              detail: null,
            });
            continue;
          }

          slots.push({
            time: minutesToTime(slotStart),
            endTime: minutesToTime(slotEnd),
            status: 'available',
            detail: null,
          });
        }
      }

      return {
        dayOff: false,
        workingIntervals: daySchedule.work_intervals,
        breakIntervals: daySchedule.break_intervals,
        slots,
      };
    };

    const days = dates.map((date) => {
      const result = getSlotsForDate(date);
      return {
        date,
        available: result.slots.some((slot) => slot.status === 'available'),
        closedDay: result.dayOff,
        availableCount: result.slots.filter(
          (slot) => slot.status === 'available',
        ).length,
        bookedCount: result.slots.filter((slot) => slot.status === 'booked')
          .length,
        blockedCount: result.slots.filter((slot) => slot.status === 'blocked')
          .length,
      };
    });
    const selectedDay = getSlotsForDate(selectedDate);

    return NextResponse.json(
      {
        selectedDate,
        days,
        slots: selectedDay.slots,
        dayOff: selectedDay.dayOff,
        workingIntervals: selectedDay.workingIntervals,
        breakIntervals: selectedDay.breakIntervals,
        serviceDuration,
        serviceBuffer,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[MANUAL_BOOKING_AVAILABILITY_ERROR]',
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
  '/api/barbershops/[barbershopId]/booking-availability',
  GET__unobserved,
);
