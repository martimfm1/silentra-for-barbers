import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  requireTenantAuthorization as requireScopedTenantAuthorization,
  type TenantRole,
} from '@/services/modules/tenant-authorization';

export class TenantAuthorizationError extends Error {
  constructor(
    public readonly status: 401 | 403,
    message = 'UNAUTHORIZED',
  ) {
    super(message);
  }
}

type TenantAuthorizationOptions = {
  barbershopId?: string | null;
  allowPublicTenant?: boolean;
  request?: Request;
};

/**
 * Shared tenant boundary. Authenticated requests use the Enterprise role and
 * location-scope resolver; public mode remains deliberately limited to
 * endpoints with their own OTP or signed-session authentication.
 */
export async function requireTenantAuthorization(
  options: TenantAuthorizationOptions = {},
) {
  const barbershopId = options.barbershopId ?? null;

  if (options.allowPublicTenant) {
    if (!barbershopId)
      throw new TenantAuthorizationError(403, 'TENANT_NOT_FOUND');

    const admin = createAdminClient();
    const { data, error } = await admin
      .from('barbershops')
      .select('id')
      .eq('id', barbershopId)
      .maybeSingle();

    if (error || !data?.id)
      throw new TenantAuthorizationError(403, 'TENANT_NOT_FOUND');

    return { userId: null, barbershopId: data.id as string } as const;
  }

  const allowedRoles: readonly TenantRole[] = [
    'owner',
    'admin',
    'manager',
    'barber',
    'receptionist',
    'staff',
  ];
  const access = await requireScopedTenantAuthorization(
    options.request,
    allowedRoles,
  );
  if (!access.ok) {
    throw new TenantAuthorizationError(
      access.status,
      access.status === 401 ? 'UNAUTHORIZED' : 'TENANT_ACCESS_DENIED',
    );
  }

  if (barbershopId && access.barbershopId !== barbershopId) {
    throw new TenantAuthorizationError(403, 'TENANT_ACCESS_DENIED');
  }

  return {
    userId: access.userId,
    barbershopId: access.barbershopId,
    role: access.role,
    scopeType: access.scopeType,
    locationIds: access.locationIds,
    admin: access.admin,
  } as const;
}

export function tenantAuthorizationResponse(error: unknown) {
  if (!(error instanceof TenantAuthorizationError)) return null;
  return NextResponse.json({ error: error.message }, { status: error.status });
}
