import type { Appointment, Professional } from '@/types';
import { getLisbonDateTimeParts } from '@/lib/bookings/lisbon-time';
import {
  getDailySchedule,
  normalizeWeeklySchedule,
  timeToMinutes,
  type WeeklySchedule,
} from '@/lib/scheduling/weekly-schedule';

export type AgendaCapacityBlock = {
  date?: string | null;
  professional_id?: string | null;
  start_time?: string | null;
  end_time?: string | null;
};

export type DayOccupancy = {
  percentage: number;
  bookedMinutes: number;
  capacityMinutes: number;
  availableMinutes: number;
  level: 'empty' | 'light' | 'busy' | 'heavy';
};

function getLisbonWeekday(date: string): number {
  return new Date(`${date}T12:00:00.000Z`).getUTCDay();
}

export function getLisbonDayKey(value: string): string | null {
  return getLisbonDateTimeParts(value)?.date ?? null;
}

export function formatLisbonAppointmentTime(value: string): string {
  const parts = getLisbonDateTimeParts(value);
  if (!parts) return '—';
  const hours = Math.floor(parts.minutes / 60);
  const minutes = parts.minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function sumUnionMinutes(
  start: number,
  end: number,
  intervals: Array<{ start: number; end: number }>,
): number {
  const sorted = intervals
    .map((interval) => ({
      start: Math.max(start, interval.start),
      end: Math.min(end, interval.end),
    }))
    .filter((interval) => interval.end > interval.start)
    .sort((a, b) => a.start - b.start);

  let total = 0;
  let currentStart: number | null = null;
  let currentEnd = 0;
  for (const interval of sorted) {
    if (currentStart === null) {
      currentStart = interval.start;
      currentEnd = interval.end;
    } else if (interval.start <= currentEnd) {
      currentEnd = Math.max(currentEnd, interval.end);
    } else {
      total += currentEnd - currentStart;
      currentStart = interval.start;
      currentEnd = interval.end;
    }
  }
  if (currentStart !== null) total += currentEnd - currentStart;
  return total;
}

function getScheduleForProfessional(
  professional: Professional,
  shopSchedule: WeeklySchedule,
): WeeklySchedule {
  const customSchedule = (
    professional as Professional & { weekly_schedule?: unknown }
  ).weekly_schedule;
  return customSchedule
    ? normalizeWeeklySchedule(customSchedule)
    : shopSchedule;
}

function getProfessionalCapacityMinutes(
  schedule: WeeklySchedule,
  weekday: number,
  date: string,
  professionalId: string,
  blocks: AgendaCapacityBlock[],
): number {
  const day = getDailySchedule(schedule, weekday);
  if (day.day_off) return 0;

  const dayBlocks = blocks
    .filter(
      (block) =>
        block.date === date &&
        (!block.professional_id || block.professional_id === professionalId),
    )
    .map((block) => {
      if (!block.start_time || !block.end_time) {
        return { start: 0, end: 24 * 60 };
      }
      return {
        start: timeToMinutes(block.start_time.slice(0, 5)),
        end: timeToMinutes(block.end_time.slice(0, 5)),
      };
    });

  return day.work_intervals.reduce((total, work) => {
    const start = timeToMinutes(work.start);
    const end = timeToMinutes(work.end);
    const unavailable = [
      ...day.break_intervals.map((pause) => ({
        start: timeToMinutes(pause.start),
        end: timeToMinutes(pause.end),
      })),
      ...dayBlocks,
    ];
    return total + Math.max(0, end - start - sumUnionMinutes(start, end, unavailable));
  }, 0);
}

/**
 * Measures booked minutes against the team's real working capacity.
 * Durations and buffer snapshots are used instead of appointment counts.
 * Unassigned bookings reserve the same interval for every active professional.
 * Breaks and schedule blocks are removed from the bookable-capacity denominator.
 */
export function getDayOccupancy({
  date,
  appointments,
  professionals,
  shopSchedule,
  blocks,
}: {
  date: string;
  appointments: Appointment[];
  professionals: Professional[];
  shopSchedule: WeeklySchedule;
  blocks: AgendaCapacityBlock[];
}): DayOccupancy {
  const activeProfessionals = professionals.filter(
    (professional) => professional.active !== false,
  );
  const capacityProfessionals = activeProfessionals.length > 0
    ? activeProfessionals
    : [{ id: '__shop__', name: 'Barbearia', active: true } as Professional];
  const weekday = getLisbonWeekday(date);
  const capacityByProfessional = new Map(
    capacityProfessionals.map((professional) => {
      const schedule = activeProfessionals.length > 0
        ? getScheduleForProfessional(professional, shopSchedule)
        : shopSchedule;
      return [
        professional.id,
        getProfessionalCapacityMinutes(
          schedule,
          weekday,
          date,
          professional.id,
          blocks,
        ),
      ] as const;
    }),
  );
  const capacityMinutes = [...capacityByProfessional.values()].reduce(
    (total, minutes) => total + minutes,
    0,
  );

  const professionalsWorkingThatDay = [...capacityByProfessional.values()].filter(
    (minutes) => minutes > 0,
  ).length;
  let bookedMinutes = 0;
  for (const appointment of appointments) {
    if (appointment.status === 'cancelled') continue;
    if (getLisbonDayKey(appointment.date_hour) !== date) continue;

    const rawDuration = Number(appointment.duration_minutes ?? 30);
    const duration = Number.isFinite(rawDuration)
      ? Math.min(Math.max(Math.round(rawDuration), 1), 1440)
      : 30;
    const rawBuffer = Number(appointment.buffer_minutes ?? 0);
    const buffer = Number.isFinite(rawBuffer)
      ? Math.min(Math.max(Math.round(rawBuffer), 0), 120)
      : 0;
    const reservedMinutes = duration + buffer;

    if (!appointment.professional_id) {
      bookedMinutes += reservedMinutes * professionalsWorkingThatDay;
    } else if (capacityByProfessional.has(appointment.professional_id)) {
      bookedMinutes += reservedMinutes;
    } else if (activeProfessionals.length === 0) {
      bookedMinutes += reservedMinutes;
    }
  }

  const percentage = capacityMinutes > 0
    ? Math.min(100, Math.round((bookedMinutes / capacityMinutes) * 100))
    : bookedMinutes > 0
      ? 100
      : 0;
  const level: DayOccupancy['level'] = bookedMinutes === 0
    ? 'empty'
    : percentage < 30
      ? 'light'
      : percentage < 70
        ? 'busy'
        : 'heavy';

  return {
    percentage,
    bookedMinutes,
    capacityMinutes,
    availableMinutes: Math.max(0, capacityMinutes - bookedMinutes),
    level,
  };
}
