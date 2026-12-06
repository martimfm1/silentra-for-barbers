type GoogleConsentChoices = {
  analytics: boolean;
  marketing: boolean;
};

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * Updates Google Consent Mode using the visitor's saved cookie preferences.
 * The data layer can queue this update before GTM is loaded, so consent is
 * already available when the container is eventually mounted.
 */
export function updateGoogleConsent(choices: GoogleConsentChoices): void {
  if (typeof window === 'undefined') return;

  window.dataLayer = window.dataLayer ?? [];
  const gtag =
    window.gtag ??
    ((...args: unknown[]) => {
      window.dataLayer?.push(args);
    });
  window.gtag = gtag;

  const analyticsConsent = choices.analytics ? 'granted' : 'denied';
  const marketingConsent = choices.marketing ? 'granted' : 'denied';

  gtag('consent', 'update', {
    ad_storage: marketingConsent,
    ad_user_data: marketingConsent,
    ad_personalization: marketingConsent,
    analytics_storage: analyticsConsent,
    functionality_storage: 'granted',
    personalization_storage: marketingConsent,
    security_storage: 'granted',
  });
}
