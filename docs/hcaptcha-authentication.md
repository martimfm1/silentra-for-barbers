# hCaptcha authentication protection

Silentra for Barbers uses hCaptcha with Supabase Auth to reduce automated login and registration attempts.

## Required keys

Configure these environment variables:

- `NEXT_PUBLIC_HCAPTCHA_SITE_KEY`: public hCaptcha Sitekey. Used only by the browser widget.
- `HCAPTCHA_SECRET_KEY`: private hCaptcha Secret key. Keep server-only; never use a `NEXT_PUBLIC_` prefix.

Add `barbers.silentra.me` to the allowed hostnames for the hCaptcha site. Add your local development hostname only if you intend to test locally.

## Supabase hosted project

The local Supabase configuration enables hCaptcha through `[auth.captcha]`. The hosted project must be configured separately:

1. Open Supabase Dashboard → Authentication → Bot and Abuse Protection.
2. Enable CAPTCHA protection.
3. Select **hCaptcha** as the provider.
4. Paste the hCaptcha **Secret key**.
5. Save the settings.

Committing `supabase/config.toml` does not change the hosted project's Auth settings. Do not commit the secret key to Git.

## Vercel

Add both variables to the Vercel project:

- `NEXT_PUBLIC_HCAPTCHA_SITE_KEY` — available to Production and Preview deployments.
- `HCAPTCHA_SECRET_KEY` — server-only, available to Production and Preview deployments.

Redeploy after adding or changing environment variables.

## Protected flows

- Email/password login: hCaptcha token is forwarded to Supabase Auth with `signInWithPassword`.
- Account registration: hCaptcha token is forwarded to Supabase Auth with `signUp`.
- Password recovery: the custom recovery endpoint verifies the token directly against hCaptcha before generating a recovery link.
- Passkey sign-in remains a separate WebAuthn flow, but it uses the same hCaptcha widget token when requesting the authentication challenge from Supabase Auth. No second CAPTCHA widget is displayed.

Tokens are single-use/short-lived. The UI resets the widget after each submission and requires a fresh verification for another attempt.

## Local development

Set both variables in the local environment and ensure the hCaptcha site allows the local hostname. The Supabase CLI reads `HCAPTCHA_SECRET_KEY` through the `env()` reference in `supabase/config.toml`.

If the keys are not configured, the widget displays a setup warning and authentication forms remain blocked rather than silently bypassing CAPTCHA.
