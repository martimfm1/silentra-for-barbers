'use client';

import { useLanguage } from '@/context/LanguageContext';

export function CookiePreferencesLink() {
  const { locale } = useLanguage();
  const label =
    locale === 'en'
      ? 'Manage cookie preferences'
      : 'Gerir preferências de cookies';

  return (
    <button
      type="button"
      onClick={() =>
        window.dispatchEvent(new Event('silentra:open-cookie-preferences'))
      }
      className="inline-flex min-h-12 items-center rounded-[var(--silentra-radius-control)] bg-[var(--color-primary)] px-5 text-base font-semibold text-[#101010] outline-none transition-colors hover:bg-[var(--color-light)] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)]"
    >
      {label}
    </button>
  );
}
