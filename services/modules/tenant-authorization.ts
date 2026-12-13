import { getCurrentUser } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export type TenantRole =
  'owner' | 'admin' | 'manager' | 'barber' | 'receptionist' | 'staff';

export type TenantAuthorizationResult =
  | {
      ok: true;
      userId: string;
      barbershopId: string;
      role: TenantRole;
      admin: ReturnType<typeof createAdminClient>;
    }
  | { ok: false; status: 401 | 403 };

/**
 * Server-side tenant boundary for internal routes. Request identifiers must
 * always be checked against the tenant returned here, never trusted directly.
 */
export async function requireTenantAuthorization(
  request: Request,
  allowedRoles: readonly TenantRole[],
): Promise<TenantAuthorizationResult> {
  const user = await getCurrentUser(request);
  if (!user) return { ok: false, status: 401 };

  const admin = createAdminClient();
  const { data: profile, error } = await admin
    .from('users')
    .select('barbershop_id, role')
    .eq('id', user.id)
    .maybeSingle();

  let role = String(profile?.role ?? '').toLowerCase() as TenantRole;
  if (error || !profile?.barbershop_id)
    return { ok: false, status: 403 };

  if (role !== 'owner') {
    const { data: scope } = await admin
      .from('enterprise_member_scopes')
      .select('role_id')
      .eq('barbershop_id', profile.barbershop_id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (scope?.role_id) {
      const { data: enterpriseRole } = await admin
        .from('enterprise_roles')
        .select('role_key')
        .eq('id', scope.role_id)
        .eq('barbershop_id', profile.barbershop_id)
        .maybeSingle();
      if (enterpriseRole?.role_key === 'admin') role = 'admin';
      else if (enterpriseRole?.role_key === 'manager') role = 'manager';
      else if (enterpriseRole?.role_key === 'reception') role = 'receptionist';
      else if (enterpriseRole?.role_key === 'professional') role = 'barber';
    }
  }

  if (!allowedRoles.includes(role))
    return { ok: false, status: 403 };

  return {
    ok: true,
    userId: user.id,
    barbershopId: profile.barbershop_id,
    role,
    admin,
  };
}
