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
  idleReminderDispatchMigration,
  subscriptionApi,
  pricingSection,
  pricingCta,
  menuIcon,
  languageSwitcher,
  siteNavbar,
  responsiveStyles,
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
  read('supabase/migrations/20261218194851_gate_idle_worker_dispatch.sql'),
  read('app/api/stripe/subscription/route.ts'),
  read('components/hero/localized-pricing-section.tsx'),
  read('components/hero/pricing-cta.tsx'),
  read('components/MenuIcon.tsx'),
  read('components/LanguageSwitcher.tsx'),
  read('components/site-navbar.tsx'),
  read('app/silentra-responsive.css'),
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
  'The Whop pixel must not compete with critical first paint resources.',
);
assert.doesNotMatch(
  directoryCard + publicStorefront,
  /\bunoptimized\b/,
  'Public shop images should use the Next Image optimizer.',
);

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
  idleReminderDispatchMigration,
  /silentra-appointment-reminders[\s\S]*appointment_reminder_outbox[\s\S]*workload\.ready/,
  'Appointment reminder cron should dispatch only when an event is due or a lease needs recovery.',
);
assert.match(
  idleReminderDispatchMigration,
  /silentra-subscription-expiry-notifications[\s\S]*expire_manual_subscriptions[\s\S]*subscription_expiry_reminder_outbox[\s\S]*workload\.ready/,
  'Subscription expiry cron should perform manual expiry in Postgres and dispatch only when notices are due.',
);
assert.match(
  idleReminderDispatchMigration,
  /Europe\/Lisbon[\s\S]*days_before/,
  'Subscription expiry dispatch must preserve the Lisbon calendar for three-day and one-day notices.',
);
assert.match(
  idleReminderDispatchMigration,
  /cron\.unschedule\(v_job_id\)[\s\S]*cron\.schedule\(/,
  'Idle worker cron migration must replace existing jobs without creating duplicates.',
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
  !pricingSection.includes('useLanguage') &&
    !pricingSection.includes('createClient') &&
    pricingSection.includes('<PricingCta'),
  'Pricing content should stay server-rendered with isolated client billing actions.',
);
assert.match(
  pricingCta,
  /hasSupabaseBrowserSession\(\)[\s\S]*await import\('\@\/lib\/supabase\/client'\)/,
  'Anonymous pricing visitors should not load the Supabase browser SDK.',
);
assert.match(
  pricingCta,
  /supabase\.auth\.getSession\(\)[\s\S]*if \(!session\?\.user\)/,
  'Authenticated pricing actions should resolve the current browser session.',
);
assert.match(
  pricingCta,
  /fetch\('\/api\/stripe\/subscription'/,
  'Authenticated pricing visitors should still load their billing context.',
);
assert.doesNotMatch(
  menuIcon,
  /motion\/react|motion\./,
  'Menu icon must not ship the animation runtime.',
);
assert.match(
  menuIcon,
  /menu-icon__line--top/,
  'Menu icon must use the CSS transition contract.',
);
assert.doesNotMatch(
  languageSwitcher,
  /motion\/react|AnimatePresence|<motion\./,
  'Language switcher must not ship the animation runtime.',
);
assert.match(
  languageSwitcher,
  /language-switcher-dropdown-enter/,
  'Language dropdown must retain its CSS entrance class.',
);
assert.doesNotMatch(
  siteNavbar,
  /from ['"]@\/lib\/supabase\/client['"]/,
  'Navbar must not statically import the Supabase SDK.',
);
assert.match(
  siteNavbar,
  /import\(['"]@\/lib\/supabase\/client['"]\)/,
  'Navbar must load Supabase dynamically.',
);
assert.doesNotMatch(
  siteNavbar,
  /from ['"]@\/components\/pwa-install-button['"]/,
  'Navbar must not statically import the PWA guide.',
);
assert.match(
  siteNavbar,
  /dynamic\([\s\S]*pwa-install-button/,
  'PWA guide must be loaded on demand.',
);
assert.match(
  menuIcon,
  /menu-icon__line--top[\s\S]*rotate-45[\s\S]*duration-100 ease-out/,
  'Menu icon must use the 100ms CSS rotation transition.',
);
assert.match(
  responsiveStyles,
  /prefers-reduced-motion: reduce/,
  'Public navigation CSS must respect reduced-motion preferences.',
);

console.log(
  '[PERFORMANCE_QA] image optimization, parallel data paths, tenant access aggregation and CRM database aggregates passed',
);
