import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const workflow = readFileSync('.github/workflows/isolated-e2e.yml', 'utf8');
const runner = readFileSync('scripts/e2e/booking-tenant-isolation.mjs', 'utf8');
const mfaRunner = readFileSync(
  'scripts/e2e/customer-mfa-assurance.mjs',
  'utf8',
);
const platformAdminRunner = readFileSync(
  'scripts/e2e/platform-admin-operations.mjs',
  'utf8',
);
const loginPage = readFileSync('app/login/page.tsx', 'utf8');
const siteNavbar = readFileSync('components/site-navbar.tsx', 'utf8');
const onboardingPage = readFileSync('app/onboarding/page.tsx', 'utf8');
const portugueseCopy = readFileSync('app/locales/pt.ts', 'utf8');
const englishCopy = readFileSync('app/locales/en.ts', 'utf8');
const supabaseConfig = readFileSync('supabase/config.toml', 'utf8');
const planEnumMigration = readFileSync(
  'supabase/migrations/20260815194400_create_subscription_plan_enum.sql',
  'utf8',
);
const professionalUserIdMigration = readFileSync(
  'supabase/migrations/20260821122900_add_professional_user_id.sql',
  'utf8',
);
const marketingPolicyMigration = readFileSync(
  'supabase/migrations/20260902000000_marketing_campaigns.sql',
  'utf8',
);
const functionHardeningMigration = readFileSync(
  'supabase/migrations/20261013141420_harden_public_security_definer_privileges.sql',
  'utf8',
);
const newUserHardeningMigration = readFileSync(
  'supabase/migrations/20261103120052_harden_new_user_trigger.sql',
  'utf8',
);
const internalTableGrantsMigration = readFileSync(
  'supabase/migrations/20261101233354_revoke_internal_table_client_grants.sql',
  'utf8',
);
const notificationSubscriptionsMigration = readFileSync(
  'supabase/migrations/20261103012253_create_notification_subscriptions.sql',
  'utf8',
);
const appointmentClientRelationshipMigration = readFileSync(
  'supabase/migrations/20261130100000_fix_appointments_client_relation_and_shop_read_grant.sql',
  'utf8',
);
const appointmentApi = readFileSync('app/api/appointments/route.ts', 'utf8');
const calendarFeedApi = readFileSync('app/api/calendar/feed/route.ts', 'utf8');
const bookingAvailabilityApi = readFileSync(
  'app/api/barbershops/[barbershopId]/booking-availability/route.ts',
  'utf8',
);
const analyticsApi = readFileSync('app/api/analytics/route.ts', 'utf8');
const serviceRoleUsersPrivileges = readFileSync(
  'supabase/migrations/20261123100000_restore_service_role_users_privileges.sql',
  'utf8',
);
const serviceRolePublicSchemaPrivileges = readFileSync(
  'supabase/migrations/20261123102000_restore_service_role_public_schema_privileges.sql',
  'utf8',
);

