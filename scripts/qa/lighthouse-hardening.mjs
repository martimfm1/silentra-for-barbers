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
assert.match(proxy, /request\.headers\.entries\(\)/,
  'The document proxy must preserve the incoming request headers.');
assert.match(supabaseProxy, /securityRequestHeaders\?\.forEach/,
  'Authenticated page responses must preserve the generated CSP nonce.');
assert.match(layout, /nonce=\{nonce\}/,
  'Inline root bootstrap scripts must receive the request nonce.');
assert.match(layout, /requestHeaders\.get\('x-nonce'\)/,
  'The root layout must read the per-request nonce.');

assert.match(calculator, /text-zinc-400/,
  'Savings calculator small text must use the improved contrast token.');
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
assert.match(layout, /getTranslationCatalog\(\)/,
  'The translation catalogue must be assembled in the server layout.');
assert.match(layout, /initialTranslations=\{initialTranslations\}/,
  'The server-rendered locale catalogue must be passed to the language provider.');
assert.match(layout, /preload: false[\s\S]*preload: false/,
  'Non-critical monospace font families must not be preloaded for the first paint.');
assert.doesNotMatch(readFileSync(join(process.cwd(), 'components/client-shell.tsx'), 'utf8'), /from ['"]@\/lib\/supabase\/client['"]/,
  'The global shell must not statically import Supabase.');
assert.doesNotMatch(readFileSync(join(process.cwd(), 'components/client-shell.tsx'), 'utf8'), /from ['"]@\/lib\/observability\/posthog['"]/,
  'The global shell must not statically import PostHog.');
assert.doesNotMatch(readFileSync(join(process.cwd(), 'components/site-navbar.tsx'), 'utf8'), /from ['"]@\/lib\/supabase\/client['"]/,
  'The public navigation must not statically import Supabase.');
assert.doesNotMatch(readFileSync(join(process.cwd(), 'components/hero/localized-pricing-section.tsx'), 'utf8'), /from ['"]@\/lib\/supabase\/client['"]/,
  'The public pricing section must not statically import Supabase.');
assert.match(readFileSync(join(process.cwd(), 'components/client-shell.tsx'), 'utf8'), /dynamic\([\s\S]*providers\/query-provider/,
  'React Query provider must be loaded as a route-dependent chunk.');
assert.match(readFileSync(join(process.cwd(), 'components/site-navbar.tsx'), 'utf8'), /await import\(['"]@\/lib\/supabase\/client['"]\)/,
  'The navigation must load Supabase dynamically only after detecting an auth cookie.');
assert.match(readFileSync(join(process.cwd(), 'components/hero/localized-pricing-section.tsx'), 'utf8'), /hasSupabaseBrowserSession\(\)[\s\S]*await import\(['"]@\/lib\/supabase\/client['"]\)/,
  'Pricing must skip Supabase entirely for anonymous visitors.');
assert.match(readFileSync(join(process.cwd(), 'lib/supabase/has-browser-session.ts'), 'utf8'), /sb-\$\{projectRef\}-auth-token/,
  'The session detector must use the active Supabase project cookie prefix.');

console.log('[LIGHTHOUSE_HARDENING_QA] server rendering, deferred observability, SVG, contrast and CSP contracts passed');
