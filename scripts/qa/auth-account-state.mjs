import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const loginRoute = read('app/api/auth/login/route.ts');
const registerRoute = read('app/api/auth/register/route.ts');
const loginPage = read('app/login/page.tsx');
const handlers = read('app/login/services/auth-handles.ts');
const pt = read('app/locales/pt.ts');
const en = read('app/locales/en.ts');
const otpRequest = read('app/api/customer-portal/request-code/route.ts');
const otpVerify = read('app/api/customer-portal/verify-code/route.ts');
const otpInput = read('components/ui/otp-input.tsx');
const accountSecurity = read('components/account/account-security-settings.tsx');
const mfaChallenge = read('components/auth/mfa-challenge.tsx');
const loyaltyStore = read('app/barbershops/[slug]/loyalty/loyalty-store.tsx');
const dashboardSettings = read('app/dashboard/settings/settings-page.tsx');
const customerPortalPage = read(
  'components/customer-portal/my-bookings-page.tsx',
);
const portalSecurity = read('lib/customer-booking-portal.ts');
const passwordPolicy = read('lib/security/password-policy.ts');
const resetPassword = read('app/api/auth/reset-password/route.ts');
const forgotPassword = read('app/api/auth/forgot-password/route.ts');
const authCallback = read('app/api/auth/callback/route.ts');
const supabaseConfig = read('supabase/config.toml');
const otpMigration = read(
  'supabase/migrations/20261128150403_harden_customer_portal_otp_attempts.sql',
);
const supabaseProxy = read('lib/supabase/proxy.ts');
const tenantGuard = read('lib/security/tenant-guard.ts');
const tenantAuthorization = read('services/modules/tenant-authorization.ts');
const supabaseServer = read('lib/supabase/server.ts');

