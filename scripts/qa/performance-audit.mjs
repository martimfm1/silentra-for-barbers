import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const read = (file) => readFile(join(process.cwd(), file), 'utf8');

const [
  nextConfig,
  layout,
  directoryCard,
  publicStorefront,
  marketplaceApi,
  pricesApi,
  observability,
  customerSupportApi,
  adminSupportApi,
  customerSupportUi,
  adminSupportUi,
  billingSummaryApi,
  billingHistoryApi,
  adminObservabilityApi,
  clientDetailApi,
  bookingDataApi,
  analyticsApi,
  moduleAuthorization,
  planAccessGuard,
  subscriptionService,
  apiHotPathMigration,
  supabaseProxy,
  idleCronDispatchMigration,
  subscriptionApi,
  pricingSection,
  homepage,
  footer,
  menuIcon,
  savingsCalculator,
  landingPage,
  clientInstrumentation,
  pricingCta,
  clientShell,
  homepageProxy,
  siteNavbar,
] = await Promise.all([
  read('next.config.ts'),
  read('app/layout.tsx'),
  read('app/barbershops/components/shop-card.tsx'),
  read('app/barbershops/[slug]/public-barbershop-page-final.tsx'),
  read('app/api/marketplace/products/route.ts'),
  read('app/api/stripe/prices/route.ts'),
  read('lib/observability/api.ts'),
  read('app/api/support/conversations/route.ts'),
  read('app/api/silentra-admin/support/route.ts'),
  read('app/dashboard/suporte/page.tsx'),
  read('app/_silentra-admin/support-inbox.tsx'),
  read('app/api/stripe/billing-summary/route.ts'),
  read('app/api/billing/history/route.ts'),
  read('app/api/silentra-admin/observability/route.ts'),
  read('app/api/crm/clients/[clientId]/route.ts'),
  read('app/api/shops/[id]/booking-data/route.ts'),
  read('app/api/analytics/route.ts'),
  read('services/modules/authorization.ts'),
  read('services/billing/plan-access.guard.ts'),
  read('services/billing/subscription.service.ts'),
  read('supabase/migrations/20261101181241_api_hot_path_optimizations.sql'),
  read('lib/supabase/proxy.ts'),
  read('supabase/migrations/20261129190000_optimize_idle_cron_dispatch.sql'),
  read('app/api/stripe/subscription/route.ts'),
  read('components/hero/localized-pricing-section.tsx'),
  read('components/hero/localized-homepage.tsx'),
  read('components/hero/footer-section.tsx'),
  read('components/MenuIcon.tsx'),
  read('components/marketing/savings-calculator.tsx'),
  read('app/page.tsx'),
  read('instrumentation-client.ts'),
  read('components/hero/pricing-cta.tsx'),
  read('components/client-shell.tsx'),
  read('proxy.ts'),
  read('components/site-navbar.tsx'),
]);

