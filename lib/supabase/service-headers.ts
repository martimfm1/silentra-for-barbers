/**
 * REST headers for server-side calls made without supabase-js.
 * Secret keys (sb_secret_) are not JWTs and belong in `apikey` only; legacy
 * service_role JWTs are also sent as the bearer token.
 */
export function serviceRoleHeaders(key: string): Record<string, string> {
  return key.startsWith('sb_')
    ? { apikey: key }
    : { apikey: key, Authorization: `Bearer ${key}` };
}
