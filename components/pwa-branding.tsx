'use client';

import { useEffect } from 'react';

export function PwaBranding() {
  useEffect(() => {
    let cancelled = false;

    const syncAppleIcon = async () => {
      try {
        const response = await fetch('/api/pwa/icon-preference', {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (!response.ok) return;
        const data = (await response.json()) as { brand?: string };
        if (cancelled) return;

        const href =
          data.brand === 'silentra'
            ? '/icons/silentra-180.webp'
            : '/apple-touch-icon.png';
        let link = document.querySelector<HTMLLinkElement>(
          'link[rel="apple-touch-icon"]',
        );
        if (!link) {
          link = document.createElement('link');
          link.rel = 'apple-touch-icon';
          document.head.appendChild(link);
        }
        link.href = href;
      } catch {
        // Keep the default Barbers touch icon when preferences cannot be read.
      }
    };

    void syncAppleIcon();
    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
