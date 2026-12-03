import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const workflow = readFileSync('.github/workflows/isolated-e2e.yml', 'utf8');
const runner = readFileSync('scripts/e2e/booking-tenant-isolation.mjs', 'utf8');
const mfaRunner = readFileSync('scripts/e2e/customer-mfa-assurance.mjs', 'utf8');
const loginPage = readFileSync('app/login/page.tsx', 'utf8');
const siteNavbar = readFileSync('components/site-navbar.tsx', 'utf8');
const onboardingPage = readFileSync('app/onboarding/page.tsx', 'utf8');
const portugueseCopy = readFileSync('app/locales/pt.ts', 'utf8');
const englishCopy = readFileSync('app/locales/en.ts', 'utf8');
const supabaseConfig = readFileSync('supabase/config.toml', 'utf8');
const planEnumMigration = readFileSync('supabase/migrations/20260815194400_create_subscription_plan_enum.sql', 'utf8');
const professionalUserIdMigration = readFileSync('supabase/migrations/20260821122900_add_professional_user_id.sql', 'utf8');
const marketingPolicyMigration = readFileSync('supabase/migrations/20260902000000_marketing_campaigns.sql', 'utf8');
const functionHardeningMigration = readFileSync('supabase/migrations/20261013141420_harden_public_security_definer_privileges.sql', 'utf8');
const newUserHardeningMigration = readFileSync('supabase/migrations/20261103120052_harden_new_user_trigger.sql', 'utf8');
const internalTableGrantsMigration = readFileSync('supabase/migrations/20261101233354_revoke_internal_table_client_grants.sql', 'utf8');
const notificationSubscriptionsMigration = readFileSync('supabase/migrations/20261103012253_create_notification_subscriptions.sql', 'utf8');
const appointmentClientRelationshipMigration = readFileSync('supabase/migrations/20261130100000_fix_appointments_client_relation_and_shop_read_grant.sql', 'utf8');
const appointmentApi = readFileSync('app/api/appointments/route.ts', 'utf8');
const calendarFeedApi = readFileSync('app/api/calendar/feed/route.ts', 'utf8');
const bookingAvailabilityApi = readFileSync('app/api/barbershops/[barbershopId]/booking-availability/route.ts', 'utf8');
const analyticsApi = readFileSync('app/api/analytics/route.ts', 'utf8');
const serviceRoleUsersPrivileges = readFileSync('supabase/migrations/20261123100000_restore_service_role_users_privileges.sql', 'utf8');
const serviceRolePublicSchemaPrivileges = readFileSync('supabase/migrations/20261123102000_restore_service_role_public_schema_privileges.sql', 'utf8');

