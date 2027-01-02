# Cloudflare Workers migration

This branch is an isolated compatibility experiment for Silentra for Barbers.
Vercel remains the production platform. Do not change production DNS, domains,
Supabase configuration, or Vercel deployment settings as part of this work.
The steps for moving production are in `CLOUDFLARE_CUTOVER.md`; where the two
documents differ, the cutover runbook is current.

## Target architecture

- Keep Next.js and the existing application architecture.
- Use `@opennextjs/cloudflare` to adapt Next.js output to Cloudflare Workers.
- Use Wrangler for local Workers preview and staging deployment.
- Keep Supabase as the database, authentication, and existing storage provider.
- Keep Sentry and PostHog while validating their Workers runtime integrations.
- Vercel Analytics and Speed Insights keep their existing production behaviour on Vercel; the Worker opts out explicitly with `SILENTRA_DISABLE_VERCEL_TELEMETRY=true`.
- The Worker sets `SILENTRA_DISABLE_POSTHOG_LOG_EXPORT=true` to skip the optional Node/OpenTelemetry OTLP log exporter; consent-aware PostHog events and exception capture remain enabled through `fetch`. Google Tag Manager remains consent-gated independently.
- The isolated Wrangler config includes the Cloudflare Images binding for local
  compatibility testing. The sitemap uses the native Workers Cache API; no R2
  bucket, cache Queue, or Durable Object is required.

## Candidate toolchain (30 December 2026)

- Next.js in the repository: `16.5.3`.
- OpenNext adapter: `@opennextjs/cloudflare@1.21.2`. Its peer dependency range
  includes Next.js `16.5.3` (minimum `16.5.2` for the Next 16 line).
- Wrangler: `4.177.0`.
- Both are pinned in `devDependencies`, and `pnpm-lock.yaml` has been generated
  and committed using pnpm `12.29.0`. Keep it frozen in CI; do not hand-edit it
  or use floating `latest` versions.
- The Cloudflare adapter is a better fit than a full rewrite for maintaining
  this existing Next.js application. Cloudflare's own framework guide currently
  recommends vinext for new projects and OpenNext for existing projects.

Next.js 16 renamed `middleware.ts` to `proxy.ts`, but the two entrypoints
do not have the same runtime contract: `proxy.ts` always uses Node.js, while
the legacy `middleware.ts` convention remains available when the Edge runtime
is required. Cloudflare's OpenNext matrix supports Edge Middleware but does not
yet support Node.js in Middleware/Proxy. For this migration, keep
`middleware.ts` as an explicit compatibility bridge until Cloudflare supports
the Node.js Proxy runtime. The file retains the existing Supabase session
refresh, cookie, MFA, protected-route, maintenance and CSP behavior; only the
entrypoint name and the UUID-to-base64 encoding use Edge-compatible Web APIs.
This is a deprecated Next.js convention, so treat it as temporary and re-test
it against each Next.js update. Do not remove or weaken any authentication,
MFA, tenant-isolation or maintenance checks to make the Worker build pass.

## Safety constraints

- The staging Worker name is deliberately `silentra-for-barbers-staging`.
- The separate `wrangler.production.jsonc` declares the production Worker and custom domain, but no production Worker or route is deployed until every gate is passed and cutover is approved.
- No production secrets are committed. Use local `.dev.vars` or Cloudflare
  encrypted secrets for non-public values.
- Never commit `.env`, `.dev.vars`, API keys, tokens, or credentials.
- Do not deploy `wrangler.production.jsonc` until the staging Worker has passed the full functional, security, cron, image, observability and load test matrix and the production cutover has been explicitly approved.

## Production configuration prepared

`wrangler.production.jsonc` is a separate, explicit production deployment target:

