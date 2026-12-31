'use client';

import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import { readBrowserCookieConsent } from '@/lib/privacy/cookie-consent';

declare global {
  interface Window {
    Trustpilot?: {
      loadFromElement: (element: HTMLElement, forceReload?: boolean) => void;
    };
  }
}

const TRUSTPILOT_SCRIPT_ID = 'trustpilot-bootstrap';
const TRUSTPILOT_REVIEW_URL =
  'https://www.trustpilot.com/review/barbers.silentra.me';

/**
 * The widget contacts Trustpilot as soon as it loads, so it needs marketing
 * consent. Everyone else gets a plain link that sends nothing until clicked.
 */
export function TrustpilotReviewCollector() {
  const { locale } = useLanguage();
  const widgetRef = useRef<HTMLDivElement>(null);
  const [allowed, setAllowed] = useState(false);
  const widgetLocale = locale === 'en' ? 'en-US' : 'pt-PT';

  useEffect(() => {
    const syncConsent = () =>
      setAllowed(readBrowserCookieConsent()?.marketing === true);

    syncConsent();
    window.addEventListener('silentra:analytics-consent-changed', syncConsent);
    return () =>
      window.removeEventListener(
        'silentra:analytics-consent-changed',
        syncConsent,
      );
  }, []);

  useEffect(() => {
    if (!allowed) return;
    const widget = widgetRef.current;
    if (!widget) return;

    const loadWidget = () => {
      if (window.Trustpilot?.loadFromElement) {
        window.Trustpilot.loadFromElement(widget);
      }
    };

    const existingScript = document.getElementById(
      TRUSTPILOT_SCRIPT_ID,
    ) as HTMLScriptElement | null;

    if (window.Trustpilot?.loadFromElement) {
      loadWidget();
      return;
    }

    if (existingScript) {
      existingScript.addEventListener('load', loadWidget, { once: true });
      return () => {
        existingScript.removeEventListener('load', loadWidget);
      };
    }

    const script = document.createElement('script');
    script.id = TRUSTPILOT_SCRIPT_ID;
    script.src =
      'https://widget.trustpilot.com/bootstrap/v5/tp.widget.bootstrap.min.js';
    script.async = true;
    script.addEventListener('load', loadWidget, { once: true });
    document.head.appendChild(script);

    return () => {
      script.removeEventListener('load', loadWidget);
    };
  }, [allowed, widgetLocale]);

  if (!allowed) {
    return (
      <a
        href={TRUSTPILOT_REVIEW_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/10 px-5 text-sm font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200"
      >
        {locale === 'en' ? 'Review us on Trustpilot' : 'Avaliar no Trustpilot'}
      </a>
    );
  }

  return (
    <div
      key={widgetLocale}
      ref={widgetRef}
      className="trustpilot-widget mx-auto w-full max-w-[240px] bg-[#0B0B0C]"
      data-locale={widgetLocale}
      data-template-id="56278e9abfbbba0bdcd568bc"
      data-businessunit-id="6b3474b4881e5da30f3bbeb9"
      data-style-height="52px"
      data-style-width="100%"
    >
      <a
        href={TRUSTPILOT_REVIEW_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        Trustpilot
      </a>
    </div>
  );
}
