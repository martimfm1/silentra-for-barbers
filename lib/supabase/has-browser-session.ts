/**
 * Detect the SSR auth cookie before loading the Supabase browser SDK.
 *
 * Public visitors normally have no auth cookie, so marketing pages can render
 * their navigation and pricing without downloading the Supabase client.
 */
export function hasSupabaseBrowserSession() {
  if (typeof document === 'undefined') return false;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) return false;

  try {
    const projectRef = new URL(supabaseUrl).hostname.split('.')[0];
    if (!projectRef) return false;

    const cookiePrefix = `sb-${projectRef}-auth-token`;
    return document.cookie.split(';').some((part) => {
      const name = part.trim().split('=', 1)[0];
      return name === cookiePrefix || name.startsWith(`${cookiePrefix}.`);
    });
  } catch {
    return false;
  }
}