assert.match(workflow, /workflow_dispatch:/, 'E2E workflow must be manually runnable.');
assert.match(workflow, /pnpm exec supabase start --exclude/, 'E2E workflow must start its own local Supabase stack.');
assert.match(workflow, /pnpm exec supabase status -o env/, 'E2E workflow must source local Supabase credentials.');
assert.match(workflow, /runs-on: ubuntu-24\.04/, 'E2E browser runner must use a Playwright-supported Ubuntu image.');
assert.match(workflow, /pnpm add --save-dev playwright@1\.56\.1/, 'E2E workflow must install Playwright through pnpm and update its temporary lockfile.');
assert.doesNotMatch(workflow, /pnpm config set frozen-lockfile|--lockfile=false|--no-frozen-lockfile/, 'E2E workflow must use pnpm default lockfile behaviour.');
assert.match(workflow, /pnpm exec playwright install --with-deps chromium/, 'E2E workflow must install Chromium with the pnpm-managed Playwright CLI.');
assert.match(workflow, /pnpm build[\s\S]*pnpm start/, 'Authenticated E2E must build and start the production server, not dev HMR.');
assert.doesNotMatch(workflow, /pnpm dev/, 'E2E must not depend on the development HMR WebSocket.');
assert.doesNotMatch(workflow, /npm install --no-save|npx playwright/, 'E2E workflow must not mix npm/npx installs into pnpm node_modules.');
assert.match(workflow, /pnpm exec supabase stop --no-backup/, 'E2E workflow must discard its local stack.');
assert.match(workflow, /--exclude studio,mailpit,logflare,supavisor,edge-runtime,vector/, 'E2E workflow must use current Supabase container names.');
assert.match(workflow, /port = 55432/, 'E2E must use an isolated local database port.');
assert.match(workflow, /shadow_port = 55430/, 'E2E must use an isolated shadow database port.');
assert.ok(!supabaseConfig.includes('[local_smtp]'), 'Supabase config must not use the removed local_smtp section.');
assert.ok(supabaseConfig.includes('additional_redirect_urls = ["http://127.0.0.1:3000"]'), 'Local Supabase redirects must match the HTTP loopback app origin.');
assert.match(planEnumMigration, /pg_catalog\.pg_type/, 'The plan enum migration must detect an existing type.');
assert.match(planEnumMigration, /CREATE TYPE public\.subscription_plan AS ENUM/, 'The plan enum migration must create the enum for fresh databases.');
assert.match(planEnumMigration, /'free'.*'pro'.*'enterprise'/s, 'The plan enum must include every supported plan.');
assert.match(professionalUserIdMigration, /ADD COLUMN IF NOT EXISTS user_id uuid/, 'The professional user link must exist before team seat migrations use it.');
assert.match(marketingPolicyMigration, /from pg_policies/, 'Campaign policy migrations must tolerate existing policies.');
assert.match(marketingPolicyMigration, /if not exists[\s\S]*marketing_campaigns_staff_read/, 'Campaign read policy must be idempotent.');
assert.match(functionHardeningMigration, /pg_catalog\.to_regprocedure/, 'Function hardening must tolerate functions created by later migrations.');
assert.match(functionHardeningMigration, /public\.create_professional_with_quota\(uuid, uuid, text, numeric, boolean\)/, 'Professional quota RPC must remain in the hardened function set.');
assert.match(functionHardeningMigration, /REVOKE ALL ON FUNCTION %s FROM public, anon, authenticated/, 'Client roles must remain unable to invoke the protected RPCs.');
assert.match(functionHardeningMigration, /ALTER FUNCTION %s SET search_path = public/, 'Security-definer functions must keep a fixed search path.');
assert.match(functionHardeningMigration, /GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role/, 'Authenticated helper RPCs must retain their intended grants when present.');
assert.match(newUserHardeningMigration, /REVOKE ALL ON FUNCTION public\.handle_new_user\(\)/, 'New Auth trigger function must be hardened after creation.');
assert.match(newUserHardeningMigration, /SET search_path = public/, 'New Auth trigger function must use a fixed search path.');
assert.match(internalTableGrantsMigration, /pg_catalog\.to_regclass/, 'Internal table grants must tolerate optional tables in clean migration replays.');
assert.match(internalTableGrantsMigration, /REVOKE ALL ON TABLE public\.%I FROM public, anon, authenticated/, 'Existing internal tables must remain inaccessible to client roles.');
assert.match(internalTableGrantsMigration, /GRANT ALL ON TABLE public\.%I TO service_role/, 'Trusted server workers must retain internal table access.');
assert.match(notificationSubscriptionsMigration, /CREATE TABLE IF NOT EXISTS public\.notification_subscriptions/, 'Web push subscriptions must be created by the migration history.');
assert.match(notificationSubscriptionsMigration, /REFERENCES auth\.users\(id\) ON DELETE CASCADE/, 'Web push subscriptions must be scoped to their Auth user.');
assert.match(serviceRoleUsersPrivileges, /GRANT ALL PRIVILEGES ON TABLE public\.users TO service_role/, 'Synthetic Auth fixtures and trusted app routes must be able to manage user profiles.');
assert.match(serviceRolePublicSchemaPrivileges, /GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role/, 'Server-side API routes must retain service-role access to tenant data tables.');
assert.ok(appointmentClientRelationshipMigration.includes('ALTER TABLE public.appointments DROP CONSTRAINT %I'), 'Appointment client relationship migration must remove duplicate foreign keys before rebuilding the canonical relationship.');
assert.ok(
  appointmentClientRelationshipMigration.includes('ADD CONSTRAINT fk_appointments_user') &&
    appointmentClientRelationshipMigration.includes('REFERENCES public.users(id)') &&
    appointmentClientRelationshipMigration.includes('ON DELETE RESTRICT'),
  'Appointments must expose one canonical, history-preserving client relationship.',
);
assert.ok(appointmentClientRelationshipMigration.includes('GRANT SELECT ON TABLE public.shops TO anon, authenticated'), 'Public marketplace SELECT policies must have matching Data API table privileges.');
for (const [label, source] of [
  ['appointment agenda', appointmentApi],
  ['calendar feed', calendarFeedApi],
  ['booking availability', bookingAvailabilityApi],
  ['analytics', analyticsApi],
]) {
  assert.ok(source.includes('users!fk_appointments_user('), label + ' must select the customer through the canonical appointment FK.');
}


