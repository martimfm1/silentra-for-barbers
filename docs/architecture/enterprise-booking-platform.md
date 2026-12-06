# Silentra Enterprise — Booking Engine & Website Integration Architecture

Status: architecture proposal / discovery baseline  
Branch: `enterprise/booking-engine-foundation`  
Scope: Enterprise-first, preserving the existing Free and Pro product.

## Product decisions

- Pro remains capped at five active professionals and one location.
- Enterprise supports multiple locations.
- Enterprise includes private conversations and team channels.
- The organization has one primary public website; location pages are part of that organization website.
- Roles are predefined (Owner, Admin, Manager, Barber/Staff) and can receive additional granular permissions.
- Enterprise commercial model: hybrid base subscription plus configurable location/staff allowances by contract.
- The core differentiator is embedding the complete Silentra booking experience inside a barbershop's existing website. The customer should not need to leave that website or create a Silentra account.

## Repository discovery (main)

The repository already contains part of an earlier Pro/Enterprise foundation:

- `public.locations` and `public.location_members` were introduced in `20260809000100_pro_enterprise_modules.sql`.
- The same migration introduced location-aware inventory and POS records, commissions, customer segments, automation and reporting tables.
- `public.barbershop_member_permissions` and the team API already support organization-level roles and permission JSON.
- Billing entitlements already resolve `free`, `pro` and `enterprise` at the barbershop level. Professional quota logic currently uses Free=1, Pro=5 and Enterprise=unlimited.
- Enterprise landing-page entitlement exists through `public.barbershop_landing_pages`; this is a Silentra-hosted landing-page entitlement, not an external-site booking embed.
- The existing public booking endpoint is `app/api/bookings/route.ts`. It accepts a `shopId`, service and optional professional, resolves the owning `barbershop_id`, and calls `create_booking_atomic`. The inspected request contract has no explicit location identifier or external integration identity.
- Existing tenant authorization resolves a user's single `users.barbershop_id`. It does not yet resolve membership and scope across several assigned locations.
- No external booking Embed SDK / loader was found in the repository search.

## Key architecture decision

Do not replace the existing booking implementation with a second booking system.

Extract and progressively centralize the domain operations behind a versioned Booking API / Booking Engine. The existing public booking page, the future embedded booking experience and any hosted booking page must use the same validated booking domain logic and the same atomic database operation.

The PostgreSQL database remains the source of truth for availability and booking conflicts. The client-side calendar is only a presentation and availability preview; it cannot guarantee a slot.

## Target conceptual model

For the first Enterprise release, retain `barbershops` as the existing organization/tenant root to avoid a risky and unnecessary rename. In the application domain, expose it as an Organization abstraction.

- Organization: existing `barbershops.id` tenant root.
- Location: existing `locations.id`, owned by exactly one organization through `parent_barbershop_id`.
- Organization membership: existing user membership model, progressively normalized where needed.
- Location membership: `location_members`, assigning a member to one or more locations.
- Role: predefined role plus granular permission grants.
- Booking: belongs to an organization and a location; also references the shop/public profile, service and optional professional.
- Integration: a registered website origin and configuration belonging to one organization (and optionally restricted to selected locations).
- Booking session: short-lived, opaque public session for an embed flow; never an authorization credential for staff data.

Do not create a second independent organization table until a migration plan proves it necessary. The current schema already uses `barbershops` as the billing and tenant boundary.

## Embedded booking product

### Recommended v1 delivery

Use a small public loader script that mounts a responsive, cross-origin Silentra iframe into a host website. This provides a complete booking UI inside the existing website while isolating CSS, JavaScript and framework dependencies from the customer's website.

The host website remains responsible for its own pages, branding, SEO and content. Silentra owns the booking experience, availability, validation, customer submission, confirmation and booking management.

The loader should support:
- Inline embedded mode.
- Button-triggered modal / overlay mode.
- A location-specific booking entry point or an organization-level location selector.
- Responsive sizing and accessible focus handling.
- A documented, versioned `postMessage` contract with strict origin validation.
- Optional visual configuration (light/dark, accent colour, border radius and typography tokens) with safe defaults.