- Worker name: `silentra-for-barbers`.
- Custom domain: `barbers.silentra.me` (attached only when this config is deployed).
- `workers_dev` disabled; production traffic must use the custom domain.
- Production Sentry environment and the same four UTC Cron Triggers as `vercel.json`.
- Placed next to Supabase (`aws:eu-west-1`); deploy fails while a name in `secrets.required` is missing.
- Cloudflare Images and Static Assets bindings enabled; observability enabled.
- Canonical application URLs set to `https://barbers.silentra.me`.
- No secret values are committed. Runtime secrets must be provisioned as encrypted Worker secrets, and `NEXT_PUBLIC_*` build-time values must be provisioned in the Cloudflare build environment before deployment.

This file is configuration only. It does not create the Worker, attach the domain, modify DNS, or change Vercel. The first production deploy must wait for the staging compatibility gates and a deliberate traffic cutover.

### Production environment readiness

The Cloudflare Builds environment now contains these non-secret build-time values:
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (public legacy anon key, subject to Supabase RLS)
- `NEXT_PUBLIC_SITE_URL=https://barbers.silentra.me` and `NEXT_PUBLIC_APP_URL=https://barbers.silentra.me`
- `NEXT_PUBLIC_CARTO_API_KEY`, `NEXT_PUBLIC_HCAPTCHA_SITE_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`, `NEXT_PUBLIC_SENTRY_DSN`
- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (added from the existing public production values on 31 December 2026)
- `VAPID_SUBJECT=mailto:support@silentra.me`

The Builds environment also contains encrypted build-time entries for `CRON_SECRET`, `HCAPTCHA_SECRET_KEY`, `MAPBOX_ACCESS_TOKEN`, `RATE_LIMIT_SECRET`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `SILENTRA_PLATFORM_ADMIN_EMAIL`, `SILENTRA_PLATFORM_ADMIN_USER_ID`, and `SUPABASE_SERVICE_ROLE_KEY`. These are available to the build/deploy commands only; they do **not** become runtime Worker secrets automatically.

The production Wrangler config now declares the public runtime/build values above, including the public VAPID key, and sets `keep_vars=true` to preserve Dashboard-only variables until they are explicitly reconciled. It also sets `SMS_ENABLED=false` so Twilio cannot send SMS until the integration is deliberately enabled. This is a migration safety net, not a substitute for moving secrets out of plaintext bindings. Wrangler's configuration is normally the source of truth; `keep_vars` prevents Dashboard-only variables from being discarded on a future deploy. The Supabase project remains `yzrdpwsfqsazxvwsjobf` in `eu-west-1`.

Do not deploy the production Worker until the following are provisioned as encrypted Worker secrets / production build secrets. The repository's `scripts/qa/env-check.mjs` requires the first group:

| Variable | Purpose / source |
| --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase server-side admin access; never expose to browser or Wrangler `vars`. |
| `STRIPE_SECRET_KEY` | Stripe live API access. |
| `STRIPE_WEBHOOK_SECRET` | Stripe live webhook signature verification. |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe browser key; build-time public variable. |
| `STRIPE_PRICE_PRO_MONTHLY` | Existing live Pro monthly price ID. |
| `RESEND_API_KEY` | Transactional email transport. |
| `RATE_LIMIT_SECRET` | Rate-limit signing secret. |
| `LOYALTY_REDEMPTION_SECRET` | Not set on Vercel, so there is no active value to keep. Create one (32+ characters) and use it on both platforms. |
| `HCAPTCHA_SECRET_KEY` | Server-side CAPTCHA verification; pair with `NEXT_PUBLIC_HCAPTCHA_SITE_KEY`. |
| `CRON_SECRET` | Existing value synced with Vault secret `silentra_subscription_expiry_cron_secret`. |
| `SUBSCRIPTION_EXPIRY_CRON_SECRET` | Same Vault secret as above, used by the HMAC subscription-expiry route. |
| `BOOKING_OUTBOX_CRON_SECRET` | Existing Vault secret `silentra_booking_outbox_cron_secret`; required by booking automation outbox. |
| `VAPID_PRIVATE_KEY` | Web Push server-side signing key; keep paired with the existing public key. |

