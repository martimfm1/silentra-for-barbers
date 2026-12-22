import type { Appointment, Professional } from '../../types';
import { getLisbonDateTimeParts } from '../bookings/lisbon-time';
import { getReservedAppointmentMinutes } from '../bookings/appointment-capacity';
import {
  getDailySchedule,
  normalizeWeeklySchedule,
  timeToMinutes,
  type WeeklySchedule,
} from '../scheduling/weekly-schedule';

export type AgendaDiagnosticBlock = {
  date?: string | null;
  professional_id?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  location_id?: string | null;
};

export type AgendaConflict = {
  first: Appointment;
  second: Appointment;
  start: number;
  end: number;
  professionals: string[];
};

export type AgendaFreeWindow = {
  professionalId: string;
  professionalName: string;
  start: number;
  end: number;
  duration: number;
};

type Interval = { start: number; end: number };

function scheduleFor(professional: Professional, shopSchedule: WeeklySchedule) {
  const personal = (
    professional as Professional & { weekly_schedule?: unknown }
  ).weekly_schedule;
  return personal ? normalizeWeeklySchedule(personal) : shopSchedule;
}

function availableIntervals(
  schedule: WeeklySchedule,
  weekday: number,
  date: string,
  professionalId: string,
  blocks: AgendaDiagnosticBlock[],
): Interval[] {
  const day = getDailySchedule(schedule, weekday);
  if (day.day_off) return [];
  const unavailable: Interval[] = [
    ...day.break_intervals.map((item) => ({
      start: timeToMinutes(item.start),
      end: timeToMinutes(item.end),
    })),
    ...blocks
      .filter(
        (block) =>
          block.date === date &&
          (!block.professional_id || block.professional_id === professionalId),
      )
      .map((block) => ({
        start: block.start_time
          ? timeToMinutes(block.start_time.slice(0, 5))
          : 0,
        end: block.end_time ? timeToMinutes(block.end_time.slice(0, 5)) : 1440,
      })),
  ];
  return day.work_intervals.flatMap((work) => {
    const start = timeToMinutes(work.start);
    const end = timeToMinutes(work.end);
    const sorted = unavailable
      .map((item) => ({
        start: Math.max(start, item.start),
        end: Math.min(end, item.end),
      }))
      .filter((item) => item.end > item.start)
      .sort((a, b) => a.start - b.start);
    const result: Interval[] = [];
    let cursor = start;
    for (const item of sorted) {
      if (item.start > cursor) result.push({ start: cursor, end: item.start });
      cursor = Math.max(cursor, item.end);
    }
    if (cursor < end) result.push({ start: cursor, end });
    return result;
  });
}

function appointmentDateTimeParts(
  appointment: Appointment,
  fallbackTimeZone: string,
) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: appointment.locations?.timezone || fallbackTimeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(appointment.date_hour));
    const values = Object.fromEntries(
      parts.map((part) => [part.type, part.value]),
    );
    return {
      date: `${values.year}-${values.month}-${values.day}`,
      minutes: Number(values.hour) * 60 + Number(values.minute),
    };
  } catch {
    return getLisbonDateTimeParts(appointment.date_hour);
  }
}

function reservedInterval(
  appointment: Appointment,
  timeZone: string,
): Interval | null {
  const parts = appointmentDateTimeParts(appointment, timeZone);
  if (!parts) return null;
  const duration = getReservedAppointmentMinutes(appointment);
  return duration > 0
    ? { start: parts.minutes, end: parts.minutes + duration }
    : null;
}

function overlaps(a: Interval, b: Interval) {
  return a.start < b.end && a.end > b.start;
}

