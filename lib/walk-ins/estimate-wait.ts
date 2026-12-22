export type WalkInEstimateStatus = 'waiting' | 'called' | 'in_service';

export type WaitEstimateEntry = {
  professional_id: string | null;
  status: WalkInEstimateStatus;
  started_at: string | null;
  services: unknown;
};

function getServiceDuration(value: unknown): number | null {
  const service = Array.isArray(value) ? value[0] : value;
  if (!service || typeof service !== 'object') return null;
  const duration = (service as { duration?: unknown }).duration;
  return typeof duration === 'number' &&
    Number.isFinite(duration) &&
    duration > 0
    ? duration
    : null;
}

export function estimateWaitMinutes(
  entries: WaitEstimateEntry[],
  index: number,
  adjustment: number,
): number | null {
  const current = entries[index];
  if (!current?.professional_id || current.status === 'in_service') return null;

  let total = 0;
  for (const previous of entries.slice(0, index)) {
    if (!previous.professional_id) return null;
    if (previous.professional_id !== current.professional_id) continue;

    const duration = getServiceDuration(previous.services);
    if (duration === null) return null;

    let remaining = duration;
    if (previous.status === 'in_service') {
      if (!previous.started_at) return null;
      const startedAt = Date.parse(previous.started_at);
      if (!Number.isFinite(startedAt)) return null;
      remaining = Math.max(
        0,
        duration - Math.ceil((Date.now() - startedAt) / 60_000),
      );
    }
    total += remaining;
  }

  return Math.max(0, Math.round(total + adjustment));
}