assert.match(runner, /width: 320[\s\S]*width: 375[\s\S]*width: 390[\s\S]*width: 430[\s\S]*width: 844/, 'E2E must cover small, standard, large and landscape mobile viewports.');
assert.ok(runner.includes('Create public waitlist entry') && runner.includes('Duplicate waitlist entry') && runner.includes('Cross-tenant waitlist update'), 'E2E must cover waitlist creation, duplicate prevention and tenant isolation.');
assert.ok(runner.includes('Overlapping public booking conflict') && runner.includes('Cancel recurring appointment series'), 'E2E must cover booking conflicts and recurring-series cancellation.');
assert.ok(runner.includes("page.locator('#shop-name').fill") && runner.includes("page.locator('form input#first-service-name')") && runner.includes("page.locator('#tags').fill"), 'E2E must complete the actual multi-step onboarding UI in the browser.');
assert.ok(runner.includes('Customer portal Supabase Auth OTP verification') && runner.includes('admin.auth.admin.generateLink') && runner.includes('/api/customer-portal/session') && runner.includes('Customer portal reschedules own appointment') && runner.includes('Customer portal cancels own appointment'), 'E2E must cover Auth-backed customer OTP, portal-session creation and booking lifecycle.');
assert.ok(runner.includes('locationDraftSavePromise') && runner.includes('serviceDraftSavePromise') && runner.includes("page.reload({ waitUntil: 'domcontentloaded' })") && runner.includes("persistedDraft.draft?.address") && runner.includes("savedServiceDraft.draft?.firstServiceName"), 'E2E must verify onboarding draft writes and persistence across reloads.');
assert.ok(runner.includes('staff-tenant-b') && runner.includes('staffBCrossTenantActivity') && runner.includes('staffACrossTenantActivity'), 'E2E must use staff sessions from both isolated tenants.');
assert.ok(runner.includes('subscribePrivateBroadcast') && runner.includes('barbershop:\' + shopA.id + \':appointments'), 'E2E must subscribe to private tenant appointment Broadcast topics.');
assert.ok(runner.includes('anonymousAvailabilityA') && runner.includes("['changedAt', 'id']") && runner.includes('Supabase’s internal message id'), 'E2E must verify anonymous availability exposes only the changedAt payload plus the Supabase transport message id.');
assert.ok(runner.includes('const realtimeAnonymousA = await createRealtimeClient();') && runner.includes('const realtimeAnonymousB = await createRealtimeClient();'), 'E2E must isolate anonymous subscriptions per tenant so a multi-topic client cannot mask tenant delivery.');
assert.ok(runner.includes('activePublicShopsError') && runner.includes('is_active === true'), 'E2E must prove both tenants have an active public shop before subscribing to anonymous availability.');
assert.ok(runner.includes('readLocalRealtimeMessages') && runner.includes('FROM realtime.messages') && runner.includes('E2E_PUBLIC_AVAILABILITY_CHANNELS'), 'E2E must inspect local realtime.messages and assert the stored visibility mode for availability broadcasts.');
assert.ok(runner.includes('subscribePublicBroadcast') && runner.includes('config: { private: false }'), 'Anonymous visitors must subscribe to a public availability Broadcast without an Auth identity.');
assert.ok(runner.includes('availabilityMessage.private') && runner.includes('private,\n        false'), 'E2E must prove that both server availability invalidations are published as public messages.');
assert.ok(runner.includes('Anonymous Tenant B availability broadcast') && runner.includes('Anonymous Tenant A availability broadcast'), 'E2E must verify anonymous delivery for both independent tenant topics.');
assert.doesNotMatch(runner, /readLocalAvailabilityAuthorization|E2E_PUBLIC_AVAILABILITY_RLS/, 'Anonymous public channels must not rely on private-channel RLS diagnostics.');
assert.ok(runner.includes("'--local'") && runner.includes("'supabase', 'db', 'query'") && runner.includes('FROM realtime.messages'), 'Realtime diagnostics must query only the disposable local database.');
assert.ok(runner.includes('const sql = ') && runner.includes('SELECT topic, event, private, count(*)::int AS message_count'), 'Realtime diagnostics must remain a SELECT-only query.');
assert.ok(runner.includes('must never expose booking or customer information'), 'E2E must assert that public availability never exposes appointment or customer fields.');
assert.ok(runner.includes('customerAppointmentEvents') && runner.includes('Authenticated customer without staff permissions'), 'E2E must exercise a customer identity against the private staff appointment channel.');
assert.ok(runner.includes('waitForRealtimeDenial') && runner.includes('customerAppointmentEvents'), 'E2E must prove a customer identity receives terminal authorization denial instead of subscribing to staff appointment channels.');
assert.ok(runner.includes('staffAAppointmentEvents') && runner.includes('staffBAppointmentEvents'), 'E2E must prove staff with agenda permission can join their own tenant appointment channel.');
assert.ok(runner.includes('staffACrossTenantStatus') && runner.includes('staffBCrossTenantStatus'), 'E2E must prove barbers cannot join appointment channels belonging to other tenants.');
assert.ok(runner.includes('waitForRealtimeDenial') && runner.includes("status,\n    'CHANNEL_ERROR'"), 'E2E must require an explicit CHANNEL_ERROR; timeout or closed socket cannot count as authorization denial.');
assert.ok(runner.includes('reconnectedOwnerATab2') && runner.includes('removeChannel(ownerASecondTabEvents.channel)'), 'E2E must test channel teardown and resubscription after a disconnect.');
assert.ok(runner.includes('auth.mfa.enroll') && runner.includes('auth.mfa.challenge') && runner.includes('auth.mfa.verify'), 'E2E must enrol and verify a real synthetic TOTP factor.');
assert.ok(runner.includes("currentLevel, 'aal1'") && runner.includes("nextLevel, 'aal2'") && runner.includes("currentLevel, 'aal2'"), 'E2E must cover both AAL1 and AAL2 assurance levels.');
assert.ok(runner.includes('AAL1 PostgREST reads must be blocked') && runner.includes('AAL2 PostgREST reads must succeed'), 'E2E must validate the AAL2 restrictive RLS policy through PostgREST.');
assert.ok(runner.includes('MFA_REQUIRED') && runner.includes('auth_assurance_level') && runner.includes("storedSession?.auth_assurance_level, 'aal2'"), 'E2E must reject AAL1 portal sessions and persist AAL2 assurance.');

