import { createHash, createHmac, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient as createServerSupabaseClient } from '@/lib/supabase/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const COOKIE_NAME = 'silentra_customer_portal';

function getSecret(): string {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      'RATE_LIMIT_SECRET is not configured with sufficient entropy.',
    );
  }
  return secret;
}

export function normalizePortalEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (!email || email.length > 254 || !/^\S+@\S+\.\S+$/.test(email))
    return null;
  return email;
}

export function hashPortalValue(value: string): string {
  return createHmac('sha256', getSecret()).update(value).digest('hex');
}

export function hashPortalToken(token: string): string {
  return createHash('sha256').update(`${getSecret()}:${token}`).digest('hex');
}

export function generateSessionToken(): string {
  return randomBytes(32).toString('hex');
}

export function getSessionExpiry(): string {
  return new Date(Date.now() + SESSION_TTL_MS).toISOString();
}

export async function setPortalCookie(
  token: string,
  expiresAt: string,
): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires: new Date(expiresAt),
  });
}

export async function clearPortalCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export async function getPortalSession(request?: Request) {
  const authorization = request?.headers.get('authorization');
  let token: string | undefined;

  if (authorization !== null && authorization !== undefined) {
    const match = /^Bearer\s+([a-f0-9]{64})$/.exec(authorization.trim());
    if (!match) return null;
    token = match[1];
  } else {
    const cookieStore = await cookies();
    token = cookieStore.get(COOKIE_NAME)?.value;
  }
  if (!token) return null;

  const tokenHash = hashPortalToken(token);
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('booking_portal_sessions')
    .select('id, email, auth_user_id, auth_assurance_level, expires_at')
    .eq('token_hash', tokenHash)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();

  if (error || !data || !data.auth_user_id) return null;

  // Portal tokens are independent of Supabase access tokens. If MFA was
  // enrolled after a portal token was issued, an older AAL1 token must stop
  // working even when it has not expired or been explicitly revoked yet.
  const { data: factors, error: factorsError } =
    await admin.auth.admin.mfa.listFactors({
      userId: data.auth_user_id,
    });
  if (factorsError) {
    console.error(
      '[CUSTOMER_PORTAL_MFA_FACTOR_LOOKUP_FAILED]',
      factorsError.code ?? 'UNKNOWN',
    );
    return null;
  }
  const hasVerifiedMfaFactor = (factors.factors ?? []).some(
    (factor) => factor.status === 'verified',
  );
  if (hasVerifiedMfaFactor && data.auth_assurance_level !== 'aal2') {
    return null;
  }

  const { data: emailRows } = await admin
    .from('customer_account_emails')
    .select('email')
    .eq('auth_user_id', data.auth_user_id);
  const emails = Array.from(
    new Set(
      [data.email, ...(emailRows ?? []).map((row) => row.email)]
        .filter((value): value is string => typeof value === 'string')
        .map((value) => value.trim().toLowerCase())
        .filter(Boolean),
    ),
  );

  await admin
    .from('booking_portal_sessions')
    .update({ last_seen_at: new Date().toISOString() })
    .eq('id', data.id);

  return {
    id: data.id,
    email: data.email as string,
    emails,
    authUserId: data.auth_user_id as string,
    expiresAt: data.expires_at as string,
  };
}

export { COOKIE_NAME };

export type CustomerAuthContext = {
  userId: string;
  email: string;
  currentLevel: string | null;
  nextLevel: string | null;
};

function isSupabaseJwt(value: string): boolean {
  return value.split('.').length === 3 && value.length <= 8192;
}

/**
 * Customer portal sessions are only for identities whose canonical profile
 * is explicitly a CRM customer. Professional accounts use /login instead.
 */
export async function isCustomerAuthProfile(authUserId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('users')
    .select('id')
    .eq('id', authUserId)
    .eq('role', 'client')
    .maybeSingle();

  if (error) throw error;
  return Boolean(data);
}

