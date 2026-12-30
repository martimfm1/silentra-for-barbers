import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), 'utf8');

const [wranglerSource, gitignore, devVarsExample, openNextConfig, migrationDoc, packageSource, proxySource, workerSource, cronRoutingSource, sitemapSource, instrumentationSource] =
  await Promise.all([
    read('wrangler.jsonc'),
    read('.gitignore'),
    read('.dev.vars.example'),
    read('open-next.config.ts'),
    read('CLOUDFLARE_MIGRATION.md'),
    read('package.json'),
    read('proxy.ts'),
    read('worker.ts'),
    read('lib/cloudflare/cron-routing.ts'),
    read('app/sitemap.ts'),
    read('instrumentation.ts'),
  ]);

const packageJson = JSON.parse(packageSource);
assert.equal(packageJson.packageManager, 'pnpm@12.29.0');
assert.equal(packageJson.devDependencies?.['@opennextjs/cloudflare'], '1.21.2');
assert.equal(packageJson.devDependencies?.wrangler, '4.177.0');
assert.equal(packageJson.scripts?.['cf:build'], 'opennextjs-cloudflare build');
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
assert.match(proxySource, /export async function proxy\(/);

let wrangler;
try {
  // wrangler.jsonc intentionally stays valid JSON until comments are required.
  wrangler = JSON.parse(wranglerSource);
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
]);
assert.ok(workerSource.includes("import { default as handler } from './.open-next/worker.js'"));
assert.ok(
  workerSource.includes("export { DOQueueHandler } from './.build/durable-objects/queue.js'"),
  'The configured Durable Object class must be exported from OpenNext’s generated queue module.',
);
assert.ok(
  workerSource.includes("export { DOShardedTagCache } from './.build/durable-objects/sharded-tag-cache.js'"),
  'Keep the OpenNext sharded tag cache class available when enabled later.',
);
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
assert.equal(wrangler.route, undefined, 'Do not bind a production route');
assert.equal(wrangler.routes, undefined, 'Do not bind production routes');
assert.equal(wrangler.custom_domain, undefined, 'Do not bind a custom domain');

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

assert.match(openNextConfig, /incrementalCache:\s*r2IncrementalCache/);
assert.match(openNextConfig, /queue:\s*doQueue/);
assert.match(
  sitemapSource,
  /export const revalidate = 3600/,
  'The hourly DB-backed sitemap requires persistent Next.js ISR caching.',
);
assert.deepEqual(
  wrangler.r2_buckets,
  [
    {
      binding: 'NEXT_INC_CACHE_R2_BUCKET',
      bucket_name: 'silentra-for-barbers-staging-next-cache',
    },
  ],
);
assert.deepEqual(
  wrangler.services,
  [
    {
      binding: 'WORKER_SELF_REFERENCE',
      service: 'silentra-for-barbers-staging',
    },
  ],
);
assert.ok(
  wrangler.durable_objects?.bindings?.some(
    (binding) =>
      binding.name === 'NEXT_CACHE_DO_QUEUE' &&
      binding.class_name === 'DOQueueHandler',
  ),
  'Time-based ISR requires the Durable Object revalidation queue.',
);
assert.ok(
  wrangler.migrations?.some(
    (migration) =>
      migration.tag === 'v1' &&
      migration.new_sqlite_classes?.includes('DOQueueHandler'),
  ),
  'The Durable Object queue class must have a SQLite migration.',
);
assert.equal(
  wrangler.d1_databases,
  undefined,
  'No on-demand revalidation exists, so do not provision a tag cache.',
);
assert.match(
  migrationDoc,
  /Vercel remains the production platform/i,
  'The migration guide must explicitly preserve Vercel as production',
);

console.log('Cloudflare migration staging guardrails passed.');
