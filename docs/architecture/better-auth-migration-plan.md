# Better Auth migration plan

**Status:** Phase 0 — architecture and migration safety  
**Reviewed:** 2026-12-31  
**Scope:** Silentra for Barbers — barbers.silentra.me

## Decision

Adopt **Better Auth** as the target application authentication library, using the existing Supabase PostgreSQL project as its database. Keep Supabase for PostgreSQL, the Data API, Storage and Realtime.

Provider policy:
- Email/password is the initial authentication method.
- Google OAuth is optional and may be enabled once free OAuth client credentials are configured. Do not introduce a paid Google authentication service.
- Apple Sign in is out of scope. Do not create an Apple Developer subscription or configure Apple credentials.
- Do not introduce a hosted authentication vendor or a paid per-user authentication product.

This document does not switch production authentication. Supabase Auth remains authoritative until every migration gate below is met.

## Current implementation findings

The current production application uses **Supabase Auth**, not NextAuth. The repository package manifest does not include next-auth; authentication is implemented with @supabase/supabase-js and @supabase/ssr.

Important current contracts:

- lib/auth.ts resolves identities from Supabase SSR cookies or Supabase Bearer tokens, validates tokens with auth.getUser(), checks claims and enforces the current MFA assurance level.
- The API routes under app/api/auth implement the professional-account lifecycle: login, registration, logout, callback, confirmation, forgotten password, reset and passkey session.
- public.users is the application's profile and role source. Registration through the professional registration route creates an owner directly; customer identity creation is a separate flow.
- Client portal authentication includes email one-time codes, linked customer identities, session revocation and an existing mobile contract that exposes Supabase access/refresh tokens.
- MFA uses Supabase TOTP/AAL2. Passkeys currently use Supabase WebAuthn and are configured for RP ID barbers.silentra.me.
- Supabase Admin APIs are used by registration, customer identity creation, invite password setup, platform administration, security and operational workflows.

A read-only production schema audit on 2026-12-31 found:

| Dependency | Current count |
|---|---:|
| Foreign-key constraints referencing auth.users | 113 |
| RLS policies referencing auth.uid() | 40 |
| Application SQL functions referencing auth.uid() | 37 |
| Existing auth.users rows | 7 |
| Existing WebAuthn credential rows | 2 |

These counts are a snapshot, not permanent invariants. Re-measure immediately before each database migration.

## Architecture constraints

1. **Keep the existing UUID identity stable.** Application rows, tenant membership, audit history, CRM records and appointments depend on current identity IDs. Never regenerate IDs or remap a profile to a different person.
2. **Do not drop or truncate Supabase Auth tables.** In particular, do not remove auth.users, its identities or WebAuthn records as a shortcut. Many existing foreign keys target auth.users(id).
3. **RLS is part of the authentication contract.** Better Auth cookies alone do not automatically authenticate requests made through the Supabase Data API. Supabase documents a supported third-party OIDC/JWT approach using Better Auth's JWT plugin. Its example uses auth.jwt()->>'sub'; compatibility with this project's UUID-based policies and SQL functions must be proven on a hosted test project before cut-over.
4. **Custom OIDC setup is hosted-project work.** Supabase documents that custom OIDC providers are not currently configurable through the Supabase CLI. Do not assume a local-only test proves production JWT compatibility.
5. **The official Supabase-to-Better-Auth migration guide is not a complete migration for this application.** It warns that active sessions are invalidated and that MFA and RLS migration are not covered. It also documents a bcrypt compatibility configuration for existing Supabase password hashes. Adapt the process; do not run the sample migration script against production unchanged.
6. **Preserve account-creation security.** Professional registration must create owner directly; customer creation remains limited to the intended customer flow; invitation flows must assign their intended professional role directly. Never infer authorization from a user-editable metadata field.
7. **Preserve operational security.** Rate limits, hCaptcha, email verification, password reset/change, account linking, session revocation, security logging and MFA-protected actions must remain enforced.

## Phased implementation

### Phase 0 — architecture and migration safety