The iframe communicates only presentation events and non-sensitive state. Booking submission and all validation happen against Silentra APIs. Do not send customer records or staff credentials to the host page.

### Integration registration and security

Each integration has:
- Organization ID.
- Allowed exact origins (scheme + host + optional port; no wildcard by default).
- Allowed location IDs, if location-restricted.
- Public integration identifier (not a secret).
- Status, created/rotated timestamps and audit actor.
- Optional style configuration.

Security requirements:
- Never put service-role keys, secret API keys or staff tokens in browser code.
- Enforce origin allowlists on the server and in the embed handshake; CORS alone is not authorization.
- Apply per-origin, per-organization and IP-based rate limits.
- Validate that location, service, professional and shop all belong to the same organization and that the selected professional can serve the selected location/service.
- Keep customer PII out of URL parameters, analytics events, iframe messages and Realtime broadcasts.
- Use short-lived, narrowly scoped booking sessions; do not treat an organization ID or iframe URL as authorization.
- Prevent clickjacking on private dashboard routes; allow framing only for the public booking surface and only from registered origins.
- Use idempotency protection for booking submission and retain the existing database-level concurrency protection.
- Log integration lifecycle and security-relevant events without logging secrets or unnecessary customer data.

### Public API boundaries

Separate public read operations from booking writes:
- Public configuration: published services, public location details and safe branding.
- Availability: only the selected location/service/professional and requested date range.
- Booking submission: strict payload allowlist, rate limits, origin validation, server-side ownership checks and atomic conflict protection.
- Booking status/change operations: require a customer-specific signed token or authenticated customer session, never only a booking UUID.

Use explicit API versioning for external integrations. Avoid exposing raw Supabase tables or generic PostgREST access to third-party websites.

## Booking Engine domain contract

Define a shared domain contract before extracting code:

- `organizationId` (derived from the registered integration, not trusted from arbitrary client input alone).
- `locationId` (required for multi-location bookings).
- `shopId` / public profile identifier.
- `serviceId`.
- Optional `professionalId`.
- Local date and time interpreted in the location's configured IANA timezone.
- Customer contact details and consent fields.
- Optional payment intent / prepayment configuration.

The server resolves all identifiers and verifies their relationship. It computes duration, buffers, working hours, holidays, blocks, minimum notice and current availability. The database atomic booking function remains the final concurrency guard.

## Multi-location data and authorization requirements

Before enabling multi-location production:
1. Audit every booking, appointment, service, customer, professional, schedule, block, payment, report, notification, storage and automation path for location awareness.
2. Define whether a customer is organization-wide or location-specific. Recommended default: organization-wide customer identity with location-scoped visit/booking history and explicit access rules.
3. Add location scope to bookings/appointments only after validating existing schema and backfill rules.
4. Ensure every location belongs to exactly one organization.
5. Ensure every location membership belongs to a valid organization member.
6. Ensure managers can only access assigned locations unless an explicit organization-level permission is granted.
7. Rework existing broad location RLS policies. The original Enterprise foundation grants tenant-level access to location rows and location memberships; that is not sufficient for the target manager-by-location boundary.
8. Enforce scope in both server authorization and RLS. UI hiding is not security.
9. Add cross-tenant and cross-location negative tests before migrations reach production.

## Roles and permission model

Keep predefined roles for onboarding and understandable UX:
- Owner: full organization control.
- Admin: organization administration, excluding protected ownership/billing actions unless explicitly granted.
- Manager: assigned location(s), with configurable capabilities.
- Barber / Staff: own agenda and explicitly granted operational capabilities.

Use stable permission keys, for example:
- `organization.read`, `organization.manage`
- `locations.read`, `locations.manage`
- `locations.assign_members`
- `bookings.read`, `bookings.create`, `bookings.manage`
- `staff.read`, `staff.invite`, `staff.manage`
- `customers.read`, `customers.manage`
- `analytics.operational.read`, `analytics.financial.read`
- `billing.read`, `billing.manage`
- `chat.read`, `chat.send`, `chat.manage_channels`
- `integrations.read`, `integrations.manage`

