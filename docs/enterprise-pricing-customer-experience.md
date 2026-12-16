# Enterprise Pricing — Customer Experience

## Public Enterprise price

The public page is `/enterprise`. The starting price is calculated server-side from the current published Enterprise catalogue using the shared pricing engine and a baseline of one location and one professional. The public endpoint intentionally does not expose private discounts, codes, internal notes or catalogue component IDs.

Configure the catalogue owner explicitly in the deployment environment:

```env
SILENTRA_ENTERPRISE_PRICING_BARBERSHOP_ID=<UUID da barbearia Silentra que detém o catálogo comercial Enterprise>
```

This value must identify the Silentra-owned catalogue, not a customer organization. If it is absent or invalid, the public page falls back to “preço inicial disponível mediante pedido”; it never selects an arbitrary tenant catalogue.

The endpoint reads only an active catalogue and a currently valid published version. It calculates the baseline amount from those published component rows. No catalogue values or production prices are changed by this feature.

## Lead intake

`POST /api/public/enterprise-quote-requests` stores a prospect in the existing `growth_leads` CRM table with channel `website_enterprise`. Requested locations, professionals, selected services and needs are stored in the lead notes. It does not create a barbershop, user, subscription, quote or contract.

The form uses strict JSON field allowlisting, length/range checks, a honeypot field and persistent rate limits per email and client IP. The existing `RATE_LIMIT_SECRET` and `consume_public_rate_limit` infrastructure must be available; the endpoint fails closed if the shared limiter is unavailable.

## Private proposal

The customer route remains `/enterprise/quote/[token]`. The public token is random and only its SHA-256 hash is stored. Expiry, revocation and quote state are checked server-side. Public payloads are allowlisted and redact discount codes and internal discount labels.

Every response includes the exact proposal version ID reviewed by the customer. The API rejects stale versions, and acceptance is committed through `accept_enterprise_quote_atomic`, which serializes concurrent responses and invalidates the token after acceptance. Rejection also invalidates the token. Change requests are recorded as customer events.

## Organization commercial portal

The organization portal is `/dashboard/enterprise/commercial`. Its API requires tenant authorization for an owner or a global organization admin, derives the organization from the authenticated user, and scopes all contract, resource and ledger queries to that tenant. It returns only customer-permitted fields and omits confidential discount snapshots, internal notes and payment references.

## Dependencies and rollout

This work depends on the Enterprise pricing, quote and contract migrations from the preceding phases, plus the existing `growth_leads` table and persistent public rate limiter. No migration is introduced here and no production pricing rows are edited.

Before enabling the public starting price, set `SILENTRA_ENTERPRISE_PRICING_BARBERSHOP_ID` in the preview/production environment to the Silentra-owned catalogue tenant and confirm that it has a valid published version. Verify the variable in Preview first; do not copy a customer tenant ID.