- Record the real authentication implementation and production coupling.
- Establish a no-cut-over migration branch.
- Set explicit data, role, RLS and provider-cost constraints.

### Phase 1 — isolated Better Auth foundation

- Pin better-auth and required PostgreSQL dependencies; commit the package lockfile.
- Configure a dedicated Better Auth schema (for example, better_auth) in Supabase Postgres through the repository's migration workflow. Do not write Better Auth tables into the managed auth schema.
- Add a server-only Better Auth instance and the Next.js catch-all route, without changing the existing login/register routes.
- Use environment variables for the database connection, Better Auth secret and base URL. Never commit secrets.
- Use a UUID-compatible user ID strategy and prove it with a synthetic account.
- Keep social providers disabled until explicitly configured. Google can be added later; Apple remains excluded.

### Phase 2 — compatibility proof

Build automated tests and a hosted non-production proof for:

- Better Auth session verification in Next.js route handlers, server components and API requests.
- Supabase third-party JWT verification, including auth.uid(), RLS policies, SQL functions and Realtime/Storage access.
- How the 113 foreign keys targeting auth.users will remain valid for both existing and newly registered identities. Choose and test one complete approach before changing any FK.
- Existing user/profile identity linking and the owner, professional and client role boundaries.
- Password hash verification (Supabase bcrypt), email confirmation, reset and email change.
- Passkey migration or explicit re-enrolment. Existing WebAuthn records must not be discarded silently.
- TOTP/MFA replacement, recovery, AAL2-equivalent step-up checks and session revocation.
- Customer OTP login, linked historical email aliases, portal sessions and mobile clients.
- Admin account creation, invitations, user blocking/deletion, audit attribution and platform admin allowlisting.
- Rate limiting, hCaptcha, abuse resistance and account-enumeration protections.

### Phase 3 — controlled identity migration

- Take and verify a restorable backup before any production data write.
- Prepare an idempotent, dry-run-capable migration that preserves UUIDs and reports every skipped or conflicting identity.
- Reconcile email and social identities without automatically merging accounts on an unverified email match.
- Decide how current sessions are retired and communicate any forced re-authentication before cut-over.
- Migrate synthetic/test users first; then rehearse on an isolated production-like copy.
- Reconcile row counts, foreign keys, profile links, credentials, roles and ownership before approval.

### Phase 4 — production cut-over

- Use a maintenance/cut-over window and a tested rollback plan.
- Switch one authentication surface at a time; do not remove Supabase Auth routes or dependencies until no application or mobile client relies on them.
- Monitor login success, account creation, customer portal ownership, RLS denials, MFA failures and session revocation.
- Keep legacy identity records and foreign keys until the entire application and every supported client have migrated and the retention decision is reviewed.

## Release gates

Do not enable Better Auth for real users or deploy a production cut-over until all are true:

- A clean build, typecheck, lint and targeted auth/security QA pass.
- Existing synthetic identities retain the same UUID and correct application profile.
- Negative tests prove that a customer cannot enter professional routes and a professional cannot be silently downgraded to client.
- RLS, Storage, Realtime and all security-sensitive SQL functions work with Better Auth-issued JWTs.
- Password, email, passkey, MFA, customer portal, mobile and admin flows pass end-to-end.
- Rollback has been rehearsed without dropping or rewriting user, appointment or CRM records.

## Official references

- [Better Auth — Next.js integration](https://better-auth.com/docs/integrations/next)
- [Better Auth — Supabase Auth migration guide](https://better-auth.com/docs/guides/supabase-migration-guide)
- [Better Auth — Google OAuth](https://better-auth.com/docs/authentication/google)
- [Supabase — Set up Better Auth with Supabase Declarative Schema](https://supabase.com/kb/guides/setup-better-auth-with-declarative-schema)
- [Supabase — Third-party authentication](https://supabase.com/docs/guides/auth/third-party/overview)

## Explicitly not done in Phase 0

- No production database schema has been changed.
- No production users, sessions, passwords, passkeys, MFA factors or identities have been modified.
- No sign-in route or existing authentication provider has been replaced.
- No Google or Apple credentials have been created.
- No deployment has been triggered.