Additional feature-specific production values must be ported where those features remain enabled: `NEXT_PUBLIC_HCAPTCHA_SITE_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_SUBJECT`, `RESEND_WEBHOOK_SECRET`, `REVENUECAT_WEBHOOK_AUTH_TOKEN`, and the Sentry DSN/project/org/auth settings. Stripe, Resend, HCaptcha, VAPID, Sentry and admin secrets must be copied from their authoritative existing production source, not regenerated.

**Credential handling:** The connected Vercel integration exposes variable names but does not return plaintext for its sensitive production values. The Supabase Vault names for the two cron secrets were verified, but their values must be transferred through an authorized secret-management path; never paste secret values into a Git commit or a chat message. Use Cloudflare Dashboard → Workers & Pages → `silentra-for-barbers` → Settings → Variables and Secrets to add encrypted values, or a trusted local Wrangler session with the values supplied directly from the source provider.

The remote Worker still serves the dashboard `Hello world` placeholder; a successful build `--dry-run` does not publish an application version. A Cloudflare dashboard audit on 31 December 2026 found 37 Worker bindings, all stored as `plain_text`, and zero encrypted Worker secrets. Sensitive runtime values currently placed in plaintext bindings must be re-created as Cloudflare Secret bindings before the app is deployed. The API did not accept the connector-assisted conversion, so no secret values were copied or changed by this migration workflow.

The current plaintext bindings include sensitive runtime values that must be moved to encrypted bindings: `BETTER_AUTH_API_KEY`, `BREVO_API_KEY`, `HCAPTCHA_SECRET_KEY`, `OPENAI_API_KEY`, `RATE_LIMIT_SECRET`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `STRIPE_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `TWILIO_AUTH_TOKEN`, and `TWILIO_CLIENT_SECRET`. `SENTRY_AUTH_TOKEN` is a build-time credential for source-map upload and belongs in the encrypted Cloudflare Builds environment, not the Worker's runtime bindings. Keep public variables and identifiers (such as `NEXT_PUBLIC_*`, Stripe price IDs, `TWILIO_ACCOUNT_SID`, and the public Mapbox token) as normal variables where appropriate.

The audit also found values which must not count as configured production credentials: `CRON_SECRET` contains a weak placeholder; `STRIPE_WEBHOOK_SECRET` contains a placeholder; the Evolution API URL points to localhost and its token is a placeholder; and `TWILIO_MESSAGING_SERVICE_SID` is empty. Remove or replace these with authoritative values only when the corresponding integration is intentionally enabled.

Repository search found no runtime references to `BETTER_AUTH_API_KEY`, `BREVO_API_KEY`, `EVOLUTION_API_URL`, `EVOLUTION_API_API_KEY`, `SENDER_EMAIL`, or `TWILIO_CLIENT_SECRET`. `OPENAI_API_KEY` appears only in the local Supabase Studio configuration, not in application runtime code. These are cleanup candidates, not required Worker variables; they were left untouched in the Dashboard. `SENTRY_AUTH_TOKEN` is a build-only source-map upload credential and should not be kept in the Worker runtime. The production config explicitly sets `SMS_ENABLED=false` until Twilio is funded and intentionally enabled.

The following production values still need to be provisioned as encrypted **runtime Worker secrets**: `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, a valid live `STRIPE_WEBHOOK_SECRET`, `RATE_LIMIT_SECRET`, `LOYALTY_REDEMPTION_SECRET`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `HCAPTCHA_SECRET_KEY`, `MAPBOX_ACCESS_TOKEN`, `CRON_SECRET`, `SUBSCRIPTION_EXPIRY_CRON_SECRET`, `BOOKING_OUTBOX_CRON_SECRET`, and `VAPID_PRIVATE_KEY`. The current runtime Worker has zero encrypted secrets, even though several of these names exist as encrypted **Builds** variables.

