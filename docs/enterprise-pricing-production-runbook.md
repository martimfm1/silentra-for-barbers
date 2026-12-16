# Enterprise Pricing — production rollout runbook

This release combines the Enterprise Pricing Engine, proposals, manual contracts and billing, the Silentra Admin commercial workspace, the public Enterprise website/customer portal, RBAC hardening and the public changelog entry.

## Release gates

Do not start production rollout until all of the following are true:

- RBAC PR #632 is merged and its CI, pgTAP and authenticated E2E checks pass on the final merge commit.
- Pricing PRs #620, #621, #622, #626, #628 and #629 are integrated in dependency order, with CI and the isolated authenticated E2E suite green on the final merge commit.
- The Vercel preview for the final candidate is READY and the public Enterprise page, private quote flow, customer portal and Silentra Admin screens have been smoke-tested.
- The full migration set has been applied successfully to a disposable Supabase database.
- Production migration history has been compared with the repository; do not infer applied migrations from filenames alone.

## Pending production migrations observed during preparation

Production currently reports migrations through `20261215010446_global_platform_maintenance_mode`. The following repository migrations were not present in the production migration history during the 2026-12-16 release preparation:

1. `20261120170000_retry_failed_barber_notifications.sql`
2. `20261215020000_enterprise_pricing_engine.sql`
3. `20261215030000_enterprise_quotes.sql`
4. `20261215040000_enterprise_contracts_billing.sql`
5. `20261216100000_fail_closed_enterprise_team_rpcs.sql`
6. `20261216110000_assign_legacy_invites_to_default_location.sql`
7. `20261216120000_allow_legacy_location_members_with_empty_enterprise_scope.sql`
8. `20261216130000_seed_enterprise_pricing_changelog_draft.sql`

Re-read production migration history immediately before applying anything. Apply each pending migration in timestamp order, after the corresponding code has been merged. Do not assign members to arbitrary locations: the legacy invite migration only assigns the active default location, and the RBAC fallback only accepts explicit active location memberships.

## Deployment sequence

1. Merge RBAC hardening first.
2. Merge the pricing dependency chain: #620 → #621 → #622 → #626 → #628 → #629.
3. Re-read production migration history and confirm the exact pending set.
4. Apply the pending migrations in timestamp order. Verify the resulting migration history and the Enterprise tables/RPCs.
5. Deploy the final `main` commit to Vercel production.
6. Verify `barbers.silentra.me`, `/enterprise`, `/plans`, the private quote route, the commercial portal and `/silentra-admin/enterprise-pricing`.
7. Run authenticated smoke tests for owner/admin access, quote lifecycle, contract conversion, manual invoice/payment recording and cross-organization denial.
8. Only after the production deployment is healthy, apply `20261216140000_publish_enterprise_pricing_changelog.sql` to publish the prepared release note.

## Environment and commercial constraints

- `SILENTRA_ENTERPRISE_PRICING_BARBERSHOP_ID` must identify the exact Silentra-owned barbershop whose published catalog supplies the public starting price. This variable was not present in Vercel Production during preparation. Do not substitute a customer organization ID. Until configured, the public page must retain its safe “price on request” fallback.
- Enterprise contract billing is manual and managed in Silentra Admin.
- No Stripe products/prices, Checkout sessions, subscriptions, charges, invoices, or customer contracts are created or modified by this release.
- Existing Stripe subscriptions and billing remain unchanged.

## Rollback and recovery

- If the Vercel deployment fails, keep the previous production deployment active or roll back the application deployment.
- Do not drop Enterprise tables or reverse applied migrations destructively as an application rollback.
- If a migration causes an issue, stop subsequent migrations, capture the failing statement and database state, then use a reviewed forward corrective migration or restore procedure.
- Keep the changelog release in draft until the application and database are healthy. Publish only after smoke tests pass.
