import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const client = read('lib/supabase/client.ts');
const config = read('supabase/config.toml');
const settings = read('components/account/passkey-settings.tsx');
const accountSecurity = read(
  'components/account/account-security-settings.tsx',
);
const loginPage = read('app/login/page.tsx');
const authHandlers = read('app/login/services/auth-handles.ts');
const sessionRoute = read('app/api/auth/passkey/session/route.ts');
const accountTypes = read('lib/auth/account-type.ts');
const search = read('app/dashboard/settings/settings-search.tsx');

assert.match(client, /experimental:\s*\{\s*passkey:\s*true\s*\}/);
assert.match(config, /\[auth\.passkey\][\s\S]*enabled = true/);
assert.match(config, /rp_display_name = "Silentra for Barbers"/);
assert.match(config, /rp_id = "barbers\.silentra\.me"/);
assert.match(config, /rp_origins = \["https:\/\/barbers\.silentra\.me"\]/);
assert.match(settings, /auth\.registerPasskey\(\)/);
assert.match(settings, /auth\.passkey\.list\(\)/);
assert.match(settings, /auth\.passkey\.update\(/);
assert.match(settings, /auth\.passkey\.delete\(/);
assert.match(settings, /passkey_disabled/);
assert.match(settings, /getAuthenticatorAssuranceLevel\(\)/);
assert.match(settings, /auth\/mfa\?next=/);
assert.match(settings, /settings-auth-passkeys/);
assert.match(accountSecurity, /PasskeySettings locale=\{locale\}/);
assert.match(loginPage, /handlePasskeyLogin/);
assert.match(loginPage, /Continuar com uma passkey/);
assert.match(authHandlers, /captchaToken: string \| null/);
assert.match(
  authHandlers,
  /auth\.signInWithPasskey\(\{\s*options:\s*\{\s*captchaToken\s*\}\s*\}\)/,
);
assert.match(authHandlers, /onCaptchaReset\?\.\(\)/);
assert.match(loginPage, /captchaToken,[\s\S]*onCaptchaReset:/);
assert.match(
  loginPage,
  /disabled=\{isSubmitting \|\| !isClientReady \|\| !captchaToken\}/,
);
assert.match(authHandlers, /\/api\/auth\/passkey\/session/);
assert.match(authHandlers, /sanitizeInviteRedirect/);
assert.match(authHandlers, /PROFESSIONAL_ACCOUNT_REQUIRED/);
assert.match(authHandlers, /sessionUrl\.searchParams\.set\('redirect', safeNext\)/);
assert.match(sessionRoute, /isProfessionalAccountRole\(profile\.role\)/);
assert.match(sessionRoute, /isProfessionalInviteRedirect\(redirect\)/);
assert.match(sessionRoute, /PROFESSIONAL_ACCOUNT_REQUIRED/);
assert.match(accountTypes, /PROFESSIONAL_ACCOUNT_ROLES/);
assert.match(sessionRoute, /supabase\.auth\.getUser\(\)/);
assert.match(sessionRoute, /getAuthenticatorAssuranceLevel\(\)/);
assert.match(sessionRoute, /mfaRequired/);
assert.match(search, /settings-auth-passkeys/);

console.log(
  '[PASSKEY_AUTH_QA] passkey registration, management, login, MFA handoff and WebAuthn configuration contracts verified.',
);
