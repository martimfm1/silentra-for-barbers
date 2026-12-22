import { createAdminClient } from '@/lib/supabase/admin';
import {
  getCustomerAuthContext,
  linkCustomerAuthIdentity,
} from '@/lib/customer-booking-portal';
import { getLoyaltySession } from '@/lib/loyalty/session';

export type LoyaltyAuthState =
  | { status: 'unauthenticated' }
  | { status: 'mfa_required' }
  | { status: 'identity_conflict' }
  | {
      status: 'legacy_authenticated';
      email: string;
      admin: ReturnType<typeof createAdminClient>;
      member: {
        id: string;
        barbershop_id: string;
        email: string;
        name: string | null;
        points_balance: number;
        status: string;
      };
    }
  | {
      status: 'authenticated';
      auth: { userId: string; email: string };
      admin: ReturnType<typeof createAdminClient>;
      member: {
        id: string;
        barbershop_id: string;
        email: string;
        name: string | null;
        points_balance: number;
        status: string;
      } | null;
    };

/**
 * Resolve loyalty access from the customer's verified Supabase Auth identity.
 * Legacy sessions are accepted only for email addresses that have never had
 * a Supabase Auth identity. Accounts in Auth must always use Auth/AAL2.
 */
export async function resolveLoyaltyAuth(
  request: Request,
  barbershopId: string,
): Promise<LoyaltyAuthState> {
  const auth = await getCustomerAuthContext(request);
  if (!auth) {
    // An explicitly supplied Authorization header, even if malformed or
    // expired, must never downgrade into the cookie-only legacy session.
    if (request.headers.has('authorization')) {
      return { status: 'unauthenticated' };
    }

    const legacy = await getLoyaltySession(barbershopId);
    if (!legacy) return { status: 'unauthenticated' };

    const admin = createAdminClient();
    const { data: member, error: memberError } = await admin.rpc(
      'get_legacy_loyalty_member',
      {
        p_barbershop_id: barbershopId,
        p_email: legacy.email,
      },
    );
    if (memberError) throw memberError;
    const legacyMember = Array.isArray(member) ? member[0] : member;
    if (!legacyMember?.id) return { status: 'unauthenticated' };

    return {
      status: 'legacy_authenticated',
      email: legacy.email.trim().toLowerCase(),
      admin,
      member: legacyMember,
    };
  }

  if (auth.nextLevel === 'aal2' && auth.currentLevel !== 'aal2') {
    return { status: 'mfa_required' };
  }

  // This operation records only the email Supabase Auth has verified and
  // links legacy CRM profiles without changing their primary IDs.
  await linkCustomerAuthIdentity(auth.userId, auth.email);

  const admin = createAdminClient();
  // Resolve and link every historical membership using normalized verified
  // aliases in Postgres. This avoids case/whitespace mismatches in legacy rows
  // and keeps conflict handling atomic with the active-membership unique index.
  const { error: linkError } = await admin.rpc(
    'link_loyalty_members_to_auth_identity',
    { p_auth_user_id: auth.userId },
  );
  if (linkError) {
    if (
      linkError.message.includes('LOYALTY_IDENTITY_CONFLICT') ||
      linkError.code === '23505'
    ) {
      return { status: 'identity_conflict' };
    }
    throw linkError;
  }

  const { data: members, error: memberError } = await admin
    .from('loyalty_members')
    .select('id, barbershop_id, email, name, points_balance, status')
    .eq('barbershop_id', barbershopId)
    .eq('auth_user_id', auth.userId)
    .limit(2);
  if (memberError) throw memberError;
  if ((members ?? []).length > 1) {
    // Multiple historical rows for one identity require an explicit data
    // reconciliation; never choose one and risk exposing another balance.
    return { status: 'identity_conflict' };
  }

  return {
    status: 'authenticated',
    auth: { userId: auth.userId, email: auth.email.trim().toLowerCase() },
    admin,
    member: members?.[0] ?? null,
  };
}

export function loyaltyAuthFailure(
  state: Exclude<
    LoyaltyAuthState,
    { status: 'authenticated' | 'legacy_authenticated' }
  >,
) {
  if (state.status === 'mfa_required') {
    return {
      status: 403,
      body: {
        authenticated: false,
        code: 'MFA_REQUIRED',
        error:
          'Conclui a verificação de dois fatores para aceder à fidelização.',
      },
    };
  }
  if (state.status === 'identity_conflict') {
    return {
      status: 409,
      body: {
        authenticated: false,
        code: 'LOYALTY_IDENTITY_CONFLICT',
        error:
          'Encontrámos mais do que uma adesão associada ao histórico desta conta. Contacta a barbearia para preservar corretamente os teus pontos.',
      },
    };
  }
  return {
    status: 401,
    body: {
      authenticated: false,
      code: 'AUTH_REQUIRED',
      error: 'Confirma o teu email para continuar.',
    },
  };
}
