import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js';
import { createClient as createServerSupabaseClient } from '@/lib/supabase/server';

/**
 * Creates a Supabase client bound to the identity presented by this request.
 * Bearer requests use the same access token for RLS/RPC calls; browser requests
 * continue to use the SSR cookie client. Invalid Authorization headers fail
 * closed instead of silently switching to a cookie identity.
 */
export async function createRequestClient(request: Request): Promise<SupabaseClient> {
  const authorization = request.headers.get('authorization');

  if (authorization !== null) {
    if (!/^Bearer\s+\S+$/.test(authorization.trim()) || !/^Bearer\s+\S+$/i.test(authorization.trim())) {
      throw new Error('INVALID_AUTHORIZATION_HEADER');
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('SUPABASE_SERVER_CONFIGURATION_INCOMPLETE');
    }

    return createSupabaseClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authorization.trim() } },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }

  return createServerSupabaseClient();
}
