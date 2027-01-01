import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (file) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

const layout = read('app/layout.tsx');
const consentedAnalytics = read('components/marketing/consented-analytics.tsx');
const clientShell = read('components/client-shell.tsx');
const consentManager = read('components/privacy/cookie-consent-manager.tsx');
const cookiePreferencesLink = read(
  'components/privacy/cookie-preferences-link.tsx',
);
const legalDocumentPage = read('components/legal/legal-document-page.tsx');
const cookiePolicyPage = read('app/cookies/page.tsx');
const consentSchema = read('lib/privacy/cookie-consent.ts');
const googleConsent = read('lib/privacy/google-consent.ts');
const cookiePolicy = read('lib/legal/cookie-policy.ts');
const termsPage = read('app/terms/page.tsx');
const privacyPage = read('app/privacy/page.tsx');
const trustpilot = read('components/marketing/trustpilot-review-collector.tsx');
const growthAttributionRoute = read('app/api/growth/attribution/route.ts');
const legalAddendum = read('lib/legal/current-legal-addendum.ts');
const sitemap = read('app/sitemap.ts');
const seoPages = read('lib/seo/pages.ts');
const siteFooter = read('components/hero/footer-section.tsx');
const legalPage = read('components/legal/legal-document-page.tsx');

assert.match(
  consentSchema,
  /COOKIE_CONSENT_COOKIE = 'silentra_cookie_consent'/,
);
assert.match(
  consentSchema,
  /COOKIE_CONSENT_MAX_AGE_SECONDS = 60 \* 60 \* 24 \* 180/,
);
assert.match(consentSchema, /COOKIE_CONSENT_VERSION = 4/);
assert.match(consentSchema, /value\.version !== COOKIE_CONSENT_VERSION/);
assert.match(consentSchema, /typeof value\.analytics !== 'boolean'/);
assert.match(consentSchema, /typeof value\.marketing !== 'boolean'/);

