import type { createAdminClient } from '@/lib/supabase/admin';

const AGENDA_MEMBER_ROLES = new Set([
  'owner',
  'admin',
  'manager',
  'barber',
  'receptionist',
  'staff',
]);

export type AgendaAccess = 'allowed' | 'denied' | 'unavailable';

function hasAgendaGrant(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const permissions = value as Record<string, unknown>;
  return permissions.agenda === true || permissions.appointments === true;
}

/**
 * Whether this person belongs to the barbershop today and may see its agenda.
 * Calendar apps have no session, so the feed runs this check on every read:
 * a link stops working as soon as its owner leaves the team or loses access.
 */
export async function getMemberAgendaAccess(
  admin: ReturnType<typeof createAdminClient>,
  barbershopId: string,
  userId: string,
): Promise<AgendaAccess> {
  const { data: member, error: memberError } = await admin
    .from('users')
    .select('role')
    .eq('id', userId)
    .eq('barbershop_id', barbershopId)
    .maybeSingle();
  if (memberError) return 'unavailable';

  const role = String(member?.role ?? '').toLowerCase();
  if (!AGENDA_MEMBER_ROLES.has(role)) return 'denied';
  if (role === 'owner') return 'allowed';

  const { data: grant, error: grantError } = await admin
    .from('barbershop_member_permissions')
    .select('permissions')
    .eq('barbershop_id', barbershopId)
    .eq('user_id', userId)
    .maybeSingle();
  if (grantError) return 'unavailable';
  if (grant) return hasAgendaGrant(grant.permissions) ? 'allowed' : 'denied';

  const { data: legacyGrant, error: legacyError } = await admin
    .from('staff_permissions')
    .select('allowed')
    .eq('barbershop_id', barbershopId)
    .eq('user_id', userId)
    .in('permission', ['agenda', 'appointments'])
    .eq('allowed', true)
    .limit(1)
    .maybeSingle();
  if (legacyError) return 'unavailable';
  return legacyGrant?.allowed === true ? 'allowed' : 'denied';
}
