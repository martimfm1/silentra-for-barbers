'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useAccessibleDialog } from '@/hooks/useAccessibleDialog';
import { updateGoogleConsent } from '@/lib/privacy/google-consent';
import { setPostHogAnalyticsConsent } from '@/lib/observability/posthog';
import { setSentryAnalyticsConsent } from '@/lib/observability/sentry';
import { GROWTH_ATTRIBUTION_STORAGE_KEY } from '@/lib/privacy/growth-attribution';
import {
  COOKIE_CONSENT_COOKIE,
  COOKIE_CONSENT_MAX_AGE_SECONDS,
  COOKIE_CONSENT_VERSION,
  readBrowserCookieConsent,
  type CookieConsent,
} from '@/lib/privacy/cookie-consent';

type OptionalChoices = Pick<CookieConsent, 'analytics' | 'marketing'>;

const copy = {
  pt: {
    bannerTitle: 'A tua privacidade importa',
    bannerBody:
      'Usamos cookies necessários para a plataforma funcionar. Só ativamos estatísticas opcionais e ferramentas de marketing depois da tua escolha. Podes alterar as preferências mais tarde.',
    accept: 'Aceitar todas',
    reject: 'Rejeitar opcionais',
    configure: 'Configurar',
    title: 'Preferências de cookies',
    intro:
      'Escolhe as categorias opcionais que autorizas. Os cookies necessários ficam sempre ativos porque permitem prestar o serviço que pediste.',
    necessary: 'Necessários',
    necessaryDesc:
      'Sessão e autenticação, segurança, idioma e memorização da tua escolha de cookies. Não podem ser desativados neste painel.',
    analytics: 'Estatísticas e desempenho',
    analyticsDesc:
      'Permite Vercel Analytics, Speed Insights e PostHog para medir a utilização, incluindo captura de erros técnicos e gravações de sessão em até 20% das sessões. O Sentry é usado em paralelo para diagnóstico técnico de erros e desempenho, com dados pessoais minimizados. O Google Tag Manager só é carregado se também autorizares marketing, porque o contentor pode executar etiquetas de várias categorias.',
    marketing: 'Marketing e etiquetas de terceiros',
    marketingDesc:
      'Permite o pixel Whop, o widget de avaliações Trustpilot e a medição da origem das visitas (campanha e site de proveniência). O contentor Google Tag Manager pode carregar etiquetas de medição e marketing e, por isso, só é carregado quando autorizas também estatísticas.',
    save: 'Guardar preferências',
    cancel: 'Cancelar',
    close: 'Fechar preferências de cookies',
    footer: 'Consulta a',
    policy: 'Política de Cookies',
    settingsSaved:
      'As preferências são aplicadas imediatamente. Se retirares uma autorização, a página é recarregada. Podes alterá-las na página da Política de Cookies.',
  },
  en: {
    bannerTitle: 'Your privacy matters',
    bannerBody:
      'We use necessary cookies to make the platform work. Optional analytics and marketing tools are activated only after you choose. You can change your preferences later.',
    accept: 'Accept all',
    reject: 'Reject optional',
    configure: 'Configure',
    title: 'Cookie preferences',
    intro:
      'Choose the optional categories you allow. Necessary cookies remain active because they provide the service you requested.',
    necessary: 'Necessary',
    necessaryDesc:
      'Session and authentication, security, language, and remembering your cookie choice. These cannot be disabled here.',
    analytics: 'Analytics and performance',
    analyticsDesc:
      'Allows Vercel Analytics, Speed Insights and PostHog to measure usage, including technical error capture and session recordings for up to 20% of sessions. Sentry runs alongside it for technical error and performance diagnostics, with personal data minimized. Google Tag Manager loads only if you also allow marketing because the container may run tags from multiple categories.',
    marketing: 'Marketing and third-party tags',
    marketingDesc:
      'Allows the Whop pixel, the Trustpilot review widget and measurement of where visits come from (campaign and referring site). The Google Tag Manager container can load measurement and marketing tags, so it loads only when analytics is also allowed.',
    save: 'Save preferences',
    cancel: 'Cancel',
    close: 'Close cookie preferences',
    footer: 'Read the',
    policy: 'Cookie Policy',
    settingsSaved:
      'Preferences are applied immediately. If you withdraw a permission, the page reloads. You can change them from the Cookie Policy page.',
  },
} as const;

/** Remove Silentra's own campaign identifiers once marketing is withdrawn. */
async function clearGrowthAttribution() {
  try {
    window.localStorage.removeItem(GROWTH_ATTRIBUTION_STORAGE_KEY);
  } catch {
    // Storage may be blocked; the cookie is still cleared below.
  }
  // The visitor cookie is httpOnly, so only the server can expire it.
  await fetch('/api/growth/attribution', {
    method: 'DELETE',
    credentials: 'same-origin',
    keepalive: true,
    signal: AbortSignal.timeout(3000),
  }).catch(() => undefined);
}

