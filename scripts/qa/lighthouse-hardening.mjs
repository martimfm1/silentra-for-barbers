import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const read = (file) => readFile(join(process.cwd(), file), 'utf8');

const [
  page,
  homepage,
  footer,
  languageContext,
  menuIcon,
  instrumentation,
  proxy,
  supabaseProxy,
  layout,
  calculator,
  navbar,
  pwaInstallButton,
  consentedAnalytics,
  languageSwitcher,
  clientShell,
  pricingSection,
  sessionDetector,
  styles,
] = await Promise.all([
  read('app/page.tsx'),
  read('components/hero/localized-homepage.tsx'),
  read('components/hero/footer-section.tsx'),
  read('context/LanguageContext.tsx'),
  read('components/MenuIcon.tsx'),
  read('instrumentation-client.ts'),
  read('proxy.ts'),
  read('lib/supabase/proxy.ts'),
  read('app/layout.tsx'),
  read('components/marketing/savings-calculator.tsx'),
  read('components/site-navbar.tsx'),
  read('components/pwa-install-button.tsx'),
  read('components/marketing/consented-analytics.tsx'),
  read('components/LanguageSwitcher.tsx'),
  read('components/client-shell.tsx'),
  read('components/hero/localized-pricing-section.tsx'),
  read('lib/supabase/has-browser-session.ts'),
  read('app/globals.css'),
]);

