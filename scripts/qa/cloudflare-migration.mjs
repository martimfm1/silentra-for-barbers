import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), 'utf8');

const [wranglerSource, productionWranglerSource, gitignore, devVarsExample, openNextConfig, migrationDoc, packageSource, middlewareSource, workerSource, cronRoutingSource, sitemapSource, instrumentationSource] =
  await Promise.all([
    read('wrangler.jsonc'),
    read('wrangler.production.jsonc'),
    read('.gitignore'),
    read('.dev.vars.example'),
    read('open-next.config.ts'),
    read('CLOUDFLARE_MIGRATION.md'),
    read('package.json'),
    read('middleware.ts'),
    read('worker.ts'),
    read('lib/cloudflare/cron-routing.ts'),
    read('app/sitemap.ts'),
    read('instrumentation.ts'),
  ]);

const packageJson = JSON.parse(packageSource);
assert.equal(packageJson.packageManager, 'pnpm@12.29.0');
assert.equal(packageJson.devDependencies?.['@opennextjs/cloudflare'], '1.21.2');
assert.equal(packageJson.devDependencies?.wrangler, '4.177.0');
assert.equal(packageJson.scripts?.['cf:build'], 'SILENTRA_BUILD_TARGET=cloudflare opennextjs-cloudflare build');
assert.equal(
  packageJson.scripts?.['cf:preview'],
  'pnpm cf:build && opennextjs-cloudflare preview',
);
assert.equal(packageJson.scripts?.['cf:typegen'], 'wrangler types --env-interface CloudflareEnv cloudflare-env.d.ts');
assert.equal(
  packageJson.scripts?.['qa:cloudflare-cron-routing'],
  'tsx scripts/qa/cloudflare-cron-routing.ts',
);
assert.equal(
  packageJson.scripts?.['cf:deploy'],
  undefined,
  'Do not add an unattended Cloudflare deploy command during the migration experiment',
);
assert.match(middlewareSource, /export async function middleware\(/);
assert.doesNotMatch(middlewareSource, /\bBuffer\b|from\s+['\"]node:/, 'The Cloudflare middleware must stay on Edge-compatible Web APIs.');

// next.config.ts points the routes at this package in the Cloudflare build. It
// must expose the calls they make and see the client the full SDK registers.
const projectRequire = createRequire(new URL('../../package.json', import.meta.url));
const sentryCore = createRequire(projectRequire.resolve('@sentry/nextjs'))('@sentry/core');
for (const method of ['getClient', 'getCurrentScope', 'captureException', 'captureCheckIn', 'withMonitor', 'withStaticSpan']) {
  assert.equal(typeof sentryCore[method], 'function', `@sentry/core must export ${method}`);
}

let wrangler;
let productionWrangler;
try {
  // wrangler.jsonc intentionally stays valid JSON until comments are required.
  wrangler = JSON.parse(wranglerSource);
  productionWrangler = JSON.parse(productionWranglerSource);
} catch (error) {
  throw new Error(`wrangler.jsonc must remain parseable JSON: ${error.message}`);
}

assert.equal(
  wrangler.name,
  'silentra-for-barbers-staging',
  'Cloudflare migration must use the isolated staging Worker name',
);
assert.equal(wrangler.main, 'worker.ts');
assert.equal(wrangler.images?.binding, 'IMAGES');
assert.equal(
  wrangler.vars?.SENTRY_ENVIRONMENT,
  'staging',
  'The isolated Worker must never share production Sentry monitor slugs',
);
assert.equal(
  wrangler.vars?.SILENTRA_DISABLE_VERCEL_TELEMETRY,
  'true',
  'Cloudflare must not send telemetry to Vercel services',
);
assert.equal(
  wrangler.vars?.SILENTRA_DISABLE_POSTHOG_LOG_EXPORT,
  'true',
  'Cloudflare must not initialise the Node-specific PostHog OpenTelemetry log exporter.',
);
assert.match(
  instrumentationSource,
  /SILENTRA_DISABLE_POSTHOG_LOG_EXPORT === 'true'/,
  'The optional PostHog OTLP exporter must be disabled on Workers.',
);
assert.deepEqual(wrangler.triggers?.crons, [
  '0 0 * * *',
  '10 1 * * *',
  '15 8 * * *',
  '*/15 * * * *',
]);
// Every Vercel schedule must exist on Workers, or the job stops at cutover.
const vercelConfig = JSON.parse(await read('vercel.json'));
const vercelSchedules = [
  ...(vercelConfig.crons ?? []),
  ...Object.values(vercelConfig.schedules ?? {}),
];
assert.ok(vercelSchedules.length > 0);
for (const { path, schedule } of vercelSchedules) {
  assert.ok(wrangler.triggers.crons.includes(schedule), `Missing Worker schedule for ${path}`);
  assert.ok(cronRoutingSource.includes(`path: '${path}'`), `Missing Worker cron route for ${path}`);
}
assert.ok(workerSource.includes("import { default as handler } from './.open-next/worker.js'"));
assert.match(workerSource, /SITEMAP_CACHE_TTL_SECONDS = 60 \* 60/);
assert.match(workerSource, /fetchWithSitemapCache\(/);
assert.match(workerSource, /cache\.match\(cacheKey\)/);
assert.match(workerSource, /cache\.put\(cacheKey, cacheable\.clone\(\)\)/);
assert.match(workerSource, /x-silentra-sitemap-cache/);
assert.match(workerSource, /isWorkersDevHost\(url\.hostname\) \? withNoIndex\(response\)/);
assert.match(workerSource, /public, max-age=0, s-maxage=\$\{SITEMAP_CACHE_TTL_SECONDS\}/, 'Sitemap responses must be cached by Cloudflare for one hour without browser caching.');
assert.doesNotMatch(workerSource, /DOQueueHandler|DOShardedTagCache/);
assert.match(workerSource, /async scheduled\(/);
assert.match(workerSource, /CF_LOCAL_TESTS === 'true'/);
assert.match(workerSource, /__cloudflare_local\/images-smoke/);
assert.match(workerSource, /normalizeWithCloudflareImages\(/);
assert.match(workerSource, /LOCAL_IMAGES_SMOKE_CRON/);
assert.match(workerSource, /env\.ASSETS\.fetch/);
assert.match(workerSource, /icon-192\.png/);
assert.doesNotMatch(workerSource, /LOCAL_IMAGES_SMOKE_PNG/);
assert.ok(
  !wrangler.triggers.crons.includes('0 12 * * *'),
  'The local-only Images smoke schedule must never be configured as a real Cron Trigger',
);
assert.match(workerSource, /x-cron-secret/);
assert.match(workerSource, /handler\.fetch\(request, env, ctx\)/);
assert.match(cronRoutingSource, /ENTERPRISE_REPORTS_CRON_SECRET/);
assert.match(cronRoutingSource, /env\.CRON_SECRET/);
assert.equal(wrangler.workers_dev, true);
assert.ok(
  Array.isArray(wrangler.compatibility_flags) &&
    wrangler.compatibility_flags.includes('nodejs_compat'),
  'Workers must enable nodejs_compat',
);
assert.ok(
  /^\d{4}-\d{2}-\d{2}$/.test(wrangler.compatibility_date ?? ''),
  'A fixed compatibility_date is required',
);
assert.deepEqual(wrangler.assets, {
  directory: '.open-next/assets',
  binding: 'ASSETS',
});
assert.equal(wrangler.observability?.enabled, true);
assert.equal(wrangler.route, undefined, 'Staging must not bind a production route');
assert.equal(wrangler.routes, undefined, 'Staging must not bind production routes');
assert.equal(wrangler.custom_domain, undefined, 'Staging must not bind a custom domain');

assert.equal(productionWrangler.name, 'silentra-for-barbers');
assert.equal(productionWrangler.main, 'worker.ts');
assert.equal(productionWrangler.workers_dev, false);
assert.equal(productionWrangler.keep_vars, true, 'Production deployment must preserve Dashboard-only variables until they are explicitly reconciled.');
assert.deepEqual(productionWrangler.routes, [
  { pattern: 'barbers.silentra.me', custom_domain: true },
]);
assert.equal(productionWrangler.vars?.SENTRY_ENVIRONMENT, 'production');
assert.equal(productionWrangler.vars?.SILENTRA_DEPLOYMENT_ENV, 'production');
assert.equal(wrangler.vars?.SILENTRA_DEPLOYMENT_ENV, 'preview');
assert.equal(productionWrangler.vars?.SILENTRA_RUNTIME, 'cloudflare');
assert.equal(wrangler.vars?.SILENTRA_RUNTIME, 'cloudflare');
assert.equal(productionWrangler.vars?.NEXT_PUBLIC_SITE_URL, 'https://barbers.silentra.me');
assert.equal(productionWrangler.vars?.NEXT_PUBLIC_APP_URL, 'https://barbers.silentra.me');
assert.equal(productionWrangler.vars?.NEXT_PUBLIC_SUPABASE_URL, 'https://yzrdpwsfqsazxvwsjobf.supabase.co');
assert.ok(productionWrangler.vars?.NEXT_PUBLIC_SUPABASE_ANON_KEY, 'Production build needs the public Supabase anon key.');
assert.ok(productionWrangler.vars?.NEXT_PUBLIC_CARTO_API_KEY, 'Production build needs the public Carto tile key.');
assert.ok(productionWrangler.vars?.NEXT_PUBLIC_HCAPTCHA_SITE_KEY, 'Production build needs the public hCaptcha site key.');
assert.ok(productionWrangler.vars?.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY, 'Production build needs the public Stripe publishable key.');
assert.ok(productionWrangler.vars?.NEXT_PUBLIC_SENTRY_DSN, 'Production browser telemetry needs the public Sentry DSN.');
assert.ok(productionWrangler.vars?.SENTRY_DSN, 'Production server telemetry needs the Sentry DSN.');
assert.ok(productionWrangler.vars?.STRIPE_PRICE_PRO_MONTHLY, 'Production billing needs the existing Pro monthly price ID.');
assert.equal(productionWrangler.vars?.VAPID_SUBJECT, 'mailto:support@silentra.me');
assert.equal(productionWrangler.vars?.SMS_ENABLED, 'false', 'Twilio SMS must remain disabled until the integration is funded and explicitly enabled.');
assert.ok(productionWrangler.vars?.NEXT_PUBLIC_VAPID_PUBLIC_KEY, 'Production push notifications need the public VAPID key.');
assert.deepEqual(productionWrangler.triggers?.crons, wrangler.triggers.crons);
assert.equal(productionWrangler.observability?.enabled, true);
assert.deepEqual(productionWrangler.assets, wrangler.assets);
assert.equal(productionWrangler.images?.binding, 'IMAGES');
assert.ok(!Object.keys(productionWrangler.vars ?? {}).some((key) => /SECRET|TOKEN|PASSWORD|SERVICE_ROLE|VAPID_PRIVATE_KEY/i.test(key)), 'Private production secrets must never be committed in Wrangler vars.');

for (const requiredPattern of [
  /^\.open-next\/$/m,
  /^\.wrangler\/$/m,
  /^\.dev\.vars$/m,
  /^\.dev\.vars\.\*$/m,
  /^!\.dev\.vars\.example$/m,
]) {
  assert.match(gitignore, requiredPattern, 'Cloudflare build files and local secrets must be ignored');
}

const exampleLines = devVarsExample
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean);
assert.deepEqual(
  exampleLines,
  ['NEXTJS_ENV=development'],
  'The committed .dev.vars example must not contain credentials',
);

assert.match(openNextConfig, /staticAssetsIncrementalCache/);
assert.match(
  sitemapSource,
  /export const dynamic = 'force-dynamic'/,
  'The DB-backed sitemap must regenerate on a cache miss rather than require persistent ISR.',
);
assert.match(sitemapSource, /export const revalidate = 0/);
assert.equal(wrangler.r2_buckets, undefined, 'The Worker must not require a paid R2 subscription.');
assert.equal(wrangler.services, undefined, 'No self-service binding is needed without Next.js on-demand revalidation.');
assert.equal(wrangler.durable_objects, undefined, 'The one-hour sitemap cache uses the native Cache API, not Durable Objects.');
assert.equal(wrangler.migrations, undefined, 'No cache Durable Object migrations are required.');
assert.equal(wrangler.d1_databases, undefined, 'The application has no on-demand revalidation tag cache.');
assert.match(
  migrationDoc,
  /Vercel remains the production platform/i,
  'The migration guide must explicitly preserve Vercel as production',
);

console.log('Cloudflare migration staging guardrails passed.');

// A static CSP on a document route replaces the nonce policy on Workers.
const nextConfigSource = await read('next.config.ts');
for (const block of nextConfigSource.split(/source: /).slice(1)) {
  if (!block.includes('...noFrameApiHeaders')) continue;
  const source = block.match(/^'([^']+)'/)?.[1];
  assert.ok(source?.startsWith('/api/'), `Static API CSP must not apply to document route ${source}`);
}

// The candidate must stay identical to production except for traffic and crons.
const production = productionWrangler;
const candidate = JSON.parse(await read('wrangler.candidate.jsonc'));
assert.equal(candidate.routes, undefined, 'The candidate must not claim the production domain');
assert.equal(candidate.workers_dev, true);
assert.deepEqual(candidate.triggers.crons, [], 'The candidate must not run scheduled jobs');
const comparable = ({ routes, workers_dev, triggers, ...rest }) => rest;
assert.deepEqual(comparable(candidate), comparable(production));

const requiredSecrets = production.secrets?.required ?? [];
for (const name of [
  'BOOKING_OUTBOX_CRON_SECRET',
  'CRON_SECRET',
  'LOYALTY_REDEMPTION_SECRET',
  'MANUAL_PROMO_CODES_JSON',
  'SILENTRA_PLATFORM_ADMIN_USER_ID',
  'SUPABASE_SERVICE_ROLE_KEY',
  'VAPID_PRIVATE_KEY',
]) {
  assert.ok(requiredSecrets.includes(name), `Production deploy must require ${name}`);
}
for (const name of requiredSecrets) {
  assert.ok(!(name in production.vars), `${name} must be a secret, not a variable`);
}
assert.equal(production.placement?.region, 'aws:eu-west-1');
