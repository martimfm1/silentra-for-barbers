type RelatedServiceCapacity = {
  duration?: number | string | null;
  buffer_minutes?: number | string | null;
};

export type AppointmentCapacitySource = {
  duration_minutes?: number | string | null;
  buffer_minutes?: number | string | null;
  services?: RelatedServiceCapacity | RelatedServiceCapacity[] | null;
};

function finiteNumber(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * The appointment duration is kept at least as large as the linked service
 * duration for legacy records. A non-null buffer_minutes value is an immutable
 * capacity snapshot (including an explicit 0); only legacy rows without a
 * snapshot inherit the linked service buffer.
 */
export function getReservedAppointmentMinutes(
  appointment: AppointmentCapacitySource,
): number {
  const service = Array.isArray(appointment.services)
    ? appointment.services[0]
    : appointment.services;
  const snapshotDuration = finiteNumber(appointment.duration_minutes, 0);
  const serviceDuration = finiteNumber(service?.duration, 30);
  const duration = Math.min(
    Math.max(Math.round(snapshotDuration), Math.round(serviceDuration), 1),
    1440,
  );

  const serviceBuffer = finiteNumber(service?.buffer_minutes, 0);
  const snapshotBuffer =
    appointment.buffer_minutes == null
      ? serviceBuffer
      : finiteNumber(appointment.buffer_minutes, serviceBuffer);
  const buffer = Math.min(Math.max(Math.round(snapshotBuffer), 0), 120);

  return duration + buffer;
}
