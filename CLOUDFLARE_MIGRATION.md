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

## Safety constraints

- The Worker name is deliberately `silentra-for-barbers-staging`.
- No production custom domain or route is configured here.
- No production secrets are committed. Use local `.dev.vars` or Cloudflare
  encrypted secrets for non-public values.
- Never commit `.env`, `.dev.vars`, API keys, tokens, or credentials.
- Do not run a production deployment from this branch.

## Compatibility gates

1. Confirm the selected OpenNext version supports the repository's exact
   Next.js 16 version and Node.js Proxy behavior.
2. Build the application with the existing production build command.
3. Build the OpenNext Worker and run it locally with Wrangler.
4. Verify Supabase session refresh, cookies, redirects, CSP nonce handling,
   MFA, dashboard/API authorization, and maintenance mode.
5. Inventory and resolve Node.js APIs and native dependencies. Sharp is known
   to be used by image upload/conversion and client reference-photo routes.
6. Verify all existing API routes, webhooks, exports, cron workloads,
   observability, PWA behavior, and booking flows.
7. Compare performance and error rates with the Vercel baseline before any
   production cutover.

## Current setup status

- [x] Isolated migration branch created.
- [x] Staging-only Wrangler configuration added.
- [x] OpenNext configuration added.
- [ ] Add pinned adapter and Wrangler dependencies, updating pnpm-lock.yaml.
- [ ] Add preview/type-generation scripts.
- [ ] Run compatibility and Worker builds.
- [ ] Validate Node.js Proxy support against the selected adapter version.
- [ ] Implement image processing replacement strategy.
- [ ] Validate observability and scheduled jobs.
- [ ] Complete functional, security, and load testing.

## Important implementation note

OpenNext's Cloudflare documentation lists Node.js Middleware support as
experimental from adapter version 1.20.3, while Cloudflare's framework guide
has also documented this area as unsupported. Treat `proxy.ts` as a hard
compatibility gate and prove it in the actual Worker runtime; do not assume
that a successful Next.js build means the Proxy is working.
