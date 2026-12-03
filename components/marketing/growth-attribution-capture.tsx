'use client';

import { useEffect } from 'react';

const COOKIE = 'sil_growth_attribution';
const MAX_AGE = 60 * 60 * 24 * 90;
const KEYS = ['utm_source','utm_medium','utm_campaign','utm_content','utm_term'] as const;

type Touch = { source?: string; medium?: string; campaign?: string; content?: string; term?: string; referrer?: string; landing_page?: string; captured_at: string };
type Attribution = { version: 1; anonymous_id: string; first_touch: Touch; last_touch: Touch };

function readCookie(): Attribution | null {
  const item = document.cookie.split('; ').find(value => value.startsWith(COOKIE + '='));
  if (!item) return null;
  try {
    const value = JSON.parse(decodeURIComponent(item.slice(COOKIE.length + 1))) as Attribution;
    return value?.version === 1 && typeof value.anonymous_id === 'string' && value.first_touch && value.last_touch ? value : null;
  } catch { return null; }
}
function writeCookie(value: Attribution) {
  document.cookie = COOKIE + '=' + encodeURIComponent(JSON.stringify(value)) + '; Max-Age=' + MAX_AGE + '; Path=/; SameSite=Lax; Secure';
}
function captureTouch(): Touch | null {
  const url = new URL(window.location.href);
  const values: Record<string, string> = {};
  for (const key of KEYS) {
    const value = url.searchParams.get(key)?.trim().slice(0, 200);
    if (value) values[key.replace('utm_', '')] = value;
  }
  const referrer = document.referrer ? new URL(document.referrer).origin : '';
  if (!Object.keys(values).length && !referrer) return null;
  return {
    ...values,
    ...(referrer ? { referrer: referrer.slice(0, 300) } : {}),
    landing_page: (url.origin + url.pathname).slice(0, 500),
    captured_at: new Date().toISOString(),
  };
}

export function GrowthAttributionCapture({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    if (!enabled) {\n      document.cookie = COOKIE + '=; Max-Age=0; Path=/; SameSite=Lax; Secure';\n      return;\n    }
    const touch = captureTouch();
    if (!touch) return;
    const current = readCookie();
    const next: Attribution = current
      ? { ...current, last_touch: touch }
      : { version: 1, anonymous_id: window.crypto.randomUUID(), first_touch: touch, last_touch: touch };
    writeCookie(next);
  }, [enabled]);
  return null;
}