assert.match(
  workflow,
  /workflow_dispatch:/,
  'E2E workflow must be manually runnable.',
);
assert.match(
  workflow,
  /pnpm exec supabase start --exclude/,
  'E2E workflow must start its own local Supabase stack.',
);
assert.match(
  workflow,
  /pnpm exec supabase status -o env/,
  'E2E workflow must source local Supabase credentials.',
);
assert.match(
  workflow,
  /runs-on: ubuntu-24\.04/,
  'E2E browser runner must use a Playwright-supported Ubuntu image.',
);
assert.match(
  workflow,
  /NEXT_PUBLIC_HCAPTCHA_SITE_KEY: 10000000-ffff-ffff-ffff-000000000001/,
  'E2E must use the official hCaptcha test sitekey only in its isolated job.',
);
assert.match(
  workflow,
  /HCAPTCHA_SECRET_KEY: 0x0000000000000000000000000000000000000000/,
  'E2E must use the matching official hCaptcha test secret for local Supabase.',
);
assert.match(
  workflow,
  /config = replaceSection\(config, '\[auth\.captcha\]\\n', '\\n\[auth\.email\]'/,
  'Only the disposable E2E Supabase config may patch the CAPTCHA section.',
);
assert.match(
  workflow,
  /return section\.replace\(\/\^enabled = true\$\/m, 'enabled = false'\)/,
  'Only the disposable E2E Supabase config may disable external CAPTCHA verification.',
);
assert.match(
  workflow,
  /fs\.writeFileSync\(path, config\)/,
  'The patched Supabase config must be written only inside the isolated E2E job.',
);
assert.match(
  workflow,
  /const redirectBaseline = 'additional_redirect_urls = \["http:\/\/127\.0\.0\.1:3000"\]'/,
  'E2E must preserve the committed loopback redirect baseline before adding Worker-only redirects.',
);
assert.match(
  workflow,
  /additional_redirect_urls = \["http:\/\/127\.0\.0\.1:3000", "http:\/\/127\.0\.0\.1:8787"\]/,
  'Only the disposable E2E config may allow the local Worker origin.',
);
assert.match(
  supabaseConfig,
  /\[auth\.captcha\][\s\S]*?enabled = true/,
  'The repository local Supabase config must keep CAPTCHA enabled by default.',
);
assert.match(
  runner,
  /E2E_HCAPTCHA_WIDGET_MOCK_HIT/,
  'The browser journey must exercise the login widget callback before submitting credentials.',
);

assert.match(
  workflow,
  /pnpm add --save-dev playwright@1\.56\.1/,
  'E2E workflow must install Playwright through pnpm and update its temporary lockfile.',
);
assert.doesNotMatch(
  workflow,
  /pnpm config set frozen-lockfile|--lockfile=false|--no-frozen-lockfile/,
  'E2E workflow must use pnpm default lockfile behaviour.',
);
assert.match(
  workflow,
  /pnpm exec playwright install chromium/,
  'E2E workflow must install Chromium with the pnpm-managed Playwright CLI without requiring a global apt repository refresh.',
);
assert.match(
  workflow,
  /pnpm build[\s\S]*pnpm start/,
  'Authenticated E2E must build and start the production server, not dev HMR.',
);
assert.doesNotMatch(
  workflow,
  /pnpm dev/,
  'E2E must not depend on the development HMR WebSocket.',
);
assert.doesNotMatch(
  workflow,
  /npm install --no-save|npx playwright/,
  'E2E workflow must not mix npm/npx installs into pnpm node_modules.',
);
assert.match(
  workflow,
  /pnpm exec supabase stop --no-backup/,
  'E2E workflow must discard its local stack.',
);

assert.match(
  workflow,
  /SILENTRA_PLATFORM_ADMIN_EMAIL: e2e-platform-admin@e2e\.invalid/,
  'Only the disposable E2E workflow may allowlist the synthetic platform admin.',
);
assert.match(
  workflow,
  /node scripts\/e2e\/platform-admin-operations\.mjs/,
  'The isolated E2E workflow must execute real platform-admin plan and provisioning journeys.',
);
assert.match(
  platformAdminRunner,
  /e2e-platform-admin@e2e\.invalid/,
  'The Admin E2E runner must reject any non-synthetic platform-admin identity.',
);
assert.match(
  platformAdminRunner,
  /assertLoopbackUrl/,
  'The Admin E2E runner must reject remote application or Supabase targets.',
);
assert.match(
  platformAdminRunner,
  /api\/silentra-admin\/provisioning/,
  'The Admin E2E runner must exercise assisted tenant provisioning through the real API and RPC.',
);
assert.match(
  platformAdminRunner,
  /delete_barbershop_after_verification/,
  'The Admin E2E runner must clean up through the verified tenant purge path.',
);
assert.match(
  platformAdminRunner,
  /auth\.admin\.deleteUser/,
  'The Admin E2E runner must remove its synthetic Auth users.',
);

assert.match(
  workflow,
  /--exclude studio,mailpit,logflare,supavisor,edge-runtime,vector/,
  'E2E workflow must use current Supabase container names.',
);
assert.match(
  workflow,
  /port = 56433/,
  'E2E must use an isolated local database port.',
);
assert.match(
  workflow,
  /shadow_port = 56431/,
  'E2E must use an isolated shadow database port.',
);
assert.ok(
  !supabaseConfig.includes('[local_smtp]'),
  'Supabase config must not use the removed local_smtp section.',
);
assert.ok(
  supabaseConfig.includes(
    'additional_redirect_urls = ["http://127.0.0.1:3000"]',
  ),
  'Local Supabase redirects must match the HTTP loopback app origin.',
);
assert.match(
  planEnumMigration,
  /pg_catalog\.pg_type/,
  'The plan enum migration must detect an existing type.',
);
assert.match(
  planEnumMigration,
  /CREATE TYPE public\.subscription_plan AS ENUM/,
  'The plan enum migration must create the enum for fresh databases.',
);
assert.match(
  planEnumMigration,
  /'free'.*'pro'.*'enterprise'/s,
  'The plan enum must include every supported plan.',
);
assert.match(
  professionalUserIdMigration,
  /ADD COLUMN IF NOT EXISTS user_id uuid/,
  'The professional user link must exist before team seat migrations use it.',
);
assert.match(
  marketingPolicyMigration,
  /from pg_policies/,
  'Campaign policy migrations must tolerate existing policies.',
);
assert.match(
  marketingPolicyMigration,
  /if not exists[\s\S]*marketing_campaigns_staff_read/,
  'Campaign read policy must be idempotent.',
);
assert.match(
  functionHardeningMigration,
  /pg_catalog\.to_regprocedure/,
  'Function hardening must tolerate functions created by later migrations.',
);
assert.match(
  functionHardeningMigration,
  /public\.create_professional_with_quota\(uuid, uuid, text, numeric, boolean\)/,
  'Professional quota RPC must remain in the hardened function set.',
);
assert.match(
  functionHardeningMigration,
  /REVOKE ALL ON FUNCTION %s FROM public, anon, authenticated/,
  'Client roles must remain unable to invoke the protected RPCs.',
);
assert.match(
  functionHardeningMigration,
  /ALTER FUNCTION %s SET search_path = public/,
  'Security-definer functions must keep a fixed search path.',
);
assert.match(
  functionHardeningMigration,
  /GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role/,
  'Authenticated helper RPCs must retain their intended grants when present.',
);
assert.match(
  newUserHardeningMigration,
  /REVOKE ALL ON FUNCTION public\.handle_new_user\(\)/,
  'New Auth trigger function must be hardened after creation.',
);
assert.match(
  newUserHardeningMigration,
  /SET search_path = public/,
  'New Auth trigger function must use a fixed search path.',
);
assert.match(
  internalTableGrantsMigration,
  /pg_catalog\.to_regclass/,
  'Internal table grants must tolerate optional tables in clean migration replays.',
);
assert.match(
  internalTableGrantsMigration,
  /REVOKE ALL ON TABLE public\.%I FROM public, anon, authenticated/,
  'Existing internal tables must remain inaccessible to client roles.',
);
assert.match(
  internalTableGrantsMigration,
  /GRANT ALL ON TABLE public\.%I TO service_role/,
  'Trusted server workers must retain internal table access.',
);
assert.match(
  notificationSubscriptionsMigration,
  /CREATE TABLE IF NOT EXISTS public\.notification_subscriptions/,
  'Web push subscriptions must be created by the migration history.',
);
assert.match(
  notificationSubscriptionsMigration,
  /REFERENCES auth\.users\(id\) ON DELETE CASCADE/,
  'Web push subscriptions must be scoped to their Auth user.',
);
assert.match(
  serviceRoleUsersPrivileges,
  /GRANT ALL PRIVILEGES ON TABLE public\.users TO service_role/,
  'Synthetic Auth fixtures and trusted app routes must be able to manage user profiles.',
);
assert.match(
  serviceRolePublicSchemaPrivileges,
  /GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role/,
  'Server-side API routes must retain service-role access to tenant data tables.',
);
assert.ok(
  appointmentClientRelationshipMigration.includes(
    'ALTER TABLE public.appointments DROP CONSTRAINT %I',
  ),
  'Appointment client relationship migration must remove duplicate foreign keys before rebuilding the canonical relationship.',
);
assert.ok(
  appointmentClientRelationshipMigration.includes(
    'ADD CONSTRAINT fk_appointments_user',
  ) &&
    appointmentClientRelationshipMigration.includes(
      'REFERENCES public.users(id)',
    ) &&
    appointmentClientRelationshipMigration.includes('ON DELETE RESTRICT'),
  'Appointments must expose one canonical, history-preserving client relationship.',
);
assert.ok(
  appointmentClientRelationshipMigration.includes(
    'GRANT SELECT ON TABLE public.shops TO anon, authenticated',
  ),
  'Public marketplace SELECT policies must have matching Data API table privileges.',
);
for (const [label, source] of [
  ['appointment agenda', appointmentApi],
  ['calendar feed', calendarFeedApi],
  ['booking availability', bookingAvailabilityApi],
  ['analytics', analyticsApi],
]) {
  assert.ok(
    source.includes('users!fk_appointments_user('),
    label + ' must select the customer through the canonical appointment FK.',
  );
}

assert.match(
  runner,
  /width: 320[\s\S]*width: 375[\s\S]*width: 390[\s\S]*width: 430[\s\S]*width: 844/,
  'E2E must cover small, standard, large and landscape mobile viewports.',
);
assert.ok(
  runner.includes(
    'Realtime delivers private appointment events only within each tenant',
  ),
  'E2E must exercise private tenant broadcasts and anonymous timestamp-only availability invalidations.',
);
assert.ok(
  runner.includes('Create public waitlist entry') &&
    runner.includes('Duplicate waitlist entry') &&
    runner.includes('Cross-tenant waitlist update'),
  'E2E must cover waitlist creation, duplicate prevention and tenant isolation.',
);
assert.ok(
  runner.includes('Overlapping public booking conflict') &&
    runner.includes('Cancel recurring appointment series'),
  'E2E must cover booking conflicts and recurring-series cancellation.',
);
assert.ok(
  /page\.locator\('#shop-name'\)\.fill/.test(runner) &&
    /page\s*\.locator\('form'\)\s*\.filter\(\{\s*has:\s*page\.locator\('#first-service-name'\)\s*\}\)/.test(
      runner,
    ) &&
    /serviceForm\.locator\('input#first-service-name'\)/.test(runner) &&
    /serviceNameInput\.evaluate\(\(input\)\s*=>\s*input\.type\),\s*'text'/.test(
      runner,
    ) &&
    /serviceForm\.locator\('input\[type="number"\]'\)/.test(runner) &&
    /serviceNumericInputs\.nth\(0\)/.test(runner) &&
    /serviceNumericInputs\.nth\(1\)/.test(runner) &&
    /page\.locator\('#tags'\)\.fill/.test(runner),
  'E2E must complete the actual multi-step onboarding UI in the browser using explicitly scoped service fields.',
);
assert.ok(
  runner.includes('Customer portal Supabase Auth OTP verification') &&
    runner.includes('admin.auth.admin.generateLink') &&
    runner.includes('/api/customer-portal/session') &&
    runner.includes('Customer portal reschedules own appointment') &&
    runner.includes('Customer portal cancels own appointment'),
  'E2E must cover Auth-backed customer OTP, portal-session creation and booking lifecycle.',
);
assert.ok(
  runner.includes('locationDraftSavePromise') &&
    runner.includes('serviceDraftSavePromise') &&
    runner.includes("page.reload({ waitUntil: 'domcontentloaded' })") &&
    runner.includes('persistedDraft.draft?.address') &&
    runner.includes('savedServiceDraft.draft?.firstServiceName') &&
    runner.includes('main[data-draft-ready="true"]') &&
    runner.includes('const restoredServiceDraft = {') &&
    runner.includes('Abandoning onboarding must resume at the persisted service step.') &&
    runner.includes('E2E_ONBOARDING_SERVICE_DRAFT_RESTORED') &&
    runner.includes('E2E_ONBOARDING_CLOSED_SCHEDULE_REJECTED'),
  'E2E must verify onboarding draft writes and restoration of the exact saved step.',
);
assert.ok(
  runner.includes('staff-tenant-b') &&
    runner.includes('staffBCrossTenantActivity') &&
    runner.includes('staffACrossTenantActivity'),
  'E2E must use staff sessions from both isolated tenants.',
);
assert.ok(
  runner.includes('Rejeitar opcionais') &&
    runner.includes('dismissCookieConsent'),
  'E2E must dismiss the cookie-consent overlay before interacting with onboarding forms.',
);
assert.match(
  runner,
  /assertLoopbackUrl/,
  'E2E runner must reject remote targets.',
);
assert.match(
  runner,
  /127\.0\.0\.1/,
  'E2E runner must enforce loopback-only services.',
);
assert.match(
  runner,
  /auth\.admin\.createUser/,
  'E2E fixtures must be synthetic Auth users.',
);
assert.match(
  runner,
  /auth\.admin\.deleteUser/,
  'E2E fixtures must be deleted afterwards.',
);
assert.match(
  runner,
  /Public booking infers a single default location/,
  'E2E must verify implicit selection while exactly one location exists.',
);
assert.ok(
  runner.includes(
    'publicSupportedServiceLocationSelection.requiresLocationSelection',
  ),
  'E2E must require explicit selection for multi-location public booking.',
);
assert.match(
  runner,
  /createHmac\('sha256'/,
  'Synthetic tenant cleanup must create a valid verification hash.',
);
assert.match(
  runner,
  /delete_barbershop_after_verification/,
  'Synthetic tenants must be removed through the verified purge RPC.',
);
assert.ok(
  runner.includes('missingEmbedReferer.status,\n      200'),
  'A privacy-stripped Referer may load the embed page, while its CSP remains origin-scoped.',
);
assert.ok(
  runner.includes('missingRefererAncestors?.split(/\\s+/)'),
  'Referer-optional embeds must retain an exact frame-ancestors allowlist.',
);
assert.doesNotMatch(
  runner,
  /from\('barbershops'\)\.delete\(\)/,
  'E2E must not bypass the verified immutable-ledger purge.',
);
assert.match(
  runner,
  /SUPABASE_SERVICE_ROLE_KEY/,
  'Service role must be read only by the Node test runner.',
);
assert.match(
  runner,
  /\/api\/team\/invite/,
  'E2E must exercise the invite API.',
);
assert.match(
  runner,
  /Continuar com convite/,
  'E2E must accept invitations in the browser UI.',
);
assert.match(
  runner,
  /\/api\/auth\/login/,
  'E2E must verify the real authenticated login API response.',
);
assert.match(
  runner,
  /form\[data-testid="login-form"\]\[data-login-ready="true"\]/,
  'E2E must wait for login form hydration before submitting credentials.',
);
assert.match(
  loginPage,
  /data-login-ready=\{isClientReady \? 'true' : 'false'\}/,
  'Login form must expose its hydration readiness state.',
);
assert.match(
  loginPage,
  /disabled=\{\s*isSubmitting\s*\|\|\s*!isClientReady\s*\|\|\s*!captchaToken\s*\}/,
  'Login submission must remain disabled until client hydration and CAPTCHA verification are complete.',
);
assert.match(
  siteNavbar,
  /nav\.myBookings[\s\S]*?href: '\/my-bookings'/,
  'Guests must have a direct customer bookings entry in the public navigation.',
);
assert.match(
  siteNavbar,
  /nav\.professionalAccess[\s\S]*?href: '\/login'/,
  'Professional access must be labelled and lead to the professional sign-in page.',
);
assert.match(
  loginPage,
  /href="\/my-bookings"/,
  'The professional login and registration page must offer a customer bookings route.',
);
assert.match(
  onboardingPage,
  /href="\/my-bookings"/,
  'The professional onboarding must offer a route back to customer bookings.',
);
assert.match(
  onboardingPage,
  /id="first-service-duration"[\s\S]{0,250}step="1"/,
  'Onboarding duration accepts integer minute values from 1 to 1440 without an offset step mismatch.',
);
assert.match(
  portugueseCopy,
  /myBookings: 'As minhas marcações'[\s\S]*professionalAccess: 'Acesso profissional'/,
  'Portuguese navigation must distinguish customer and professional access.',
);
assert.match(
  englishCopy,
  /myBookings: 'My bookings'[\s\S]*professionalAccess: 'Professional access'/,
  'English navigation must distinguish customer and professional access.',
);
assert.match(
  runner,
  /window\.location\.pathname === '\/onboarding'[\s\S]*waitForFunction/,
  'E2E must wait for client-side App Router transitions without requiring a full document load.',
);
assert.match(
  runner,
  /E2E_PAGE_ERROR/,
  'E2E must surface uncaught browser errors in the action log.',
);
assert.match(
  runner,
  /E2E_LOGIN_FORM_DIAGNOSTIC/,
  'E2E must emit login-route diagnostics when hydration fails.',
);
assert.match(
  runner,
  /E2E_BROWSER_CONSOLE_ERROR/,
  'E2E must surface browser console errors.',
);
assert.match(runner, /\/api\/bookings/, 'E2E must exercise public booking.');
assert.ok(
  runner.includes('.update({ buffer_minutes: 20 })') &&
    runner.includes('Number(overrideBooking.buffer_minutes), 20'),
  'Public booking E2E must prove the atomic RPC snapshots a professional buffer override.',
);
assert.ok(
  runner.includes('.update({ buffer_minutes: 0 })') &&
    runner.includes('Number(zeroSnapshot.buffer_minutes), 0'),
  'Public booking E2E must preserve an explicit zero-minute professional override.',
);
assert.ok(
  runner.includes('.update({ buffer_minutes: null })') &&
    runner.includes('Number(inheritedBooking.buffer_minutes), 5'),
  'Public booking E2E must inherit the service buffer when the professional override is NULL.',
);
assert.match(
  runner,
  /\/api\/appointments\/.*\/activity/,
  'E2E must exercise tenant-scoped appointment activity.',
);
assert.match(
  runner,
  /\/api\/appointments\/.*\/reschedule/,
  'E2E must exercise rescheduling.',
);
assert.match(
  runner,
  /\/api\/appointments\/.*\/complete/,
  'E2E must exercise completion.',
);
assert.doesNotMatch(
  runner,
  /https:\/\/barbers\.silentra\.me/i,
  'E2E must never target production.',
);
assert.doesNotMatch(
  runner,
  /page\.evaluate\([^]*SUPABASE_SERVICE_ROLE_KEY/,
  'Service-role credentials must never be exposed in browser JavaScript.',
);

assert.ok(
  mfaRunner.includes('auth.mfa.enroll({') &&
    mfaRunner.includes('auth.mfa.challenge({') &&
    mfaRunner.includes('auth.mfa.verify({'),
  'MFA E2E must enroll, challenge and verify a real synthetic TOTP factor.',
);
assert.ok(
  mfaRunner.includes("currentLevel, 'aal1'") &&
    mfaRunner.includes("nextLevel, 'aal2'"),
  'MFA E2E must obtain a fresh AAL1 session after a factor is verified.',
);
assert.ok(
  mfaRunner.includes("createPortalSessionRequest(403, 'MFA_REQUIRED')"),
  'MFA E2E must verify that the private portal endpoint rejects AAL1.',
);
assert.ok(
  mfaRunner.includes('postgrestRows') && mfaRunner.includes('length,\n    0'),
  'MFA E2E must prove that RLS hides the authenticated profile at AAL1.',
);
assert.ok(
  mfaRunner.includes("currentLevel, 'aal2'") &&
    mfaRunner.includes('createPortalSessionRequest(200, null)'),
  'MFA E2E must verify AAL2 access and successful portal session creation.',
);
assert.ok(
  mfaRunner.includes('MFA_E2E_CLEANUP_FAILED') &&
    mfaRunner.includes('admin.auth.admin.deleteUser'),
  'MFA E2E must clean up all synthetic identities and fail on cleanup errors.',
);
assert.ok(
  mfaRunner.includes('/api/customer-portal/security/revoke-sessions') &&
    mfaRunner.includes('revokePortalSessionsRequest'),
  'MFA E2E must exercise authenticated revocation of customer portal sessions.',
);
assert.ok(
  mfaRunner.includes('portalSessionsRevoked') &&
    mfaRunner.includes('remainingSessions'),
  'MFA E2E must verify that the customer session-revocation endpoint removes all linked portal sessions.',
);

assert.ok(
  workflow.includes('Verify database-backed sitemap ISR uses persistent Worker cache'),
  'Worker E2E must exercise database-backed sitemap ISR.',
);
assert.ok(
  workflow.includes('s-maxage=3600'),
  'Worker E2E must verify the one-hour ISR cache window.',
);
assert.ok(
  workflow.includes('cmp -s /tmp/silentra-e2e-sitemap-first.xml /tmp/silentra-e2e-sitemap-second.xml'),
  'Worker E2E must verify stable cached sitemap output.',
);

console.log('Isolated authenticated E2E safety contracts passed.');
