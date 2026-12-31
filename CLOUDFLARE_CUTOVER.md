# Cloudflare production cutover

Runbook for moving `barbers.silentra.me` from Vercel to the Worker
`silentra-for-barbers`. Background and compatibility notes are in
`CLOUDFLARE_MIGRATION.md`. Every step marked **owner** needs Martim.

## Read this first

- **Deploying `wrangler.production.jsonc` is the cutover.** It attaches the
  custom domain. Outside an interactive terminal (Cloudflare Builds, CI)
  Wrangler 4.177.0 replaces the existing DNS record without asking.
- `wrangler.candidate.jsonc` is the same Worker with the same variables and
  secrets, but on `workers.dev` only: no custom domain and no Cron Triggers.
  Use it before the cutover and never after it, because it would remove the
  production Cron Triggers.
- The candidate uses the **production database and live providers**. Bookings,
  emails and payments made there are real. Use a test shop and test addresses.
- Cloudflare Builds watches `migration/cloudflare-workers` as its production
  branch and runs `pnpm cf:build` plus a **dry-run** deploy. Merging to `main`
  deploys nothing until that branch and command are changed on purpose.
- Preview builds ran `npx wrangler preview`, which failed and printed the
  Worker's plaintext variables into the build log. They were turned off on
  31 December 2026 (`previews_enabled: false`). Keep them off until no plaintext
  variable holds a secret.
- Both configs list `secrets.required`. Wrangler refuses to deploy while any of
  them is missing from the Worker.

## 1. Prepare (no effect on customers)

1. **Owner:** activate Workers Paid. The Free plan allows 10 ms of CPU per
   request and five Cron Triggers per account, and this app needs more.
2. **Owner:** store the 15 runtime secrets below as type *Secret* in
   Workers & Pages → `silentra-for-barbers` → Settings → Variables and Secrets.
   A variable and a secret cannot share a name: delete the plaintext variable
   first, then add the secret.
3. **Owner:** the plaintext values were written to Cloudflare build logs on
   31 December 2026. Rotate them before the cutover and set each new value on
   Vercel and on the Worker. "Same as Vercel" below means the rotated value.
   Rotating `SUPABASE_SERVICE_ROLE_KEY` invalidates marketing unsubscribe links
   already sent.
4. Merge the migration branch only after CI, isolated E2E and the Worker E2E
   pass on the same commit.

| Secret | Value |
| --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Same as Vercel. Also signs marketing unsubscribe links. |
| `STRIPE_SECRET_KEY` | Same as Vercel. Also signs checkout intents. |
| `STRIPE_WEBHOOK_SECRET` | Same as Vercel; the webhook URL does not change. |
| `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET` | Same as Vercel. |
| `HCAPTCHA_SECRET_KEY`, `MAPBOX_ACCESS_TOKEN` | Same as Vercel. |
| `RATE_LIMIT_SECRET` | Same as Vercel. |
| `CRON_SECRET`, `BOOKING_OUTBOX_CRON_SECRET` | Same as Vercel; Supabase cron sends these values from Vault. |
| `VAPID_PRIVATE_KEY` | Same as Vercel, or existing push subscriptions stop working. |
| `MANUAL_PROMO_CODES_JSON` | Same as Vercel, or promotion codes are rejected. |
| `SILENTRA_PLATFORM_ADMIN_EMAIL`, `SILENTRA_PLATFORM_ADMIN_USER_ID` | Same as Vercel, or the admin panel stays closed. |
| `LOYALTY_REDEMPTION_SECRET` | New random value of 32+ characters. It does not exist on Vercel, and on 31 December 2026 the database had no pending redemptions. Set the same value on Vercel. |

Optional, only while the feature is in use: `REVENUECAT_WEBHOOK_AUTH_TOKEN`,
`STRIPE_PRICE_PRO_YEARLY`, `STRIPE_PRICE_ENTERPRISE_MONTHLY`,
`STRIPE_PRICE_ENTERPRISE_YEARLY`, `SILENTRA_ENTERPRISE_PRICING_BARBERSHOP_ID`.
`SUBSCRIPTION_EXPIRY_CRON_SECRET` is not needed: the route falls back to
`CRON_SECRET`.

## 2. Release candidate

Deploy command: `npx wrangler deploy --config wrangler.candidate.jsonc`

Check on the `workers.dev` address:

- [ ] `/api/health` returns 200; public pages, a shop page and its images load.
- [ ] Sign in, MFA, dashboard, admin panel and sign out work. hCaptcha must allow
      the `workers.dev` hostname, otherwise test sign-in after the cutover.
- [ ] A test booking is created, moved and cancelled, and its emails arrive.
- [ ] Loyalty redemption, promotion code, image upload, CSV/PDF export work.
- [ ] Worker logs show no exceeded-CPU or exceeded-memory errors.

## 3. Cutover (quiet period, at least one hour of attention)

1. Write down the current `barbers.silentra.me` DNS record: type, target, proxy
   status and TTL. This is the rollback.
2. In the `silentra.me` zone, make sure bot protection does not challenge
   `/api/*`. Stripe, Resend and Supabase cron call these routes.
3. **Owner:** disable Cron Jobs in the Vercel project, or every job runs twice.
4. **Owner approval, then:** `npx wrangler deploy --config wrangler.production.jsonc`
5. Leave the Vercel project and its last deployment in place.

## 4. Verify

- [ ] `/api/health` and the public pages answer through Cloudflare over HTTPS.
- [ ] Sign-in, one test booking and its email work on the real domain.
- [ ] Stripe and Resend show successful webhook deliveries.
- [ ] Supabase cron HTTP responses are 2xx for ten minutes
      (`net._http_response`), including the booking outbox.
- [ ] The `*/15` Worker cron runs; check the daily jobs the next morning.
- [ ] Sentry and Worker logs show no new error class.

## 5. Rollback

Use it for failed sign-in, failed bookings, failed payments or sustained 5xx.

1. Remove the Custom Domain from the Worker (Settings → Domains & Routes).
2. Restore the DNS record written down in step 3.1.
3. Remove the Worker Cron Triggers, then enable Cron Jobs in Vercel again.

The database is shared, so nothing has to be migrated back. Keep Vercel for at
least 14 days after the cutover.
