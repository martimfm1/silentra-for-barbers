'use client';

import { useEffect, useRef } from 'react';

declare global {
  interface Window {
    Trustpilot?: {
      loadFromElement: (element: HTMLElement, forceReload?: boolean) => void;
    };
  }
}

const TRUSTPILOT_SCRIPT_ID = 'trustpilot-bootstrap';

export function TrustpilotReviewCollector() {
  const widgetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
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
  }, []);

  return (
    <div
      ref={widgetRef}
      className="trustpilot-widget mx-auto w-full max-w-[240px] bg-transparent"
      style={{ backgroundColor: "transparent" }}
      data-locale="en-US"
      data-template-id="56278e9abfbbba0bdcd568bc"
      data-businessunit-id="6b3474b4881e5da30f3bbeb9"
      data-style-height="52px"
      data-style-width="100%"
    >
      <a
        href="https://www.trustpilot.com/review/barbers.silentra.me"
        target="_blank"
        rel="noopener noreferrer"
      >
        Trustpilot
      </a>
    </div>
  );
}
