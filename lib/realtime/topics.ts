const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertUuid(value: string, label: string): void {
  if (!UUID_PATTERN.test(value)) {
    throw new Error(`Invalid ${label} for Realtime channel.`);
  }
}

/**
 * Private channel used by authorized staff sessions to invalidate appointment
 * data for one barbershop. Authorization is enforced by realtime.messages RLS;
 * a tenant ID in a topic is a routing key, never an authorization check.
 */
export function getBarbershopAppointmentsTopic(barbershopId: string): string {
  assertUuid(barbershopId, 'barbershop ID');
  return `barbershop:${barbershopId}:appointments`;
}

/**
 * Private read-only channel for anonymous and authenticated booking clients.
 * RLS grants SELECT only for active public booking tenants.
 */
export function getBarbershopAvailabilityTopic(barbershopId: string): string {
  assertUuid(barbershopId, 'barbershop ID');
  return `barbershop:${barbershopId}:availability`;
}