assert.ok(runner.includes('Rejeitar opcionais') && runner.includes('dismissCookieConsent'), 'E2E must dismiss the cookie-consent overlay before interacting with onboarding forms.');
assert.match(runner, /assertLoopbackUrl/, 'E2E runner must reject remote targets.');
assert.match(runner, /127\.0\.0\.1/, 'E2E runner must enforce loopback-only services.');
assert.match(runner, /auth\.admin\.createUser/, 'E2E fixtures must be synthetic Auth users.');
assert.match(runner, /auth\.admin\.deleteUser/, 'E2E fixtures must be deleted afterwards.');
assert.match(runner, /SUPABASE_SERVICE_ROLE_KEY/, 'Service role must be read only by the Node test runner.');
assert.match(runner, /\/api\/team\/invite/, 'E2E must exercise the invite API.');
assert.match(runner, /Continuar com convite/, 'E2E must accept invitations in the browser UI.');
assert.match(runner, /\/api\/auth\/login/, 'E2E must verify the real authenticated login API response.');
assert.match(runner, /form\[data-testid="login-form"\]\[data-login-ready="true"\]/, 'E2E must wait for login form hydration before submitting credentials.');
assert.match(loginPage, /data-login-ready=\{isClientReady \? 'true' : 'false'\}/, 'Login form must expose its hydration readiness state.');
assert.match(loginPage, /disabled=\{isSubmitting \|\| !isClientReady\}/, 'Login submission must remain disabled until the client event handlers are hydrated.');
assert.match(siteNavbar, /nav\.myBookings[\s\S]*?href: '\/my-bookings'/, 'Guests must have a direct customer bookings entry in the public navigation.');
assert.match(siteNavbar, /nav\.professionalAccess[\s\S]*?href: '\/login'/, 'Professional access must be labelled and lead to the professional sign-in page.');
assert.match(loginPage, /href="\/my-bookings"/, 'The professional login and registration page must offer a customer bookings route.');
assert.match(onboardingPage, /href="\/my-bookings"/, 'The professional onboarding must offer a route back to customer bookings.');
assert.match(onboardingPage, /id="first-service-duration"[\s\S]{0,250}step="1"/, 'Onboarding duration accepts integer minute values from 1 to 1440 without an offset step mismatch.');
assert.match(portugueseCopy, /myBookings: 'As minhas marcações'[\s\S]*professionalAccess: 'Acesso profissional'/, 'Portuguese navigation must distinguish customer and professional access.');
assert.match(englishCopy, /myBookings: 'My bookings'[\s\S]*professionalAccess: 'Professional access'/, 'English navigation must distinguish customer and professional access.');
assert.match(runner, /window\.location\.pathname === '\/onboarding'[\s\S]*waitForFunction/, 'E2E must wait for client-side App Router transitions without requiring a full document load.');
assert.match(runner, /E2E_PAGE_ERROR/, 'E2E must surface uncaught browser errors in the action log.');
assert.match(runner, /E2E_LOGIN_FORM_DIAGNOSTIC/, 'E2E must emit login-route diagnostics when hydration fails.');
assert.match(runner, /E2E_BROWSER_CONSOLE_ERROR/, 'E2E must surface browser console errors.');
assert.match(runner, /\/api\/bookings/, 'E2E must exercise public booking.');
assert.match(runner, /\/api\/appointments\/.*\/activity/, 'E2E must exercise tenant-scoped appointment activity.');
assert.match(runner, /\/api\/appointments\/.*\/reschedule/, 'E2E must exercise rescheduling.');
assert.match(runner, /\/api\/appointments\/.*\/complete/, 'E2E must exercise completion.');
assert.doesNotMatch(runner, /https:\/\/barbers\.silentra\.me/i, 'E2E must never target production.');
assert.doesNotMatch(runner, /page\.evaluate\([^]*SUPABASE_SERVICE_ROLE_KEY/, 'Service-role credentials must never be exposed in browser JavaScript.');

assert.ok(mfaRunner.includes("auth.mfa.enroll({") && mfaRunner.includes("auth.mfa.challenge({") && mfaRunner.includes("auth.mfa.verify({"), 'MFA E2E must enroll, challenge and verify a real synthetic TOTP factor.');
assert.ok(mfaRunner.includes("currentLevel, 'aal1'") && mfaRunner.includes("nextLevel, 'aal2'"), 'MFA E2E must obtain a fresh AAL1 session after a factor is verified.');
assert.ok(mfaRunner.includes("createPortalSessionRequest(403, 'MFA_REQUIRED')"), 'MFA E2E must verify that the private portal endpoint rejects AAL1.');
assert.ok(mfaRunner.includes('postgrestRows') && mfaRunner.includes("length,\n    0"), 'MFA E2E must prove that RLS hides the authenticated profile at AAL1.');
assert.ok(mfaRunner.includes("currentLevel, 'aal2'") && mfaRunner.includes("createPortalSessionRequest(200, null)"), 'MFA E2E must verify AAL2 access and successful portal session creation.');
assert.ok(mfaRunner.includes('MFA_E2E_CLEANUP_FAILED') && mfaRunner.includes('admin.auth.admin.deleteUser'), 'MFA E2E must clean up all synthetic identities and fail on cleanup errors.');
assert.ok(mfaRunner.includes('/api/customer-portal/security/revoke-sessions') && mfaRunner.includes('revokePortalSessionsRequest'), 'MFA E2E must exercise authenticated revocation of customer portal sessions.');
assert.ok(mfaRunner.includes('portalSessionsRevoked') && mfaRunner.includes('remainingSessions'), 'MFA E2E must verify that the customer session-revocation endpoint removes all linked portal sessions.');

console.log('Isolated authenticated E2E safety contracts passed.');
