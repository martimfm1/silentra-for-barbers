import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const config = read('supabase/config.toml');
const widget = read('components/auth/hcaptcha-widget.tsx');
const helper = read('lib/security/hcaptcha.ts');
const loginPage = read('app/login/page.tsx');
const authHandlers = read('app/login/services/auth-handles.ts');
const loginRoute = read('app/api/auth/login/route.ts');
const registerRoute = read('app/api/auth/register/route.ts');
const forgotPage = read('app/forgot-password/page.tsx');
const forgotRoute = read('app/api/auth/forgot-password/route.ts');
const env = read('.env.example');

assert.match(
  config,
  /\[auth\.captcha\][\s\S]*enabled = true[\s\S]*provider = "hcaptcha"[\s\S]*secret = "env\(HCAPTCHA_SECRET_KEY\)"/,
);
assert.match(widget, /NEXT_PUBLIC_HCAPTCHA_SITE_KEY/);
assert.match(widget, /https:\/\/js\.hcaptcha\.com\/1\/api\.js/);
assert.match(widget, /expired-callback/);
assert.match(helper, /https:\/\/api\.hcaptcha\.com\/siteverify/);
assert.match(helper, /HCAPTCHA_SECRET_KEY/);
assert.match(loginPage, /HCaptchaWidget/);
assert.match(loginPage, /captchaToken/);
assert.match(authHandlers, /captchaToken/);
assert.match(
  loginRoute,
  /allowedKeys: \['email', 'password', 'captchaToken', 'redirect'\]/,
);
assert.match(loginRoute, /captchaToken:/);
assert.match(registerRoute, /captchaToken:/);
assert.match(forgotPage, /HCaptchaWidget/);
assert.match(forgotPage, /captchaToken/);
assert.match(forgotRoute, /verifyHCaptchaToken\(body\.captchaToken\)/);
assert.match(env, /NEXT_PUBLIC_HCAPTCHA_SITE_KEY=/);
assert.match(env, /HCAPTCHA_SECRET_KEY=/);

console.log(
  '[HCAPTCHA_QA] hCaptcha widget, Auth token forwarding, recovery verification and environment configuration verified.',
);
