import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = process.cwd();
const read = (path) => readFile(join(root, path), 'utf8');

const [
  metadata,
  homepage,
  landingPage,
  agendaPage,
  bookingsPage,
  sitemap,
  seoPages,
  seoMetadata,
  jsonLd,
  ogRoute,
  robots,
  trackedLink,
  analytics,
  authHandlers,
  checkoutSuccess,
  envExample,
] = await Promise.all([
  read('lib/site-metadata.ts'),
  read('app/page.tsx'),
  read('app/software-gestao-barbearia/page.tsx'),
  read('app/agenda-online-barbearia/page.tsx'),
  read('app/marcacoes-online-barbearia/page.tsx'),
  read('app/sitemap.ts'),
  read('lib/seo/pages.ts'),
  read('lib/seo/metadata.ts'),
  read('lib/seo/json-ld.ts'),
  read('app/og/[...path]/route.ts'),
  read('app/robots.ts'),
  read('components/marketing/tracked-marketing-link.tsx'),
  read('lib/analytics/marketing.ts'),
  read('app/login/services/auth-handles.ts'),
  read('app/checkout/success/page.tsx'),
  read('.env.example'),
]);

assert.match(metadata, /GOOGLE_SITE_VERIFICATION/);
assert.match(metadata, /BING_SITE_VERIFICATION/);
assert.match(metadata, /msvalidate\.01/);
assert.match(envExample, /GOOGLE_SITE_VERIFICATION=/);
assert.match(envExample, /BING_SITE_VERIFICATION=/);
assert.doesNotMatch(metadata, /canonical: SITE_URL/);
assert.match(homepage, /siteGraph\(\)/);
assert.match(jsonLd, /SoftwareApplication/);
assert.match(jsonLd, /#organization/);
assert.doesNotMatch(
  jsonLd,
  /'@type': 'Barber-?[Ss]hop'/,
  'Schema.org has no Barbershop type: use HairSalon.',
);
// One registry feeds titles, sitemap and share images, so they cannot drift.
assert.match(seoMetadata, /alternates:\s*\{\s*canonical/);
assert.match(sitemap, /seoPages\.map/);
assert.match(ogRoute, /seoPages/);
assert.match(landingPage, /Software de Gestão para Barbearias/);
assert.match(
  landingPage,
  /pageMetadata\(\s*'\/software-gestao-barbearia',?\s*\)/,
);
assert.match(landingPage, /FAQPage/);
assert.match(landingPage, /href="\/registo"/);
assert.match(seoPages, /software-gestao-barbearia/);
assert.match(seoPages, /agenda online para barbearia/i);
assert.match(agendaPage, /pageMetadata\(/);
assert.match(seoPages, /marcações online para barbearia/i);
assert.match(bookingsPage, /pageMetadata\(/);
assert.match(seoPages, /agenda-online-barbearia/);
assert.match(seoPages, /marcacoes-online-barbearia/);
assert.match(sitemap, /barbershop_landing_pages/);
assert.match(sitemap, /status', 'active'/);
assert.match(robots, /sitemap\.xml/);
assert.match(robots, /PRIVATE_PATHS/);
assert.match(robots, /Claude-SearchBot/);
assert.match(trackedLink, /silentra_cta_click/);
assert.match(analytics, /window\.dataLayer\.push/);

assert.match(authHandlers, /trackMarketingEvent\('sign_up'/);
assert.match(
  checkoutSuccess,
  /trackMarketingEvent\('silentra_subscription_activated'/,
);

console.log(
  '[SEO_FOUNDATION_QA] metadata, structured data, canonical, sitemap, robots and CTA tracking passed',
);