The Vercel production environment inventory confirms existing encrypted sources for `STRIPE_SECRET_KEY`, live `STRIPE_WEBHOOK_SECRET`, `CRON_SECRET`, `BOOKING_OUTBOX_CRON_SECRET`, `VAPID_PRIVATE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RATE_LIMIT_SECRET`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `HCAPTCHA_SECRET_KEY`, `MAPBOX_ACCESS_TOKEN`, and the platform-admin identity. Those values must be copied through the user's secure provider/dashboard workflow; the Vercel integration does not expose their plaintext. `SUBSCRIPTION_EXPIRY_CRON_SECRET` is not a separate Vercel environment variable: it must use the existing subscription-expiry Vault value already mapped to `CRON_SECRET`. `BOOKING_OUTBOX_CRON_SECRET` uses the existing booking-outbox Vault value.

`LOYALTY_REDEMPTION_SECRET` is not set in Vercel or Cloudflare Builds, so loyalty redemption currently answers 503. There were no pending redemptions on 31 December 2026, so a new value is safe. `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_SUBJECT` are already present in Cloudflare Builds and the public key is now in the production Wrangler config. Never generate replacements for active signing, webhook, subscription, or push credentials during migration.

`SENTRY_AUTH_TOKEN` exists in Vercel as a build credential but is not yet in Cloudflare Builds. Add it as an encrypted Cloudflare Builds variable only if source-map upload is required; it is not a runtime Worker secret.

The remote Worker settings currently differ from the production Wrangler config: observability is disabled on the dashboard placeholder, the `workers.dev` subdomain is enabled, and there are no custom Worker domains. The production config declares observability enabled, `workers_dev=false`, and the planned `barbers.silentra.me` custom domain; these settings take effect only when a real production version is deployed.

The remote Cloudflare build `e40d3ff6-1fd6-476c-8304-061bb0d7b5b1` completed successfully in `--dry-run` mode on 31 December 2026. This validates the remote build command and production config compilation only; it did not deploy or replace the placeholder. The authenticated Worker E2E run then exposed a nonce-CSP mismatch on `/login`; the static document CSP in `next.config.ts` was changed so middleware retains ownership of the per-request nonce policy while static API responses keep their frame-ancestor rule. CI and E2E are re-running against that fix.

The production custom domain is not attached and DNS remains on Vercel. Do not change the build deploy command from dry-run, attach the domain, or change DNS until encrypted secrets, full authenticated E2E, cron, image, observability and rollback gates pass. No production cutover is approved by this configuration.


## Scheduled jobs to migrate

The current `vercel.json` defines four GET jobs. The migration branch now
configures the same UTC schedules in Wrangler and uses a custom `worker.ts`
wrapper with a `scheduled()` handler. Each schedule dispatches internally to
the existing Next.js GET route with its existing `x-cron-secret` check intact.
OpenNext populates `process.env` from Worker bindings before invoking the
route, so the existing route-level secret validation remains in force.

| Current route | UTC schedule | Existing authentication |
| --- | --- | --- |
| `/api/cron/publish-changelog` | `0 0 * * *` | `CRON_SECRET` |
| `/api/cron/import-changelog` | `10 1 * * *` | `CRON_SECRET` |
| `/api/cron/enterprise-periodic-reports` | `15 8 * * *` | `ENTERPRISE_REPORTS_CRON_SECRET`, falling back to `CRON_SECRET` |
| `/api/cron/expire-special-hour-requests` | `*/15 * * * *` | `CRON_SECRET` |

Do not put cron credentials in `wrangler.jsonc` or commit them. Store
`CRON_SECRET` and `ENTERPRISE_REPORTS_CRON_SECRET` as Worker secrets. The
current routes use timing-safe secret comparison. The Enterprise scheduled job
prefers its dedicated secret and falls back to `CRON_SECRET`, matching the
existing route contract. A local routing QA check covers schedule-to-route mapping, unknown schedules,
missing secrets, and Enterprise secret fallback.

Three of the protected Next.js route handlers also run `withSentryCronMonitor` after
validating their cron secret. This deliberately lives in the existing Next.js
Sentry runtime rather than creating a second Sentry client in the Worker
entrypoint, so the same monitor lifecycle works whether Vercel or Cloudflare
invokes the route. Each run sends an `in_progress` check-in followed by `ok` or
`error` and flushes the completion event. Only the monitor slug and state
are sent; no request, customer, report, or secret data is attached.

