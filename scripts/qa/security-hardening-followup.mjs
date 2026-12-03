import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const secretHelper = read('lib/security/secret-comparison.ts');
assert.match(secretHelper, /timingSafeEqual\(/);
assert.match(secretHelper, /if \(!supplied \|\| !expected\) return false/);
assert.match(secretHelper, /hasValidCronSecret/);

for (const path of [
  'app/api/cron/manual-subscriptions/route.ts',
  'app/api/cron/moneyflow-sync/route.ts',
  'app/api/cron/booking-lifecycle/route.ts',
  'app/api/cron/booking-completion/route.ts',
]) {
  assert.match(read(path), /hasValidCronSecret\(request, process\.env\.CRON_SECRET\)/, path);
}

const marketingCron = read('app/api/cron/marketing/route.ts');
assert.match(marketingCron, /hasValidCronSecret\(request, cronSecret\)/);
assert.match(marketingCron, /timingSafeEqual\(supplied, expected\)/);

const brevoWebhook = read('lib/marketing/brevo-webhook.ts');
assert.match(brevoWebhook, /constantTimeSecretMatch\(authorization/);
assert.match(brevoWebhook, /constantTimeSecretMatch\(headerSecret/);

assert.match(read('next.config.ts'), /object-src 'none'; base-uri 'self'/);

// Public JSON-LD must escape HTML's script-closing delimiter characters.
const publicBarbershopPage = read('app/barbershops/[slug]/page.tsx');
assert.match(
  publicBarbershopPage,
  /JSON\.stringify\(jsonLd\)\.replace\(\/<\/g, '\\\\u003c'\)/,
);

// Storage writes and module mutations must be tenant/permission scoped in RLS.
const criticalHardeningMigration = read(
  'supabase/migrations/20261203150000_harden_storage_and_module_write_permissions.sql',
);
assert.match(criticalHardeningMigration, /drop policy if exists "Permitir upload no bucket avatar"/i);
assert.match(criticalHardeningMigration, /drop policy if exists "Permitir update no bucket banner"/i);
assert.match(criticalHardeningMigration, /to authenticated/i);
assert.match(criticalHardeningMigration, /private\.has_barbershop_permission\(barbershop_id/i);
assert.match(criticalHardeningMigration, /'schedule_blocks', array\['agenda', 'appointments'\]/i);
assert.match(criticalHardeningMigration, /'marketing_campaigns', array\['marketing'\]/i);
assert.match(criticalHardeningMigration, /revoke insert, update, delete on table storage\\.objects from anon, authenticated/i);

const mediaUploadRoute = read('app/api/barbershops/media-upload/route.ts');
assert.match(mediaUploadRoute, /requireTenantAuthorization\\(request, \\['owner', 'admin'\\]\\)/);
assert.match(mediaUploadRoute, /metadata\\.format !== 'webp'/);
assert.match(mediaUploadRoute, /tenant\\.admin\\.storage/);
assert.match(mediaUploadRoute, /tenant\\.barbershopId/);
assert.match(mediaUploadRoute, /consumePublicRateLimit/);

const imageUploadHelper = read('lib/utils/upload-image.ts');
assert.doesNotMatch(imageUploadHelper, /createClient|supabase\\.storage/);
assert.match(imageUploadHelper, /\\/api\\/barbershops\\/media-upload/);

for (const structuredDataPath of [
  'app/page.tsx',
  'app/plans/page.tsx',
  'app/barbershops/[slug]/page.tsx',
  'app/site/[slug]/page.tsx',
  'app/software-gestao-barbearia/page.tsx',
]) {
  const structuredDataPage = read(structuredDataPath);
  assert.match(structuredDataPage, /JSON\\.stringify[\\s\\S]*?\\.replace\\(\\/<\\/g, '\\\\u003c'\\)/);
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