function persistConsent(choices: OptionalChoices) {
  const consent: CookieConsent = {
    version: COOKIE_CONSENT_VERSION,
    necessary: true,
    analytics: choices.analytics,
    marketing: choices.marketing,
    updatedAt: new Date().toISOString(),
  };
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${COOKIE_CONSENT_COOKIE}=${encodeURIComponent(JSON.stringify(consent))}; Max-Age=${COOKIE_CONSENT_MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`;
  return consent;
}

export function CookieConsentManager() {
  const { locale } = useLanguage();
  const t = copy[locale === 'en' ? 'en' : 'pt'];
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState<CookieConsent | null>(null);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [draft, setDraft] = useState<OptionalChoices>({
    analytics: false,
    marketing: false,
  });
  const preferencesDialogRef = useRef<HTMLElement | null>(null);
  const configureButtonRef = useRef<HTMLButtonElement | null>(null);

  useAccessibleDialog({
    open: preferencesOpen,
    dialogRef: preferencesDialogRef,
    onClose: () => setPreferencesOpen(false),
    restoreFocusRef: configureButtonRef,
  });

  useEffect(() => {
    const stored = readBrowserCookieConsent();
    setSaved(stored);
    setDraft({
      analytics: stored?.analytics ?? false,
      marketing: stored?.marketing ?? false,
    });
    setReady(true);
  }, []);

  useEffect(() => {
    const openFromCookiePolicy = () => {
      const stored = readBrowserCookieConsent();
      setSaved(stored);
      setDraft({
        analytics: stored?.analytics ?? false,
        marketing: stored?.marketing ?? false,
      });
      setPreferencesOpen(true);
    };

    window.addEventListener(
      'silentra:open-cookie-preferences',
      openFromCookiePolicy,
    );
    return () =>
      window.removeEventListener(
        'silentra:open-cookie-preferences',
        openFromCookiePolicy,
      );
  }, []);

  if (!ready) return null;

  const openPreferences = () => {
    setDraft({
      analytics: saved?.analytics ?? false,
      marketing: saved?.marketing ?? false,
    });
    setPreferencesOpen(true);
  };

  const saveChoices = (choices: OptionalChoices) => {
    const previous = readBrowserCookieConsent();
    const consent = persistConsent(choices);
    updateGoogleConsent(choices);
    setPostHogAnalyticsConsent(choices.analytics);
    setSentryAnalyticsConsent(choices.analytics);
    window.dispatchEvent(
      new CustomEvent('silentra:analytics-consent-changed', {
        detail: {
          analytics: choices.analytics,
          marketing: choices.marketing,
        },
      }),
    );
    setSaved(consent);
    setPreferencesOpen(false);

    const marketingWithdrawn =
      previous?.marketing === true && !choices.marketing;
    const analyticsWithdrawn =
      previous?.analytics === true && !choices.analytics;
    if (marketingWithdrawn || analyticsWithdrawn) {
      // Third-party scripts that already ran cannot be unloaded in place, so
      // only a withdrawal reloads the page. Granting consent never does.
      const cleanup = marketingWithdrawn
        ? clearGrowthAttribution()
        : Promise.resolve();
      void cleanup.finally(() => window.location.reload());
    }
  };

  return (
    <>
      {!saved && !preferencesOpen ? (
        <aside
          aria-label={t.bannerTitle}
          aria-live="polite"
          className="fixed inset-x-2 bottom-2 z-[120] mx-auto max-w-3xl rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-[var(--text-primary)] shadow-2xl shadow-black/50 sm:inset-x-5 sm:bottom-5 sm:p-6"
        >
          <h2 className="text-lg font-semibold tracking-[-0.03em] sm:text-xl">
            {t.bannerTitle}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base sm:leading-relaxed">
            {t.bannerBody}
          </p>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            {t.footer}{' '}
            <Link
              className="underline underline-offset-4 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
              href="/cookies"
            >
              {t.policy}
            </Link>
            .
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => saveChoices({ analytics: true, marketing: true })}
              className="inline-flex min-h-12 items-center justify-center rounded-[var(--silentra-radius-control)] bg-white/[0.08] px-2 text-base font-semibold outline-none transition-colors hover:bg-white/[0.14] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
            >
              {t.accept}
            </button>
            <button
              type="button"
              onClick={() =>
                saveChoices({ analytics: false, marketing: false })
              }
              className="inline-flex min-h-12 items-center justify-center rounded-[var(--silentra-radius-control)] bg-white/[0.08] px-2 text-base font-semibold outline-none transition-colors hover:bg-white/[0.14] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
            >
              {t.reject}
            </button>
            <button
              ref={configureButtonRef}
              type="button"
              onClick={openPreferences}
              className="col-span-2 sm:col-span-1 inline-flex min-h-12 items-center justify-center rounded-[var(--silentra-radius-control)] border border-[var(--border-strong)] px-4 text-base font-semibold outline-none transition-colors hover:bg-white/[0.14] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
            >
              {t.configure}
            </button>
          </div>
        </aside>
      ) : null}

      {preferencesOpen ? (
        <div
          className="fixed inset-0 z-[230] flex items-end justify-center bg-black/70 p-3 sm:items-center sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && saved) {
              setPreferencesOpen(false);
            }
          }}
        >
          <section
            ref={preferencesDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cookie-preferences-title"
            className="max-h-[min(90dvh,760px)] w-full max-w-2xl overflow-y-auto rounded-3xl bg-[#F5F5F5] p-5 [color-scheme:light] text-[#101010] shadow-2xl shadow-black/60 outline-none sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="cookie-preferences-title"
                  className="pt-1 text-2xl font-semibold tracking-[-0.04em] sm:text-[2rem]"
                >
                  {t.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPreferencesOpen(false)}
                aria-label={t.close}
                className="-mr-2 -mt-1 inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] outline-none transition-colors hover:bg-[#101010]/[0.07] focus-visible:ring-2 focus-visible:ring-[#101010]"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-3 text-base leading-relaxed text-[#4A4A4A]">
              {t.intro}
            </p>

            <div className="mt-6">
              <div className="border-t border-[#101010]/15 py-5">
                <div className="flex items-start gap-4">
                  <input
                    id="cookie-necessary"
                    type="checkbox"
                    checked
                    disabled
                    aria-label={t.necessary}
                    className="mt-0.5 size-6 shrink-0 accent-[#174B37] outline-none focus-visible:ring-2 focus-visible:ring-[#101010] focus-visible:ring-offset-2"
                  />
                  <div>
                    <label
                      htmlFor="cookie-necessary"
                      className="text-lg font-semibold tracking-[-0.02em]"
                    >
                      {t.necessary}
                    </label>
                    <p className="mt-1 text-base leading-relaxed text-[#4A4A4A]">
                      {t.necessaryDesc}
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-t border-[#101010]/15 py-5">
                <div className="flex items-start gap-4">
                  <input
                    id="cookie-analytics"
                    type="checkbox"
                    checked={draft.analytics}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        analytics: event.target.checked,
                      }))
                    }
                    className="mt-0.5 size-6 shrink-0 accent-[#174B37] outline-none focus-visible:ring-2 focus-visible:ring-[#101010] focus-visible:ring-offset-2"
                  />
                  <div className="min-w-0">
                    <label
                      htmlFor="cookie-analytics"
                      className="text-lg font-semibold tracking-[-0.02em]"
                    >
                      {t.analytics}
                    </label>
                    <p className="mt-1 text-base leading-relaxed text-[#4A4A4A]">
                      {t.analyticsDesc}
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-t border-[#101010]/15 py-5">
                <div className="flex items-start gap-4">
                  <input
                    id="cookie-marketing"
                    type="checkbox"
                    checked={draft.marketing}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        marketing: event.target.checked,
                      }))
                    }
                    className="mt-0.5 size-6 shrink-0 accent-[#174B37] outline-none focus-visible:ring-2 focus-visible:ring-[#101010] focus-visible:ring-offset-2"
                  />
                  <div className="min-w-0">
                    <label
                      htmlFor="cookie-marketing"
                      className="text-lg font-semibold tracking-[-0.02em]"
                    >
                      {t.marketing}
                    </label>
                    <p className="mt-1 text-base leading-relaxed text-[#4A4A4A]">
                      {t.marketingDesc}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <p className="border-t border-[#101010]/15 pt-5 text-sm leading-relaxed text-[#4A4A4A]">
              {t.settingsSaved}
            </p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => saveChoices(draft)}
                className="inline-flex min-h-12 items-center justify-center rounded-[var(--silentra-radius-control)] px-4 text-base font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#101010] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F5F5] bg-[#101010] text-[#F5F5F5] hover:bg-[#333333]"
              >
                {t.save}
              </button>
              <button
                type="button"
                onClick={() => setPreferencesOpen(false)}
                className="inline-flex min-h-12 items-center justify-center rounded-[var(--silentra-radius-control)] px-4 text-base font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#101010] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F5F5] bg-[#101010]/[0.08] hover:bg-[#101010]/[0.14]"
              >
                {t.cancel}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