| Production Sentry monitor slug | UTC schedule | Success condition |
| --- | --- | --- |
| `silentra-for-barbers-publish-changelog` | `0 0 * * *` | HTTP 200 |
| `silentra-for-barbers-import-changelog` | `10 1 * * *` | HTTP 200 |
| `silentra-for-barbers-enterprise-periodic-reports` | `15 8 * * *` | HTTP 200 only; HTTP 207 marks partial delivery failure |

Production uses the stable monitor slugs in the table. Non-production
environments prefix the slug with the Sentry environment; for example,
`SENTRY_ENVIRONMENT=staging` maps the publish job to
`silentra-for-barbers-staging-publish-changelog`. The isolated
`wrangler.jsonc` sets `SENTRY_ENVIRONMENT=staging`, preventing staging
check-ins from sharing production monitor state.

The monitors are created or updated from the first check-in with a 15-minute
missed-check-in margin, 14-minute maximum runtime, and `UTC` timezone. No live
monitor has been created in the account yet because no scheduled run has been
executed through the migrated Worker. Set `SENTRY_DSN` as an encrypted
Cloudflare Worker secret for staging runs. The route-level wrapper uses the
already initialized Next.js Sentry client and silently falls back to running
the business job if monitoring is unavailable. Actual staging executions
still require the Worker cron secrets and staging Supabase access.

## Sitemap caching without an external storage subscription

The only Next.js time-based revalidation route is `app/sitemap.ts`. It reads
public shop, Enterprise landing-page, custom-website, and changelog URLs from
Supabase. To avoid a paid R2 subscription and a Durable Object queue for one
low-frequency public document, the route now renders dynamically and the
custom Worker caches successful `GET /sitemap.xml` responses for 60 minutes
using the native Workers Cache API.

The cache key is scoped to the request origin, so staging and production
cannot share sitemap responses. Cache entries are local to each Cloudflare
data center and may be evicted; a miss or eviction regenerates the sitemap
from Supabase. This is deliberately an ephemeral edge cache, not a persistent
cross-region ISR store. The response is public and contains no customer-specific
data. Failed sitemap responses are never cached.

OpenNext uses `staticAssetsIncrementalCache` for build-time prerendered assets.
The app has no `revalidateTag` or `revalidatePath` calls, so it does not need
a persistent incremental cache, an on-demand tag cache, a Durable Object queue,
an R2 bucket, or a self-service binding.

## Image-processing compatibility contract

The current app uses Sharp in three server routes. Any Workers-compatible
replacement must preserve authorization, rate limits, validation, metadata
removal, output format, and Supabase Storage behavior.

| Route | Existing contract to preserve |
| --- | --- |
| `POST /api/barbershops/image-convert` | Owner/admin only; JPEG or PNG; 4 MB max; 2.5 MP and 1600 px per-dimension limits; rate-limited; rotate from orientation, resize inside 1400×1400 without enlargement, encode WebP at quality 85. |
| `POST /api/barbershops/media-upload` | Authenticated tenant upload; expects validated WebP; 4 MB max; 2.5 MP and 1600 px per-dimension limits; stores the normalized image in the existing Supabase Storage bucket and updates the professional avatar when applicable. |
| `POST /api/crm/clients/:clientId/reference-photos` | Advanced CRM authorization and explicit consent; JPEG/PNG/WebP; 2 MB max; magic-byte validation; 2.5 MP and 1600 px per-dimension limits; still images only; server-side re-encode to WebP at quality 85 to strip EXIF/GPS; private Supabase Storage with short-lived signed URLs. |

Do not replace the CRM re-encode with client-side-only processing: that would
weaken the current server-side metadata-removal guarantee for sensitive photos.

## Image-processing implementation

The three route handlers now call a shared server-side normalizer instead of
statically importing Sharp. On Workers it uses the Cloudflare Images binding
with private input bytes; on Vercel and ordinary Node.js it dynamically loads
Sharp as the fallback. The existing authorization, tenant checks, rate limits,
file-size limits, pixel/dimension caps, Supabase Storage buckets, consent flow,
and signed URLs remain in their route handlers.

