'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import {
  COOKIE_CONSENT_COOKIE,
  parseCookieConsent,
} from '@/lib/privacy/cookie-consent';

type Touch = {
  source: string | null;
  medium: string | null;
  campaign: string | null;
  content: string | null;
  term: string | null;
  referrer: string | null;
  landingPath: string;
  capturedAt: string;
};

type StoredAttribution = { firstTouch: Touch; lastTouch: Touch };
const STORAGE_KEY = 'silentra_growth_attribution_v1';
const UTM_KEYS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
] as const;

function currentConsentAllowsMarketing() {
  const item = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_CONSENT_COOKIE}=`));
  return (
    parseCookieConsent(item?.slice(COOKIE_CONSENT_COOKIE.length + 1))
      ?.marketing === true
  );
}

function safeValue(value: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, 160) : null;
}

function getTouch(): Touch | null {
  const params = new URLSearchParams(window.location.search);
  const hasUtm = UTM_KEYS.some((key) => params.has(key));
  let referrer: string | null = null;
  try {
    const candidate = document.referrer ? new URL(document.referrer) : null;
    if (candidate && candidate.origin !== window.location.origin) {
      referrer = candidate.origin.slice(0, 200);
    }
  } catch {
    referrer = null;
  }
  if (!hasUtm && !referrer) return null;

  return {
    source:
      safeValue(params.get('utm_source')) ?? (referrer ? 'referral' : null),
    medium: safeValue(params.get('utm_medium')),
    campaign: safeValue(params.get('utm_campaign')),
    content: safeValue(params.get('utm_content')),
    term: safeValue(params.get('utm_term')),
    referrer,
    // Keep only the path; never persist query strings, fragments, or possible PII.
    landingPath: window.location.pathname.slice(0, 300),
    capturedAt: new Date().toISOString(),
  };
}

function readStored(): StoredAttribution | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as StoredAttribution;
    if (!value?.firstTouch || !value?.lastTouch) return null;
    return value;
  } catch {
    return null;
  }
}

export function GrowthAttributionCapture({ enabled }: { enabled: boolean }) {
  const pathname = usePathname();

  useEffect(() => {
    if (!enabled || !currentConsentAllowsMarketing()) return;
    const touch = getTouch();
    if (!touch) return;

    const stored = readStored();
    const attribution: StoredAttribution = stored
      ? { firstTouch: stored.firstTouch, lastTouch: touch }
      : { firstTouch: touch, lastTouch: touch };

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(attribution));
    } catch {
      return;
    }

    void fetch('/api/growth/attribution', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      keepalive: true,
      body: JSON.stringify(attribution),
    }).catch(() => undefined);
  }, [pathname, enabled]);

  return null;
}