function minuteLabel(value: number) {
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

export function formatAgendaMinute(value: number) {
  return minuteLabel(value);
}

/**
 * Read-only diagnostics for existing capacity conflicts and useful free windows.
 * Only pending/scheduled appointments reserve capacity, matching the database guard.
 */
export function getAgendaCapacityDiagnostics({
  date,
  appointments,
  professionals,
  shopSchedule,
  blocks,
  minimumFreeMinutes = 60,
  timeZone = 'Europe/Lisbon',
}: {
  date: string;
  appointments: Appointment[];
  professionals: Professional[];
  shopSchedule: WeeklySchedule;
  blocks: AgendaDiagnosticBlock[];
  minimumFreeMinutes?: number;
  timeZone?: string;
}): { conflicts: AgendaConflict[]; freeWindows: AgendaFreeWindow[] } {
  const active = appointments.filter(
    (item) =>
      (item.status === 'pending' || item.status === 'scheduled') &&
      appointmentDateTimeParts(item, timeZone)?.date === date,
  );
  const activeProfessionals = professionals.filter(
    (item) => item.active !== false,
  );
  const lanes = activeProfessionals.length
    ? activeProfessionals
    : [{ id: '__shop__', name: 'Barbearia', active: true } as Professional];

  const conflictMap = new Map<string, AgendaConflict>();
  const freeWindows: AgendaFreeWindow[] = [];

  for (const professional of lanes) {
    const laneAppointments = active
      .filter(
        (item) =>
          activeProfessionals.length === 0 ||
          !item.professional_id ||
          item.professional_id === professional.id,
      )
      .map((appointment) => ({
        appointment,
        interval: reservedInterval(appointment, timeZone),
      }))
      .filter(
        (item): item is { appointment: Appointment; interval: Interval } =>
          Boolean(item.interval),
      )
      .sort(
        (a, b) =>
          a.interval.start - b.interval.start ||
          a.interval.end - b.interval.end,
      );

    for (let i = 0; i < laneAppointments.length; i += 1) {
      for (let j = i + 1; j < laneAppointments.length; j += 1) {
        const first = laneAppointments[i];
        const second = laneAppointments[j];
        if (!overlaps(first.interval, second.interval)) {
          if (second.interval.start >= first.interval.end) break;
          continue;
        }
        const ids = [first.appointment.id, second.appointment.id].sort();
        const key = ids.join(':');
        const existing = conflictMap.get(key);
        if (existing) {
          if (!existing.professionals.includes(professional.name))
            existing.professionals.push(professional.name);
        } else {
          conflictMap.set(key, {
            first: first.appointment,
            second: second.appointment,
            start: Math.max(first.interval.start, second.interval.start),
            end: Math.min(first.interval.end, second.interval.end),
            professionals: [professional.name],
          });
        }
      }
    }

    const schedule = activeProfessionals.length
      ? scheduleFor(professional, shopSchedule)
      : shopSchedule;
    const windows = availableIntervals(
      schedule,
      new Date(`${date}T12:00:00.000Z`).getUTCDay(),
      date,
      professional.id,
      blocks,
    );
    for (const window of windows) {
      const bookings = laneAppointments
        .map((item) => ({
          start: Math.max(window.start, item.interval.start),
          end: Math.min(window.end, item.interval.end),
        }))
        .filter((item) => item.end > item.start)
        .sort((a, b) => a.start - b.start);
      const merged: Interval[] = [];
      for (const booking of bookings) {
        const last = merged[merged.length - 1];
        if (last && booking.start <= last.end)
          last.end = Math.max(last.end, booking.end);
        else merged.push({ ...booking });
      }
      let cursor = window.start;
      for (const booking of merged) {
        if (booking.start - cursor >= minimumFreeMinutes) {
          freeWindows.push({
            professionalId: professional.id,
            professionalName: professional.name,
            start: cursor,
            end: booking.start,
            duration: booking.start - cursor,
          });
        }
        cursor = Math.max(cursor, booking.end);
      }
      if (window.end - cursor >= minimumFreeMinutes) {
        freeWindows.push({
          professionalId: professional.id,
          professionalName: professional.name,
          start: cursor,
          end: window.end,
          duration: window.end - cursor,
        });
      }
    }
  }

  return {
    conflicts: [...conflictMap.values()].sort((a, b) => a.start - b.start),
    freeWindows: freeWindows.sort(
      (a, b) => b.duration - a.duration || a.start - b.start,
    ),
  };
}
