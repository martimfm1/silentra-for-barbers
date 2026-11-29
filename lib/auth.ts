import { createClient as createServerSupabaseClient } from '@/lib/supabase/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';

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
    const authHeader = req?.headers.get('Authorization');

    if (authHeader) {
      // Never downgrade to a different cookie identity when a caller supplied
      // an invalid Bearer token. The presented credential is authoritative.
      if (!authHeader.startsWith('Bearer ')) return null;
      const token = authHeader.slice('Bearer '.length).trim();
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
        const [claimsResult, factorsResult] = await Promise.all([
          supabase.auth.getClaims(token),
          createAdminClient().auth.admin.mfa.listFactors({ userId: user.id }),
        ]);

        if (claimsResult.error || factorsResult.error) {
          console.error('[AUTH_MFA_BEARER_ASSURANCE_ERROR]', {
            claimsCode: claimsResult.error?.code ?? null,
            factorsCode: factorsResult.error?.code ?? null,
          });
          return null;
        }

        const mfaEnabled = (factorsResult.data?.factors ?? []).some(
          (factor) => factor.status === 'verified',
        );
        if (mfaEnabled && claimsResult.data?.claims?.aal !== 'aal2') {
          return null;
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
