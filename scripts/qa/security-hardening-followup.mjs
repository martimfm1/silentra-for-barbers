import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const secretHelper = read('lib/security/secret-comparison.ts');
assert.match(secretHelper, /timingSafeEqual\(/);
assert.match(secretHelper, /if \(!supplied \|\| !expected\) return false/);
assert.match(secretHelper, /hasValidCronSecret/);

for (const path of [
  'app/api/cron/manual-subscriptions/route.ts',
  'app/api/cron/booking-lifecycle/route.ts',
  'app/api/cron/booking-completion/route.ts',
]) {
  assert.match(
    read(path),
    /hasValidCronSecret\(request, process\.env\.CRON_SECRET\)/,
    path,
  );
}

const marketingCron = read('app/api/cron/marketing/route.ts');
assert.match(marketingCron, /hasValidCronSecret\(request, cronSecret\)/);
assert.match(marketingCron, /timingSafeEqual\(supplied, expected\)/);

const registration = read('app/api/auth/register/route.ts');
assert.match(registration, /readJsonObject\(request/);
assert.match(registration, /consumePublicRateLimit\(/);
assert.match(registration, /'barber-register-email'/);
assert.match(registration, /'barber-register-ip'/);
assert.match(
  registration,
  /captchaToken:\s*typeof body\.captchaToken === 'string' \? body\.captchaToken : undefined/,
);
assert.match(
  registration,
  /captchaToken:\s*typeof body\.captchaToken === 'string' \? body\.captchaToken : undefined/,
);
assert.doesNotMatch(registration, /verifyHCaptchaToken\(body\.captchaToken\)/);

const passwordRecovery = read('app/api/auth/forgot-password/route.ts');
assert.match(passwordRecovery, /readJsonObject\(request/);
assert.match(passwordRecovery, /allowedKeys: \['email', 'captchaToken'\]/);
assert.match(passwordRecovery, /'auth-recovery-ip'/);
assert.match(passwordRecovery, /'auth-recovery-email'/);
assert.match(passwordRecovery, /verifyHCaptchaToken\(body\.captchaToken\)/);
assert.match(passwordRecovery, /genericSuccessResponse\(\)/);

const resendWebhook = read('lib/marketing/resend-webhook.ts');
assert.match(resendWebhook, /constantTimeSecretMatch\(signature,\s*expected\)/);
assert.match(resendWebhook, /svix-signature/);
assert.match(resendWebhook, /RESEND_WEBHOOK_SECRET/);
assert.match(resendWebhook, /MAX_CLOCK_SKEW_SECONDS/);
assert.match(resendWebhook, /crypto\.subtle\.sign/);

const documentProxy = read('middleware.ts');
const embedDocument = read('app/embed/booking/[publicKey]/route.ts');
const nextConfig = read('next.config.ts');
assert.match(documentProxy, /"object-src 'none'"/);
assert.match(documentProxy, /"base-uri 'self'"/);
assert.match(embedDocument, /object-src 'none'/);
assert.match(embedDocument, /base-uri 'none'/);
const genericHeaderStart = nextConfig.indexOf("source: '/:path*'");
const genericHeaderEnd = nextConfig.indexOf(
  "source: '/marketplace/track/:path*'",
  genericHeaderStart,
);
assert.ok(genericHeaderStart >= 0 && genericHeaderEnd > genericHeaderStart);
assert.doesNotMatch(
  nextConfig.slice(genericHeaderStart, genericHeaderEnd),
  /Content-Security-Policy/,
  'Generic Next.js headers must not overwrite the request-specific CSP from middleware.ts or the partner embed route.',
);

const supabaseProxy = read('lib/supabase/proxy.ts');
const rootLayout = read('app/layout.tsx');
const consentedAnalytics = read('components/marketing/consented-analytics.tsx');
assert.ok(
  documentProxy.includes("script-src 'self' 'nonce-${nonce}' 'strict-dynamic'"),
);
assert.match(documentProxy, /script-src-attr 'none'/);
assert.match(documentProxy, /isLocalSupabaseOrigin/);
assert.match(documentProxy, /connect-src 'self' https: wss: http: ws:/);
assert.match(documentProxy, /NEXT_PUBLIC_SUPABASE_URL/);
assert.ok(documentProxy.includes("'127.0.0.1'"));
assert.match(documentProxy, /frame-ancestors 'none'/);
assert.match(documentProxy, /frame-ancestors 'self'/);
assert.doesNotMatch(documentProxy, /isEmbeddableBookingPage/);
assert.match(
  documentProxy,
  /Public booking pages may be framed only by the same-origin embed wrapper/,
);
assert.match(
  documentProxy,
  /External websites must use \/embed\/booking\/\{publicKey\}/,
);
assert.match(documentProxy, /requiresNoFraming/);
assert.match(documentProxy, /private, no-store/);
assert.ok(documentProxy.includes("source: '/((?!api/"));
assert.match(supabaseProxy, /securityRequestHeaders\?\.forEach/);
assert.match(rootLayout, /requestHeaders\.get\('x-nonce'\)/);
assert.match(
  rootLayout,
  /id="google-consent-mode-bootstrap"[\s\S]*?nonce=\{nonce\}/,
);
assert.match(
  rootLayout,
  /id="marketplace-tracking-token-bootstrap"[\s\S]*?nonce=\{nonce\}/,
);
assert.match(
  rootLayout,
  /id="global-session-cache-reset"[\s\S]*?nonce=\{nonce\}/,
);
assert.match(
  rootLayout,
  /<Script id="whop-pixel" strategy="afterInteractive" nonce=\{nonce\}>/,
);
assert.ok(rootLayout.includes('<ConsentedAnalytics\n          nonce={nonce}'));
assert.ok(
  consentedAnalytics.includes(
    '<GoogleTagManager gtmId={GOOGLE_TAG_MANAGER_ID} nonce={nonce} />',
  ),
);

for (const path of [
  'app/page.tsx',
  'app/plans/page.tsx',
  'app/site/[slug]/page.tsx',
  'app/barbershops/[slug]/page.tsx',
  'components/marketing/seo-topic-page.tsx',
  'app/software-gestao-barbearia/page.tsx',
]) {
  const source = read(path);
  assert.match(
    source,
    /nonce=\{nonce\}|<JsonLd\b/,
    path + ' structured data must receive the request nonce.',
  );
}
// Pages that use <JsonLd> get the nonce from the component itself.
assert.match(
  read('components/seo/json-ld.tsx'),
  /x-nonce[\s\S]*nonce=\{nonce\}/,
);
assert.match(
  read('app/site/[slug]/page.tsx'),
  /async function EnterpriseLandingStructuredData/,
);
assert.match(
  read('app/barbershops/[slug]/page.tsx'),
  /function PublicBusinessJsonLd/,
);

// Public JSON-LD must escape HTML's script-closing delimiter characters.
assert.match(read('app/barbershops/[slug]/page.tsx'), /<JsonLd\b/);
assert.match(
  read('components/seo/json-ld.tsx'),
  /JSON\.stringify\([\s\S]*?\)\.replace\(\/<\/g, '\\\\u003c'\)/,
);

// Storage writes and module mutations must be tenant/permission scoped in RLS.
const criticalHardeningMigration = read(
  'supabase/migrations/20261203170000_harden_storage_and_module_write_permissions.sql',
);
assert.ok(
  criticalHardeningMigration.includes(
    'private.has_barbershop_permission(barbershop_id',
  ),
);
assert.ok(
  criticalHardeningMigration.includes(
    "'schedule_blocks', array['agenda', 'appointments']",
  ),
);
assert.ok(
  criticalHardeningMigration.includes(
    "'marketing_campaigns', array['marketing']",
  ),
);
assert.ok(
  criticalHardeningMigration.includes(
    'revoke insert, update, delete on table storage.objects from anon, authenticated',
  ),
);

const mediaUploadRoute = read('app/api/barbershops/media-upload/route.ts');
assert.match(
  mediaUploadRoute,
  /requireTenantAuthorization\(request,\s*\[\s*'owner',\s*'admin',\s*'barber',?\s*\]\s*\)/,
);
assert.match(
  mediaUploadRoute,
  /tenant\.role === 'barber' && bucket !== 'professional'/,
);
const imageNormalizer = read('lib/images/normalize.ts');
assert.ok(mediaUploadRoute.includes("expectedFormat: 'webp'"));
assert.ok(mediaUploadRoute.includes('normalizeImageToWebp'));
assert.ok(mediaUploadRoute.includes('ImageNormalizationError'));
assert.match(imageNormalizer, /case 'webp'/);
assert.match(imageNormalizer, /actualFormat !== options\.expectedFormat/);
assert.match(imageNormalizer, /maxImageDimension/);
assert.match(imageNormalizer, /maxImagePixels/);
assert.match(imageNormalizer, /stripWebpMetadata/);
assert.match(imageNormalizer, /import\('sharp'\)/);
assert.doesNotMatch(mediaUploadRoute, /import sharp from 'sharp'/);
assert.ok(mediaUploadRoute.includes('tenant.admin.storage'));
assert.ok(mediaUploadRoute.includes('tenant.barbershopId'));
assert.ok(mediaUploadRoute.includes('consumePublicRateLimit'));

const imageUploadHelper = read('lib/utils/upload-image.ts');
assert.ok(!imageUploadHelper.includes('createClient'));
assert.ok(!imageUploadHelper.includes('supabase.storage'));
assert.ok(imageUploadHelper.includes('/api/barbershops/media-upload'));

for (const structuredDataPath of [
  'app/page.tsx',
  'app/plans/page.tsx',
  'app/barbershops/[slug]/page.tsx',
  'app/site/[slug]/page.tsx',
  'app/software-gestao-barbearia/page.tsx',
]) {
  const structuredDataPage = read(structuredDataPath);
  assert.ok(
    structuredDataPage.includes('<JsonLd') ||
      structuredDataPage.includes(".replace(/</g, '\\\\u003c')"),
    `Expected HTML-safe JSON-LD serialization in ${structuredDataPath}`,
  );
}

const rateLimitMigration = read(
  'supabase/migrations/20261129135114_harden_public_rate_limit_rls.sql',
);
assert.match(rateLimitMigration, /enable row level security/i);
assert.match(rateLimitMigration, /set search_path = ''/i);
assert.match(rateLimitMigration, /revoke all on table/i);

for (const path of [
  '.github/workflows/ci.yml',
  '.github/workflows/isolated-e2e.yml',
]) {
  const workflow = read(path);
  assert.doesNotMatch(workflow, /uses: actions\/checkout@v\d+/);
  assert.doesNotMatch(workflow, /uses: actions\/setup-node@v\d+/);
  assert.doesNotMatch(workflow, /uses: pnpm\/action-setup@v\d+/);
  assert.match(workflow, /persist-credentials: false/);
}

console.log('[SECURITY_HARDENING_FOLLOWUP_QA] all contracts passed');
