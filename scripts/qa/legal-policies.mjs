import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (file) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');
const mustExist = (file) =>
  assert.ok(
    fs.existsSync(path.join(process.cwd(), file)),
    `Missing legal document: ${file}`,
  );

const requiredPages = [
  'app/legal/page.tsx',
  'app/terms/page.tsx',
  'app/privacy/page.tsx',
  'app/cookies/page.tsx',
  'app/booking-terms/page.tsx',
  'app/billing-policy/page.tsx',
  'app/acceptable-use/page.tsx',
  'app/dpa/page.tsx',
  'app/subprocessors/page.tsx',
  'app/help/page.tsx',
  'app/security/page.tsx',
];
for (const file of requiredPages) mustExist(file);

const terms = read('lib/legal/terms-and-conditions.ts');
const privacy = read('lib/legal/privacy-policy.ts');
const cookies = read('lib/legal/cookie-policy.ts');
const currentTerms = read('lib/legal/current-terms.ts');
const addendum = read('lib/legal/current-legal-addendum.ts');
const extraPolicies = read('lib/legal/additional-policies.ts');
const acceptableUse = read('lib/legal/acceptable-use.ts');
const documentPage = read('components/legal/legal-document-page.tsx');
const legalCentre = read('components/legal/legal-centre-page.tsx');
const drawer = read('components/legal/terms-drawer.tsx');
const consent = read('lib/privacy/cookie-consent.ts');
const bookingPage = read('app/barbershops/[slug]/pro-booking-page.tsx');
const bookingDrawer = read('app/barbershops/components/booking-drawer-canonical.tsx');
const publicBookingApi = read('app/api/bookings/route.ts');
const subprocessorsPage = read('app/subprocessors/page.tsx');
const loginPage = read('app/login/page.tsx');
const footer = read('components/hero/footer-section.tsx');
const sitemap = read('app/sitemap.ts');

assert.match(terms, /TERMS_LAST_UPDATED = '30 de dezembro de 2026'/);
assert.match(terms, /lastUpdated: 'December 30, 2026'/);
assert.match(currentTerms, /currentTerms = termsAndConditions/);
assert.match(drawer, /currentTerms/);
assert.doesNotMatch(drawer, /August 16, 2026/);

for (const source of [privacy, cookies, extraPolicies, acceptableUse]) {
  assert.ok(
    source.includes('pt: {'),
    'Every policy must include Portuguese copy.',
  );
  assert.ok(
    source.includes('en: {'),
    'Every policy must include English copy.',
  );
}
assert.match(privacy, /pedidos de exercício de direitos|data-subject requests/i);
assert.match(privacy, /um mês|one-month period/i);
assert.match(privacy, /CNPD/);
assert.match(privacy, /Twilio/);
assert.match(privacy, /não é utilizado para marketing/);
assert.match(privacy, /not used for marketing/);
assert.match(
  privacy,
  /decisões automatizadas|solely automated decisions/i,
);
assert.match(
  privacy,
  /prazo único para todas as categorias|A single retention period is not used/i,
);

assert.match(extraPolicies, /bookingPolicy/);
assert.match(extraPolicies, /billingPolicy/);
assert.match(extraPolicies, /dataProcessingAddendum/);
assert.match(extraPolicies, /subprocessorsPolicy/);
assert.match(extraPolicies, /BOOKING_POLICY_VERSION = '2026-12-30-v2-communications'/);
assert.match(extraPolicies, /optas por receber/);
assert.match(extraPolicies, /opt in to receive/);
assert.match(bookingDrawer, /opto por receber notificações transacionais/);
assert.match(bookingDrawer, /opt in to receive transactional notifications/);
assert.match(publicBookingApi, /bookingTermsVersion: BOOKING_POLICY_VERSION/);
assert.match(extraPolicies, /Twilio — entrega de comunicações transacionais/);
assert.match(extraPolicies, /Twilio — delivering transactional WhatsApp and SMS/);
assert.match(subprocessorsPage, /Twilio delivers transactional WhatsApp\/SMS/);
assert.match(subprocessorsPage, /Twilio entrega mensagens transacionais por WhatsApp\/SMS/);
assert.match(extraPolicies, /pré-pagamento MB WAY|MB WAY prepayment/i);
assert.match(extraPolicies, /DPA/);
assert.match(extraPolicies, /sem demora injustificada|without undue delay/i);
assert.match(extraPolicies, /Google Tag Manager/);
assert.match(extraPolicies, /Resend/);
assert.match(extraPolicies, /Supabase/);
assert.match(extraPolicies, /Vercel/);
assert.match(extraPolicies, /Mapbox/);
assert.match(extraPolicies, /CARTO/);
assert.match(privacy, /Mapbox/);
assert.match(privacy, /CARTO/);
assert.match(privacy, /PostHog/);
assert.match(privacy, /Sentry/);
assert.match(privacy, /PostHog pode recolher interações|PostHog may collect interactions/i);
assert.match(terms, /modo predefinido|default mode/i);
assert.match(terms, /MB WAY/);
assert.match(acceptableUse, /scraping abusivo|abusive scraping/i);

assert.match(consent, /COOKIE_CONSENT_VERSION = 3/);
assert.match(documentPage, /window\.print\(\)/);
assert.match(documentPage, /type="search"/);
assert.doesNotMatch(documentPage, /NEXT_PUBLIC_LEGAL_ENTITY_/);
assert.doesNotMatch(documentPage, /entityMissing|entityTaxId|entityAddress/);
assert.match(documentPage, /supportValue/);
assert.doesNotMatch(documentPage, /silentra\.contact@gmail\.com/);
assert.match(legalCentre, /\/booking-terms/);
assert.match(legalCentre, /\/billing-policy/);
assert.match(legalCentre, /\/acceptable-use/);
assert.match(legalCentre, /\/dpa/);
assert.match(legalCentre, /\/subprocessors/);
assert.match(bookingPage, /href="\/booking-terms"/);
assert.match(loginPage, /href="\/privacy"/);
assert.match(loginPage, /acceptedTerms/);
assert.match(footer, /href: '\/help'/);
assert.match(footer, /href: '\/security'/);
assert.match(footer, /href: '\/legal'/);
assert.match(sitemap, /\/booking-terms/);
assert.match(sitemap, /\/billing-policy/);
assert.match(sitemap, /\/acceptable-use/);
assert.match(sitemap, /\/dpa/);
assert.match(sitemap, /\/subprocessors/);
assert.match(read('app/help/page.tsx'), /\/booking-terms/);
assert.match(read('app/help/page.tsx'), /\/billing-policy/);
assert.match(read('app/security/page.tsx'), /Row Level Security/);
assert.match(read('app/security/page.tsx'), /support@silentra\.me/);

const publicLegalSources = [
  terms,
  privacy,
  cookies,
  addendum,
  extraPolicies,
  acceptableUse,
  documentPage,
  read('app/terms/page.tsx'),
  read('app/privacy/page.tsx'),
  read('app/cookies/page.tsx'),
  read('app/help/page.tsx'),
  read('app/security/page.tsx'),
];
for (const source of publicLegalSources) {
  assert.doesNotMatch(source, /silentra\.contact@gmail\.com/);
}

console.log(
  'Legal policies, data protection, navigation, and revision contracts passed.',
);
