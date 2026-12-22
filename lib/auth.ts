import { createClient as createServerSupabaseClient } from '@/lib/supabase/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { headers as getRequestHeaders } from 'next/headers';

/**
 * Resolves the authenticated user for API requests.
 *
 * Supports both authentication transports used by the application:
 * - Authorization: Bearer <access_token> (API/integrations)
 * - Supabase SSR auth cookies (normal dashboard requests)
 *
 * Dashboard fetch() calls intentionally do not need to manually forward the
 * access token because the browser already carries the Supabase session cookie.
 */
export async function getCurrentUser(req?: Request) {
  try {
    let authHeader = req?.headers.get('Authorization') ?? null;
    if (!req) {
      // Module guards used by route handlers sometimes have no explicit
      // Request parameter. Read the current Next.js request headers so Bearer
      // clients still use the same verified identity as cookie callers.
      try {
        authHeader = (await getRequestHeaders()).get('Authorization');
      } catch {
        authHeader = null;
      }
    }

    if (authHeader !== null) {
      // Never downgrade to a different cookie identity when a caller supplied
      // an invalid Bearer token. The presented credential is authoritative.
      const bearerMatch = /^Bearer\s+(\S+)$/i.exec(authHeader);
      const token = bearerMatch?.[1];
      if (!token) return null;

      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!supabaseUrl || !supabaseAnonKey) return null;

      const supabase = createSupabaseClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const {
        data: { user },
        error,
      } = await supabase.auth.getUser(token);
      if (!error && user) {
        const claimsResult = await supabase.auth.getClaims(token);
        if (claimsResult.error) return null;

        // AAL2 proves a verified second factor for this token. Only AAL1
        // sessions need the extra Auth Admin lookup to determine whether MFA
        // is enabled for this identity.
        if (claimsResult.data?.claims?.aal !== 'aal2') {
          const factorsResult =
            await createAdminClient().auth.admin.mfa.listFactors({
              userId: user.id,
            });
          if (factorsResult.error) {
            console.error('[AUTH_MFA_BEARER_FACTORS_ERROR]', {
              code: factorsResult.error.code ?? 'UNKNOWN',
            });
            return null;
          }

          const mfaEnabled = (factorsResult.data?.factors ?? []).some(
            (factor) => factor.status === 'verified',
          );
          if (mfaEnabled) return null;
        }

        return user;
      }

      return null;
    }

    // Normal Next.js dashboard requests authenticate through the SSR cookie.
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return null;

    const { data: assurance, error: assuranceError } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (
      assuranceError ||
      (assurance.nextLevel === 'aal2' && assurance.currentLevel !== 'aal2')
    ) {
      return null;
    }

    return user;
  } catch (error) {
    console.error('Erro ao autenticar utilizador:', error);
    return null;
  }
}