assert.doesNotMatch(homepage, /^['"]use client['"]/m,
  'The marketing homepage should remain a Server Component.');
assert.doesNotMatch(homepage, /from ['"]motion\/react['"]/,
  'Static marketing content must not import the animation runtime.');
assert.match(homepage, /locale\?: 'pt' \| 'en'/,
  'The marketing homepage should receive its locale from the server.');
assert.match(page, /await cookies\(\)/,
  'The homepage route should resolve the visitor locale from the locale cookie.');
assert.match(page, /<LocalizedHomepage locale=\{locale\} \/>/,
  'The homepage must pass the server-resolved locale to its content.');
assert.doesNotMatch(footer, /^['"]use client['"]/m,
  'The marketing footer should remain a Server Component.');
assert.match(footer, /aria-label="Site institucional da Silentra"/,
  'The institutional-site footer link needs a distinct accessible name.');

assert.doesNotMatch(menuIcon, /motion\.(?:svg|line)/,
  'The navigation icon must not animate SVG geometry attributes.');
assert.match(menuIcon, /transition-\[top,transform,opacity\]/,
  'The menu icon should retain its CSS transition.');

assert.doesNotMatch(instrumentation, /^import .*?(?:sentry|posthog)/im,
  'Observability SDKs must not be statically imported into the initial client bundle.');
assert.match(instrumentation, /import\(['"]@\/lib\/observability\/posthog['"]\)/,
  'PostHog must be loaded dynamically after analytics consent.');
assert.match(instrumentation, /import\(['"]@\/lib\/observability\/sentry['"]\)/,
  'Sentry must be loaded dynamically after analytics consent.');

assert.match(proxy, /script-src 'self' 'nonce-\$\{nonce\}' 'strict-dynamic'/,
  'Document responses must receive a strict nonce-based script policy.');
assert.match(proxy, /frame-ancestors 'self'/,
  'Non-embeddable pages must restrict framing to the same origin.');
assert.match(proxy, /isEmbeddableBookingPage/,
  'Public barbershop booking pages must retain the embedding exception.');
assert.match(proxy, /new Headers\(request\.headers\)/,
  'The document proxy must preserve the incoming request headers.');
assert.match(supabaseProxy, /securityRequestHeaders\?\.forEach/,
  'Authenticated page responses must preserve the generated CSP nonce.');
assert.match(layout, /nonce=\{nonce\}/,
  'Inline root bootstrap scripts must receive the request nonce.');
assert.match(layout, /requestHeaders\.get\('x-nonce'\)/,
  'The root layout must read the per-request nonce.');

assert.match(calculator, /text-zinc-400/,
  'Savings calculator small text must use the improved contrast token.');
assert.match(calculator, /placeholder:text-zinc-400/,
  'Savings calculator placeholders must meet small-text contrast requirements.');
assert.match(navbar, /aria-label="Silentra for Barbers — início"/,
  'The product home link must not duplicate the institutional-site link name.');
assert.match(styles, /prefers-reduced-motion: reduce/,
  'The CSS-only marketing entrance animation must respect reduced-motion preferences.');
assert.doesNotMatch(languageContext, /from ['"]@\/app\/locales\//,
  'Locale dictionaries must not be statically imported by the client provider.');
assert.doesNotMatch(languageContext, /from ['"]@\/lib\/supabase\/client['"]/,
  'Supabase must not be statically imported by the global language provider.');
assert.match(languageContext, /await import\(['"]@\/lib\/supabase\/client['"]\)/,
  'Supabase locale detection must stay in a deferred workspace-only chunk.');
assert.match(layout, /getTranslationsForLocale\(initialLocale\)/,
  'The translation catalogue must be assembled in the server layout.');
assert.match(layout, /initialTranslations=\{initialTranslations\}/,
  'The server-rendered locale catalogue must be passed to the language provider.');
assert.match(layout, /preload: false[\s\S]*preload: false/,
  'Non-critical monospace font families must not be preloaded for the first paint.');
assert.doesNotMatch(clientShell, /from ['"]@\/lib\/supabase\/client['"]/,
  'The global shell must not statically import Supabase.');
assert.doesNotMatch(clientShell, /from ['"]@\/lib\/observability\/posthog['"]/,
  'The global shell must not statically import PostHog.');
assert.doesNotMatch(navbar, /from ['"]@\/lib\/supabase\/client['"]/,
  'The public navigation must not statically import Supabase.');
assert.doesNotMatch(pricingSection, /from ['"]@\/lib\/supabase\/client['"]/,
  'The public pricing section must not statically import Supabase.');
assert.match(clientShell, /dynamic\([\s\S]*providers\/query-provider/,
  'React Query provider must be loaded as a route-dependent chunk.');
assert.match(navbar, /await import\(['"]@\/lib\/supabase\/client['"]\)/,
  'The navigation must load Supabase dynamically only after detecting an auth cookie.');
assert.match(pricingSection, /hasSupabaseBrowserSession\(\)[\s\S]*await import\(['"]@\/lib\/supabase\/client['"]\)/,
  'Pricing must skip Supabase entirely for anonymous visitors.');
assert.match(sessionDetector, /sb-\$\{projectRef\}-auth-token/,
  'The session detector must use the active Supabase project cookie prefix.');
assert.doesNotMatch(navbar, /from ['"]motion\/react['"]/,
  'The public navigation must not import the animation runtime.');
assert.doesNotMatch(navbar, /from ['"]@\/components\/pwa-install-button['"]/,
  'The public navigation must not eagerly import the PWA installation guide.');
assert.match(navbar, /dynamic\([\s\S]*pwa-install-button/,
  'The PWA installation guide must load as a separate chunk.');
assert.match(navbar, /<PwaInstallButton/,
  'The PWA installation guide must remain accessible from the mobile menu.');
assert.match(pwaInstallButton, /export function PwaInstallButton/,
  'The deferred PWA module must retain its public component export.');
assert.doesNotMatch(layout, /from ['"]@next\/third-parties\/google['"]/,
  'The root layout must not statically import Google Tag Manager.');
assert.doesNotMatch(layout, /from ['"]@vercel\/analytics\/next['"]/,
  'The root layout must not statically import Vercel Analytics.');
assert.doesNotMatch(layout, /from ['"]@vercel\/speed-insights\/next['"]/,
  'The root layout must not statically import Speed Insights.');
assert.match(consentedAnalytics, /dynamic\([\s\S]*@next\/third-parties\/google/,
  'Google Tag Manager must live in a dynamically loaded chunk.');
assert.match(consentedAnalytics, /dynamic\([\s\S]*@vercel\/analytics\/next/,
  'Vercel Analytics must live in a dynamically loaded chunk.');
assert.match(consentedAnalytics, /dynamic\([\s\S]*@vercel\/speed-insights\/next/,
  'Speed Insights must live in a dynamically loaded chunk.');
assert.doesNotMatch(languageSwitcher, /from ['"]motion\/react['"]/,
  'The language selector must not import the animation runtime.');
assert.match(navbar, /navbar-enter/,
  'The public navigation must retain its CSS entrance transition.');
assert.match(languageSwitcher, /language-switcher-menu-enter/,
  'The language dropdown must retain its CSS transition.');
assert.match(styles, /navbar-overlay-enter/,
  'The mobile navigation overlay must use CSS-only animation.');
assert.match(styles, /prefers-reduced-motion: reduce/,
  'CSS-only animations must respect reduced-motion preferences.');

console.log('[LIGHTHOUSE_HARDENING_QA] server rendering, deferred observability, SVG, contrast and CSP contracts passed');