export async function getCustomerAuthContext(
  request?: Request,
): Promise<CustomerAuthContext | null> {
  const authorization = request?.headers.get('authorization') ?? null;
  let supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>;

  if (authorization !== null) {
    // An explicitly supplied but malformed Authorization header must never
    // downgrade to a different identity carried by browser cookies.
    const bearer = /^Bearer\s+(\S+)$/i.exec(authorization.trim())?.[1];
    if (!bearer || !isSupabaseJwt(bearer)) return null;

    const refreshToken = request?.headers
      .get('x-supabase-refresh-token')
      ?.trim();
    if (!refreshToken || refreshToken.length > 1024) return null;

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) return null;

    const mobileClient = createSupabaseClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const { error: sessionError } = await mobileClient.auth.setSession({
      access_token: bearer,
      refresh_token: refreshToken,
    });
    if (sessionError) return null;
    supabase = mobileClient as unknown as typeof supabase;
  } else {
    supabase = await createServerSupabaseClient();
  }

  const [
    { data: userResult, error: userError },
    { data: assurance, error: assuranceError },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  const user = userResult.user;
  if (
    userError ||
    assuranceError ||
    !user?.id ||
    !user.email ||
    !user.email_confirmed_at
  )
    return null;

  if (!(await isCustomerAuthProfile(user.id))) return null;

  return {
    userId: user.id,
    email: user.email.trim().toLowerCase(),
    currentLevel: assurance.currentLevel,
    nextLevel: assurance.nextLevel,
  };
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

export async function linkCustomerAuthIdentity(
  authUserId: string,
  verifiedEmail: string,
): Promise<void> {
  const email = verifiedEmail.trim().toLowerCase();
  const admin = createAdminClient();

  // Reserve verified addresses before linking any legacy profile. Otherwise a
  // reused address could partially claim historical client rows before the
  // unique alias constraint rejects the second identity.
  const { data: emailOwner, error: ownerError } = await admin
    .from('customer_account_emails')
    .select('auth_user_id')
    .eq('email', email)
    .maybeSingle();
  if (ownerError) throw ownerError;
  if (emailOwner && emailOwner.auth_user_id !== authUserId) {
    throw new Error('Este endereço de email já está associado a outra conta.');
  }

  const escapedEmail = escapeLikePattern(email);
  const { data: profiles, error: profileError } = await admin
    .from('users')
    .select('id, auth_user_id')
    .eq('role', 'client')
    .ilike('email', escapedEmail);

  if (profileError) throw profileError;

  const eligibleProfileIds = (profiles ?? [])
    .filter(
      (profile) => !profile.auth_user_id || profile.auth_user_id === authUserId,
    )
    .map((profile) => profile.id);

  if (eligibleProfileIds.length > 0) {
    const { error } = await admin
      .from('users')
      .update({ auth_user_id: authUserId })
      .in('id', eligibleProfileIds)
      .is('auth_user_id', null);
    if (error) throw error;
  }

  const { data: existingEmail, error: emailLookupError } = await admin
    .from('customer_account_emails')
    .select('id')
    .eq('auth_user_id', authUserId)
    .eq('email', email)
    .maybeSingle();
  if (emailLookupError) throw emailLookupError;

  const { error: currentEmailError } = await admin
    .from('customer_account_emails')
    .update({ is_current: false })
    .eq('auth_user_id', authUserId)
    .neq('email', email);
  if (currentEmailError) throw currentEmailError;

  if (existingEmail) {
    const { error } = await admin
      .from('customer_account_emails')
      .update({ is_current: true })
      .eq('id', existingEmail.id);
    if (error) throw error;
  } else {
    const { error } = await admin.from('customer_account_emails').insert({
      auth_user_id: authUserId,
      email,
      is_current: true,
    });
    if (error) throw error;
  }
}

export async function createCustomerPortalSession(
  authUserId: string,
  verifiedEmail: string,
  assuranceLevel: 'aal1' | 'aal2',
): Promise<{ token: string; expiresAt: string }> {
  const email = verifiedEmail.trim().toLowerCase();
  await linkCustomerAuthIdentity(authUserId, email);
  const token = generateSessionToken();
  const expiresAt = getSessionExpiry();
  const admin = createAdminClient();

  const { error: cleanupError } = await admin
    .from('booking_portal_sessions')
    .delete()
    .eq('auth_user_id', authUserId)
    .lt('expires_at', new Date().toISOString());
  if (cleanupError) {
    console.warn(
      '[CUSTOMER_PORTAL_SESSION_CLEANUP_ERROR]',
      cleanupError.code ?? 'UNKNOWN',
    );
  }

  const { error } = await admin.from('booking_portal_sessions').insert({
    email,
    auth_user_id: authUserId,
    auth_assurance_level: assuranceLevel,
    token_hash: hashPortalToken(token),
    expires_at: expiresAt,
  });
  if (error) throw error;

  return { token, expiresAt };
}

export async function syncCustomerEmailAfterAuthChange(
  authUserId: string,
  verifiedEmail: string,
): Promise<void> {
  const email = verifiedEmail.trim().toLowerCase();
  const admin = createAdminClient();
  const [
    { data: knownEmails, error: emailError },
    { data: linkedProfiles, error: profileError },
  ] = await Promise.all([
    admin
      .from('customer_account_emails')
      .select('email,is_current')
      .eq('auth_user_id', authUserId),
    admin
      .from('users')
      .select('id')
      .eq('auth_user_id', authUserId)
      .eq('role', 'client')
      .limit(1),
  ]);
  if (emailError) throw emailError;
  if (profileError) throw profileError;
  if (!(knownEmails?.length || linkedProfiles?.length)) return;

  const previousCurrentEmail =
    knownEmails?.find((row) => row.is_current)?.email ?? null;
  await linkCustomerAuthIdentity(authUserId, email);

  if (linkedProfiles?.length && previousCurrentEmail?.toLowerCase() !== email) {
    const { error: profileUpdateError } = await admin
      .from('users')
      .update({ email })
      .eq('auth_user_id', authUserId)
      .eq('role', 'client');
    if (profileUpdateError) throw profileUpdateError;
  }

  if (previousCurrentEmail && previousCurrentEmail.toLowerCase() !== email) {
    // Portal sessions are independent bearer tokens. Revoke them when account
    // credentials change so an old device cannot keep using the previous email.
    const { error: revokeError } = await admin
      .from('booking_portal_sessions')
      .delete()
      .eq('auth_user_id', authUserId);
    if (revokeError) throw revokeError;
  }
}

export async function revokeCustomerPortalSessionsForAuthUser(
  authUserId: string,
): Promise<void> {
  const admin = createAdminClient();
  const [
    { data: knownEmails, error: emailError },
    { data: linkedProfiles, error: profileError },
  ] = await Promise.all([
    admin
      .from('customer_account_emails')
      .select('id')
      .eq('auth_user_id', authUserId)
      .limit(1),
    admin
      .from('users')
      .select('id')
      .eq('auth_user_id', authUserId)
      .eq('role', 'client')
      .limit(1),
  ]);
  if (emailError) throw emailError;
  if (profileError) throw profileError;
  if (!(knownEmails?.length || linkedProfiles?.length)) return;

  const { error } = await admin
    .from('booking_portal_sessions')
    .delete()
    .eq('auth_user_id', authUserId);
  if (error) throw error;
}
