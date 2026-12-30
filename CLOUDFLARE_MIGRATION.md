# Cloudflare Workers migration

This branch is an isolated compatibility experiment for Silentra for Barbers.
Vercel remains the production platform. Do not change production DNS, domains,
Supabase configuration, or Vercel deployment settings as part of this work.

## Target architecture

- Keep Next.js and the existing application architecture.
- Use `@opennextjs/cloudflare` to adapt Next.js output to Cloudflare Workers.
- Use Wrangler for local Workers preview and staging deployment.
- Keep Supabase as the database, authentication, and existing storage provider.
- Keep Sentry and PostHog while validating their Workers runtime integrations.
- Do not introduce production R2, Images, Queues, or Durable Objects until the
  application's caching and image-processing requirements have been audited.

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

The OpenNext Cloudflare feature matrix describes Node.js Proxy support as
experimental since adapter 1.20.3. Adapter 1.21.2 (18 Dec 2026) includes
additional fixes for Node.js Proxy bundling, including reduced bundle size for
apps with many route handlers. Cloudflare's own framework page (last updated
12 Oct 2026) still lists Node.js Middleware as unsupported. These sources are
not aligned. Treat `proxy.ts` as a high-risk experimental compatibility gate:
the only acceptable evidence is a successful OpenNext build and an actual
Workers preview exercising Supabase session refresh, cookies, CSP, MFA and
maintenance mode. Do not silently downgrade this security boundary to legacy
Edge Middleware just to make a build pass.

## Safety constraints

- The Worker name is deliberately `silentra-for-barbers-staging`.
- No production custom domain or route is configured here.
- No production secrets are committed. Use local `.dev.vars` or Cloudflare
  encrypted secrets for non-public values.
- Never commit `.env`, `.dev.vars`, API keys, tokens, or credentials.
- Do not run a production deployment from this branch.

## Scheduled jobs to migrate

The current `vercel.json` defines three GET jobs. The migration branch now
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

Do not put cron credentials in `wrangler.jsonc` or commit them. Store
`CRON_SECRET` and `ENTERPRISE_REPORTS_CRON_SECRET` as Worker secrets. The
current routes use timing-safe secret comparison. The Enterprise scheduled job
prefers its dedicated secret and falls back to `CRON_SECRET`, matching the
existing route contract. A local routing QA check covers schedule-to-route
mapping, unknown schedules, missing secrets, and secret fallback. Real
scheduled executions still require a Cloudflare staging Worker with actual
secrets and staging Supabase access. Sentry Cron check-ins must also be
validated because automatic Vercel Cron monitors do not transfer to Cloudflare.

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

## Compatibility gates

1. Keep the exact adapter/Wrangler pins and lockfile frozen in CI.
2. Build the application with the existing production build command.
3. Build the OpenNext Worker and run it locally with Wrangler.
4. Extend the successful basic Proxy smoke test to Supabase session refresh,
   cookies, redirects, MFA, dashboard/API authorization, and maintenance mode.
5. Resolve Sharp and other native dependencies without weakening the image
   processing contract above.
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
- [ ] Validate authenticated Proxy behavior (Supabase refresh, MFA, protected
  APIs, and maintenance mode) in the Worker runtime.
- [ ] Implement and test a server-side image processing replacement.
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