assert.match(
  nextConfig,
  /formats:\s*\[\s*'image\/avif',\s*'image\/webp'\s*\]/,
  'Next Image should serve AVIF/WebP where supported.',
);
assert.doesNotMatch(
  layout,
  /const geistSans\s*=\s*Geist\(/,
  'The unused Geist Sans font should not be downloaded site-wide.',
);
assert.match(
  layout,
  /<Script id="whop-pixel" strategy="afterInteractive" nonce=\{nonce\}>/,
  'The Whop pixel must be loaded after first paint with the request CSP nonce.',
);
assert.match(
  layout,
  /<GoogleTagManager gtmId=\{GOOGLE_TAG_MANAGER_ID\} nonce=\{nonce\} \/>/,
  'Google Tag Manager must receive the per-request CSP nonce.',
);
assert.doesNotMatch(
  directoryCard + publicStorefront,
  /\bunoptimized\b/,
  'Public shop images should use the Next Image optimizer.',
);
assert.ok(!homepage.startsWith("'use client';"), 'The public homepage content should remain a Server Component.');
assert.ok(homepageProxy.includes("script-src 'self' 'nonce-") && homepageProxy.includes("'strict-dynamic'"), 'The homepage must use a nonce-based strict script policy.');
assert.ok(homepageProxy.includes("await proxySupabase(cspRequest)"), 'The nonce-based homepage CSP must preserve the Supabase session proxy.');
assert.ok(homepageProxy.includes("new NextRequest(request"), 'The CSP nonce and policy must be forwarded to the Next.js render request.');

assert.ok(homepageProxy.includes("script-src-attr 'none'"), 'The homepage CSP must block inline event-handler attributes.');
assert.ok(homepageProxy.includes("frame-ancestors 'self'"), 'The homepage CSP must restrict embedding to the same origin.');
assert.ok(homepageProxy.includes("Cache-Control") && homepageProxy.includes("private, no-store"), 'Nonce-bearing homepage HTML must not be shared-cached.');
assert.ok(layout.includes('nonce={nonce}') && layout.includes("headers()"), 'Inline bootstrap scripts must receive the request nonce.');

assert.ok(!pricingSection.startsWith("'use client';"), 'The public pricing cards should remain server-rendered.');
assert.ok(clientShell.includes("import('@/components/providers/query-provider')"), 'React Query must be loaded on routes that need it, not in the marketing entry bundle.');
assert.ok(clientShell.includes("import('@/lib/observability/posthog')"), 'PostHog identity must be loaded dynamically after analytics consent.');
assert.ok(!clientShell.includes("from '@/lib/observability/posthog'"), 'The client shell must not statically import the PostHog SDK.');
assert.ok(!siteNavbar.includes("from '@/lib/supabase/client'"), 'The navbar must not load Supabase in its initial JavaScript chunk.');
assert.ok(siteNavbar.includes("import('@/lib/supabase/client')"), 'The navbar should load Supabase only during session synchronization.');
assert.ok(siteNavbar.includes("import('@/components/pwa-install-button')"), 'The PWA installation guide should be loaded only when its menu is rendered.');
assert.ok(!clientShell.includes("from '@/lib/supabase/client'"), 'ClientShell must not load Supabase in the initial JavaScript chunk.');
assert.ok(clientShell.includes("import('@/lib/supabase/client')"), 'ClientShell should load Supabase only after analytics consent.');
assert.ok(clientShell.includes("import('@/components/ui/sonner')"), 'The toast UI should be deferred from the marketing homepage.');
assert.ok(clientShell.includes("import('@/components/privacy/cookie-consent-manager')"), 'The cookie manager should be deferred from the marketing homepage.');


assert.ok(!pricingSection.includes("useLanguage") && !pricingSection.includes("createClient"), 'The static pricing section must not ship auth and locale context logic to the browser.');
assert.ok(pricingSection.includes("<PricingCta"), 'Pricing actions must remain available through the isolated client island.');
assert.ok(pricingCta.startsWith("'use client';") && pricingCta.includes("import('@/lib/supabase/client')"), 'Only the plan actions should load the Supabase SDK, and only on demand.');
assert.ok(!pricingCta.includes("from '@/lib/supabase/client'"), 'The pricing CTA must not statically import Supabase into the homepage bundle.');

const headingMonoConfig = layout.slice(
  layout.indexOf('const jetbrainsMonoHeading'),
  layout.indexOf('const sourceSans3'),
);
const uiMonoConfig = layout.slice(
  layout.indexOf('const geistMono'),
  layout.indexOf('export const metadata'),
);
const homepageHeaderStart = nextConfig.indexOf("source: '/'");
const homepageHeaderBlock =
  homepageHeaderStart >= 0
    ? nextConfig.slice(homepageHeaderStart, homepageHeaderStart + 300)
    : '';

assert.ok(headingMonoConfig.includes('preload: false'), 'Non-critical heading mono font should not be preloaded.');
assert.ok(uiMonoConfig.includes('preload: false'), 'Non-critical UI mono font should not be preloaded.');
assert.ok(
  homepageHeaderBlock.includes('X-Frame-Options') &&
    homepageHeaderBlock.includes('SAMEORIGIN'),
  'The marketing homepage should be protected from cross-origin framing.',
);

assert.ok(!homepage.includes("motion/react") && !homepage.includes("<motion."), 'Static homepage sections must not pull the animation runtime into the initial bundle.');
assert.ok(homepage.includes("<SavingsCalculator locale={locale} />"), 'The interactive savings calculator should receive its locale without a context dependency.');
assert.ok(!footer.startsWith("'use client';"), 'The static public footer should remain server-rendered.');
assert.ok(!menuIcon.includes("motion/react") && !menuIcon.includes("motion.line") && !menuIcon.includes("animate="), 'The mobile menu icon must not animate SVG geometry through JavaScript.');
assert.ok(menuIcon.includes("menu-icon__line--top"), 'The menu icon should use the lightweight CSS transition classes.');
assert.ok(savingsCalculator.includes("text-zinc-400"), 'Calculator explanatory text must meet the approved high-contrast palette.');
assert.ok(landingPage.includes("await cookies()"), 'The homepage should resolve its locale from the server-side cookie.');
assert.ok(clientInstrumentation.includes("import('@/lib/observability/posthog')"), 'PostHog should be dynamically imported after consent.');
assert.ok(clientInstrumentation.includes("import('@/lib/observability/sentry')"), 'Sentry should be dynamically imported after consent.');

assert.match(
  marketplaceApi,
  /PUBLIC_CATALOG_CACHE\s*=\s*'public, max-age=0, s-maxage=15, stale-while-revalidate=45'/,
  'Public catalogue cache must be short-lived and stale-while-revalidate.',
);
assert.match(
  marketplaceApi,
  /Cache-Control': PUBLIC_CATALOG_CACHE/,
  'Successful public catalogue responses should use the CDN cache policy.',
);
assert.match(
  marketplaceApi,
  /featuredProductsPromise/,
  'The featured-product query should be started in parallel with the base query.',
);
assert.match(
  pricesApi,
  /s-maxage=60, stale-while-revalidate=120/,
  'Public plan prices should be cached at the CDN.',
);
assert.match(
  observability,
  /isSharedCacheableResponse/,
  'Observability must identify shared-cacheable responses.',
);
assert.match(
  observability,
  /!isSharedCacheableResponse\(response\)/,
  'Shared cache entries must not retain a per-request correlation ID.',
);

assert.doesNotMatch(
  customerSupportUi + adminSupportUi,
  /setInterval\(/,
  'Support polling must not overlap while a slow request is still in flight.',
);
assert.match(
  customerSupportUi + adminSupportUi,
  /scheduleNextPoll/,
  'Support polling should schedule the next request only after completion.',
);
assert.match(
  customerSupportApi,
  /getEffectiveSupportPlan\(admin, shop\.id\)/,
  'Customer ticket reads should request plan context as part of parallel reads.',
);
assert.doesNotMatch(
  customerSupportApi,
  /const staleTickets =/,
  'Customer ticket GETs must not perform per-ticket synchronization writes.',
);
assert.match(
  adminSupportApi,
  /support_unread_counts/,
  'Admin unread counts should be aggregated by Postgres instead of downloading every message ID.',
);
assert.doesNotMatch(
  adminSupportApi,
  /normalizedConversations = await Promise\.all/,
  'Admin inbox normalization must not issue one asynchronous Auth call per ticket.',
);
assert.match(
  billingSummaryApi,
  /subscriptionIsFresh/,
  'Billing summary should avoid repeated Stripe reconciliation for fresh subscription rows.',
);
assert.match(
  billingHistoryApi,
  /timeout: 6000/,
  'Billing history should bound its dependency on the Stripe invoice API.',
);
assert.match(
  adminObservabilityApi,
  /await Promise\.all\(\[\s*admin[\s\S]*platform_api_logs/,
  'API health telemetry reads should run concurrently.',
);
assert.doesNotMatch(
  adminObservabilityApi,
  /select\('id', \{ head: true, count: 'exact' \}\)/,
  'Availability probes should not run expensive exact row counts.',
);

assert.match(
  clientDetailApi,
  /get_client_completed_total_spent/,
  'Client lifetime spend should be aggregated inside Postgres.',
);
assert.doesNotMatch(
  clientDetailApi,
  /getCompletedAppointmentsTotal|\.range\(/,
  'Client profile reads must not paginate every completed appointment just to calculate spend.',
);
assert.match(
  bookingDataApi,
  /await Promise\.all\(\[/,
  'Independent booking availability reads should execute concurrently.',
);
assert.doesNotMatch(
  bookingDataApi,
  /createClient\(|@\/lib\/supabase\/server/,
  'Public booking availability must not create an unused SSR auth client.',
);
assert.ok(
  analyticsApi.includes('await Promise.all([') &&
    (analyticsApi.match(/from\('appointments'\)/g) ?? []).length >= 2 &&
    (analyticsApi.match(/from\('users'\)/g) ?? []).length >= 2,
  'Analytics must execute current appointments, client counts and previous-period reads concurrently.',
);

assert.match(
  planAccessGuard,
  /getAccessContextForUser\(\s*userId,\s*permissionKeys/,
  'Request authorization should use one combined plan/permission context.',
);
assert.match(
  moduleAuthorization,
  /getAccessPlanForRequest\(request, acceptedPermissions\)/,
  'Module permission checks should be included in the combined access lookup.',
);
assert.doesNotMatch(
  moduleAuthorization,
  /hasMemberPermission\(/,
  'Module authorization must not make sequential per-table permission reads.',
);
assert.match(
  subscriptionService,
  /rpc\(\s*'get_module_access_context'/,
  'The combined access RPC should resolve user tenant, plan and permission state.',
);
assert.match(
  subscriptionService,
  /rpc\(\s*'get_effective_billing_plan_for_barbershop'/,
  'Barbershop plan reads should use persisted webhook state rather than Stripe reconciliation.',
);
assert.match(
  apiHotPathMigration,
  /create index if not exists appointments_client_timeline_idx/i,
  'Client history and spending queries should have a covering tenant index.',
);
assert.match(
  apiHotPathMigration,
  /create or replace function public\.get_module_access_context/i,
  'The migration should install the combined service-role-only access resolver.',
);
assert.match(
  apiHotPathMigration,
  /revoke all on function public\.get_module_access_context\(uuid, text\[\]\)/i,
  'The combined resolver must not be executable by public or authenticated roles.',
);


assert.match(
  supabaseProxy,
  /supabase\.auth\.getClaims\(\)/,
  'The request proxy should verify sessions with getClaims.',
);
assert.doesNotMatch(
  supabaseProxy,
  /supabase\.auth\.getUser\(\)/,
  'The request proxy should not perform an extra Auth user lookup.',
);
assert.match(
  idleCronDispatchMigration,
  /silentra-booking-waitlist-offers[\s\S]*booking_waitlist_vacancies[\s\S]*workload\.ready/,
  'Waitlist cron should only invoke Vercel when a vacancy is ready or requires recovery.',
);
assert.match(
  idleCronDispatchMigration,
  /silentra-marketing[\s\S]*marketing_campaign_recipients[\s\S]*marketing_campaigns[\s\S]*workload\.ready/,
  'Marketing cron should only invoke Vercel when a queued recipient or due campaign exists.',
);
assert.match(
  idleCronDispatchMigration,
  /silentra-booking-automation-outbox[\s\S]*booking_automation_outbox[\s\S]*workload\.ready/,
  'Booking automation cron should only invoke Vercel when the outbox needs processing.',
);
assert.match(
  idleCronDispatchMigration,
  /cron\.unschedule\('silentra-booking-waitlist-offers'\)[\s\S]*cron\.unschedule\('silentra-marketing'\)[\s\S]*cron\.unschedule\('silentra-booking-automation-outbox'/,
  'Cron rescheduling should replace existing jobs rather than duplicate them.',
);


assert.match(
  subscriptionApi,
  /getCurrentUser\(request\)/,
  'Billing subscription reads should use the shared MFA-aware identity resolver.',
);
assert.match(
  subscriptionApi,
  /STRIPE_RECONCILIATION_CACHE_TTL_MS\s*=\s*5\s*\*\s*60_000/,
  'Stripe subscription reconciliation should have a bounded five-minute freshness window.',
);
assert.match(
  subscriptionApi,
  /reconcileSubscriptionWithThrottle/,
  'Repeated subscription reads should share and throttle Stripe reconciliation.',
);
assert.match(
  subscriptionApi,
  /recentStripeAccountRecoveryChecks/,
  'Legacy Stripe customer discovery should be throttled when no local subscription exists.',
);
assert.match(
  subscriptionApi,
  /syncFromStripe[\s\S]*getSubscriptionForBarbershop/,
  'Legacy subscription recovery should reuse the Stripe response already fetched instead of retrieving it again.',
);
assert.match(
  subscriptionApi,
  /subscription\?\.payment_method === 'MANUAL'/,
  'Manual subscriptions should keep their local expiry reconciliation path.',
);
assert.match(
  subscriptionApi,
  /checkoutSessionId[\s\S]*syncFromStripe/,
  'An explicit checkout session should still be reconciled immediately.',
);
assert.ok(
  pricingCta.includes('supabase.auth.getSession()') &&
    pricingCta.includes('if (!session?.user)'),
  'Pricing actions should avoid billing API requests for anonymous visitors.',
);
assert.ok(
  pricingCta.includes("fetch('/api/stripe/subscription'"),
  'Authenticated pricing visitors should still load their billing context.',
);

console.log(
  '[PERFORMANCE_QA] image optimization, parallel data paths, tenant access aggregation and CRM database aggregates passed',
);