assert.match(consentManager, /Reject optional|Rejeitar opcionais/);
assert.match(consentManager, /Accept all|Aceitar todas/);
assert.match(consentManager, /analytics: false, marketing: false/);
assert.match(consentManager, /analytics: true, marketing: true/);
assert.match(consentManager, /role="dialog"/);
assert.match(consentManager, /aria-modal="true"/);
assert.match(consentManager, /href="\/cookies"/);
assert.match(consentManager, /setSaved\(consent\)/);
assert.equal(
  consentManager.match(/window\.location\.reload\(\)/g)?.length,
  1,
  'The page must reload in exactly one case: a withdrawn category.',
);
assert.match(
  consentManager,
  /if \(marketingWithdrawn \|\| analyticsWithdrawn\) \{[\s\S]*window\.location\.reload\(\)/,
  'Withdrawing consent must reload the page so running scripts stop.',
);
assert.match(
  consentManager,
  /'\/api\/growth\/attribution', \{\s*method: 'DELETE'/,
  'Withdrawing marketing consent must clear the campaign identifiers.',
);
assert.match(growthAttributionRoute, /export async function DELETE/);
assert.match(
  trustpilot,
  /readBrowserCookieConsent\(\)\?\.marketing === true/,
  'The Trustpilot widget must be gated by marketing consent.',
);
assert.match(trustpilot, /if \(!allowed\) return;/);
assert.match(consentManager, /silentra:open-cookie-preferences/);
assert.doesNotMatch(
  consentManager,
  /fixed bottom-3 left-3 z-\[110\]/,
  'No persistent floating cookie banner should remain after a choice is saved.',
);
assert.match(cookiePreferencesLink, /silentra:open-cookie-preferences/);
assert.match(cookiePreferencesLink, /Gerir preferências de cookies/);
assert.match(cookiePreferencesLink, /Manage cookie preferences/);
assert.match(legalDocumentPage, /headerAction\?: React\.ReactNode/);
assert.match(cookiePolicyPage, /headerAction=\{<CookiePreferencesLink \/>\}/);
assert.match(clientShell, /CookieConsentManager/);
assert.match(clientShell, /usePathname/);
assert.match(clientShell, /const dashboardRoutePrefixes = \[/);
for (const prefix of [
  '/dashboard',
  '/silentra-admin',
  '/_silentra-admin',
  '/silentra_admin',
]) {
  assert.ok(
    clientShell.includes(`'${prefix}'`),
    `Cookie consent must stay hidden throughout dashboard route ${prefix}.`,
  );
}
assert.match(
  clientShell,
  /showCookieConsent \? <CookieConsentManager \/> : null/,
);
assert.match(
  clientShell,
  /pathname === prefix \|\| pathname\.startsWith\(\`\$\{prefix\}\/\`\)/,
  'Dashboard route matching must cover nested dashboard pages.',
);

assert.match(layout, /parseCookieConsent/);
assert.match(layout, /allowMarketing \? \(/);
assert.match(layout, /allowAnalytics && allowMarketing \? \(/);
assert.match(layout, /enableVercelTelemetry && allowAnalytics/);
assert.match(
  layout,
  /process\.env\.NODE_ENV === 'production' &&\s+process\.env\.SILENTRA_DISABLE_VERCEL_TELEMETRY !== 'true'/,
  'Vercel telemetry must stay enabled by default and be disabled explicitly on Workers.',
);
assert.match(layout, /GOOGLE_TAG_MANAGER_ID/);
assert.match(consentedAnalytics, /gtmId=\{GOOGLE_TAG_MANAGER_ID\}/);
assert.doesNotMatch(layout, /from ['"]@next\/third-parties\/google['"]/);
assert.doesNotMatch(layout, /from ['"]@vercel\/analytics\/next['"]/);
assert.doesNotMatch(layout, /from ['"]@vercel\/speed-insights\/next['"]/);
assert.match(layout, /id="google-consent-mode-bootstrap"/);
assert.match(layout, /gtag\('consent', 'default'/);
assert.match(layout, /gtag\('js', new Date\(\)\)/);
assert.match(layout, /functionality_storage: 'granted'/);
assert.match(layout, /security_storage: 'granted'/);
assert.match(layout, /personalization_storage: '\$\{allowMarketing/);
assert.match(googleConsent, /ad_user_data: marketingConsent/);
assert.match(googleConsent, /analytics_storage: analyticsConsent/);
assert.match(
  layout,
  /enableGoogleTagManager=\{allowAnalytics && allowMarketing\}/,
  'Google Tag Manager must be gated by both analytics and marketing consent.',
);
assert.match(
  consentedAnalytics,
  /dynamic\([\s\S]*@next\/third-parties\/google/,
  'Google Tag Manager must load in a separate chunk after consent.',
);
assert.match(
  consentedAnalytics,
  /dynamic\([\s\S]*@vercel\/analytics\/next/,
  'Vercel Analytics must load in a separate chunk after consent.',
);
assert.match(
  consentedAnalytics,
  /dynamic\([\s\S]*@vercel\/speed-insights\/next/,
  'Speed Insights must load in a separate chunk after consent.',
);
assert.match(
  layout,
  /allowMarketing \? \(\s*<Script id="whop-pixel"/,
  'Whop pixel must be gated by marketing consent.',
);
assert.match(
  layout,
  /<ConsentedAnalytics/,
  'Optional analytics must be mounted only through the consent-aware dynamic loader.',
);
assert.match(consentManager, /updateGoogleConsent\(choices\)/);
assert.match(
  consentManager,
  /setPostHogAnalyticsConsent\(choices\.analytics\)/,
);
assert.match(consentManager, /setSentryAnalyticsConsent\(choices\.analytics\)/);
assert.match(consentManager, /silentra:analytics-consent-changed/);
assert.match(clientShell, /const showCookieConsent = true/);

assert.match(cookiePolicyPage, /cookiePolicy/);
assert.match(cookiePolicy, /silentra_cookie_consent/);
assert.match(cookiePolicy, /Vercel Analytics/);
assert.match(cookiePolicy, /Google Tag Manager/);
assert.match(cookiePolicy, /Whop/);
for (const technology of [
  'hCaptcha',
  'Trustpilot',
  'silentra_growth_visitor',
  'silentra_growth_attribution_v1',
  'silentra_customer_portal',
  'silentra_loyalty_session',
  'silentra-pwa-brand',
  'barbershop_id',
  'sidebar_state',
  'locale',
]) {
  assert.equal(
    cookiePolicy.split(technology).length > 2,
    true,
    `The cookie policy must disclose ${technology} in both languages.`,
  );
}
assert.match(cookiePolicy, /withdraw|retirar o consentimento/i);
assert.match(termsPage, /currentTerms/);
assert.match(privacyPage, /privacyPolicy/);
assert.match(legalAddendum, /1 de novembro de 2026/);
assert.match(legalAddendum, /November 1, 2026/);
assert.match(
  legalAddendum,
  /automatically confirmed|confirmadas automaticamente/i,
);
assert.match(legalAddendum, /birthday messages|mensagens de aniversário/i);
assert.match(legalAddendum, /API pública v1/);
assert.match(legalAddendum, /silentra_cookie_consent/);
assert.match(siteFooter, /href: '\/cookies'/);
assert.match(legalPage, /href="\/legal"/);
assert.match(sitemap, /seoPages\.map/);
assert.match(seoPages, /\/cookies/);

console.log('Cookie consent and legal-document contracts passed.');
