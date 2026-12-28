import { createServerClient } from '@supabase/ssr';
import type { NextRequest } from 'next/server';

export type PlatformMaintenanceNotice = {
  id: string;
  enabled: boolean;
  title: string;
  message: string;
  starts_at: string;
  ends_at: string;
  contact_url: string | null;
  auto_disable: boolean;
  updated_at: string;
  updated_by: string | null;
  activated_at: string | null;
  activated_by: string | null;
  deactivated_at: string | null;
  deactivated_by: string | null;
};

export type PlatformMaintenanceState = {
  notice: PlatformMaintenanceNotice | null;
  scheduled: boolean;
  active: boolean;
  unavailable: boolean;
};

let cachedAt = 0;
let cachedState: PlatformMaintenanceState | null = null;
const CACHE_TTL_MS = 3_000;

/** Server-side, service-role read. The short cache bounds activation latency
 * without requiring a deployment or trusting a browser-controlled flag. */
export async function getPlatformMaintenanceState(
  forceRefresh = false,
): Promise<PlatformMaintenanceState> {
  if (!forceRefresh && cachedState && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedState;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    const unavailable = process.env.NODE_ENV === 'production';
    return { notice: null, scheduled: false, active: false, unavailable };
  }

  try {
    const response = await fetch(
      `${url.replace(/\/$/, '')}/rest/v1/platform_maintenance_notice?select=id,enabled,title,message,starts_at,ends_at,contact_url,auto_disable,updated_at,updated_by,activated_at,activated_by,deactivated_at,deactivated_by&singleton=eq.true&limit=1`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          Accept: 'application/json',
        },
        cache: 'no-store',
      },
    );
    if (!response.ok) {
      throw new Error(`PLATFORM_MAINTENANCE_LOOKUP_FAILED_${response.status}`);
    }

    const rows = (await response.json()) as PlatformMaintenanceNotice[];
    const notice = Array.isArray(rows) ? (rows[0] ?? null) : null;
    const now = Date.now();
    const startsAt = notice ? Date.parse(notice.starts_at) : Number.NaN;
    const endsAt = notice ? Date.parse(notice.ends_at) : Number.NaN;
    const scheduled = Boolean(
      notice?.enabled && Number.isFinite(startsAt) && startsAt > now,
    );
    const autoExpired = Boolean(
      notice?.auto_disable && Number.isFinite(endsAt) && endsAt <= now,
    );
    const active = Boolean(
      notice?.enabled &&
      Number.isFinite(startsAt) &&
      startsAt <= now &&
      !autoExpired,
    );

    cachedState = { notice, scheduled, active, unavailable: false };
    cachedAt = now;
    return cachedState;
  } catch (error) {
    // A temporary outage in the maintenance control plane must not take the
    // public homepage offline. Fail open for normal traffic and retry soon.
    const unavailable: PlatformMaintenanceState = {
      notice: null,
      scheduled: false,
      active: false,
      unavailable: true,
    };
    cachedState = unavailable;
    cachedAt = Date.now();
    console.error(
      '[PLATFORM_MAINTENANCE_LOOKUP_UNAVAILABLE]',
      error instanceof Error ? error.message : 'UNKNOWN',
    );
    return unavailable;
  }
}

export function invalidatePlatformMaintenanceCache() {
  cachedAt = 0;
  cachedState = null;
}

/** Verifies the Supabase session and the same server-side identity allowlist
 * used by the Admin pages. No client cookie/parameter can grant this access. */
export async function isPlatformAdminRequest(request: NextRequest) {
  const allowedUserId = process.env.SILENTRA_PLATFORM_ADMIN_USER_ID?.trim();
  const allowedEmail =
    process.env.SILENTRA_PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
  if (!allowedUserId && !allowedEmail) return false;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return false;

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll() {
        // This read-only identity check never mutates browser credentials.
      },
    },
  });

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return false;

  const userMatches = allowedUserId ? user.id === allowedUserId : false;
  const emailMatches = allowedEmail
    ? user.email?.trim().toLowerCase() === allowedEmail
    : false;
  const identityMatches =
    allowedUserId && allowedEmail
      ? userMatches && emailMatches
      : userMatches || emailMatches;
  if (!identityMatches) return false;

  const { data: assurance, error: assuranceError } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assuranceError) return false;
  if (assurance.nextLevel === 'aal2' && assurance.currentLevel !== 'aal2') {
    return false;
  }

  return true;
}

export function maintenanceRetryAfter(endsAt: string | null | undefined) {
  if (!endsAt) return null;
  const end = Date.parse(endsAt);
  if (!Number.isFinite(end) || end <= Date.now()) return null;
  return String(Math.max(1, Math.ceil((end - Date.now()) / 1000)));
}
