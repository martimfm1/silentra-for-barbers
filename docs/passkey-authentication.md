# Passkey authentication

Silentra for Barbers uses Supabase Auth WebAuthn passkeys for passwordless sign-in.

## Production relying party

- Display name: `Silentra for Barbers`
- Relying Party ID: `barbers.silentra.me`
- Allowed origin: `https://barbers.silentra.me`

Keep the relying party ID stable after the first user enrolls a passkey. Changing it invalidates credentials registered against the previous ID.

## Supabase hosted project setup

The repository config enables passkeys for local Supabase configuration. The hosted project must also be enabled in the Supabase Dashboard:

1. Open Authentication → Passkeys.
2. Enable Passkey authentication.
3. Set the display name to `Silentra for Barbers`.
4. Set the Relying Party ID to `barbers.silentra.me` (without scheme, port or path).
5. Set Relying Party Origins to `https://barbers.silentra.me`.
6. Save and verify the feature is enabled before deploying the UI.

The hosted project's settings are not changed by committing `supabase/config.toml`; apply the values in the Dashboard or through the Supabase Management API.

## User experience

- Existing email/password login remains unchanged.
- The login page offers a separate passkey action.
- Signed-in users can register, list, rename and delete passkeys in Account security.
- MFA remains enforced: after passkey authentication, the app checks the current Supabase Auth assurance level and sends users through the existing MFA challenge when AAL2 is required.
- When MFA is enabled on an account, passkey registration and deletion require an AAL2 session. The settings UI checks the assurance level and sends the user through the existing MFA challenge before retrying the action.
- The browser stores and uses the private key through its platform authenticator or password manager. Silentra and Supabase only retain the public credential material.

## Compatibility and operational notes

- Passkey support in Supabase JS is currently experimental and requires explicit client opt-in.
- WebAuthn requires a secure context (HTTPS, except loopback development origins) and a compatible browser/authenticator.
- Registration requires an existing, confirmed, non-anonymous Supabase user.
- Do not advertise passkey login as available until the hosted Supabase toggle is enabled.
- Test on Safari/iOS, Chrome/Android, and desktop Chrome/Edge/Firefox before enabling broadly.