The normalized output is always WebP at quality 85. The CRM route also rejects
animated PNG/WebP and applies a strict RIFF/WebP sanitizer after encoding. The
sanitizer rebuilds the container from the raster chunks only, dropping EXIF,
XMP, ICC, C2PA/JUMBF and unknown non-image chunks, and clears the corresponding
WebP metadata flags. This is deliberately stricter than relying on the Images
binding's default metadata policy because the binding does not expose a
`metadata: "none"` option.

The same sanitizer is used for the Sharp fallback, so the privacy contract is
identical across Vercel and Cloudflare. A unit QA test creates contaminated
WebP fixtures, strips the metadata chunks, decodes the resulting file, and
checks animation rejection. A local Worker smoke test exercises the Images binding with a repository-owned
PNG; it does not upload or persist any file.

The `IMAGES` binding also enables OpenNext's `next/image` optimization path.
Its usage and transformation pricing must be reviewed before production
cutover; the staging configuration alone does not establish a production
cost profile.

## Compatibility gates

1. Keep the exact adapter/Wrangler pins and lockfile frozen in CI.
2. Provision and verify the dedicated staging R2 cache bucket before remote staging; keep it separate from production.
3. Build the application with the existing production build command.
3. Build the OpenNext Worker and run it locally with Wrangler.
4. Exercise the Edge middleware in the Workers runtime with Supabase session refresh,
   cookies, redirects, MFA, dashboard/API authorization, and maintenance mode.
5. Validate the shared Images-binding normalizer in the actual Workers preview,
   including metadata removal, no-upscale sizing, orientation, alpha and error
   mapping. Keep Sharp dynamically loaded only for the Vercel/Node fallback.
6. Validate the scheduled wrapper against a deployed staging Worker with real
   Worker secrets and staging Supabase credentials; add Sentry Cron check-ins
   and verify missed/failed run alerting.
7. Verify all API routes, webhooks, exports, observability, PWA behavior, and
   booking flows.
8. Compare bundle size, performance, and error rates with the Vercel baseline
   before any production cutover.

## Current setup status

- [x] Isolated migration branch created.
- [x] Staging-only Wrangler configuration added.
- [x] OpenNext configuration added.
- [x] Initial repository CI and Dependency Review pass for the scaffolding.
- [x] Candidate adapter and Wrangler versions checked against current docs.
- [x] Pin OpenNext adapter and Wrangler versions.
- [x] Add build/preview/type-generation scripts (no deploy script).
- [x] Generate and commit pnpm-lock.yaml with pnpm 12.29.0.
- [x] Run OpenNext build and local Workers preview.
- [x] Smoke-test `/api/health` and the root document's nonce-based CSP in the
  actual Workers preview.
- [ ] Validate authenticated Edge middleware behavior (Supabase refresh, MFA, protected
  APIs, and maintenance mode) in the Worker runtime.
- [x] Add a shared server-side image normalizer using the Cloudflare Images
  binding on Workers and a dynamic Sharp fallback on Vercel/Node.
- [x] Add strict WebP metadata removal and animated-image rejection for CRM
  reference photos.
- [x] Update route QA contracts and add WebP metadata sanitizer tests.
- [ ] Pass the actual `IMAGES` binding normalization test in the local Worker
  preview and verify `next/image` optimization behavior.
- [x] Add the three UTC Cron Triggers and a custom `scheduled()` wrapper that
  dispatches to the existing protected API routes.
- [x] Add QA coverage for cron mapping, unknown schedules, required secrets,
  and Enterprise secret fallback.
- [ ] Validate scheduled executions on a staging Worker with real secrets and
  staging Supabase access; add Sentry Cron check-ins.
- [ ] Validate Sentry, PostHog, and image optimization on Cloudflare.
- [ ] Complete functional, security, and load testing.

A successful Next.js or OpenNext build alone is not evidence that the full app
is ready for Cloudflare. Production remains on Vercel until every gate above
has been passed and a separately reviewed cutover plan is approved.