Authorization checks must evaluate both permission and scope (organization-wide or a specific location). Do not rely on user-editable JWT metadata for authorization.

## Chat architecture

Chat is a separate module, not part of the booking engine:
- Direct conversations between organization members.
- Organization channels.
- Location channels.
- Optional role-restricted channels.
- Persistent message history and unread state.
- Attachment support only after storage policies and retention are designed.

All conversations and messages must carry organization scope. Location channels also carry location scope. Membership checks must be enforced server-side and through RLS. Do not broadcast message bodies to unrelated Realtime topics; Realtime should notify authorized subscribers and load messages through authorized queries.

## Website strategy

The Enterprise website entitlement currently provisions a Silentra-hosted landing page per barbershop. Keep this as an optional hosted-site product, but do not make it the required path.

The primary Enterprise integration value is:
- Existing customer-owned website stays in place.
- Silentra booking appears within that website.
- The organization controls its own content, SEO and brand.
- Silentra provides the booking engine, availability, confirmation and management.
- A hosted Silentra website / booking page remains an optional fallback.

## Phased implementation

### Phase 0 — Discovery and compatibility (current)
- Inventory current tables, RLS, RPCs, routes, billing entitlements and booking UI.
- Trace the full booking lifecycle from public UI through API and database atomic function.
- Identify all places where `barbershop_id` is assumed to equal a single location.
- Add a test matrix for existing Free/Pro customers and Enterprise multi-location scenarios.
- No production schema changes.

### Phase 1 — Booking Engine contract and embed MVP
- Define public API contracts and versioning.
- Extract shared validation and booking domain logic without changing existing behavior.
- Add registered website integrations and exact-origin allowlists.
- Ship iframe-based inline and modal embed loader.
- Reuse the current booking UI and atomic booking RPC where compatible.
- Add end-to-end tests for external website embed, mobile, origin rejection, rate limiting, booking conflicts and PII isolation.

### Phase 2 — Real multi-location foundation
- Normalize location-aware booking, professional assignment, schedules, services and customer access.
- Add organization and location context resolution.
- Replace broad location RLS policies with scope-aware policies.
- Migrate/backfill existing single-location tenants safely.
- Keep Pro restricted to one location and five professionals.

### Phase 3 — Enterprise operations
- Organization and location dashboards.
- Location-aware team and permission management.
- Consolidated analytics and operational reporting.
- Chat (direct messages and channels).
- Website integration management UI.

### Phase 4 — Commercial readiness
- Hybrid Enterprise billing and contract-specific quotas.
- Sales/demo flow and integration partner documentation.
- Staging validation, load tests, security review and gradual rollout.

## Non-negotiable release gates

- Existing Free and Pro booking flows remain unchanged and pass regression tests.
- External origins not registered for an integration are rejected.
- A booking cannot reference a location, service, shop or professional from another organization.
- A manager cannot read or mutate an unassigned location.
- Concurrent requests cannot create overlapping bookings for the same professional.
- Public embeds cannot access customer lists, staff data, private dashboard APIs or financial reports.
- All public APIs have bounded payloads, rate limits, observability and explicit response contracts.
- All database migrations are additive/backward-compatible first; destructive cleanup requires a separately reviewed migration and verified backup/restore.
- No production deployment until staging evidence and RLS/security tests pass.

## Open discovery items

- Confirm the deployed schema and migration state match the repository.
- Inspect the complete `create_booking_atomic` function and appointment constraints.
- Determine whether `appointments` already has `location_id` in the current production schema.
- Trace all availability endpoints and public booking UI dependencies.
- Confirm whether multiple `shops` rows per barbershop are currently supported or assumed to be one.
- Review existing location membership RLS and every consumer of `locations` / `location_members`.
- Inspect current domain routing and custom website hosting before designing custom-domain support.
