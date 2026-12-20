# Enterprise Pricing — production rollout runbook

This release combines the Enterprise Pricing Engine, proposals, manual contracts and billing, the Silentra Admin commercial workspace, the public Enterprise website/customer portal, RBAC hardening and the public changelog entry.

## Release gates

Do not start production rollout until all of the following are true:

- RBAC hardening PR #640 is merged; the fail-closed RPC migration is applied and verified in production.
- Pricing PRs #620, #621, #622, #626, #628 and #629 are integrated in dependency order, with CI and the isolated authenticated E2E suite green on the final merge commit.
- The Vercel preview for the final candidate is READY and the public Enterprise page, private quote flow, customer portal and Silentra Admin screens have been smoke-tested.
- The full migration set has been applied successfully to a disposable Supabase database.
- Production migration history has been compared with the repository; do not infer applied migrations from filenames alone.

## Production migration reconciliation (2026-12-20)

Production migration history was queried directly. The following Enterprise migrations are already applied; their repository filenames must match the exact production versions so a future `supabase db push` does not attempt to replay them:

1. `20261220113747_seed_enterprise_pricing_changelog_draft.sql`
2. `20261220125722_harden_enterprise_team_rpcs_fail_closed.sql`
3. `20261220125849_enterprise_pricing_engine.sql`
4. `20261220125853_enterprise_quotes.sql`
5. `20261220125857_enterprise_contracts_billing.sql`
6. `20261220130018_assign_legacy_invites_to_default_location.sql`
7. `20261220130021_allow_legacy_location_members_with_empty_enterprise_scope.sql`

The retry-notification migration is also already applied as `20261120165949_retry_failed_barber_notifications.sql`.

The obsolete nullable RBAC guard migration was not applied and is superseded by the fail-closed migration above. It must not be reintroduced or run.

The changelog remains a draft. No publication migration is kept in the automatic migration chain, so a routine `supabase db push` cannot publish the announcement accidentally. After the public pricing catalog is configured and production smoke tests pass, publish it with the guarded manual SQL below, then verify the row is `published`.

## Deployment sequence

1. Merge RBAC hardening first.
2. Merge the pricing dependency chain: #620 → #621 → #622 → #626 → #628 → #629.
3. Verify that the production migration history still matches the reconciled filenames; do not reapply already-recorded migrations.
4. Deploy the final `main` commit to Vercel production.
5. Verify `barbers.silentra.me`, `/enterprise`, `/plans`, the private quote route, the commercial portal and `/silentra-admin/enterprise-pricing`.
6. Run authenticated smoke tests for owner/admin access, quote lifecycle, contract conversion, manual invoice/payment recording and cross-organization denial.
7. Configure the approved public starting price and the Silentra-owned catalog ID. Only after that, run the guarded manual publication SQL below.

## Changelog publication (manual release gate)

Run this only after the catalog is configured, the application deployment is healthy, and all production smoke tests pass:

```sql
update public.platform_changelog_entries
set
  status = 'published',
  published_at = coalesce(published_at, now()),
  scheduled_at = null,
  updated_at = now()
where slug = 'gestao-comercial-enterprise'
  and status = 'draft';
```

Verify that the row is `published`. This statement is intentionally not stored as a pending migration.

## Environment and commercial constraints

- `SILENTRA_ENTERPRISE_PRICING_BARBERSHOP_ID` must identify the exact Silentra-owned barbershop whose published catalog supplies the public starting price. This variable was not present in Vercel Production during preparation, and no active catalog exists yet. Do not substitute a customer organization ID. Until configured, the public page must retain its safe “price on request” fallback. No numeric component prices or public starting-price range have been approved; do not seed illustrative amounts.
- Enterprise contract billing is manual and managed in Silentra Admin.
- No Stripe products/prices, Checkout sessions, subscriptions, charges, invoices, or customer contracts are created or modified by this release.
- Existing Stripe subscriptions and billing remain unchanged.

## Rollback and recovery

- If the Vercel deployment fails, keep the previous production deployment active or roll back the application deployment.
- Do not drop Enterprise tables or reverse applied migrations destructively as an application rollback.
- If a migration causes an issue, stop subsequent migrations, capture the failing statement and database state, then use a reviewed forward corrective migration or restore procedure.
- Keep the changelog release in draft until the application and database are healthy. Publish only after smoke tests pass.
