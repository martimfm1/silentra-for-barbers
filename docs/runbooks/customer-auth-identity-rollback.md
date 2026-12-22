# Customer Auth identity migration — rollback runbook

## Scope

This runbook covers an application rollback for the customer portal migration from the legacy email-OTP/session flow to Supabase Auth. It does not define a destructive database down-migration.

The migration is additive. It preserves public.users.id and existing appointment foreign keys, adds users.auth_user_id, links portal sessions to an Auth identity, and stores verified current/previous email aliases in customer_account_emails.

## Production state and migration ledger

At the 2 December 2026 review, the connected production project's migration history contained:

- 20261130164632_customer_auth_identity_and_portal_sessions
- 20261128150403_harden_customer_portal_otp_attempts

The repository currently contains the identity migration SQL at:

- supabase/migrations/20261129231000_customer_auth_identity_and_portal_sessions.sql

The production ledger version and repository filename do not match. Before applying, repairing, or rolling back migrations, reconcile this naming/history difference against the deployed schema and migration ledger. Never run the file again simply because its filename differs.

## Non-negotiable data-safety rules

1. Never drop public.customer_account_emails.
2. Never drop public.users.auth_user_id.
3. Never drop public.booking_portal_sessions.auth_user_id or auth_assurance_level.
4. Never bulk-clear users.auth_user_id, verified email aliases, or existing portal sessions as a rollback shortcut.
5. Never delete or recreate real auth.users identities to reset the migration. The foreign keys use ON DELETE SET NULL for CRM links and ON DELETE CASCADE for portal sessions/email aliases.
6. Never change public.users.id or rewrite appointment/client foreign keys. These IDs are the historical CRM identity and must remain stable.
7. Do not copy access tokens, refresh tokens, session tokens, OTPs, or service-role credentials into logs, tickets, or this runbook.

Legacy portal-session rows with auth_user_id IS NULL were intentionally not upgraded. The new reader rejects them; they are expected to expire naturally. Do not silently attach these rows to an Auth identity based only on an email match.

## Before rollback

1. Freeze further identity-related migrations and record the deployed application SHA, the currently active deployment, and the production migration ledger.
2. Take/verify a restorable database backup using the project's normal backup procedure.
3. Record non-sensitive row counts and a sample of stable CRM IDs. Do not export bearer tokens or OTP values.

Read-only baseline queries:

    SELECT
      count(*) FILTER (WHERE role = 'client') AS client_profiles,
      count(*) FILTER (WHERE role = 'client' AND auth_user_id IS NOT NULL) AS linked_client_profiles
    FROM public.users;

    SELECT
      count(*) AS verified_email_aliases,
      count(DISTINCT auth_user_id) AS customer_auth_identities
    FROM public.customer_account_emails;

    SELECT
      count(*) FILTER (WHERE auth_user_id IS NOT NULL) AS auth_linked_sessions,
      count(*) FILTER (WHERE auth_user_id IS NULL) AS legacy_sessions
    FROM public.booking_portal_sessions;

The counts are for comparison only. Do not treat them as proof that an individual customer's identity is correct.

## Application rollback procedure

1. Revert the application deployment to the last known-good application SHA that still supports the legacy customer portal flow. Do not run a database down-migration.
2. Keep the additive schema and all identity links/aliases in place. The older application can ignore the additional columns/tables.
3. In an isolated environment built from a production-like snapshot, verify:
   - a synthetic customer can complete the legacy OTP flow;
   - a valid legacy portal session can be read by the rolled-back application;
   - the portal can list only that synthetic customer's bookings;
   - profile IDs, appointment IDs, client history and barbershop associations are unchanged;
   - no other customer's verified email alias is reassigned;
   - the rolled-back application does not expose a path that accepts an unverified email as ownership of historical bookings.
4. Verify the app/mobile compatibility contract separately. A web rollback is not evidence that an older mobile client is compatible with the new Auth identity model.
5. Only after the isolated test passes, approve the rollback deployment. Monitor customer OTP verification, portal session creation, session lookup failures and booking ownership errors.
6. If the legacy flow cannot be restored safely, keep the current application and use a forward fix. Do not remove schema or identity data to force a rollback.

## Re-enable the Auth-backed portal

When the incident is resolved, redeploy the Auth-backed application SHA and verify:

- Supabase Auth OTP verification succeeds for a new synthetic customer;
- users.auth_user_id links only to the Auth identity verified by that customer;
- customer_account_emails contains only verified aliases owned by that identity;
- a new portal session has auth_user_id and the expected auth_assurance_level;
- old legacy sessions remain rejected by the Auth-backed session reader;
- booking history remains attached to the original CRM profile IDs;
- email-change, MFA and session-revocation flows pass before enabling the same release for mobile.

## Validation status

- Documented: application rollback without destructive schema/data removal.
- Not yet validated: execute this procedure against an isolated production-like database snapshot with both legacy and Auth-linked synthetic customers.
- Not authorised: destructive production down-migration or bulk identity unlinking.