assert.match(loginRoute, /EMAIL_NOT_CONFIRMED/);
assert.match(loginRoute, /INVALID_CREDENTIALS/);
assert.match(loginRoute, /barbershopId: profile\.barbershop_id/);
assert.match(
  loginRoute,
  /Keep unknown accounts and incorrect passwords indistinguishable/,
);
assert.match(registerRoute, /auth\.signUp\(/);
assert.match(registerRoute, /REGISTRATION_NEXT_STEPS/);
assert.match(registerRoute, /Do not reveal whether an account already exists/);
assert.match(registerRoute, /isStrongPassword\(password\)/);
assert.match(resetPassword, /isStrongPassword\(password\)/);
assert.match(forgotPassword, /auth\.admin\.generateLink\(\{/);
assert.match(forgotPassword, /data\.properties\.hashed_token/);
assert.match(forgotPassword, /searchParams\.set\('token_hash'/);
assert.match(forgotPassword, /searchParams\.set\('type', 'recovery'/);
assert.doesNotMatch(forgotPassword, /properties\.action_link/);
assert.match(authCallback, /searchParams\.get\('token_hash'\)/);
assert.match(authCallback, /tokenType === 'recovery'/);
assert.match(
  authCallback,
  /auth\.verifyOtp\(\{[\s\S]*token_hash: tokenHash![\s\S]*type: 'recovery'/,
);
assert.match(passwordPolicy, /\?=.*\[a-z\]/);
assert.match(passwordPolicy, /\?=.*\[A-Z\]/);
assert.match(passwordPolicy, /\?=.*\\d/);
assert.match(passwordPolicy, /\?=.*\[\^A-Za-z0-9\\s\]/);
assert.match(supabaseConfig, /minimum_password_length = 12/);
assert.match(
  supabaseConfig,
  /password_requirements = "lower_upper_letters_digits_symbols"/,
);
assert.match(loginPage, /isInvalidCredentials/);
assert.match(loginRoute, /consumePublicRateLimit/);
assert.match(loginRoute, /LOGIN_EMAIL_LIMIT = 5/);
assert.match(loginRoute, /LOGIN_IP_LIMIT = 30/);
assert.match(loginPage, /switchTab\('register'\)/);
assert.match(handlers, /invalidCredentialsMessage/);
assert.match(handlers, /unconfirmedEmailMessage/);
assert.match(pt, /invalidCredentials:/);
assert.match(pt, /unconfirmedLogin:/);
assert.match(en, /invalidCredentials:/);
assert.match(en, /unconfirmedLogin:/);
assert.doesNotMatch(
  portalSecurity,
  /generateVerificationCode|getVerificationExpiry|CODE_TTL_MS/,
);
assert.match(portalSecurity, /httpOnly: true/);
assert.match(portalSecurity, /sameSite: 'lax'/);
assert.match(supabaseServer, /sameSite: 'lax'/);
assert.match(supabaseServer, /secure: process\.env\.NODE_ENV === 'production'/);
assert.match(otpRequest, /customer-portal-request-email/);
assert.match(otpRequest, /customer-portal-request-ip/);
assert.match(otpRequest, /customer-portal-request-cooldown/);
assert.match(otpRequest, /REQUEST_LIMIT = 5/);
assert.match(otpRequest, /CUSTOMER_PORTAL_CODE_EMAIL_SENT/);
assert.match(pt, /"resendCode": "Não recebeste o código\? Reenviar"/);
assert.match(pt, /"codeDeliveryNotice": "Se o pedido for elegível/);
assert.match(otpVerify, /VERIFY_EMAIL_LIMIT = 5/);
assert.match(otpVerify, /VERIFY_IP_LIMIT = 30/);
assert.match(otpVerify, /Código inválido ou expirado/);
assert.match(otpMigration, /attempts <= 3/);
assert.match(otpMigration, /for update/);
assert.match(otpMigration, /set search_path = ''/);
assert.match(otpMigration, /consumed_at = now\(\)/);
assert.match(supabaseProxy, /profile\?\.role === 'client'/);
assert.match(tenantGuard, /requireScopedTenantAuthorization/);
assert.match(tenantAuthorization, /enterprise_member_scopes/);
assert.match(tenantAuthorization, /from\('location_members'\)/);
assert.match(tenantAuthorization, /legacyMemberships/);
assert.match(tenantAuthorization, /scopeType = 'locations'/);
assert.match(tenantAuthorization, /locationIds.length === 0/);
assert.match(tenantAuthorization, /parent_barbershop_id/);
assert.match(tenantAuthorization, /active', true/);

const authService = read('app/dashboard/_services/auth.service.ts');
const authLogoutRoute = read('app/api/auth/logout/route.ts');
const siteNavbar = read('components/site-navbar.tsx');

assert.match(
  authService,
  /auth\.signOut\(\{ scope: 'local' \}\)/,
  'Dashboard logout must revoke only the current session, not all user sessions.',
);
assert.match(
  authLogoutRoute,
  /auth\.signOut\(\{ scope: 'local' \}\)/,
  'Server logout endpoint must revoke only the current session.',
);
assert.match(
  siteNavbar,
  /auth\.signOut\(\{ scope: 'local' \}\)/,
  'Public navbar logout must not invalidate refresh tokens on other devices or tabs.',
);

const accountSecurity = read(
  'components/account/account-security-settings.tsx',
);
const mfaChallenge = read('components/auth/mfa-challenge.tsx');
const mfaPage = read('app/auth/mfa/page.tsx');

assert.match(accountSecurity, /auth\.updateUser\(\s*\{ email:/);
assert.match(accountSecurity, /current_password/);
assert.match(accountSecurity, /isStrongPassword\(newPassword\)/);
assert.match(accountSecurity, /auth\.mfa\.enroll\(\{\s*factorType: 'totp'/);
assert.match(accountSecurity, /auth\.mfa\.challenge\(/);
assert.match(accountSecurity, /auth\.mfa\.verify\(/);
assert.match(accountSecurity, /auth\.mfa\.unenroll\(/);
assert.match(mfaChallenge, /getAuthenticatorAssuranceLevel\(\)/);
assert.match(mfaChallenge, /currentLevel !== 'aal2'/);
assert.match(mfaChallenge, /auth\.mfa\.verify\(/);
assert.match(mfaPage, /sanitizeMfaDestination/);
assert.match(handlers, /result\.mfaRequired/);
assert.match(loginRoute, /getAuthenticatorAssuranceLevel\(\)/);
assert.match(loginRoute, /mfaRequired/);
assert.match(supabaseProxy, /isMfaProtectedApi/);
assert.match(supabaseProxy, /code: 'MFA_REQUIRED'/);
const customerSessionRoute = read('app/api/customer-portal/session/route.ts');
const customerSessionRevokeRoute = read(
  'app/api/customer-portal/security/revoke-sessions/route.ts',
);
const customerIdentityMigration = read(
  'supabase/migrations/20261129231000_customer_auth_identity_and_portal_sessions.sql',
);
const loyaltyIdentityMigration = read(
  'supabase/migrations/20261129235500_customer_loyalty_auth_identity.sql',
);
const loyaltyAuth = read('lib/loyalty/auth.ts');
const loyaltyStore = read('app/barbershops/[slug]/loyalty/loyalty-store.tsx');
const mobileAuthContract = read('docs/customer-auth-mobile-contract.md');

assert.match(otpRequest, /auth\.admin\.generateLink\(/);
assert.match(otpRequest, /type: 'magiclink'/);
assert.match(otpRequest, /sendCustomerPortalCodeEmail\(/);
assert.match(otpRequest, /isBrevoEmailConfigured\('transactional'\)/);
assert.match(otpRequest, /auth\.admin\.createUser\(/);
assert.match(otpRequest, /email_confirm: true/);
assert.match(otpRequest, /auth\.admin\.listUsers\(/);
assert.match(otpRequest, /auth\.admin\.updateUserById\(/);
assert.match(otpRequest, /CUSTOMER_PORTAL_AUTH_IDENTITY_PREPARE_FAILED/);
assert.match(otpVerify, /auth\.verifyOtp\(/);
assert.match(otpVerify, /type: 'magiclink'/);
assert.ok(otpRequest.includes('\\d{6}'));
assert.ok(otpVerify.includes('\\d{6}'));
assert.match(customerPortalPage, /OTPInput/);
assert.match(supabaseConfig, /otp_length = 6/);
assert.match(otpInput, /const OTP_LENGTH = 6/);
assert.match(otpInput, /autoComplete="one-time-code"/);
assert.match(otpInput, /pattern="\[0-9\]\{6\}"/);
assert.match(otpInput, /maxLength=\{24\}/);
assert.match(otpInput, /replace\(\/\\D\/g, ''\)/);
assert.equal((accountSecurity.match(/<OTPInput/g) ?? []).length, 2);
assert.match(mfaChallenge, /<OTPInput/);
assert.match(customerPortalPage, /<OTPInput/);
assert.match(loyaltyStore, /<OTPInput/);
assert.match(dashboardSettings, /<OTPInput/);
assert.doesNotMatch(otpInput, /reactbits-pro/);
const customerAppointmentsRoute = read(
  'app/api/customer-portal/appointments/route.ts',
);
assert.match(
  customerAppointmentsRoute,
  /\.eq\('role', 'client'\)[\s\S]*\.in\('email', session\.emails\)/,
);
assert.match(
  customerAppointmentsRoute,
  /\.eq\('role', 'client'\)[\s\S]*\.eq\('auth_user_id', session\.authUserId\)/,
);
const customerAppointmentDetailRoute = read(
  'app/api/customer-portal/appointments/[appointmentId]/route.ts',
);
assert.match(
  customerAppointmentDetailRoute,
  /\.eq\('role', 'client'\)[\s\S]*\.eq\('id', appointment\.client_id\)/,
);
assert.match(otpVerify, /mfaRequired/);
assert.match(otpVerify, /clientPlatform === 'mobile'/);
assert.match(otpVerify, /accessToken: data\.session\.access_token/);
assert.match(otpVerify, /refreshToken: data\.session\.refresh_token/);
assert.match(portalSecurity, /x-supabase-refresh-token/);
assert.match(mobileAuthContract, /clientPlatform/);
assert.match(mobileAuthContract, /x-supabase-refresh-token/);
assert.match(mobileAuthContract, /MFA_REQUIRED/);
assert.match(mobileAuthContract, /sessionToken/);
assert.match(mobileAuthContract, /Access Token Supabase mais o Refresh Token/);
assert.match(customerSessionRoute, /getCustomerAuthContext\(/);
assert.match(customerSessionRoute, /MFA_REQUIRED/);
assert.match(customerSessionRoute, /assertSameOrigin/);
assert.match(customerSessionRevokeRoute, /getCustomerAuthContext\(/);
assert.match(customerSessionRevokeRoute, /assertSameOrigin/);
assert.match(customerSessionRevokeRoute, /auth_user_id/);
assert.match(portalSecurity, /auth_user_id/);
assert.match(portalSecurity, /!user\.email_confirmed_at/);
assert.match(loyaltyAuth, /getCustomerAuthContext\(request\)/);
assert.match(
  loyaltyAuth,
  /auth\.nextLevel === 'aal2' && auth\.currentLevel !== 'aal2'/,
);
assert.match(
  loyaltyAuth,
  /linkCustomerAuthIdentity\(auth\.userId, auth\.email\)/,
);
assert.match(loyaltyAuth, /LOYALTY_IDENTITY_CONFLICT/);
assert.match(loyaltyIdentityMigration, /REFERENCES auth\.users\(id\)/);
assert.match(loyaltyIdentityMigration, /FROM public\.customer_account_emails/);
assert.match(loyaltyIdentityMigration, /member\.auth_user_id IS NULL/);
assert.match(loyaltyStore, /api\/customer-portal\/request-code/);
assert.match(loyaltyStore, /api\/customer-portal\/verify-code/);
assert.match(loyaltyStore, /api\/loyalty\/join/);
assert.match(loyaltyStore, /data\.mfaRequired/);
assert.match(mfaPage, /isLoyaltyDestination/);

assert.match(portalSecurity, /customer_account_emails/);
assert.match(portalSecurity, /auth\.admin\.mfa\.listFactors\(/);
assert.match(portalSecurity, /if \(authorization !== null\)/);
assert.match(
  portalSecurity,
  /if \(!bearer \|\| !isSupabaseJwt\(bearer\)\) return null/,
);
assert.match(portalSecurity, /if \(!match\) return null/);
assert.match(portalSecurity, /data\.auth_assurance_level !== 'aal2'/);
assert.match(portalSecurity, /assuranceLevel: 'aal1' \| 'aal2'/);
assert.match(
  customerSessionRoute,
  /auth\.currentLevel === 'aal2' \? 'aal2' : 'aal1'/,
);
assert.match(
  customerIdentityMigration,
  /auth_assurance_level text NOT NULL DEFAULT 'aal1'/,
);
assert.match(
  customerIdentityMigration,
  /auth_assurance_level IN \('aal1', 'aal2'\)/,
);
assert.match(portalSecurity, /!data\.auth_user_id/);
assert.match(
  customerIdentityMigration,
  /ADD COLUMN IF NOT EXISTS auth_user_id/,
);
assert.match(customerIdentityMigration, /customer_account_emails/);
assert.match(customerIdentityMigration, /auth_user\.id = profile\.id/);
assert.match(customerPortalPage, /AccountSecuritySettings/);
assert.match(
  customerPortalPage,
  /api\/customer-portal\/security\/revoke-sessions/,
);
assert.match(customerPortalPage, /MFA_REQUIRED/);

console.log(
  '[AUTH_ACCOUNT_STATE_QA] login, registration, confirmation and enumeration protections verified',
);
));
assert.ok(otpVerify.includes('^\\d{6}
assert.match(customerPortalPage, /OTPInput/);
assert.match(supabaseConfig, /otp_length = 6/);
const customerAppointmentsRoute = read(
  'app/api/customer-portal/appointments/route.ts',
);
assert.match(
  customerAppointmentsRoute,
  /\.eq\('role', 'client'\)[\s\S]*\.in\('email', session\.emails\)/,
);
assert.match(
  customerAppointmentsRoute,
  /\.eq\('role', 'client'\)[\s\S]*\.eq\('auth_user_id', session\.authUserId\)/,
);
const customerAppointmentDetailRoute = read(
  'app/api/customer-portal/appointments/[appointmentId]/route.ts',
);
assert.match(
  customerAppointmentDetailRoute,
  /\.eq\('role', 'client'\)[\s\S]*\.eq\('id', appointment\.client_id\)/,
);
assert.match(otpVerify, /mfaRequired/);
assert.match(otpVerify, /clientPlatform === 'mobile'/);
assert.match(otpVerify, /accessToken: data\.session\.access_token/);
assert.match(otpVerify, /refreshToken: data\.session\.refresh_token/);
assert.match(portalSecurity, /x-supabase-refresh-token/);
assert.match(mobileAuthContract, /clientPlatform/);
assert.match(mobileAuthContract, /x-supabase-refresh-token/);
assert.match(mobileAuthContract, /MFA_REQUIRED/);
assert.match(mobileAuthContract, /sessionToken/);
assert.match(mobileAuthContract, /Access Token Supabase mais o Refresh Token/);
assert.match(customerSessionRoute, /getCustomerAuthContext\(/);
assert.match(customerSessionRoute, /MFA_REQUIRED/);
assert.match(customerSessionRoute, /assertSameOrigin/);
assert.match(customerSessionRevokeRoute, /getCustomerAuthContext\(/);
assert.match(customerSessionRevokeRoute, /assertSameOrigin/);
assert.match(customerSessionRevokeRoute, /auth_user_id/);
assert.match(portalSecurity, /auth_user_id/);
assert.match(portalSecurity, /!user\.email_confirmed_at/);
assert.match(loyaltyAuth, /getCustomerAuthContext\(request\)/);
assert.match(
  loyaltyAuth,
  /auth\.nextLevel === 'aal2' && auth\.currentLevel !== 'aal2'/,
);
assert.match(
  loyaltyAuth,
  /linkCustomerAuthIdentity\(auth\.userId, auth\.email\)/,
);
assert.match(loyaltyAuth, /LOYALTY_IDENTITY_CONFLICT/);
assert.match(loyaltyIdentityMigration, /REFERENCES auth\.users\(id\)/);
assert.match(loyaltyIdentityMigration, /FROM public\.customer_account_emails/);
assert.match(loyaltyIdentityMigration, /member\.auth_user_id IS NULL/);
assert.match(loyaltyStore, /api\/customer-portal\/request-code/);
assert.match(loyaltyStore, /api\/customer-portal\/verify-code/);
assert.match(loyaltyStore, /api\/loyalty\/join/);
assert.match(loyaltyStore, /data\.mfaRequired/);
assert.match(mfaPage, /isLoyaltyDestination/);

assert.match(portalSecurity, /customer_account_emails/);
assert.match(portalSecurity, /auth\.admin\.mfa\.listFactors\(/);
assert.match(portalSecurity, /if \(authorization !== null\)/);
assert.match(
  portalSecurity,
  /if \(!bearer \|\| !isSupabaseJwt\(bearer\)\) return null/,
);
assert.match(portalSecurity, /if \(!match\) return null/);
assert.match(portalSecurity, /data\.auth_assurance_level !== 'aal2'/);
assert.match(portalSecurity, /assuranceLevel: 'aal1' \| 'aal2'/);
assert.match(
  customerSessionRoute,
  /auth\.currentLevel === 'aal2' \? 'aal2' : 'aal1'/,
);
assert.match(
  customerIdentityMigration,
  /auth_assurance_level text NOT NULL DEFAULT 'aal1'/,
);
assert.match(
  customerIdentityMigration,
  /auth_assurance_level IN \('aal1', 'aal2'\)/,
);
assert.match(portalSecurity, /!data\.auth_user_id/);
assert.match(
  customerIdentityMigration,
  /ADD COLUMN IF NOT EXISTS auth_user_id/,
);
assert.match(customerIdentityMigration, /customer_account_emails/);
assert.match(customerIdentityMigration, /auth_user\.id = profile\.id/);
assert.match(customerPortalPage, /AccountSecuritySettings/);
assert.match(
  customerPortalPage,
  /api\/customer-portal\/security\/revoke-sessions/,
);
assert.match(customerPortalPage, /MFA_REQUIRED/);

console.log(
  '[AUTH_ACCOUNT_STATE_QA] login, registration, confirmation and enumeration protections verified',
);
));
assert.match(customerPortalPage, /OTPInput/);
assert.match(supabaseConfig, /otp_length = 6/);
const customerAppointmentsRoute = read(
  'app/api/customer-portal/appointments/route.ts',
);
assert.match(
  customerAppointmentsRoute,
  /\.eq\('role', 'client'\)[\s\S]*\.in\('email', session\.emails\)/,
);
assert.match(
  customerAppointmentsRoute,
  /\.eq\('role', 'client'\)[\s\S]*\.eq\('auth_user_id', session\.authUserId\)/,
);
const customerAppointmentDetailRoute = read(
  'app/api/customer-portal/appointments/[appointmentId]/route.ts',
);
assert.match(
  customerAppointmentDetailRoute,
  /\.eq\('role', 'client'\)[\s\S]*\.eq\('id', appointment\.client_id\)/,
);
assert.match(otpVerify, /mfaRequired/);
assert.match(otpVerify, /clientPlatform === 'mobile'/);
assert.match(otpVerify, /accessToken: data\.session\.access_token/);
assert.match(otpVerify, /refreshToken: data\.session\.refresh_token/);
assert.match(portalSecurity, /x-supabase-refresh-token/);
assert.match(mobileAuthContract, /clientPlatform/);
assert.match(mobileAuthContract, /x-supabase-refresh-token/);
assert.match(mobileAuthContract, /MFA_REQUIRED/);
assert.match(mobileAuthContract, /sessionToken/);
assert.match(mobileAuthContract, /Access Token Supabase mais o Refresh Token/);
assert.match(customerSessionRoute, /getCustomerAuthContext\(/);
assert.match(customerSessionRoute, /MFA_REQUIRED/);
assert.match(customerSessionRoute, /assertSameOrigin/);
assert.match(customerSessionRevokeRoute, /getCustomerAuthContext\(/);
assert.match(customerSessionRevokeRoute, /assertSameOrigin/);
assert.match(customerSessionRevokeRoute, /auth_user_id/);
assert.match(portalSecurity, /auth_user_id/);
assert.match(portalSecurity, /!user\.email_confirmed_at/);
assert.match(loyaltyAuth, /getCustomerAuthContext\(request\)/);
assert.match(
  loyaltyAuth,
  /auth\.nextLevel === 'aal2' && auth\.currentLevel !== 'aal2'/,
);
assert.match(
  loyaltyAuth,
  /linkCustomerAuthIdentity\(auth\.userId, auth\.email\)/,
);
assert.match(loyaltyAuth, /LOYALTY_IDENTITY_CONFLICT/);
assert.match(loyaltyIdentityMigration, /REFERENCES auth\.users\(id\)/);
assert.match(loyaltyIdentityMigration, /FROM public\.customer_account_emails/);
assert.match(loyaltyIdentityMigration, /member\.auth_user_id IS NULL/);
assert.match(loyaltyStore, /api\/customer-portal\/request-code/);
assert.match(loyaltyStore, /api\/customer-portal\/verify-code/);
assert.match(loyaltyStore, /api\/loyalty\/join/);
assert.match(loyaltyStore, /data\.mfaRequired/);
assert.match(mfaPage, /isLoyaltyDestination/);

assert.match(portalSecurity, /customer_account_emails/);
assert.match(portalSecurity, /auth\.admin\.mfa\.listFactors\(/);
assert.match(portalSecurity, /if \(authorization !== null\)/);
assert.match(
  portalSecurity,
  /if \(!bearer \|\| !isSupabaseJwt\(bearer\)\) return null/,
);
assert.match(portalSecurity, /if \(!match\) return null/);
assert.match(portalSecurity, /data\.auth_assurance_level !== 'aal2'/);
assert.match(portalSecurity, /assuranceLevel: 'aal1' \| 'aal2'/);
assert.match(
  customerSessionRoute,
  /auth\.currentLevel === 'aal2' \? 'aal2' : 'aal1'/,
);
assert.match(
  customerIdentityMigration,
  /auth_assurance_level text NOT NULL DEFAULT 'aal1'/,
);
assert.match(
  customerIdentityMigration,
  /auth_assurance_level IN \('aal1', 'aal2'\)/,
);
assert.match(portalSecurity, /!data\.auth_user_id/);
assert.match(
  customerIdentityMigration,
  /ADD COLUMN IF NOT EXISTS auth_user_id/,
);
assert.match(customerIdentityMigration, /customer_account_emails/);
assert.match(customerIdentityMigration, /auth_user\.id = profile\.id/);
assert.match(customerPortalPage, /AccountSecuritySettings/);
assert.match(
  customerPortalPage,
  /api\/customer-portal\/security\/revoke-sessions/,
);
assert.match(customerPortalPage, /MFA_REQUIRED/);

console.log(
  '[AUTH_ACCOUNT_STATE_QA] login, registration, confirmation and enumeration protections verified',
);
