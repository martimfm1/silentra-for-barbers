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

## Confirmed technical findings — deeper booking and location audit

These findings were verified against the current `main` source and migrations on 2026-12-06. They are repository findings, not a live-production schema verification.

### A. Booking persistence is currently organization-wide, not location-aware

- The baseline `public.appointments` definition contains `barbershop_id`, `service_id`, `professional_id`, `date_hour`, status and customer fields, but no `location_id`.
- The current `create_booking_atomic` signature accepts `p_barbershop_id`, service, professional, time, duration and customer fields; it does not accept a location.
- The RPC validates service and professional against the same `barbershop_id`, then serializes every booking for that entire barbershop with one advisory transaction lock.
- Its overlap query also searches all active appointments for that barbershop. This is safe for the current single-location model but would incorrectly treat different locations as sharing one capacity pool if reused unchanged.
- The RPC is service-role-only, which is a good boundary to preserve. Its validation and overlap logic must be extended atomically rather than bypassed by embed-specific inserts.

### B. Public availability is also organization-wide

- `app/api/shops/[id]/booking-data/route.ts` resolves a `shopId` to one `barbershop_id`.
- It loads services, active professionals, schedule blocks and appointments by `barbershop_id`, with no location selector or location predicate in the inspected query path.
- The current public booking POST accepts `shopId`, service and optional professional, but no location or integration identifier.
- The current public booking and availability paths use Lisbon timezone helpers. The Enterprise target must move the source of timezone to the selected location while preserving the existing Lisbon behavior for legacy single-location tenants.

### C. The current public shop model assumes one shop per barbershop

- The baseline schema declares `shops.barbershop_id` as `UNIQUE`, so a barbershop cannot currently have a separate public `shops` profile per physical location.
- The existing `locations` table is separate and does not currently bind a `shops` public booking profile to a location.
- A multi-location design must decide whether to evolve `shops` into one public profile per location or retain one organization profile with location-specific public data elsewhere. Do not drop the uniqueness constraint until all consumers and slugs/SEO routes have been mapped.

### D. Location management exists, but its authorization is not location-scoped

- `app/api/enterprise/locations/route.ts` lists and creates locations using `requireModuleContext('multi_location', 'team')`, which returns one tenant `barbershopId`; it does not resolve a manager's assigned location set.
- The original `locations_staff_all` RLS policy allows all rows in the tenant to authenticated users matching `get_my_barbershop_id()`.
- The original `location_members_staff_all` policy likewise permits tenant-wide management of memberships.
- The inspected `tenant-authorization.ts` resolves a single `users.barbershop_id` and role. It does not evaluate `location_members`.
- Therefore location-level manager isolation is not implemented. Existing role/permission checks are tenant-level and must not be presented as location-scoped security.

### E. Quota and concurrency considerations

- Location creation currently counts rows and then inserts. The count/insert sequence is not transactionally serialized in the inspected route, so concurrent requests could race a location quota. Enterprise contract limits should be enforced in a database transaction or an atomic quota RPC.
- Professional quota creation already uses a tenant advisory lock, with Free=1, Pro=5 and Enterprise unlimited. When professionals become assignable to several locations, quota remains organization-wide while location assignment becomes a separate relation.
- The current booking advisory lock is also organization-wide. The future conflict guard should be scoped to the resource whose capacity is being reserved (professional + location where appropriate), while preserving a safe rule for unassigned bookings.

### F. Integration and API status

- No `booking_integrations` table or public embed loader was found in the repository search.
- The current landing-page entitlement is not an embed integration registry.
- The first embed release should therefore be a new integration surface, but it must call the shared Booking Engine and must not duplicate booking rules.

## Revised implementation dependencies

1. Decide and document the public identity model: organization profile plus location selector versus a public profile per location. This decision controls `shops`, slugs, SEO and booking URLs.
2. Model the professional-to-location assignment explicitly. A professional should be an organization member/resource and may be assigned to multiple locations; do not duplicate the professional row for each branch.
3. Add location scope to appointment persistence and all schedule/block/service relationships using additive migrations and safe backfills.
4. Redesign atomic booking to validate organization, location, service, professional assignment, schedule and overlap inside one transaction.
5. Introduce location-aware authorization helpers shared by API and RLS; preserve explicit organization-wide permissions for Owner/Admin.
6. Build the embed registry and iframe loader only after the public booking contract and location identity are stable.
7. Make Enterprise quota checks atomic, including location count and any contract-specific professional allowances.

## Additional release gates

- Two appointments for the same professional at different locations cannot overlap unless an explicitly modelled travel/buffer policy allows it.
- A professional assigned to multiple locations has one canonical identity and location-specific availability/working hours.
- A location manager cannot enumerate, read, mutate or infer another location's bookings, staff, customers, reports or schedule blocks.
- Existing single-location organizations are backfilled to a default location without changing their public booking URL or customer experience.
- Location quota enforcement remains correct under concurrent location-creation requests.

## Recommended public identity and resource model (proposal to approve)

Based on the existing production-facing URL and SEO structure, the lowest-risk model is:

### One organization profile, multiple location booking contexts

- Keep the existing unique `shops.barbershop_id` relationship: one canonical public brand/profile per organization.
- Keep the organization's existing public slug and canonical URL stable.
- Present all locations inside that public brand website, with location pages/routes nested under the organization profile (for example, `/barbershops/{organizationSlug}/{locationSlug}`) and a location selector in the booking flow.
- Do not create a separate `shops` row per physical location in the first iteration. The current public profile resolver, profile settings API, reviews and SEO metadata all assume one shop per barbershop; changing that uniqueness would create a wide migration and URL compatibility surface.
- Store location-specific address, phone, opening hours, timezone, booking rules and public visibility on `locations`. The organization profile remains the source of shared brand, logo, cover, global SEO and website-level content.
- Each booking must identify `organizationId + locationId`. For legacy single-location tenants, resolve the default location server-side so existing links continue working.

### Canonical professionals with multi-location assignments

- Keep one canonical `professionals` row per person/worker within the organization.
- Introduce a many-to-many `professional_locations` assignment table, with a unique constraint on (professional_id, location_id) and tenant-consistency enforcement.
- Store location-specific working hours, breaks, buffers and optionally commission overrides on the assignment (or a linked schedule table), rather than duplicating the professional record.
- A professional assigned to two locations cannot be booked at overlapping times across both locations. Add a travel-time buffer or explicit transition policy before allowing back-to-back bookings at different locations.

### Shared service catalogue with location offerings

- Keep an organization-level service catalogue to avoid duplicating service identities.
- Add a `location_services` relation to control whether a service is offered at a location and optionally override price, duration and buffer.
- If no override exists, inherit the organization's default service values.
- The booking engine must validate that the selected service is offered at the selected location.

### Appointment location and historical compatibility

- Add nullable `appointments.location_id` first, backfill all existing appointments to the organization's default location, then require it for new Enterprise bookings through server-side validation and database constraints.
- Keep the column nullable during the compatibility window; only consider NOT NULL after backfill verification and all old writers are migrated.
- Use composite foreign keys or equivalent database constraints so appointment location, professional and service cannot point to another organization.
- Preserve old booking URLs and infer the default location only for organizations that have exactly one active location. For organizations with multiple active locations, the customer must explicitly choose a location.

This model keeps the existing public brand and URL stable, supports a single corporate website with many branch booking experiences, and avoids duplicate staff identities. It is the recommended direction, but schema changes should wait until the full dependency inventory and migration test plan are complete.


## Additional findings — manual booking writes and database capacity guard (2026-12-06)

A deeper trace of the internal agenda corrected and refined the initial booking-lifecycle assumption:

- Public customer bookings call the service-role-only `create_booking_atomic` RPC from `app/api/bookings/route.ts`.
- Internal manual bookings do **not** call that RPC. `appointmentService.create` in `app/dashboard/_services/appointments.service.ts` performs a browser Supabase INSERT after resolving service duration and professional buffer.
- Recurring manual bookings use `appointmentService.createMany`, which sends the whole series as one multi-row INSERT. This is intentionally atomic at statement level, but it is still a separate write path from the public RPC.
- Manual update, delete and completion operations also use the browser data client through the appointment service. Other dedicated API routes handle customer rescheduling/cancellation and staff rescheduling.
- This does **not** mean manual bookings currently bypass all concurrency protection. Migration `20261119232316_enforce_cross_lane_appointment_capacity.sql` installs the database trigger `zz_enforce_appointment_capacity_overlap`. It obtains the same organization-level advisory lock as the public RPC and rejects overlapping active appointments when either booking is unassigned or both target the same professional.
- Migration `20261121183504_service_buffer_capacity.sql` evolves the capacity guard and appointment buffer snapshots so service duration plus buffer is reserved. The database trigger is therefore a critical shared safety boundary for direct browser writes and must be retained or replaced by an equally strong database-level mechanism.
- Schedule-block capacity is also enforced by database triggers introduced in `20261120173000_enforce_schedule_block_capacity.sql`; the public API's pre-check is not the only protection.

### Enterprise implications

1. Preserve a database-level serialized capacity guard for **every** appointment writer, including public booking, manual booking, recurring series, staff rescheduling and customer portal rescheduling.
2. Refactor the public RPC and direct-write paths around one location-aware capacity model. Do not assume converting the manual UI to the public RPC is automatically safe: it must preserve customer linking, manual auto-confirmation, recurring-series atomicity, buffer snapshots, activity/notification triggers and current permissions.
3. When appointments gain `location_id`, the overlap rule must distinguish:
   - same professional at the same or different locations (still one human resource; prevent simultaneous bookings);
   - unassigned bookings (define whether they reserve all eligible professionals only within the selected location);
   - different professionals at different locations (independent capacity);
   - travel time between locations (must be modelled before allowing adjacent bookings).
4. All booking and schedule-block reads/writes must include location scope after migration. A location filter in the UI alone is insufficient.
5. The current organization-wide advisory lock is safe but coarse. It can be retained during the first additive migration for correctness, then optimized only after cross-location concurrency tests prove the replacement lock strategy.
6. Existing schedule and capacity SQL currently interprets weekly schedules using `Europe/Lisbon`. Location-specific IANA timezone support requires updating both TypeScript availability calculations and every relevant SQL function/trigger; changing only the public UI/API would leave a timezone inconsistency.

### Newly confirmed open work

- Inventory all direct appointment INSERT/UPDATE/DELETE writers, including recurring series and administrative corrections.
- Inventory every function/trigger attached to `appointments` and `schedule_blocks`, and document trigger ordering and side effects.
- Map the staff reschedule route and customer portal lifecycle to the same location-aware capacity contract.
- Verify that all appointment writers preserve service duration and buffer snapshots.
- Add regression tests proving direct multi-row INSERTs, RPC bookings, staff reschedules and customer reschedules cannot create cross-location professional overlaps.


## Appointment lifecycle writer inventory — expanded (2026-12-06)

Repository search on the current default branch found these additional write surfaces. This inventory is not yet a complete call-graph proof; each route still needs its authorization and side-effect contract documented before implementation.

| Lifecycle operation | Current write surface | Enterprise concern |
|---|---|---|
| Public create | `POST /api/bookings` → `create_booking_atomic` | Add location and integration context to the RPC contract. |
| Manual create | `appointmentService.create` → direct browser INSERT | Must resolve and validate location/service/professional assignment server-side or through trusted DB constraints. |
| Recurring manual create | `appointmentService.createMany` → one multi-row browser INSERT | Preserve all-or-nothing series behavior and reject conflicts across every occurrence. |
| Dashboard edit/delete/finalize | `appointmentService.update/delete/finalize` | Generic update/delete helpers need location-aware authorization and must not permit cross-location reassignment by ID. |
| Staff reschedule | `/api/appointments/[appointmentId]/reschedule` | Revalidate location, service, professional assignment, timezone and capacity atomically. |
| Customer portal reschedule/cancel | `/api/customer-portal/appointments/[appointmentId]` | Customer session must remain bound to the booking; preserve location context and customer-specific limits. |
| Staff confirm/cancel/cancel-series/complete | `/api/appointments/[appointmentId]/confirm`, `cancel`, `cancel-series`, `complete` | Verify each mutation's permission scope and preserve notification, activity, payment and waitlist side effects. |
| Booking cleanup / payment expiry | `/api/bookings` cleanup plus expiry SQL functions/triggers | Automated state changes must preserve location attribution and waitlist/notification effects. |

### Existing database guarantees to preserve

- The cross-lane appointment trigger serializes active appointment writes with the same tenant advisory lock used by `create_booking_atomic`; direct browser INSERT/UPDATE paths are therefore covered by a database guard, not merely by frontend validation.
- Service-buffer migrations snapshot buffer values on appointments and extend overlap calculations to reserve service duration plus buffer.
- Schedule-block triggers reject blocks that conflict with active appointments, and appointment writes reject conflicts with existing blocks.
- These guarantees currently operate at organization scope because appointments and schedule blocks do not carry a first-class location. Enterprise must redesign the predicates without weakening their concurrency semantics.
- A generic client-side `appointmentService.update(id, updates)` is a particularly sensitive boundary: the UI's selected location cannot be trusted as authorization. The database policy/trigger and/or a server command must derive and verify the actor's allowed location scope.

### Migration design consequences

- Do not simply add `location_id` and update the public route. The manual agenda, recurring bookings, reschedule endpoints, confirmation/cancellation routes, customer portal, waitlist, expiry jobs, analytics, CRM, calendar feeds and realtime events all consume appointment rows.
- Prefer an additive compatibility period: nullable location column, deterministic default-location backfill, dual-read only where necessary, then migrate every writer and reader before enforcing non-null for new rows.
- Existing direct-write behavior should either be moved behind a small set of explicit server commands or remain supported by RLS plus database-enforced tenant/location constraints. A hybrid must have one authoritative capacity rule in SQL.
- Before narrowing any query to a location, decide the visibility rules for organization-wide owners/admins, assigned location managers, professionals assigned to multiple locations, receptionists and customer support.
- Appointment cancellation/completion does not free or move the appointment to another location; retain its original location as historical attribution for reports, commissions, CRM and audit history.


## Approved public identity model and existing Enterprise foundation audit (2026-12-06)

### Decision approved

The public identity model is now approved:

- One public brand/profile and one organization-level website/SEO identity per barbershop organization.
- Each physical location has its own public booking context and location-specific page under the organization identity, for example `/barbershops/{organizationSlug}/{locationSlug}`.
- Customers can choose a location before choosing services, professionals and an available time. A direct location URL preselects that location.
- The organization's external website can embed the same location-aware booking engine; the embed must not create a second booking implementation.
- Existing single-location URLs remain valid and resolve to the default location server-side. Existing SEO canonicals and redirects must be preserved during rollout.

### Existing location foundation — confirmed limitations

The current `locations` table is a partial Enterprise foundation, not yet a booking/location domain model:

- Columns currently include parent barbershop, name, slug, phone, address, opening/closing time, active and timestamps. There is no IANA timezone, public visibility, location-specific booking policy, full weekly schedule, SEO metadata, or location-specific media/branding contract.
- `location_members` supports a user and role per location, but `services/modules/authorization.ts` and `services/modules/tenant-authorization.ts` resolve tenant-level context. The inspected module authorization does not load or enforce the user's `location_members` assignments.
- RLS policies in `20260809000101_harden_pro_enterprise_rls_after_modules.sql` allow authenticated tenant members to read all locations and all location memberships in the tenant. That is tenant isolation, not location isolation.
- The two location management APIs (`/api/enterprise/locations` and `/api/barbershops/[barbershopId]/locations`) duplicate creation/listing. The latter also supports update/delete. Both count locations before insert without a transaction/lock, so plan limits can race. Their validation and accepted fields differ.
- Deleting a location cascades to `location_members` and `inventory_products`; POS transactions set their location to null. This destructive behavior must be reconsidered before location deletion is exposed as a normal operation, especially once appointments, service assignments and historical reports reference locations.
- `shops` is the canonical public organization profile resolved by `lib/barbershops/public-profile.ts`; the current public API and `/barbershops/[slug]` page load services and opening hours at organization level. The public profile resolver uses one shop per barbershop. This fits the approved model, but public page data loading must become location-aware without duplicating the organization identity.
- Existing Enterprise landing pages (`barbershop_landing_pages`) represent an organization website hosted by Silentra; they are not a booking embed registry and do not provide external-site origin authorization.

### Existing location-aware modules and integrity gaps

- POS transactions and inventory products already have nullable `location_id`. The POS RPC validates that a supplied location belongs to the organization, but the inspected function does not verify that a referenced appointment belongs to that same location or that a location-scoped product is sold from its assigned location.
- Inventory GET currently returns products for the whole organization even though products can have a location. The write API checks that a supplied location belongs to the organization.
- Commissions, appointments, services, schedule blocks, professionals and public reviews remain organization-scoped in the inspected base model. There is no `professional_locations` or `location_services` relation in the searched code.
- Location assignment must be consistent across POS, inventory movements, commissions, appointments, reports and customer history. A transaction tied to an appointment should inherit or validate that appointment's location rather than accepting an unrelated client-supplied location.

### Architecture constraints now considered fixed

1. Organization-level identity remains canonical: one `shops` profile, one slug namespace and one SEO brand identity per organization.
2. Location pages are subordinate booking contexts, not independent shops or separate tenants.
3. Location-specific service availability/pricing, professionals, schedules, buffers, timezone, booking policies and visibility are explicit domain relationships, not duplicated organization records.
4. Location membership becomes an authorization input. Tenant role and module permission remain necessary but are not sufficient for location-scoped operations.
5. Owner/admin organization-wide access is distinct from manager/staff access limited to assigned locations. A professional assigned to multiple locations can see only the locations assigned to them, while capacity checks remain global for that human professional.
6. Location creation and plan quota enforcement must be serialized in the database; a count-then-insert API check is not sufficient.
7. Location deletion should be soft-deactivation/archival once it has historical operational records. Historical appointments, POS transactions, commissions and reports must retain their location attribution.
8. The external embed uses an organization+location public identifier and an explicit allowlist of website origins; it must not expose tenant identifiers or private records as authorization credentials.

### Next audit scope

- Finish the table-by-table matrix for `locations`, `location_members`, `shops`, `barbershops`, `services`, `professionals`, `appointments`, `schedule_blocks`, `pos_transactions`, `inventory_products`, `inventory_movements`, `commissions`, reviews and all relevant RLS policies.
- Trace all public profile, sitemap, metadata, canonical, directory, booking-data and availability readers before defining route compatibility.
- Verify every location-aware POS/inventory writer and ensure transaction, product and appointment location consistency.
- Inspect the live Supabase migration state and production schema before claiming the repository snapshot matches production. No live schema or production data has been changed as part of this audit.


## Live Supabase verification — production read-only inspection (2026-12-06)

The linked production project `silentra for barbers` (`yzrdpwsfqsazxvwsjobf`, PostgreSQL 17.6) was inspected using read-only project, migration, table metadata and catalog queries. No SQL writes, migrations or data changes were executed.

### Live schema and data snapshot

The live migration history reaches `20261205205720_walk_in_wait_estimates`, matching the latest migration family inspected in the repository at the time of this audit. Relevant live row counts and schema facts:

| Table | Rows | Live location support |
|---|---:|---|
| `barbershops` | 4 | Organization records; no location timezone column |
| `shops` | 4 | One profile per barbershop; unique `barbershop_id` and unique slug |
| `appointments` | 188 | No `location_id` column |
| `services` | 9 | Organization-scoped; no location assignment relation |
| `professionals` | 5 | Organization-scoped; no location assignment relation |
| `schedule_blocks` | 24 | Organization-scoped; no `location_id` |
| `locations` | 0 | Existing table, but no configured location rows |
| `location_members` | 0 | Existing table, but no configured memberships |
| `inventory_products` | 1 | Nullable `location_id` |
| `inventory_movements` | 2 | No `location_id` |
| `pos_transactions` | 0 | Nullable `location_id` |
| `commissions` | 0 | No `location_id` |
| `walk_in_queue` | 0 | No `location_id`; tied to organization and shop |

All listed relevant tables have RLS enabled. This does not by itself prove location isolation: the live RLS policies and authorization code must be considered together.

### Live trigger and capacity findings

The live catalog confirms these appointment triggers:

- BEFORE: populate service buffer snapshot; release expired MB WAY holds; apply manual booking confirmation; set service price; reject schedule-block conflicts; validate tenant references.
- AFTER: broadcast appointment invalidation; dashboard notifications; completed-booking automation; waitlist vacancy enqueue/sync; CRM client sync; reminder sync; loyalty points.
- AFTER: `zz_enforce_appointment_capacity_overlap`, which takes a tenant-wide advisory transaction lock and rejects overlapping active appointments when either booking is unassigned or both use the same professional. The trigger includes duration and buffer snapshots.
- `schedule_blocks` has a BEFORE trigger rejecting overlap with appointments.

The live database also retains `appointments_active_professional_overlap_excl`, a GiST exclusion constraint scoped by `barbershop_id` and professional (coalescing NULL to a sentinel). Its range calculation uses duration but not the buffer snapshot; the separate capacity trigger is the current buffer-aware guard. Both must be considered when designing location-aware concurrency and constraints.

The live `create_booking_atomic` function still uses `Europe/Lisbon` when interpreting weekly working intervals, locks by organization ID, loads service/professional buffer values at organization scope and checks conflicts at organization scope. A location-aware replacement must update both the TypeScript availability layer and SQL function/trigger contract, while preserving all side effects above.

### Live integrity and migration implications

- Production currently has no location rows or location memberships, so there is no existing location data to backfill. However, the 188 existing appointments still need deterministic assignment to the new default location once the first location is provisioned.
- The organization-level `shops` profile and URL can be preserved without creating one `shops` row per location.
- Existing appointment foreign keys reference service/professional IDs but do not enforce same-organization composite relationships at the schema level; a new location layer should not introduce cross-tenant or cross-location references.
- Inventory products currently have an `ON DELETE CASCADE` FK to locations, while POS transactions use `ON DELETE SET NULL`. This is inconsistent historical behavior. Prefer archived locations and immutable historical references instead of physical deletion.
- POS's atomic RPC verifies that the supplied location belongs to the organization, but does not currently enforce that a linked appointment, service or location-scoped product is consistent with that same location.
- The live schema snapshot is now verified against production for these key tables and triggers. Full policy-by-policy review and exhaustive reader/writer coverage remain open; the audit is not complete.

### Migration strategy refined by production state

1. Create/provision a deterministic default location per existing organization, but only when the feature rollout is ready; do not do this during the audit.
2. Add nullable `appointments.location_id` and location timezone/policy fields additively. Backfill all 188 existing appointments to the default location in a controlled migration.
3. Add location-service and professional-location relationships without duplicating canonical services or professional identities.
4. Introduce location-aware availability and booking RPC/trigger logic while retaining the current tenant lock until concurrency regression tests pass.
5. Update all staff/customer lifecycle writers, schedule blocks, waitlist, walk-in queue, POS, inventory, commissions, CRM, analytics, notifications and public feeds before enforcing location constraints.
6. Implement location-scoped authorization and negative tests before enabling managers/staff to operate across locations.
7. Only then add strict constraints for new appointments and activate public location pages and external embeds.


## Live RLS policy semantics — location boundary review (2026-12-06)

A second read-only catalog query inspected policy mode (PERMISSIVE vs RESTRICTIVE), command, USING and WITH CHECK expressions for the public identity, appointment and availability tables.

- `locations_staff_read` is PERMISSIVE SELECT and checks only `parent_barbershop_id = get_my_barbershop_id()`.
- `location_members_staff_read` is PERMISSIVE SELECT and checks that the membership's location belongs to the current tenant. It does not restrict a member to their own assigned locations.
- Neither policy consults the current user's own `location_members` rows.
- `appointments_staff_read_tenant`, insert/update/delete policies check tenant membership and module permission, not location membership.
- `schedule_blocks` and `professionals` retain tenant-level policies; their restrictive permission guards check module permissions but not location assignment.
- `services` has a PERMISSIVE public SELECT policy with `USING (true)`; public visibility is currently table-wide and not conditional on an active public profile or location.
- `shops` has a PERMISSIVE public SELECT policy with `USING (true)`; application-level public profile resolution/visibility checks are separate from this direct Data API policy.
- MFA policies are marked RESTRICTIVE in the live catalog, so they AND with the relevant permissive policy rather than granting access by themselves.

### Required changes for location isolation

1. New location-aware RLS predicates must combine tenant permission with the user's explicit location membership, except organization owners/admins with deliberately organization-wide authority.
2. Do not rely on the current `location_members_staff_read` policy as an authorization check; it currently exposes all membership rows within a tenant.
3. Appointment and schedule-block policies must enforce both the target row's location and the professional's assignment to that location. UPDATE requires the same scope in both USING and WITH CHECK.
4. Location-specific services must be exposed publicly only through the intended public profile/booking API or a carefully constrained public policy; the current global `USING (true)` must be reviewed before exposing location service overrides.
5. Existing public `shops` reads must remain compatible with the directory while ensuring that hidden/private profile data is not accidentally expanded by new location joins.
6. RLS tests must cover: same tenant/different location; same tenant/unassigned manager; multi-location professional; owner/admin; cross-tenant IDs; public anonymous booking reads; and service-role RPC access.

These findings are an architectural gap, not evidence that the current tenant-level RLS permits cross-tenant reads. The missing boundary is within a tenant between physical locations.


## Secondary booking domains — waitlist, walk-ins, reports and event queues (2026-12-06)

Live production metadata confirms that location attribution is absent from the secondary systems surrounding appointments:

| Domain | Current live columns | Enterprise requirement |
|---|---|---|
| `booking_waitlist` | tenant, shop, service, optional professional, preferred date/time, customer contact, linked appointment | Add location context; a vacancy in one location must never be offered as a vacancy in another. |
| `booking_waitlist_vacancies` | appointment, tenant, shop, service, professional, slot date/time, duration, delivery state | Derive and persist location from the source appointment; match waitlist entries by location. |
| `walk_in_queue` | tenant, shop, service, optional professional/appointment, customer contact and queue state | Add location; QR/check-in tokens and wait estimates must resolve to one location, not the whole organization. |
| `appointment_reminder_outbox` | appointment, tenant, scheduled time, status and attempts | Keep location on the appointment and resolve local time/locale through that location when dispatching. |
| `booking_automation_outbox` | appointment, tenant, client, event and status | Resolve location from the appointment; automations may have organization or location scope. |
| `barbershop_period_reports` | tenant, period, immutable JSON snapshot | Add optional location dimension or explicitly distinguish organization-wide reports from location reports. |
| `commissions` | tenant, professional, appointment, amounts and status | Derive location from appointment; preserve historical attribution if professional changes location later. |
| `inventory_movements` | product, tenant, quantity, reason, reference and actor | Derive location from product/transaction and retain immutable stock movement history. |
| `client_notes` / `client_plans` / loyalty | tenant and client; plans may reference services | Decide whether customer profile/notes/loyalty remain organization-wide (recommended) while appointment and financial history can be filtered by location. |

### Behavioural rules

- The customer record remains organization-wide: one customer identity and booking history across all locations. Staff visibility of customer data is nevertheless location-scoped according to assigned permissions.
- A waitlist entry belongs to one location. If a customer is willing to visit multiple locations, represent that as explicit multiple preferences/entries, not implicit cross-location matching.
- Waitlist vacancy generation must copy `appointments.location_id`; slot matching must include it, and notification links must reopen the same location booking context.
- Walk-in QR codes and queue operations must identify a location. The existing tenant-level QR token and global wait-time adjustment are insufficient for multi-location operations.
- Appointment reminders and automations derive timezone, location name, address and local booking URL from the appointment's immutable location attribution.
- Periodic reports should support both organization-level consolidated summaries and per-location breakdowns without duplicating or double-counting appointments.
- Commissions should snapshot the relevant location when generated or derive it from the immutable appointment location; moving a professional later must not rewrite historical attribution.
- Inventory movements and POS sales must preserve the location where stock was held/sold. Transfers between locations should be explicit stock-transfer movements rather than silently changing a product's location.

### Expanded reader/writer audit checklist

- [ ] Waitlist create/list/decline/offer/claim/expiry routes and SQL claim function.
- [ ] Walk-in QR issuance/rotation, public check-in, staff queue transitions and wait estimate calculation.
- [ ] Reminder and automation outbox creation, retries, cron workers and notification templates.
- [ ] Periodic report generation, snapshots, completion state and location-level aggregation.
- [ ] Commissions, inventory movements, POS sales/refunds and completed appointment product sales.
- [ ] Customer portal, loyalty, CRM notes/plans, review links and calendar feeds.
- [ ] Realtime invalidation and dashboard notifications: recipient visibility by location.


## POS — auditoria e reformulação profissional (2026-12-06)

### Estado atual confirmado no código

A inspeção de `main` identificou uma primeira implementação funcional de POS, mas ainda não uma plataforma de ponto de venda completa para operação profissional multi-location:

- A página `app/dashboard/pos/page.tsx` concentra catálogo, carrinho, checkout, histórico e reversões num único componente cliente. A experiência é essencialmente uma grelha de produtos/serviços, carrinho lateral e histórico; ainda não existe uma arquitetura de workspace POS com fluxos operacionais separados.
- O catálogo, serviços e clientes são carregados diretamente do Supabase no browser. O carregamento de clientes está limitado aos primeiros 500 registos; a consulta de produtos/serviços não recebe um contexto de localização explícito.
- O histórico é carregado por `GET /api/enterprise/pos`, tenant-wide, ordenado por data e limitado aos últimos 200 registos. Não há filtros de localização, caixa, operador, estado, método de pagamento ou intervalo de datas no contrato inspecionado.
- O checkout envia método de pagamento, desconto, cliente e linhas para `POST /api/enterprise/pos`. A página não envia `locationId` nem `appointmentId`, apesar de a API e o RPC os aceitarem.
- A API limita o número de linhas e valida valores básicos; o RPC `create_pos_transaction_atomic` volta a validar método, quantidades, preços de catálogo e stock, e grava transação, linhas e movimentos de stock numa única transação PostgreSQL. O RPC é restrito a `service_role`, preservando uma fronteira importante.
- O RPC valida que a localização pertence à organização, mas a inspeção não encontrou validação de que o produto pertence ao stock dessa localização, de que o appointment pertence à mesma localização, nem de coerência entre serviço, localização e appointment.
- O desconto é limitado ao subtotal, mas não existe no contrato inspecionado uma política de autorização/limite por função, motivo obrigatório, aprovação ou trilho de auditoria específico para descontos.
- A reversão atual é total: `refund_pos_transaction_atomic` altera o estado da transação e repõe sempre todas as unidades de produto. Não suporta reembolso parcial por linha/quantidade; o motivo e o detalhe do reembolso não são recolhidos no endpoint analisado.
- O modo `void` também percorre as linhas de produto e repõe stock, pelo que a semântica de anulação versus devolução precisa de ser formalizada e testada. Não assumir que um void significa sempre uma devolução física.
- A reversão é protegida por lock da transação e só aceita estado `completed`; a autorização da API usa o contexto de módulo `pos`, sem evidência neste fluxo de permissões granulares por ação ou âmbito de localização.
- O endpoint de reversão e o checkout não expõem no contrato analisado idempotency keys; uma repetição de pedido após timeout pode exigir reconciliação para evitar duplicação.
- A estrutura atual já tem tabelas de produtos, transações, linhas, movimentos de stock e RPCs atómicos. A reformulação não deve descartar estes dados nem substituir os RPCs por inserts no browser.

Estes pontos são findings do código consultado; ainda falta fechar a auditoria live de policies, constraints, permissões e relações POS/inventory antes de desenhar migrations.

### Objetivo de produto

Reformular integralmente o POS — arquitetura de informação, interface, fluxos, operações e modelo de controlo — para ser um sistema profissional, rápido e fiável, adequado a uma barbearia individual e escalável para organizações Enterprise com várias localizações.

O POS deve reduzir o tempo de checkout, diminuir erros humanos, preservar a rastreabilidade financeira e de stock, e dar ao proprietário uma visão fiável da operação. Não é apenas uma página de vendas com carrinho.

### Experiência e arquitetura funcional pretendidas

1. **Workspace de caixa / checkout**
   - Layout de operação focado, com pesquisa instantânea, categorias, serviços, produtos, favoritos e leitura de código de barras quando disponível.
   - Carrinho persistente durante a sessão, edição rápida de quantidades, remoção, notas por linha e resumo sempre visível.
   - Seleção explícita da localização e da caixa/sessão ativa; o contexto nunca deve ser inferido apenas pelo browser.
   - Associar venda a cliente, marcação e profissional quando aplicável; permitir venda walk-in sem cliente quando a política o permitir.
   - Checkout com métodos de pagamento suportados, pagamentos divididos, montante recebido/troco para numerário, confirmação clara e recibo.
   - Bloquear duplo clique/reenvio e permitir recuperar o resultado de uma tentativa cujo pedido tenha terminado em timeout.

2. **Operação de caixa**
   - Abertura e fecho de caixa por operador, saldo inicial, entradas/saídas justificadas, contagem final e diferenças.
   - Sessões de caixa por localização e operador, com reconciliação de vendas, reembolsos, movimentos manuais e métodos de pagamento.
   - Histórico pesquisável com filtros, detalhe de transação, recibo, repetição de venda e reversão controlada.
   - Estados claros para venda em rascunho, concluída, parcialmente reembolsada, reembolsada, anulada e em reconciliação, conforme o modelo final.

3. **Produtos, serviços e stock**
   - Catálogo organizado por categorias, SKU/código de barras, preço, custo, margem, IVA configurável, imagens e estado.
   - Stock separado por localização, alertas de stock baixo, histórico de movimentos, ajustes justificados e transferências explícitas entre localizações.
   - Não permitir stock negativo por concorrência; movimentos e venda têm de ser atómicos.
   - Snapshot imutável de descrição, quantidade, preço, desconto e imposto por linha para que alterações futuras no catálogo não reescrevam vendas antigas.
   - Serviços ligados a appointments não podem gerar receita duplicada quando o pagamento da marcação e a venda POS representam a mesma cobrança.

4. **Devoluções, reembolsos e anulações**
   - Suportar reembolso total e parcial por linha/quantidade, com motivo, operador, timestamp e método de devolução.
   - Distinguir anulação antes da liquidação, void, devolução física de produto e reembolso financeiro.
   - Repor stock apenas quando a mercadoria é efetivamente recebida e classificada como revendável; produtos consumidos/danificados devem ter tratamento próprio.
   - Nunca apagar nem reescrever a venda original: criar eventos/registos de reversão ligados à transação original, com saldo reembolsado acumulado e prevenção de reembolso acima do valor pago.
   - Exigir permissões e, acima de limites configuráveis, aprovação de owner/admin.

5. **Controlo financeiro e fiscal**
   - Separar subtotal, descontos, base tributável, taxas/IVA por taxa, total, pagamentos recebidos, troco e montantes reembolsados.
   - Relatórios de vendas brutas/líquidas, impostos, descontos, devoluções, métodos de pagamento, ticket médio e desempenho por localização/operador/profissional.
   - Preservar dados de auditoria e exportação contabilística.
   - Requisitos fiscais portugueses (faturação, séries, ATCUD, QR Code, SAF-T e comunicação à AT quando aplicável) exigem análise legal/técnica própria e integração com solução de faturação certificada quando necessária. Não declarar conformidade fiscal nem emitir documentos fiscais legalmente válidos sem validação específica.
   - O recibo interno do POS deve ser claramente distinguido de uma fatura/fatura-recibo fiscal.

6. **Gestão e análise**
   - Dashboard do dia e por período com vendas, lucro/margem quando o custo existe, caixa, descontos, reembolsos, stock baixo e comparações entre localizações.
   - Relatórios por operador e profissional, sem atribuir automaticamente toda a venda a quem está autenticado.
   - Exportações com filtros e totais reconciliáveis com o histórico de transações.
   - Alertas operacionais para diferenças de caixa, falhas de reconciliação, stock crítico e operações invulgares.

7. **Design e usabilidade**
   - Redesenho completo alinhado com Silentra: premium, minimalista, dark charcoal, emerald subtil, hierarquia tipográfica clara e glassmorphism controlado.
   - Desktop otimizado para balcão/monitor e tablet; mobile utilizável para consulta e operações rápidas sem scroll horizontal.
   - Ações primárias acessíveis, atalhos de teclado, foco visível, estados vazios úteis, skeletons, erros recuperáveis e confirmações para operações destrutivas.
   - Interface bilingue pt-PT/en, valores em EUR e formatação localizada; acessibilidade por teclado e leitores de ecrã.
   - Separar o checkout rápido da gestão de catálogo, stock, caixa, relatórios e histórico, evitando um componente monolítico.

### Regras de negócio e segurança não negociáveis

- Todas as operações são sempre tenant-scoped e location-scoped; o servidor resolve a organização, a localização permitida e o operador a partir da sessão/autorização, nunca confia apenas em IDs enviados pelo cliente.
- Owner/Admin podem ter permissões organizacionais explícitas; Managers e Staff só operam nas localizações atribuídas e nas ações autorizadas.
- Permissões separadas para consultar vendas, abrir/fechar caixa, aplicar descontos, ajustar stock, concluir vendas, anular, reembolsar, exportar e consultar relatórios financeiros.
- Limites de desconto e aprovação são configuráveis por organização/localização/cargo; todas as exceções exigem motivo e ficam auditadas.
- Idempotência em checkout, pagamentos, reversões, movimentos de stock e webhooks; concorrência protegida por locks/constraints no servidor.
- Dinheiro deve ser calculado com precisão decimal no servidor/DB, nunca com floats JS como autoridade. Valores e impostos são recalculados no servidor a partir de snapshots/catálogos válidos.
- Transações, linhas, pagamentos, reembolsos, movimentos de stock e eventos de auditoria devem ser imutáveis ou append-only sempre que possível; correções são eventos compensatórios, não edição silenciosa.
- Validar coerência entre organização, localização, produto, stock, serviço, appointment, profissional, caixa, operador e método de pagamento.
- RLS e APIs aplicam o mesmo scope; UI hiding nunca é controlo de segurança.
- Não permitir eliminar fisicamente localizações, sessões de caixa, transações ou produtos com histórico associado; usar arquivo/desativação.
- Logs não podem expor dados de pagamento sensíveis nem PII desnecessária.

### Dependências de auditoria antes da implementação

- [x] Inspecionar schema live completo de POS, linhas, produtos, movimentos, pagamentos, comissões e constraints/FKs. Confirmado que não existe ledger genérico de pagamentos/caixa para vendas das barbearias.
- [x] Inspecionar RLS e grants live para as tabelas POS e inventário, incluindo acesso direto via Data API. Foram confirmados gaps de leitura tenant-wide sem POS permission e grants/default ACL demasiado amplos.
- [ ] Mapear todas as rotas, RPCs, triggers, workers e consumidores que criam vendas, ajustam stock ou revertem transações.
- [ ] Confirmar se existem pagamentos parciais, caixa/sessões, documentos/recibos, impostos e audit log noutros módulos.
- [x] Traçar ligação POS ↔ appointments ↔ commissions para evitar receita duplicada e atribuição errada. A fonte única de liquidação e reconciliação histórica continua por decidir.
- [ ] Fechar semântica de void, refund, devolução física e reposição de stock.
- [ ] Definir modelo de stock por localização e movimentos de transferência.
- [ ] Rever requisitos fiscais portugueses e decidir integração certificada antes de anunciar emissão de faturas.
- [x] Definir matriz-alvo de permissões por ação e localização. Os testes negativos cross-tenant/cross-location continuam pendentes e requerem ambiente descartável.
- [ ] Definir estratégia de migração compatível com transações históricas e rollout faseado.

### Fases de entrega propostas (não iniciadas)

1. Auditoria e modelo de domínio POS; fechar segurança, dados, fiscalidade e integração com booking.
2. Fundação transacional: location-aware stock, sessões de caixa, pagamentos, snapshots, idempotência e reversões auditáveis.
3. Checkout profissional e responsive, separado da gestão e do histórico.
4. Gestão de catálogo, stock, transferências e relatórios.
5. Testes de concorrência, permissões, reconciliação financeira, regressão e piloto por localização.

Nenhuma alteração de código funcional, schema ou dados de produção foi feita nesta etapa.


## POS — verificação read-only do schema live (2026-12-06)

Consultas SELECT a `information_schema`, `pg_constraint`, `pg_policies`, `information_schema.triggers`, `pg_proc` e `pg_indexes` no projeto Supabase de produção. Nenhuma escrita ou migration foi executada.

### Snapshot de dados

| Tabela | Registos |
|---|---:|
| `pos_transactions` | 0 |
| `pos_transaction_items` | 0 |
| `inventory_products` | 1 |
| `inventory_movements` | 2 |
| `commissions` | 0 |
| `locations` | 0 |

Não existem transações POS ou linhas de venda históricas em produção neste snapshot. O produto e os dois movimentos de stock existentes têm de ser preservados; não há ainda vendas POS para backfill.

### Schema e integridade

- `pos_transactions` contém `barbershop_id`, `location_id` nullable, `client_id`, `appointment_id`, subtotal, desconto, total, método, estado, operador e timestamp.
- Os únicos estados permitidos pela constraint live são `completed`, `refunded` e `void`; os métodos são `cash`, `card`, `transfer` e `other`.
- `pos_transaction_items` guarda transação, produto/serviço, descrição, quantidade, preço unitário e total nullable. Não tem snapshot de imposto/custo, desconto por linha, localização ou campos de devolução parcial.
- `inventory_products` tem `location_id` nullable, preço, quantidade, threshold, SKU, categoria e dados de marketplace; não tem no schema live consultado custo unitário nem barcode dedicado.
- `inventory_movements` guarda produto, tenant, quantidade, motivo, referência, operador e data, mas não localização. Os motivos atuais são purchase, sale, adjustment, return e waste.
- `commissions` referencia professional e appointment, mas não location nem POS transaction.
- A FK de `inventory_products.location_id` usa ON DELETE CASCADE; a FK de `pos_transactions.location_id` usa ON DELETE SET NULL. A FK de `inventory_movements.product_id` usa ON DELETE CASCADE e as linhas POS referenciam produto com ON DELETE SET NULL. Para preservar a história, produto/localização com movimentos ou vendas deve ser arquivado, não apagado.
- Não existem tabelas live de pagamentos individuais, splits, sessões de caixa, reconciliações, eventos de reembolso, documentos fiscais de POS ou transferências de stock no conjunto consultado.

### RLS, grants e triggers

- RLS está enabled nas cinco tabelas consultadas: POS transactions, POS items, inventory products, inventory movements e commissions. `FORCE ROW LEVEL SECURITY` está false.
- As policies permissivas de staff encontradas são SELECT tenant-wide. Policies MFA são RESTRICTIVE e acrescentam a condição MFA.
- Não foram encontradas policies permissivas de INSERT/UPDATE/DELETE para utilizadores authenticated nestas tabelas; a criação/reversão usa APIs com admin client e RPCs service-role-only.
- `create_pos_transaction_atomic` e `refund_pos_transaction_atomic` são SECURITY DEFINER, com EXECUTE atribuído a postgres e service_role, não a anon/authenticated.
- O único trigger POS encontrado é AFTER INSERT/UPDATE em `pos_transactions`, que chama `private.create_payment_dashboard_notification()`. Não foram encontrados triggers de auditoria ou de stock nas tabelas POS/inventory consultadas; a atomicidade está concentrada no RPC.
- Índices existentes são sobretudo PKs e índices tenant/product/transaction. Não há índice dedicado a filtros POS por localização + data nem a movimentos por localização.

### Riscos confirmados no RPC live

1. A venda verifica que `p_location_id` pertence ao tenant, mas carrega o produto por `id + barbershop_id + active`; não compara `inventory_products.location_id` com a localização da venda.
2. A validação de appointment verifica apenas `appointment_id + barbershop_id`; não verifica localização nem coerência do cliente/serviço/profissional.
3. O stock é decrementado por produto e tenant, sem contexto de localização; o movimento `sale` não grava localização.
4. A reversão percorre todas as linhas de produto, aumenta stock e cria movimento `return` tanto para `refund` como para `void`. Não existe classificação de condição/receção física nem quantidade parcial.
5. O RPC permite apenas um método de pagamento por transação e grava a venda como `completed` imediatamente. Não existe idempotency key nem ledger de pagamentos no contrato live consultado.
6. O desconto é capped ao subtotal, mas não tem autorização por limite, aprovação, razão ou audit event no RPC.
7. A função usa locks de linha em produtos e na transação para serializar parte das operações, mas não há chave de idempotência para repetição após timeout.
8. O trigger de notificação dispara também em UPDATE; alterações de estado podem gerar notificações adicionais. A semântica e deduplicação desse efeito devem ser testadas na nova máquina de estados.

### Requisitos de desenho que passam a ser bloqueadores

- O stock deve ser modelado por localização e validado na mesma transação que o checkout; movimentos devem ter localização e referência imutável.
- A associação produto/transação/appointment tem de provar o mesmo tenant e a localização correta. Stock global só pode existir como armazém organizacional explícito, nunca por omissão.
- Introduzir ledger de pagamentos e eventos de reembolso para split payments, partial refunds, reconciliação e idempotência.
- Separar void, refund e receção/devolução física; repor stock apenas quando a política e o evento físico o confirmarem.
- Adicionar snapshot fiscal/financeiro por linha, com política de IVA configurada e integração certificada antes de emissão de documentos fiscais.
- Sessões de caixa, movimentos de caixa e fechos devem ser append-only e location-scoped.
- Criar audit trail para descontos, reversões, ajustes/transferências de stock e operações de caixa.
- Manter os RPCs service-role-only como boundary e reforçar validação no servidor; não conceder escrita direta a authenticated para contornar os RPCs.

Nenhuma alteração de schema, dados ou aplicação de produção foi feita.


## Secondary booking flows — reader/writer trace (2026-12-06)

Inspected public waitlist create/decline, staff waitlist management, waitlist vacancy claim/dispatch, public walk-in QR check-in, staff queue management and reminder/automation cron workers on `main`.

### Waitlist

- Public creation is `POST /api/shops/[id]/waitlist`; it accepts shop, service, optional professional, preferred date/time window and customer contact/consent. It validates service/professional against the organization and inserts tenant/shop-scoped rows. There is no `locationId` in the request or insert.
- Staff `GET/PATCH /api/dashboard/waitlist` lists and updates entries by `barbershop_id`, not location. Authorization checks tenant role/agenda permission and Enterprise plan, but not assigned location membership.
- The waitlist vacancy trigger derives shop/service/professional/time from a cancelled appointment. The vacancy and claim RPC compare by `barbershop_id`, shop, service, professional and time, without location.
- `claim_booking_waitlist_vacancies` uses `FOR UPDATE SKIP LOCKED`, lease/recovery and overlap checks. These concurrency controls should be preserved. However, the claim query and overlap checks are tenant-wide; a multi-location release must include location and location timezone in matching and overlap decisions.
- The offer cron uses signed decline links, revalidates the active offer, handles provider acceptance and uses a completion RPC to avoid duplicate email dispatch. Keep these delivery safeguards. Booking links currently point to the organization profile and preselect service/date/time/professional, not a location.
- The waitlist date-window and email formatting currently use `Europe/Lisbon`; location-aware timezone must be used once multiple timezones are supported.

### Walk-ins and QR check-in

- `barbershop_checkin_qr` is one row per `barbershop_id`; the QR token is a single organization-wide bearer token, not location-specific.
- Public `GET/POST /api/check-in/[token]` resolves QR → barbershop → one active shop, lists all active tenant services/professionals, and inserts into `walk_in_queue` without a location.
- Public check-in has a per-tenant/IP rate limit and duplicate-phone protection. The DB has a partial unique index for active phone per tenant; preserve anti-abuse and duplicate controls but scope them to a location where required.
- Position and estimated wait are calculated from the tenant-wide active queue. Staff `GET/PATCH /api/dashboard/walk-ins` also lists and transitions entries by tenant; it checks agenda permission but not location membership.
- Queue state transitions are explicit and use compare-and-set on current status, which is a useful concurrency guard. Professional assignment is validated only against the tenant, not a location.
- A multi-location design needs one QR per location (or an equivalent signed location-specific token), a public context bound to that location, location-scoped queue/position/estimates and manager access restricted to assigned locations.

### Reminder and automation workers

- Appointment reminders use an outbox with claim/recovery RPCs, bounded batches, `FOR UPDATE SKIP LOCKED`, retry/backoff, lease handling and HMAC cron authorization. Preserve these reliability controls.
- The reminder worker loads appointment and barbershop profile, formats date/time with hardcoded `Europe/Lisbon`, and uses the organization address/phone. It has no location attribution to render the correct address, timezone or local booking link.
- The booking-completed automation worker also claims/recoveries outbox events with bounded retries and HMAC authorization. Its dispatch payload currently includes appointment, barbershop and client IDs only; location-scoped automation rules/recipients cannot be resolved from this contract.
- New workers should resolve location from the appointment's immutable location ID and snapshot local timezone/address/name at the relevant lifecycle boundary. Outbox events must remain idempotent and safe under retries.

### Required regression tests and open items

- [ ] Waitlist: same tenant/different location must never cross-match; multi-location professional assignment; correct timezone/date window; booking link preserves location; expired/rejected offers do not leak to another location.
- [ ] Walk-ins: QR for location A cannot create or view location B queue; duplicate phone semantics per location; queue position and wait estimate isolated; manager cannot read/update unassigned locations.
- [ ] Reminders: correct historical location/address/timezone after location settings change; cancellation/reschedule suppression; retries do not duplicate sends.
- [ ] Automations: location-scoped rules/recipients and organization-wide rules are distinguished; event retries remain idempotent.
- [ ] Inspect all remaining waitlist SQL claim/release/expiry functions and live RLS/grants before finalizing migration plan.

No code, schema or production data was changed.


## Live verification — waitlist, walk-in, outboxes and periodic reports (2026-12-06)

Read-only production catalog/schema/count queries were run for the seven tables below. RLS is enabled on all seven; `FORCE ROW LEVEL SECURITY` is false. No permissive policies were returned for these tables; the only policy returned was the restrictive MFA assurance policy on `barbershop_period_reports`. The current application uses server-side service-role APIs/RPCs for these paths.

### Production row counts and state

| Table | Rows / state |
|---|---|
| `booking_waitlist` | 0 |
| `booking_waitlist_vacancies` | 65: 47 completed, 16 no_match, 2 pending |
| `walk_in_queue` | 0 |
| `barbershop_checkin_qr` | 0 |
| `appointment_reminder_outbox` | 0 |
| `booking_automation_outbox` | 72, all completed |
| `barbershop_period_reports` | 33: 20 day, 6 week, 7 month |

### Schema findings

- Waitlist and vacancy rows have tenant/shop/service/professional/date/time, but no location. Vacancy is uniquely keyed by appointment and the queue indexes/matching are tenant/shop/service scoped.
- Walk-in queue has tenant/shop/service/professional/appointment and customer/timing/state, but no location. The QR registry primary key is `barbershop_id`, enforcing one QR configuration per organization.
- Reminder and booking automation outboxes carry appointment and tenant IDs, not location IDs.
- Periodic report snapshots carry tenant, period type/start/end, JSON data and viewed/completed timestamps; there is no location dimension.
- The waitlist/queue/QR/outbox tables have no permissive direct browser policies in the live catalog. Keep access mediated through the existing server-side boundaries.
- Outbox idempotency/queue indexes are present: reminder uniqueness by appointment + scheduled time, automation uniqueness by appointment + event type, waitlist vacancy uniqueness by appointment, and active walk-in duplicate phone uniqueness by tenant.

### Reporting calculation findings

- `GET /api/periodic-reports` calculates and stores immutable closed-period snapshots per organization. It currently loads appointments and POS transactions by `barbershop_id` only and uses `Europe/Lisbon` for period boundaries.
- Revenue currently adds completed appointment service revenue, appointment product revenue (`value_products`) and completed POS transaction totals. This needs a defined single-source-of-truth rule before appointment-linked POS is enabled, otherwise the same product/service can be counted twice if represented in both streams.
- `averageTicket` currently divides service + appointment product revenue by completed appointment count; it excludes POS revenue and POS transaction count. The metric therefore does not represent the average of all sales in the combined revenue total.
- Existing report snapshots are stored once per tenant/period with a unique key; preferences control popups, not retention. Preserve immutable historical snapshots and introduce location-aware snapshots as a new explicit dimension rather than silently rewriting old report JSON.
- The current endpoint authorizes the dashboard module at tenant scope. A location-aware report API must enforce the selected location set and distinguish organization-wide financial reporting from a manager's assigned locations.

### Migration and test implications

- Existing live waitlist rows: none; 65 vacancy records are linked to appointments and must be backfilled from their source appointment once appointment locations exist.
- Existing walk-in and QR rows: none; the new per-location QR model can be introduced without data backfill, while preserving token secrecy and rate limits.
- Reminder outbox: no current rows; new events should derive location from the appointment.
- Automation outbox: 72 completed rows; keep historical events immutable and resolve their location through the source appointment or a captured event snapshot.
- Period reports: 33 historical tenant snapshots; preserve them unchanged. New per-location reporting needs a new key/model and tests proving consolidated totals equal the sum of location totals without double counting.
- Validate outbox retries/leases, HMAC authorization, duplicate delivery protection, waitlist matching, walk-in state transitions, and report snapshot immutability after introducing location scope.

No production data, schema or application code was changed.


## Commissions and analytics — reader/writer trace (2026-12-06)

Inspected `app/api/enterprise/commissions/route.ts`, `app/api/analytics/route.ts` and `app/api/analytics/export/route.ts`.

### Commissions

- Commission list is tenant-wide and capped at 500; there is no location filter.
- Commission creation is an API insert protected by module authorization. It validates that the professional belongs to the tenant.
- When linked to an appointment, the route validates tenant + professional + completed status, then calculates gross from the current service catalogue price plus `appointments.value_products`. It does not use the appointment's captured `service_price` snapshot and has no location attribution.
- The duplicate prevention is a read-before-insert query for an existing appointment commission. The live schema has no unique constraint on `commissions.appointment_id`; concurrent requests can race and create duplicates. This needs a DB-enforced idempotency key/unique constraint after reviewing legacy/manual commission semantics.
- Manual commissions without an appointment accept a client-supplied gross amount, with the percentage taken from the professional's current commission setting. This requires explicit permission, audit reason and immutable rate/amount snapshots.
- The live commission table has 0 rows and no location column. Future location attribution must be snapshotted from the appointment or explicitly supplied/validated for manual commissions; historical commissions must not move when a professional's assignments change.

### Analytics and exports

- Advanced analytics loads appointments by tenant and includes POS transactions only for Enterprise. POS rows expose `location_id`, but appointment revenue is not location-scoped because appointments currently have no location.
- Combined analytics groups POS transactions by `location_id` (null becomes a synthetic "main" bucket), while service/appointment revenue is only organization-wide. This is not a valid complete location P&L until appointment revenue and related product revenue carry location attribution.
- The analytics endpoint uses JavaScript `startOfDay/endOfDay` on parsed dates rather than an explicit location IANA timezone. Location-specific reports must use each location's timezone and make the requested date range semantics explicit.
- POS export sums all returned transaction totals without filtering status; once refunded/void transactions exist, the export's revenue statistic can include reversed sales. The detail table includes status, but the summary needs net completed/partially refunded logic.
- POS export currently omits location, operator, appointment/client association, item detail, refunds and tax breakdown. Appointment export derives total from service snapshot/current service plus appointment product value, which must be reconciled with POS to avoid double counting.
- Periodic report average ticket has a separate inconsistency documented above: its denominator/numerator do not include POS sales even though combined revenue does.

### Required fixes in target architecture

- Snapshot commission base, rate, location and professional at commission creation; use appointment price snapshots, not mutable current catalogue prices.
- Enforce one commission per eligible source event at DB level, with explicit support for multiple legitimate commission components if needed.
- Define how POS service sales relate to appointment service payment and commission generation. A single economic event must not produce duplicate revenue or commission.
- Add location-aware aggregation for appointments, POS, refunds, inventory cost, commissions and cash sessions; consolidated totals must reconcile to location totals.
- Exclude voided/refunded value from net revenue and model partial refunds explicitly.
- Exports must carry the same filters and accounting definitions as the on-screen reports and include a reproducible snapshot timestamp.

No code, schema or production data was changed.


## Customer portal and calendar feeds — reader trace (2026-12-06)

Inspected customer portal appointment list/detail flows, customer-owned ICS feed settings/feed, and organization calendar feed.

### Customer portal

- Customer portal appointment listing combines appointments matched by verified portal email aliases and linked customer account IDs. It returns barbershop name/address, service/professional, price snapshot, status and cancellation/reschedule policy.
- Rebooking URLs are built from the organization public profile and preserve service/professional, but not a location.
- Customer appointment detail/reschedule logic loads shop, service, professional schedules, blocks and appointments at tenant scope. It uses organization weekly schedule and Lisbon timezone helpers; it cannot yet constrain a reschedule to the original location or allow a deliberate cross-location move.
- Customer identity should remain organization-wide, but each booking and visit must retain location attribution. Customer portal history should show the correct location name/address and timezone; rebooking should default to the original location while making any permitted alternative explicit.
- A customer should still be able to see their own bookings across several organizations/locations through the same account, without giving one location's staff visibility into another location's customer history.

### Customer calendar feed

- Customer calendar feed uses an opaque token stored as a hash and resolves the customer's verified email aliases/account IDs. It exports only that customer's own pending, scheduled and cancelled appointments, with service, organization name/address and status.
- The feed has revocation through enable/disable and token versioning. Preserve this revocation model and avoid putting customer identifiers in feed URLs.
- The feed currently has no location fields or explicit timezone metadata; event location is the organization address. Add the immutable appointment location's name/address and location timezone to the event once location attribution exists.

### Organization calendar feed

- Staff calendar feed uses a signed, versioned organization bearer token and can be disabled/revoked by changing its version. It exports tenant-wide upcoming appointments and schedule blocks, currently in `Europe/Lisbon`.
- Feed rows are selected by `barbershop_id` only. Multi-location should support an organization-wide feed and, where useful, a separately scoped location feed. A location token must never retrieve another location's appointments or blocks.
- The inspected feed includes client name, service and client `style_notes` in event data. Before expanding feed usage, review whether free-text style notes are necessary in an external calendar; default to minimum necessary event data and make any sensitive note inclusion explicit/configurable.
- The feed uses the organization address and hardcoded Lisbon timezone. Each event should use the appointment's historical location name/address and location IANA timezone; schedule blocks need the same location dimension.

### Reviews and public identity

- Review claim links are resolved through the organization's public profile slug and shop-scoped hashed token, then exchanged for HttpOnly cookies. This is compatible with the approved single public identity per organization.
- Keep the review/reputation profile organization-wide for SEO and public identity unless a separate product decision calls for location-specific review aggregation. Internal analytics can attribute an appointment/review to location where the verified source permits it; public identity must not split into competing organization profiles.

### Required tests

- [ ] Customer portal displays correct historical location/address and preserves it in rebooking links.
- [ ] Customer reschedule remains within the appointment's location unless an explicit supported location change is selected and revalidated.
- [ ] Customer ICS token only returns appointments belonging to that customer; revocation immediately disables old links.
- [ ] Organization calendar feed remains tenant-wide; location-specific feed tokens are strictly location-scoped and revocable.
- [ ] Calendar exports use each location's IANA timezone and correct historical address.
- [ ] External calendar feed contains only minimum necessary customer data; style notes are excluded by default.
- [ ] Public review claim and organization SEO slug remain compatible with the one-profile-per-organization decision.

No code, schema or production data was changed.


## Realtime and dashboard notifications — live authorization audit (2026-12-06)

Read-only inspection of live `pg_policies`, RLS flags and relevant SECURITY DEFINER functions.

- RLS is enabled on `realtime.messages` and `dashboard_notifications`; FORCE RLS is false.
- Staff appointment Broadcast topic is `barbershop:{barbershopId}:appointments`. Its SELECT policy validates the UUID topic and calls `private.has_barbershop_permission(barbershopId, ['agenda','appointments'])`. It has no location ID or location-membership check.
- Public availability topic is `barbershop:{barbershopId}:availability`; its read policy checks whether the organization has public booking enabled. This payload is intentionally only an invalidation hint; keep it non-sensitive and read-only.
- Dashboard notification SELECT/UPDATE policies require `recipient_user_id = auth.uid()` and `private.can_read_dashboard_notification(barbershop_id,type)`; an additional RESTRICTIVE MFA policy applies. The helper accepts tenant + event type, not a location.
- Notification Realtime topic is `user:{userId}:notifications`, readable only by the matching authenticated user. Trigger functions are SECURITY DEFINER and execute is postgres-only; `can_read_dashboard_notification` is SECURITY DEFINER and executable by authenticated.
- These controls provide tenant/user isolation today, but do not distinguish a manager who is assigned to location A from one who is not assigned to location B. The event metadata and access helper need an immutable location reference and must re-check current location membership/permission on read and subscription.
- Do not put customer or appointment data into Broadcast payloads. Keep Broadcast as invalidation-only and refetch through an authorized, location-scoped API.

### Required multi-location changes and tests

- [ ] Define whether staff agenda channels are organization-wide or location-specific; managers subscribe only to assigned location topics, owner/admin can explicitly subscribe organization-wide.
- [ ] Extend notification rows/events with location attribution where the source event has a location; organization-level events remain explicitly organization-scoped.
- [ ] Update `can_read_dashboard_notification` and Realtime policies to validate current membership, not merely topic UUID or tenant role.
- [ ] Test staff from same tenant but different locations, staff removed from a location, cross-tenant IDs, and owner/admin organization-wide access.
- [ ] Keep public availability broadcasts non-sensitive; determine whether a location-specific topic is useful or whether organization-wide invalidation is simpler and safe.

No production policy, function or data was changed.


## Location administration and authorization — live audit (2026-12-06)

Inspected both location CRUD APIs, module/tenant authorization helpers, live constraints, indexes, policies and row counts.

### Duplicate location CRUD APIs

Two active API surfaces manage the same locations table:

- /api/enterprise/locations: GET/POST only; validates JSON size/allowed keys, but supports only name/slug/phone/address.
- /api/barbershops/[barbershopId]/locations: GET/POST/PATCH/DELETE; accepts opening/closing times and active state, but uses permissive request.json() parsing and exposes physical DELETE.
- Both count existing locations and then INSERT, with no transaction/advisory lock around quota enforcement. Concurrent requests can exceed the plan limit.
- Both use requireModuleContext('multi_location','team'), which resolves tenant and module permission but does not check location membership. The owner is the only role automatically exempted from module permission checks in this helper.
- The second endpoint checks the path tenant against the authenticated tenant, which is good; the first derives tenant from the session. They should converge into one canonical service/route with identical validation, authorization, quota and audit semantics.

### Live authorization model gaps

- location_members contains location_id, user_id and role (owner/manager/staff), unique per location/user. It has no tenant_id, no explicit permission set, and no constraint ensuring the referenced user belongs to the same tenant as the location.
- Its live SELECT policy lets any authenticated user in a tenant read every membership row for that tenant; it does not restrict to the caller's own memberships. There are no authenticated write policies after hardening; mutations are server-mediated.
- locations SELECT policy is tenant-wide, not membership-scoped.
- barbershop_member_permissions is keyed only by user_id (one row per user), with a JSONB permission map and barbershop_id. It cannot represent different permissions at different locations without a new scoped layer.
- services has public SELECT policy USING (true); this exposes all service rows to anon/public through the Data API, not only public services for the requested shop. Existing app paths may use server filtering, but the policy itself is globally permissive. Before adding location-specific service overrides, replace with a narrowly scoped public policy that only returns fields/rows intentionally public.
- professionals has tenant-level authenticated read/write policies plus restrictive module permission guards; there is no location membership dimension.
- professionals already has unique (barbershop_id,user_id) for linked user accounts, which supports one canonical professional identity per organization. Do not duplicate professional rows per location.

### Live data/index snapshot

- locations: 0 rows; location_members: 0 rows; barbershop_member_permissions: 0 rows.
- professionals: 5 rows; services: 8 rows.
- Location membership has unique (location_id,user_id) and a user index, but no composite tenant/location/user key.
- Existing appointment foreign keys reference tenant, professional and service independently. They do not prove that the professional/service belongs to the same tenant as the appointment at the database FK level, nor can they express location assignment. Server/RPC checks remain essential; future composite tenant-scoped FKs should close this gap where compatible with existing IDs.
- inventory_products.location_id currently cascades on location delete; POS transaction location uses SET NULL. Physical deletion is unsafe for historical integrity and should be removed from the canonical API in favour of archive/deactivation.

### Target authorization model

- Resolve tenant from the authenticated identity; resolve requested location from the tenant and verify active state.
- Organization owner/admin receive explicit organization-wide access. Every other staff member must have a current location_members assignment for the selected location plus the relevant action permission.
- Permission evaluation is intersection, not union: tenant/module entitlement AND role/action grant AND location membership. A location membership alone never grants access to billing, refunds, exports or other privileged actions.
- Make membership tenant-safe using a composite relationship/constraint (location, tenant, user) or a controlled membership RPC that validates the user’s tenant on every write.
- Add an explicit organization-level permission scope for owners/admins; don't infer organization-wide access from missing membership rows.
- Use one canonical location administration API, transactionally enforce location quota with an organization advisory lock or DB-side quota RPC, and append audit events for assignment, removal, role and permission changes.
- Archive locations; prohibit physical deletion when any operational/historical row references the location.

### Tests required

- [ ] User from tenant A cannot be added to location in tenant B.
- [ ] Manager assigned to A cannot read/update B or list B's members.
- [ ] Staff removed from A loses access immediately, including existing sessions and Realtime subscriptions.
- [ ] Owner/admin can operate across locations only through explicit organization scope.
- [ ] Concurrent location creation cannot exceed plan quota.
- [ ] Legacy endpoint and canonical endpoint cannot diverge in validation or authorization; legacy route becomes a compatibility wrapper or is retired.
- [ ] Public anonymous service query returns only intentionally public service data for the requested organization/location.

No code, schema, policy or production data was changed.


## Public identity, SEO, sitemap and embed prerequisites (2026-12-06)

Inspected public profile resolver, profile page metadata, Enterprise landing page, sitemap, robots, public profile API and booking-data endpoint.

### Confirmed current public identity

- The public resolver uses one canonical shop profile per barbershop and supports base slug plus Pro/Enterprise custom slug. This matches the approved organization-level identity model.
- The public profile page builds metadata and canonical URL from the organization slug. Enterprise profiles with an active hosted landing page canonicalize to /site/{organizationSlug}; direct /barbershops/{slug} requests redirect to the hosted landing page except explicit booking mode.
- The Enterprise hosted landing page loads organization-wide services, professionals, reviews and organization opening hours. It has no location selector or location-specific landing route yet.
- Public booking availability endpoint accepts shopId + date + serviceId + optional professionalId. It loads organization-wide services, professionals, schedule blocks and appointments, and uses Europe/Lisbon. It does not accept a location.
- Public API v1 route is deliberately disabled (PUBLIC_API_ENABLED=false), and the public API documentation/LLM discovery states it is disabled. It cannot be treated as an existing live embed API.
- No existing external booking embed loader/SDK or postMessage protocol was found in the inspected repository paths. The current Enterprise hosted landing page is not an embed for an external site.

### SEO and sitemap findings

- Sitemap builds dynamic public profile URLs from shops.slug when public_profile_enabled is not false. It separately adds active Enterprise hosted landing URLs from barbershop_landing_pages.
- For an Enterprise shop with an active hosted landing page, sitemap can therefore include both /barbershops/{slug} and /site/{slug}, although the profile page metadata declares /site/{slug} canonical and the profile route redirects to it. The sitemap should emit only the final canonical URL per organization.
- Sitemap does not yet include location URLs. The new location pages should be included only when their location visibility/publication state is enabled, with canonical URLs under the organization profile.
- robots.txt permits public profile, directory and landing content and excludes private dashboards/API paths; this policy can remain organization-centric, while each location page's indexability is controlled by its publication state and canonical metadata.
- Organization-level JSON-LD currently emits one Barbershop entity with the organization's address/phone. For multi-location organizations, use one parent Organization/brand entity plus a distinct Barbershop/LocalBusiness entity per published location, linked with parentOrganization and unique location URL/address/geo/hours. Avoid outputting multiple conflicting LocalBusiness entities at the same organization URL.
- Directory listing visibility and direct public profile visibility are separate settings in the current product. Preserve that distinction: hidden from directory does not necessarily mean private URL; location public visibility must be a third explicit setting.

### Embed and custom-domain contract prerequisites

- Do not expose the disabled generic public API as the embed contract. Define a dedicated, versioned public Booking Engine surface that takes organization public identifier + location context, returns only public booking data, and delegates final booking creation to the same atomic server RPC.
- For an external website, use the planned cross-origin iframe loader. The iframe URL must carry only public organization/location identifiers and optional booking preselection, never secrets or customer data.
- The embed configuration needs exact allowed-origin entries, ownership verification, revocation, per-origin rate limits, secure postMessage origin/source checks, restrictive framing policy generated for the registered origin, and a documented CSP contract. CORS alone is not an authorization boundary for iframe embedding.
- The inspected routes resolve by slug and do not show a custom-host/domain-to-organization resolver. If custom domains are in scope later, host mapping, ownership verification, TLS readiness, canonical-host policy and domain revocation must be designed separately; do not assume custom domains already work.
- Preserve the existing single-location booking URLs by resolving the default location server-side. Multi-location direct URLs should preselect a published location; the organization URL should ask the customer to choose when there is no default.

### Required SEO/embed tests

- [ ] Enterprise organization sitemap contains only the canonical hosted page, not a redirecting duplicate.
- [ ] Location sitemap entries are emitted only for published locations and have unique canonical URLs.
- [ ] Location pages include correct local address, phone, geo, hours and timezone metadata; organization identity remains singular.
- [ ] Directory-hidden but directly public organization/location URLs follow the explicit visibility policy.
- [ ] Location slug changes preserve redirects and avoid canonical loops.
- [ ] External embed refuses unregistered origins; revoked origin stops rendering; postMessage rejects wrong origin/source.
- [ ] Public embed payload contains no private customer/staff fields and is rate-limited.
- [ ] Booking availability and creation remain bound to the same selected location.

No code, schema, SEO metadata, sitemap or production setting was changed.


## Live SQL function audit — waitlist and outbox claims (2026-12-06)

Inspected live definitions via pg_get_functiondef and EXECUTE ACLs. No function was invoked; all inspection was catalog/definition read-only.

### Waitlist vacancy claim

- claim_booking_waitlist_vacancies is SECURITY DEFINER and EXECUTE is granted only to postgres/service_role. It first recovers stale offers, then claims pending vacancies using FOR UPDATE SKIP LOCKED, bounded batches, attempt limit and 20-minute offer expiry.
- It prevents overlapping active offers and checks appointments/schedule blocks before matching. These safeguards are important and must survive the location migration.
- All overlap and matching predicates are tenant-wide: barbershop_id + shop/service/professional/date/time, without location_id.
- Vacancy matching requires an active service/professional within the tenant, but does not check whether that service/professional is assigned to the vacancy's location.
- Vacancy timestamps are persisted as date/time fields derived from UTC appointment timestamps. Claim horizon compares slot_date to a Europe/Lisbon date, while overlap comparisons reconstruct UTC timestamps. A location-aware implementation must use an unambiguous timestamptz instant internally and convert to each location's IANA timezone only for customer-facing date windows/formatting.
- enqueue_booking_waitlist_vacancy is a SECURITY DEFINER trigger function. It selects the organization's shop, derives UTC slot_date/slot_time from the cancelled appointment, and upserts one vacancy per appointment. It has no location attribution.
- The trigger function's EXECUTE ACL is postgres-only, as expected for a trigger.

### Reminder and automation outbox claims

- claim_appointment_reminder_events and claim_booking_automation_events are SECURITY DEFINER; EXECUTE is postgres/service_role only.
- Both use bounded batches and FOR UPDATE SKIP LOCKED to prevent concurrent workers claiming the same rows.
- Reminder claim returns id, appointment_id, barbershop_id, scheduled_for, reminder_type and attempts; it does not return location.
- Automation claim returns id, appointment_id, barbershop_id, client_id and attempts; it does not return location.
- Preserve service-role-only claims, bounded retries, lease recovery and HMAC-protected cron endpoints. Extend event context by resolving the appointment's immutable location (or storing a location snapshot), not by trusting an arbitrary client-provided location.

### Permission and data minimization

- Waitlist claim function returns customer name, email and phone to the trusted worker. Keep this payload confined to service-role workers and do not expose claim RPC output to authenticated browser clients.
- Add location identity and timezone to the claim result only as server-derived values. Do not expand customer PII returned to workers beyond fields needed for offer delivery.
- Tests must cover simultaneous claims, stale lease recovery, location-specific overlapping offers, location-specific professional assignments, DST transitions, and expiry across local midnight.

No production functions, grants, queue rows or data were changed.


## POS professional redesign — live audit and target operating model (2026-12-06)

Status: **POS audit in progress.** This section records the confirmed current implementation and the target model; it does not authorize implementation or production changes.

### Scope inspected

- `app/dashboard/pos/page.tsx` and `app/dashboard/pos/overview/page.tsx`
- `app/api/enterprise/pos/route.ts`
- `app/api/enterprise/pos/[transactionId]/reversal/route.ts`
- `app/api/enterprise/inventory/route.ts`
- `create_pos_transaction_atomic` and `refund_pos_transaction_atomic` migrations
- Live table columns, constraints, indexes, RLS policies, function grants, triggers and row counts in the production Supabase project.

### Confirmed current implementation

1. **Sale creation is transactional.** `create_pos_transaction_atomic` inserts the transaction and item rows, locks product rows with `FOR UPDATE`, validates tenant ownership and current catalogue price, checks available stock, decrements stock and writes inventory movements in one database transaction. The function is `SECURITY DEFINER` and its EXECUTE grant is restricted to `service_role` and the database owner. Preserve this server-only authorization boundary and atomicity.

2. **The UI is not location-aware yet.** The checkout page reads active products, services and up to 500 clients directly through the browser Supabase client. Its current checkout payload sends payment method, discount, client and items, but does not send `locationId` or `appointmentId`. The API and RPC accept both values, so the current UI leaves these links unused and created sales have no location/appointment attribution through this flow. The history endpoint returns tenant-wide transactions, newest first, capped at 200, with no location, operator, cash-session or date filters.

3. **The location check is incomplete inside the RPC.** The RPC verifies that the optional location belongs to the tenant, and that products/services, client and appointment belong to the tenant. It does not assert that a product's `location_id` matches the transaction location. A product from another location (or an unassigned/shared product) can therefore pass the current product ownership check. Service availability is also validated at tenant scope because no location-service assignment is present in this flow. Do not treat tenant ownership as proof of location authorization.

4. **The inventory model is shared with marketplace.** `inventory_products` is reused by POS and marketplace sales; both channels can decrement the same stock. `inventory_products.location_id` is nullable. `inventory_movements` has no `location_id`; its reason constraint currently allows `purchase`, `sale`, `adjustment`, `return` and `waste`, but no transfer reason or paired source/destination movement. The inventory creation API can set initial `stock_quantity` directly without writing an opening movement. The movement table's product FK cascades on product deletion, which can erase movement history. The target must unify POS, marketplace and manual inventory activity under one location-aware stock ledger; never add a parallel POS-only stock counter.

5. **Line snapshots are partly sound.** POS line items retain description, quantity and unit price. Live schema confirms `total` is a stored generated column (`round(quantity * unit_price, 2)`), so line totals are computed by PostgreSQL. The transaction header snapshots subtotal, discount and total. However, the current model has no per-line discount allocation, tax category/rate/amount, cost snapshot, barcode/SKU snapshot or professional attribution. Keep the generated total unless a deliberate tax/discount line model replaces it.

6. **Payment capture is a single-method field, not a payment ledger.** A transaction stores one `payment_method` from `cash`, `card`, `transfer` or `other`; it does not store multiple tender allocations, amounts by tender, provider references, cash received, change, settlement status or payment reconciliation. The public schema scan found no POS cash-session, cash-drawer, refund-ledger or split-payment tables. The current RPC marks a sale `completed` immediately; there is no separate payment state machine.

7. **Refund and void both reverse the entire sale and restock everything.** The reversal API accepts only `mode: refund | void`. The RPC locks the transaction, only permits a currently `completed` sale, returns every product quantity to stock and writes `return` movements before setting status to `refunded` or `void`. No amount, line selection, reason, approval, returned-item condition or refund tender is captured. A financial refund must not itself prove that physical stock was returned. Void, refund, physical return and restock must become distinct, linked events.

8. **There is no checkout idempotency key.** The transaction RPC has no request key or uniqueness constraint to deduplicate a retry after a network timeout. A repeated POST can create another completed transaction and decrement stock again. Introduce a tenant-scoped idempotency key with a stable request hash and a replay-safe response.

9. **Discount controls are not policy-driven.** The UI accepts a free-form monetary discount; the RPC clamps it to the subtotal but does not enforce a permission, maximum percentage/amount, reason, approval threshold or per-line allocation. The API also uses permissive `request.json()` parsing rather than the shared bounded/allowed-key JSON validation used by newer routes.

10. **The POS interface and overview have correctness/UX gaps.** The history table forces a 950px minimum width and horizontal scrolling. The current main page compares the stored void status `void` with `voided`, so a void can fall through to a raw, untranslated state label. The overview computes today/7-day/30-day windows as rolling elapsed durations from the browser clock, not location-local business-day boundaries. Both pages consume the same 200-row history cap, so high-volume shops can get incomplete period totals. The overview separates fully reversed transaction value from completed revenue, but partial refunds cannot be represented.

11. **Commission and accounting linkage is incomplete.** Existing commissions are appointment-oriented and do not have a POS transaction/payment-allocation relationship or location dimension in the inspected model. The future design must snapshot the commission basis, professional, rate and location, enforce source-event idempotency at the database layer, and distinguish appointment service settlement from an independent POS service sale. A single economic service must not be recognized twice or generate duplicate commission.

### Production snapshot (read-only, 2026-12-06)

| Table | Rows |
|---|---:|
| `pos_transactions` | 0 |
| `pos_transaction_items` | 0 |
| `inventory_products` | 1 |
| `inventory_movements` | 2 |
| `commissions` | 0 |

The two current inventory movements are both sales of one unit and have no location attribution. No POS sale history currently exists in production, so an actual refund/cash-session lifecycle cannot be validated against production examples.

RLS is enabled on the five inspected POS/inventory/commission tables; FORCE RLS is false. Current authenticated policies are tenant-level read policies (plus the restrictive MFA policy); there is no location membership scope on these records. The inspected POS RPCs remain service-role-only. Table-level grants to `anon` and `authenticated` are broader than the effective RLS policies, so least-privilege GRANT cleanup should be included as defence-in-depth after checking every legitimate browser read path. No production table, policy, grant, function, trigger or row was changed by this audit.

### Target domain model

The new POS should be built around a small set of explicit, append-only business records. Names below are conceptual; exact table names and migration shape remain subject to the complete audit and design review.

- **Sale / transaction:** tenant, mandatory location for location-based sales, operator, cash session, client, optional appointment, origin channel, request idempotency key, immutable totals, created/settled timestamps and explicit status. Persisted lifecycle should distinguish draft/awaiting payment, paid/completed, partially refunded, refunded and voided; never rewrite a completed sale into a different economic event.
- **Sale lines:** immutable description/SKU, product or service reference, quantity, unit price, line discount allocation, tax category/rate/amount, net/gross amounts, cost snapshot and (where relevant) professional/appointment attribution. Preserve enough snapshot data to render history after catalogue changes or archiving.
- **Payments/tenders:** one or more allocations per sale, each with method, amount, state, provider/reference metadata and settlement timestamps. Cash tender records amount received and change; split tender is supported only when allocations reconcile exactly to the amount due.
- **Refunds and returns:** append-only refund records linked to the original sale/payment, amount and line allocations, tender, actor, mandatory reason and approval metadata. A physical return records item condition/disposition separately. Restock only when the item is physically received and classified as sellable; damaged/waste returns create a non-sellable movement. Cumulative refunds cannot exceed the amount actually captured.
- **Cash sessions:** scoped to a location and cash drawer/operator policy, with opening float, cash sales, cash refunds, paid-in/paid-out movements, expected closing balance, counted balance, variance, close actor and immutable close snapshot. Expected cash is calculated from the opening float plus cash receipts and paid-ins, less cash refunds and paid-outs. Reconciliation by non-cash tender is separate.
- **Inventory ledger:** one source of truth for POS, marketplace and staff stock operations. Every movement carries tenant, location, product snapshot/reference, signed quantity, reason, source event, actor, timestamp and idempotency reference. Transfers create a linked outbound and inbound movement; they never silently move a product's stock between locations. On-hand values may be maintained as a transactional projection, but every change must have a ledger record.
- **Commission and settlement linkage:** commission rows reference a unique source economic event and retain professional, location, gross/net basis, rate and amount snapshots. Appointment completion is a booking fact; collection is a financial fact. Appointment service payment through booking checkout, POS checkout or manual settlement must resolve to one payment allocation/revenue event, not duplicate appointment revenue and POS service revenue.
- **Audit trail:** immutable events for discounts, overrides, sale settlement, refund approvals, voids, cash movements, stock adjustments/transfers, session close and permission-sensitive actions. Record actor, tenant, location, source record, reason, request ID and before/after state where applicable; never store full payment-card data or secrets.

### Required permission boundaries

Access must be the intersection of plan/module entitlement, organization role, current location membership and the specific action permission. Owner/admin organization-wide access must be explicit; a manager assigned to one location must not see or mutate another location's sales, customers, stock, cash, refunds or reports.

Define and test granular capabilities such as: view POS, create sale, apply discount (with limits), override price, open/close cash session, record cash-in/out, perform stock adjustment, transfer stock, create refund, approve refund, void sale, view/export reports and administer fiscal integration. Keep privileged writes behind authenticated server routes and service-role RPCs; RLS must independently enforce tenant and location reads. Remove unnecessary direct table DML grants from browser roles after the application read/write paths are fully mapped.

### Target UX / information architecture

The POS should become a touch-first, tablet/desktop-first operational workspace, with usable mobile fallback and no horizontal page scrolling:

1. **Checkout:** fast search, categories/favourites and barcode input; explicit location/session context; product and service catalogue; compact cart; client, booking and professional context; tax/discount breakdown; split-tender payment; cash received/change; clear completion and retry-safe recovery.
2. **Sales:** searchable/paginated history with date, location, operator, client, appointment, status, item and payment filters; sale detail with immutable receipt snapshot and traceable linked events.
3. **Cash:** open/close session, float, paid-in/out, expected vs counted balance, variance and method-by-method reconciliation.
4. **Products & stock:** SKU/barcode, category, cost and margin, per-location on-hand, low-stock alerts, receipts, adjustments, stocktakes and explicit transfers.
5. **Returns & refunds:** line-level return disposition, partial/full refunds, reason, approval and tender-aware refund.
6. **Reports:** gross/net sales, tax, discounts, refunds, tender mix, average ticket, operator/location performance, stock valuation and reconciliation; all dates use the relevant location timezone and the same filters as exports.

The interface must preserve cart state across transient errors, prevent duplicate submissions, expose actionable failure/retry states, support keyboard and touch workflows, keep destructive actions explicit, and provide accessible status/confirmation feedback. UI totals must always be explained by reconciliable server-side records.

### Portugal fiscal boundary

A POS sale record or a document's internal label does not determine its fiscal classification. Under article 2(b) of Decreto-Lei n.º 28/2019, a "documento fiscalmente relevante" includes receipts and other documents, whatever their name, that can be presented to a customer to check the goods/services supplied. Article 7(2) sets mandatory elements for documents that enable this checking and explicitly requires an indication that they do not constitute an invoice. A customer-facing POS printout therefore cannot be assumed to be a harmless internal receipt.

**Certified-software applicability is conditional, not universal.** Under article 4(1), the issuer must exclusively use software previously certified by AT whenever at least one statutory criterion applies, including: previous-year turnover above €50,000; use of invoicing software; or an obligation to have/choice to have organized accounting. Article 4-A, added by Decreto-Lei n.º 49/2025 and in force since 2025-07-01, also allows taxpayers to use invoicing applications provided by AT. Each barbershop's own tax/accounting circumstances must be assessed; Silentra must not assume a single result for every tenant.

Where customer-facing documents are processed electronically, the legal design needs to account for the required document sequence, issue date/time, issuer name/NIF, item/service descriptions and quantities, price/tax information or tax-inclusive price, and explicit non-invoice wording where applicable. Article 7(3) establishes QR and unique document code requirements; AT guidance clarifies ATCUD obligations for fiscal documents and that QR is mandatory for fiscal documents issued by AT-certified software. The applicable series, ATCUD, QR, SAF-T(PT), communication to AT, correction/credit-note, cancellation and retention flows must be confirmed for the issuer and document type before building them.

**Product boundary until fiscal scope is approved:**
- Keep POS sale, payment, stock and cash records as operational records.
- Do not label or market a POS screen, printout, PDF or email as an invoice, fiscal receipt or legally compliant fiscal document unless issued through an appropriately certified/authorized solution and validated for the shop's tax regime.
- Do not generate any customer-facing sale document merely under an "internal receipt" label until its Article 7(2) classification and mandatory content are reviewed. A safe initial POS may provide an internal staff-only sale detail and link the operator to the shop's existing fiscal invoicing solution.
- Before a customer document is introduced, obtain Portuguese accounting/legal validation and choose either an AT-certified invoicing integration or the applicable AT-provided invoicing app. Define who owns document series and credentials (the shop/issuer, not Silentra globally).

Official sources checked on 2026-12-06:
- [Diário da República — Decreto-Lei n.º 28/2019, consolidated version in force (last change 2025-03-27)](https://diariodarepublica.pt/dr/legislacao-consolidada/decreto-lei/2019-119662485) — articles 2, 4, 4-A, 6, 7 and 11. The consolidated text is informative and does not replace the original acts.
- [Diário da República — Decreto-Lei n.º 49/2025](https://diariodarepublica.pt/dr/detalhe/decreto-lei/49-2025-912653926) — adds article 4-A, effective 2025-07-01.
- [AT — Regras de faturação](https://info.portaldasfinancas.gov.pt/pt/apoio_ao_contribuinte/Negocios/Faturacao/Regras_de_faturacao/Paginas/default.aspx).
- [AT — Âmbito de aplicação do ATCUD](https://info.portaldasfinancas.gov.pt/pt/apoio_contribuinte/questoes_frequentes/Pages/faqs-00594.aspx).
- [AT — Código QR](https://info.portaldasfinancas.gov.pt/pt/apoio_contribuinte/questoes_frequentes/pages/faqs-00084.aspx).

This is product/engineering risk guidance, not a legal or accounting opinion. No certification status is claimed for Silentra.

### Remaining audit work before implementation

- [x] Trace the principal stock writers/readers across POS, Marketplace, product management and appointment product capture. Remaining: confirm any rare legacy/admin writer before migration.
- [x] Trace appointment payment/prepayment, commission generation and analytics/periodic-report/export consumers. Remaining: approve one revenue/settlement source of truth and reconcile historic business events.
- [ ] Complete location-aware authorization review for every POS, stock, refund and reporting endpoint. Code-level gaps and RLS/API inconsistencies are documented; negative same-tenant cross-location tests remain blocked until an isolated fixture exists.
- [x] Review retention, deletion/archive semantics and append-only guarantees for sales, line items, refunds and inventory movements. Requirements are documented; FK/soft-archive changes remain implementation work.
- [ ] Decide whether Silentra integrates an existing certified invoicing provider or keeps fiscal document issuance outside POS; confirm the decision with a Portuguese accounting professional.
- [ ] Produce the final schema/API/state-machine specification and migration/backfill plan; validate it on a disposable database before any production change.

**No POS implementation, schema change, production mutation, merge or deployment was performed.**


### Cross-channel stock, marketplace and appointment settlement trace (2026-12-06)

This follow-up extends the POS audit across every confirmed stock writer, the marketplace order lifecycle, appointment completion/prepayment and financial reporting. It remains a read-only audit.

#### Inventory and marketplace

- The product management POST/PATCH endpoints write `inventory_products.stock_quantity` directly from the form payload. New products can therefore begin with an on-hand quantity without an opening ledger movement, and later edits can overwrite stock without an adjustment movement, actor/reason record or atomic coordination with a concurrent sale.
- The Enterprise inventory create endpoint also accepts an initial stock quantity and inserts it directly into `inventory_products`. This must become an explicit opening balance / receipt / adjustment event rather than an untracked scalar write.
- Confirmed stock-changing database paths are: POS sale RPC (decrement + `sale` movement), POS full reversal RPC (increment + `return` movement), marketplace order creation RPC (decrement + `sale` movement), and marketplace cancellation RPC (increment + `return` movement). The online marketplace and physical POS reuse the same product stock value. POS/marketplace stock writes are row-locked and transactional; catalogue stock edits bypass that ledger boundary.
- Marketplace order creation reserves/decrements stock immediately when an order is submitted, not when a recorded payment is captured. Its schema has no payment method, payment status, amount-captured, settlement timestamp or provider payment reference. The order email explicitly describes itself as an order receipt, not an invoice. Order statuses (pending → confirmed/preparing/ready/shipped/delivered/completed) represent fulfilment progress, not proof of settlement.
- Marketplace cancellation is a separate atomic operation: it restores all ordered item quantities and writes `return` movements for cancellable orders; completed orders cannot be cancelled. Preserve the existing status-event history and idempotent same-status handling, but connect cancellation/restock to explicit stock disposition and payment/refund records in the future.
- The live marketplace schema confirms there are no financial-payment columns. The current two production marketplace orders are both `completed`; that status cannot be interpreted as paid because settlement is not represented in the table.

#### Appointment completion, sold products and prepayments

- Normal appointment completion updates the appointment itself with `status = completed`, one `payment_method` and an aggregate `value_products` / `description_products`. It does not create POS payment/tender records or stock movements. The API accepts only one payment method (`cash`, `mbway`, `card`).
- The completed-appointment product editor stores `products_sold` snapshots and the aggregate `value_products`, but it does not reference `inventory_products`, decrement stock or create `inventory_movements`. Products can therefore appear as sold revenue without a corresponding inventory issue. This path must be consolidated into the same stock and payment ledger as the POS, while keeping legacy appointment snapshots readable.
- The historical completed-appointment API payload omits `service_price`, but the live database has the BEFORE INSERT/UPDATE trigger `appointments_sync_service_price`, which calls `set_appointment_service_price()` and fills the snapshot from the tenant-owned service when the value is null. A read-only live check found 188 appointments with a service and 0 missing price snapshots. Therefore, the earlier concern that this endpoint necessarily leaves historical service prices exposed to later catalogue changes is not supported by the current live evidence; preserve and test this trigger during the multi-location migration. Rows without a matching service or pre-trigger legacy rows still require explicit reconciliation.
- MB WAY prepayments are manual review holds, not an integrated payment-provider ledger. Booking creation saves `payment_status = awaiting_review`, the configured amount in `payment_amount` and a short expiry; staff confirmation changes the payment status to `confirmed` after review. The schema stores no transaction/tender record for that receipt. The configured amount may be a partial percentage/fixed deposit, while later appointment completion stores only one method and not the amount of the remaining balance. Split settlement (deposit + remaining cash/card/MB WAY) cannot currently be reconciled.
- The POS API/RPC accepts `appointmentId`, but the current checkout UI does not send it. Even when supplied through the API, the current contract does not establish how much of the appointment has already been paid, validate outstanding balance, prevent duplicate collection, or create a settlement allocation. Linking a POS sale to an appointment must not automatically create a second service revenue event.

#### Commission and reporting findings

- Appointment commission generation is a read-before-insert flow. It checks for an existing row by `barbershop_id + appointment_id`, then inserts; the live index scan found no unique constraint/index for that pair, so concurrent requests can race and create duplicates.
- The appointment commission base is recalculated from the current `services.price + appointments.value_products`, rather than the captured `appointments.service_price`. The table snapshots `gross_amount` and `commission_percentage` once inserted and derives `commission_amount`, but contains no `location_id`, POS transaction/payment ID or generic source-event key. Manual commission creation accepts a client-supplied gross amount, with the professional's current rate applied. The future model requires explicit permissions/reason for manual overrides, source-event idempotency, and immutable snapshots of the relevant price/rate/location.
- `/api/analytics` includes completed appointment service/product value, and for Enterprise adds completed POS transaction totals. POS service items can represent the same economic service already counted on the completed appointment. The current UI does not link checkout to the appointment, so the system has no reliable settlement relationship to prevent the same haircut/service being counted in both sources. Its appointment aggregates are organization-wide, without location attribution, while POS has `location_id`; per-location combined revenue is consequently incomplete.
- The analytics Enterprise POS query is capped at 5,000 rows. The periodic-report POS loader uses a 10,000-row limit without pagination. High-volume periods can be truncated unless reports use a bounded cursor/paged or database aggregate query.
- Periodic reports add completed appointment service + appointment products + completed POS totals, but `averageTicket` divides only appointment service/product revenue by completed appointment count and ignores POS sales. The numerator and population therefore do not describe the same revenue scope.
- The HTML appointment export adds service + product value for every appointment row regardless of status, while only separately counting completed/cancelled rows. Its “revenue” summary can include scheduled and cancelled appointments. The HTML POS export sums every POS transaction total and discount regardless of status, so refunded/void rows can inflate its financial summary. The Excel POS export also includes every status in its rows, without a reconciled net-revenue summary. These must all consume the same canonical filtered accounting query.
- Existing marketplace order value is not part of the current analytics/periodic-report revenue source. Because Marketplace has no payment ledger, its completed fulfilment status cannot safely be added as revenue until an actual payment/settlement state is introduced.

#### Additional production snapshot (read-only, 2026-12-06)

| Dataset | Rows |
|---|---:|
| `appointments` | 188 |
| `appointments` with `status = completed` | 75 |
| `appointments` with `payment_status = confirmed` | 5 |
| `appointments` with `payment_status = awaiting_review` | 0 |
| `marketplace_orders` | 2 |
| `marketplace_orders` with `status = completed` | 2 |
| `barbershop_period_reports` (current distribution) | 34 (21 day, 6 week, 7 month) |

These are operational status counts only; they do not prove cash settlement. No customer-level data was copied into this document.

#### Audit checklist update

- [x] Trace the principal stock writers across POS sale/reversal, Marketplace create/cancel, product creation/edit and completed-appointment product capture. Remaining: confirm every legacy/rare admin path before migration implementation.
- [x] Trace appointment completion and manual MB WAY prepayment state, commissions, analytics and current HTML/Excel/periodic-report consumers. Remaining: define and validate the single source-of-truth settlement policy and reconcile historical data.
- [ ] Complete location-aware authorization review and negative same-tenant cross-location tests in a disposable environment. Route-level authorization gaps are documented; production has zero location/member fixtures.
- [x] Review retention, deletion/archive semantics and append-only guarantees for sales, line items, refunds and inventory movements. Physical deletion risks and compensating-event rules are documented.
- [ ] Decide whether Silentra integrates an existing certified invoicing provider or keeps fiscal document issuance outside POS; confirm the decision with a Portuguese accounting professional.
- [ ] Produce the final schema/API/state-machine specification and migration/backfill plan; validate it on a disposable database before any production change.

**No application code, production schema, grants, policies, data, migration, merge or deployment was changed by this follow-up.**


### Location authorization and retention follow-up (2026-12-06)

#### Authorization boundary confirmed in route code

- `requireModuleContext` resolves the authenticated user, organization/tenant ID, role, plan and organization module permission. It does not resolve or return permitted location IDs, and does not consult `location_members`.
- The POS API uses `requireModuleContext('pos', 'pos')`; inventory uses `requireModuleContext('inventory', 'inventory')`; product management uses the POS module permission; commissions uses the commissions module permission. Their data queries filter by `barbershop_id`, not by the current user's location memberships.
- The POS history endpoint returns organization-wide transactions. The inventory and marketplace product management endpoints return organization-wide products. The commissions endpoint returns organization-wide commissions. The analytics endpoint reads appointments organization-wide and does not accept a location filter. The inventory create endpoint validates that an optional `locationId` belongs to the tenant, but does not check whether the acting member is assigned to that location.
- The reviewed `location_members` table is not used in these route authorization paths. Therefore, a team member who has the relevant organization module permission is not currently constrained to their assigned locations by these endpoints. This is a missing same-tenant location-isolation layer, not a finding that tenant IDs are ignored.
- The reviewed live RLS policies on POS, inventory and commissions are tenant-level SELECT policies; they do not scope reads by `location_id`. RLS is enabled but not FORCE RLS, and the reviewed API handlers use the admin/service-role client. These server routes must therefore enforce both tenant and location scope explicitly; RLS alone is not providing location isolation.

#### Current production testability

- Live `locations`: 0 rows.
- Live `location_members`: 0 rows.
- Live `inventory_products`: 1 row.

There is currently no live multi-location/member assignment fixture on which to exercise positive and negative cross-location requests. Code inspection confirms the missing scope checks, but dynamic same-tenant cross-location authorization tests remain blocked until an isolated test fixture/disposable environment is provisioned. Do not create test locations or modify production data as part of this audit.

#### Deletion and history retention risks

- `DELETE /api/barbershops/[barbershopId]/locations?id=...` physically deletes the location rather than marking it inactive/archived. The endpoint currently requires organization-level `team` permission but does not require the location to be empty or inspect dependent history.
- Live FK definitions confirm `pos_transactions.location_id ON DELETE SET NULL`: a physical location deletion can erase the sale's direct location attribution while preserving the transaction itself.
- `inventory_products.location_id ON DELETE CASCADE`, and `inventory_movements.product_id ON DELETE CASCADE`: deleting a location can delete its products and then their movement history. This is incompatible with an auditable multi-location stock ledger.
- `pos_transaction_items.product_id ON DELETE SET NULL` preserves line snapshots but loses the catalogue link; `pos_transactions.appointment_id ON DELETE SET NULL` and `commissions.appointment_id ON DELETE SET NULL` preserve rows but lose their source link. These historical references should be archived/soft-deleted rather than physically removed.
- Product management's DELETE handler is already a soft archive: it sets `active = false` and disables marketplace visibility/featured placement. Preserve this pattern. A product with sales or inventory movements must never be physically deleted as part of normal operations.
- Marketplace order items reference products with `ON DELETE RESTRICT`, which can block product deletion where marketplace history exists. POS and stock-history deletion behavior is less protective and needs to be brought to the same retention standard.
- Tenant deletion currently cascades tenant-owned POS, marketplace and inventory data. Any future account/tenant deletion flow must be treated separately from ordinary operational archive and must respect legal retention, export and deletion obligations.

#### Acceptance requirements added

1. Resolve action permissions and location membership in one server-side authorization context. Owner/admin organization-wide scope must be explicit; managers/staff must be scoped to assigned locations by default.
2. Enforce location constraints in route queries, server write handlers and transactional RPCs; reject forged location IDs and cross-location product/service/client/appointment references.
3. Apply matching RLS policy scope as defence-in-depth for browser-readable tables; minimize grants for browser roles and do not rely on the UI to isolate location data.
4. Location removal must be an archive/deactivation operation. Prevent hard deletion while operational history exists; keep the location identity/address/timezone snapshot on historic sales, movements, commissions and reports.
5. Inventory products, movements, POS sales and their line snapshots must retain history through archive. Reclassify any exceptional data purge as a separate audited retention process.

**Audit status:** route-level findings are confirmed; live same-tenant cross-location tests are not yet executable because the production project has zero locations and zero location memberships. No production fixtures were created and no data was changed.


### Operational record lifecycle and mutation surface (2026-12-06)

A repository-wide search of the current application paths found no direct application handler that deletes POS transactions, POS line items, inventory movements or commissions, and no direct update handler for those records. The only POS transaction state mutation found is the service-role-only `refund_pos_transaction_atomic` RPC behind the reversal route. This is a useful starting boundary, but it does not yet provide a complete append-only financial ledger.

- POS refund/void is one full-sale reversal operation; it changes the transaction status and restocks all product lines. There is no separate refund record, no line-level refund, and no explicit reason/approval/tender record. Inventory movements written by reversals preserve actor and source transaction ID, but the transaction itself does not have a durable reversal/audit event distinct from its current status.
- The POS table has no general update/delete route. Preserve this restricted mutation surface; introduce explicit state-transition RPCs rather than generic updates.
- The commissions application API currently exposes list and create only. No commission approve/pay/void transition handler was found in the repository search. The database enum-like status check allows `pending`, `approved`, `paid`, `void`, but a supported state machine, actor/reason metadata, timestamps and payment-batch linkage are not implemented in the inspected route.
- Inventory movements have no direct application edit/delete path in the current search. Treat them as append-only; corrections must create compensating movements, not rewrite previous rows. However, the product FK's `ON DELETE CASCADE` means a hard product deletion can still erase the history, so FK and archival design must change together.
- Marketplace order status changes are performed through `update_marketplace_order_status_atomic`; the lifecycle migration appends `marketplace_order_events` on insert/status update. Same-status retries return the existing order. There is no normal order-delete handler found, but order-event FK is `ON DELETE CASCADE`; retention policy must prevent historical event deletion through parent removal.
- Marketplace cancellation is a distinct service-role-only RPC that restores stock. It is not a POS refund and does not create a payment refund record because Marketplace has no payment ledger.
- Current production POS transaction and line tables are empty, and commissions are empty. No POS history needs an in-place conversion today, but current inventory movements and completed appointments are existing business history and must not be dropped or silently revalued.

**Design rule:** financial, inventory and commission events must be append-only. A correction is represented by a compensating event linked to the original, with actor, timestamp, reason and idempotency key. Archive catalogue and location identities; do not hard-delete parents of operational history.


### POS schema gaps and acceptance test matrix (2026-12-06)

#### Final schema/index inventory reviewed

The live column, constraint, FK and index scan confirms the current tables are a minimal POS/inventory foundation, not a financial operating ledger:

- `inventory_products` has optional SKU, unit price, a single `stock_quantity`, optional `location_id`, low-stock threshold and Marketplace fields. There is no barcode, cost price, tax classification/rate, reorder quantity, archival timestamp or per-location balance table. SKU is not protected by a tenant-scoped unique index in the inspected index set.
- `inventory_movements` has product, tenant, signed quantity, reason, generic `reference_id`, actor and timestamp only. It has no location, source-type discriminator, source event ID with FK semantics, idempotency key, unit-cost snapshot, transfer pair or reversal reference. Its only operational index is product/time.
- `pos_transactions` has tenant, optional location/client/appointment, subtotal, discount, total, single payment method, status, operator and created timestamp. It has no cash-session ID, payment state, idempotency key, tax breakdown, currency snapshot, refund totals, settled timestamp or immutable customer/location/operator display snapshots. The index set lacks dedicated location/status/time query coverage and idempotency uniqueness.
- `pos_transaction_items` has product/service references, description, quantity, unit price and a generated line total. It has no SKU/barcode snapshot, tax class/rate/amount, line discount, cost/margin snapshot, professional attribution or returned quantity.
- `commissions` has professional, optional appointment, gross, rate, generated amount, status and timestamps. It has no location, source-event key, POS/payment source, approved/paid actor/timestamps, payment batch or unique appointment/source constraint.
- `marketplace_orders` and item rows have fulfilment data and immutable product name/unit-price/quantity snapshots, but no payment/settlement ledger. Marketplace items restrict product deletion; order status events cascade with the order.
- Useful existing constraints to preserve: stock cannot go negative; quantities must be positive for POS/Marketplace lines; sale-line totals are generated by the database; product/service/appointment/tenant FKs prevent several invalid references; sale creation and stock decrement are transactional and row-locked.

#### Product/catalogue and stock architecture decision still open

The next design must explicitly choose whether product identity is organization-wide with separate per-location balances, or separate location-specific stock items referencing a shared organization catalog. Do not mix the two models.

Preferred evaluation candidate: organization-level product identity/catalogue (SKU/barcode, name, category, price/tax/cost defaults and archived state) plus a location-specific stock balance/projection and append-only location inventory ledger. This makes one brand catalogue reusable across branches while keeping stock, replenishment and transfers local. If locations need different selling prices, tax treatment or product variants, model those as explicit location-specific overrides rather than duplicating product identities or treating one stock counter as shared. Marketplace must explicitly select a fulfilment location and reserve/issue from that location's balance. This is a recommended design direction, not yet a final approved schema.

#### Acceptance test matrix — required before production rollout

| Area | Acceptance test | Required result |
|---|---|---|
| Tenant isolation | User submits another tenant's product, sale, appointment, client or location ID | Rejected; no rows or stock changes |
| Location isolation | Manager assigned to location A reads or mutates location B sales/products/stock/refunds/cash/reports | Denied; no data leakage |
| Location reference integrity | Sale location A contains a product/service/appointment assigned only to B | Rejected unless an explicit shared-catalog policy allows it |
| Owner/admin scope | Organization owner/admin works across locations | Only when organization-wide permission is explicit and audited |
| Checkout idempotency | Repeat the same checkout request/key after timeout or double-click | One sale, one set of tenders and one inventory issue; replay returns original result |
| Idempotency mismatch | Reuse a key with a different normalized request body | Conflict; no second sale |
| Price snapshots | Change product/service price after a completed sale | Historic receipt, margin and reports remain unchanged |
| Stock concurrency | Two checkouts compete for the last units | No negative stock; at most one checkout succeeds |
| Inventory adjustment | Create opening balance, receive stock, count correction, damage or waste | Every stock delta has an actor, reason, location, source and ledger entry in the same transaction |
| Product archive | Archive product with old sales/movements | Product hidden from new sale; history and line snapshots remain readable |
| Stock transfer | Transfer stock A → B, including concurrent sale at either location | Paired outbound/inbound ledger movements; balances reconcile atomically; no cross-location shortcut |
| Split tender | Pay one sale using multiple methods | Sum of settled tender allocations equals amount due exactly; no silent rounding gap |
| Cash tender | Cash received exceeds amount due | Received amount, applied amount and change are stored separately and reconcile |
| Appointment deposit | MB WAY deposit already confirmed, remaining balance paid at POS | Only outstanding balance can be captured; total settlement equals appointment due; duplicate deposit/collection rejected |
| Appointment/POS revenue | Complete appointment and settle it via POS | One economic service event in net revenue; no duplicate booking + POS service recognition |
| Appointment products | Sell catalog products during appointment | Inventory ledger decrements exact location stock; item/price snapshots preserved |
| Partial refund | Refund one line or amount over multiple operations | Cumulative refunds cannot exceed captured payment; original sale remains traceable |
| Refund tender | Refund a card/cash/split-tender sale | Refund allocations reconcile to original tender policy and captured amount |
| Physical return | Refund without receiving item; receive sellable item; receive damaged item | Money refund and stock restock are distinct; only sellable returned goods increase sellable on-hand |
| Void | Void an unpaid/unsettled sale vs reverse an already-settled sale | Void and refund have different allowed state transitions; settled payment is never silently erased |
| Discount/override | Staff exceeds discount/price override limit | Requires permission, configured ceiling, reason and (when needed) second-person approval |
| Cash session | Open float, cash sales/refunds, paid-in/out, close and count | Expected cash = float + cash payments + paid-in − cash refunds − paid-out; variance immutable and attributable |
| Cash concurrency | Two operators attempt incompatible actions on a shared drawer/session | Serialized or rejected; no duplicated tender or close |
| Commission | Re-submit commission generation or race two requests for same source event | One commission per configured source event; rate/base/location snapshots immutable |
| Commission correction | Refund/partial refund after commission generation | Commission adjustment/reversal is explicit and linked; paid commission is not silently rewritten |
| Marketplace | Mark order completed without recorded settlement | Fulfilment status does not add financial revenue |
| Marketplace cancel | Cancel order with reserved stock | Exactly one cancellation/release and one stock return; retries do not duplicate stock |
| Reporting | Compare dashboard, periodic report, CSV/HTML/XLS exports and sale history | Same canonical filters and ledger totals; excludes voids and deducts partial/full refunds consistently |
| Pagination | Generate reports beyond current 5k/10k/20k limits | All matching rows included exactly once; stable cursor/order |
| Timezone | Query daily/weekly close around daylight-saving transitions | Boundaries follow the location IANA timezone; no missing/double-counted records |
| Retention | Archive/delete location, product, appointment or staff identity with historic transactions | Historic location/product/professional/operator values remain attributable; no cascade deletes operational evidence |
| Fiscal integration | Issue a legally fiscal document through selected provider | Provider's legal/certification requirements, document sequence, ATCUD/QR, status/retry and cancellation flows are verified; internal receipt is never labelled invoice |

#### Release gates

1. **Domain and ledger:** approve sale/payment/refund/return/cash-session/commission state machines and one canonical revenue definition.
2. **Data integrity:** approve the organization catalog versus location-specific stock model, migration/backfill, append-only constraints, idempotency and archive strategy.
3. **Authorization:** implement tenant + location + action authorization in server handlers/RPCs and matching RLS; add positive and negative multi-tenant/multi-location tests in a disposable Supabase environment.
4. **Accounting:** reconcile appointment deposits, appointment completion, POS service/product sales, Marketplace fulfillment and refunds without duplicate revenue.
5. **Operations and UX:** pass cashier/day-close, inventory, refund, reporting, responsive keyboard/touch and failure-retry tests.
6. **Fiscal boundary:** document provider choice and obtain Portugal-specific accounting validation before enabling fiscal invoicing.
7. **Production rollout:** backup, migration dry-run, reconciliation report, staged rollout/rollback plan and post-deploy verification. No rollout until every release gate has an owner and passing evidence.

This matrix is the acceptance baseline for the POS workstream. It does not mark the audit complete and does not authorize implementation.


### QA and operational reporting consistency checks (2026-12-06)

#### Automated QA coverage observed

- Existing QA covers the POS route's presence in navigation, selected UI/locale contracts, product catalogue validation, the client-history FK preserving POS client references, Marketplace status-request validation, and notification event permissions.
- The security QA checks the commission API's request validation/tenant binding and the Marketplace order status API. The notification QA checks the existing POS notification type allowlist.
- The repository search did not find dedicated tests that exercise the POS sale RPC's full transactional behaviour, refund/void stock effects, idempotency, same-tenant location isolation, cash reconciliation, split tender, appointment settlement or report reconciliation. Existing coverage is predominantly source-contract/security-shape checks, not end-to-end ledger tests.
- The new POS acceptance matrix above must be implemented as deterministic database/API tests against disposable tenants and locations. Source-string tests alone are insufficient for atomicity, race conditions, amount conservation or authorization guarantees.

#### Additional platform-admin metric and notification findings

- The live `get_platform_admin_reports(integer)` function calculates `marketplaceRevenue` by summing `marketplace_orders.total` where `status = 'completed'`. Marketplace status is fulfilment-only and the table contains no payment ledger. This metric is not verified cash/revenue; it should be renamed to fulfilled order value/GMV or excluded from financial revenue until settlement is recorded.
- The same function includes POS `total` for `completed` or `paid` statuses. The live POS constraint currently allows `completed`, `refunded`, `void`; this is not a current data inconsistency, but future state changes must update the metric definition centrally instead of relying on legacy aliases.
- The database trigger `private.create_payment_dashboard_notification` emits `payment.received` on POS insert with `completed`, `payment.refunded` when status becomes `refunded`, and `payment.voided` when status becomes `void`. The current notification permission helper allows POS users to read those types. The future partial-refund lifecycle must add an explicit notification event without misrepresenting an in-progress refund as a full refund.
- Marketplace order status notifications and timeline events are operational fulfilment messages. They must not be interpreted by reporting or downstream consumers as payment settlement.

#### Updated reporting rule

All user-facing and platform-admin reporting must consume a canonical accounting projection/ledger with explicit event types and amounts: captured payment, refund, refund reversal, void, stock cost, commission liability and tax liability. Fulfilment state, appointment completion and booking counts must remain separate measures from payment settlement. Naming must distinguish gross order value, captured gross payments, refunds, net captured sales and recognized revenue rather than using a generic `revenue` label for mixed operational statuses.


### Payment-like records are domain-specific, not a POS ledger (2026-12-06)

A read-only schema/function scan found no generic merchant payment ledger, cash-session model or refund ledger elsewhere in the live database. Two payment-adjacent structures exist, but neither is a replacement for POS settlement:

- `billing_documents` is for Silentra subscription billing: its required `manual_request_id` references `subscription_requests`, the seller snapshot defaults to Silentra, and its migration explicitly calls the record an internal `PAYMENT_RECEIPT` that is not a Portuguese fiscal invoice/receipt. It is not a document or payment record for a barber's sale to their own customer. Live snapshot: 4 documents, all type `PAYMENT_RECEIPT`.
- `client_plan_payments` is a recurring client-membership payment schedule tied to a single `client_plans` row, customer and billing period, with amount, paid/pending status, one payment method and paid timestamp. It is domain-specific to monthly service plans; it does not support arbitrary sale line items, multiple tenders, cash sessions, partial refunds, per-location stock, or POS transaction linkage. Live state scan found 1 row with status `paid`; this does not change the conclusion.
- MB WAY appointment prepayment fields are booking-level manual review state, not a generic tender ledger, as already documented above.

Do not reuse or broaden these tables implicitly. The POS needs its own settlement model or a deliberately shared accounting abstraction with explicit domain references, idempotency, location scope, refund semantics and retained snapshots. Keep Silentra's own subscription-payment documents separate from barber-to-customer commerce.


### Current POS customer-document surface (2026-12-06)

A targeted scan of the current POS page, overview, API routes and Portuguese locale strings found no POS invoice/receipt renderer, PDF/download action, browser print action or thermal-printer integration. The `Receipt` component in the checkout/history is only a Lucide icon/section marker; it does not generate a customer document. The current POS is therefore a sales recording/history surface, not a document-emission solution.

This distinction matters for the redesign: adding a printable or shareable customer-facing "receipt" is a new product capability and must pass the fiscal classification in the Portugal boundary above before release. The initial redesign can keep detailed sale views internal to authenticated staff while the operator opens the barber's existing fiscal invoicing system/provider for customer documents. Do not silently add an unverified PDF, print template or email attachment as part of the visual redesign.


### Effective SQL grants and default-privilege gap (2026-12-06)

A direct, read-only check of `has_table_privilege`, `pg_class.relacl`, `pg_default_acl` and `pg_policies` confirms a broader least-privilege issue on the POS/inventory tables.

#### Effective table privileges

For each of `pos_transactions`, `pos_transaction_items`, `inventory_products` and `inventory_movements`, both PostgreSQL roles `anon` and `authenticated` currently have table-level `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `REFERENCES`, `TRIGGER` and `TRUNCATE` privileges according to `has_table_privilege`. The table owner is `postgres`. RLS is enabled, but `FORCE ROW LEVEL SECURITY` is false.

The effective policies on these four tables are:
- `authenticated`: tenant-scoped `SELECT` policy only (plus the restrictive MFA policy).
- `anon`: no applicable RLS policy.
- no permissive `INSERT`, `UPDATE` or `DELETE` policy for client roles.

Thus the table grants do **not** by themselves prove that ordinary REST INSERT/UPDATE/DELETE operations can bypass the current RLS default-deny policies. However, the grants are unnecessarily broad and grant dangerous future blast radius. Critically, PostgreSQL explicitly does not apply RLS to whole-table operations such as `TRUNCATE` or `REFERENCES`; the current effective `TRUNCATE` privilege therefore bypasses row policies at the database privilege layer. This is a material hardening gap, even though the current audit has not demonstrated an externally reachable PostgREST route that exposes arbitrary SQL/TRUNCATE.

#### Default privileges explain the grants

The live `pg_default_acl` entries for both object creators `postgres` and `supabase_admin` in schema `public` include all table privileges (`arwdDxtm`) for `anon`, `authenticated` and `service_role`. The live `pg_class.relacl` for the four audited relations has the same broad grants.

Migration `20261123102000_restore_service_role_public_schema_privileges.sql` grants all existing table privileges to `service_role` and adds a default grant to `service_role` for future tables created by `postgres`. It does not revoke the existing/default privileges for `anon` or `authenticated`, and the current live default ACL for `postgres` still includes them. The live `supabase_admin` default ACL is also still broad. The migration comment that future access will be controlled by explicit client grants/policies is therefore not matched by the currently observed live default ACL.

#### Required remediation before POS rollout

1. Revoke unnecessary table privileges from `anon` and `authenticated` on these POS/inventory tables. Retain only the exact browser permissions genuinely required by mapped read paths; preferably route privileged reads through authorized server handlers.
2. Remove client-role `TRUNCATE`, `TRIGGER`, `REFERENCES`, and all unneeded DML grants. RLS is not a substitute for SQL least privilege.
3. Correct default privileges for every role that creates objects in `public`, including `postgres` and `supabase_admin` where administratively permitted. Keep trusted backend privileges for `service_role`; do not blanket-revoke public access from intentionally public catalog tables without mapping them.
4. Add a migration/QA assertion that newly created internal tables do not inherit client-role DML/TRUNCATE grants. Test the effective ACL and RLS behavior for anon/authenticated/service_role after migration.
5. Inventory the broader public-schema default grants beyond these four tables before applying global defaults changes; do not break deliberately public tables or established browser SELECT flows.

This is still a finding, not a production remediation. No grants, default privileges, RLS policies or table rows were changed during the audit.

Reference: [PostgreSQL documentation — Row Security Policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) states that normal row operations are policy-gated but `TRUNCATE` and `REFERENCES` are not subject to row security.


### Public-schema privilege exposure scope (95-table scan, 2026-12-06)

The ACL follow-up was expanded from the four POS/inventory tables to every base/partitioned table in the live `public` schema. This remains a read-only check.

| Metric | Live result |
|---|---:|
| Public base/partitioned tables | 95 |
| Tables where `anon` has `TRUNCATE` | 32 |
| Tables where `authenticated` has `TRUNCATE` | 34 |
| Tables where `anon` has at least one INSERT/UPDATE/DELETE grant | 31 |
| Tables where `authenticated` has at least one INSERT/UPDATE/DELETE grant | 35 |
| Tables with RLS enabled | 95 |
| Tables with FORCE RLS | 0 |

The high-risk table-name scan confirms that this extends beyond POS to business-critical records, including (non-exhaustive): `appointments`, `commissions`, `locations`, `location_members`, `professionals`, `services`, `shops`, `users`, `marketplace_orders`, `marketplace_order_items`, `marketplace_order_events`, `inventory_products`, `inventory_movements`, `pos_transactions`, `pos_transaction_items`, `customer_segments`, `customer_tags`, `customer_tag_assignments`, `customers`, `automation_rules`, `automation_runs`, `marketing_campaigns` and `subscription_requests`.

These counts describe PostgreSQL table-level grants, not proof that all REST operations are currently exploitable. The policies on individual tables differ; the POS/inventory sample has tenant SELECT policies only and no write policies, giving default-deny for normal INSERT/UPDATE/DELETE under RLS. RLS is nevertheless not a control for `TRUNCATE` or `REFERENCES`, and none of the scanned tables is FORCE RLS. Do not equate "RLS enabled" with "all operations are row protected".

The live default ACLs show why the broad grants recur: both `postgres` and `supabase_admin` default table privileges in `public` include all table privileges for client roles. The existing internal-table revocation migration hardens a selected list (audit logs, queues, platform settings, rate limits and verification tokens), but does not comprehensively cover the business-critical tables above. The later service-role restoration migration adds service-role grants without removing the client-role default ACL entries.

#### Required security remediation strategy

This finding now belongs to the cross-platform database-security workstream, not only the POS redesign.

1. Produce an authoritative table classification: public-read catalog, authenticated tenant-read, server-only internal/ledger, or intentionally client-write with scoped RLS.
2. Build an explicit privilege matrix by table and role. Revoke broad client-role DML/TRUNCATE/REFERENCES/TRIGGER grants by default; re-grant only explicitly required SELECT/column-level privileges for public or browser paths.
3. Correct default privileges for all roles that create objects in `public` (confirmed `postgres` and `supabase_admin`) so new tables do not inherit client-role DML/TRUNCATE. Keep `service_role` access; validate ownership/membership and migration execution context before altering defaults for `supabase_admin`.
4. Add QA that inspects `pg_default_acl`, `relacl`, `has_table_privilege`, RLS policies and API behavior. Include negative checks that anon/authenticated cannot TRUNCATE internal or business-critical tables.
5. Preserve deliberate anonymous SELECT for public booking/profile catalogs and deliberate authenticated writes where needed. Never apply a blanket revoke without first mapping the current web and mobile browser-client call sites.
6. Roll out in a dedicated security migration after staging validation and a complete dependency map; this audit has not executed any revoke or default-privilege change.

PostgreSQL documents that row policies apply to normal row reads/writes, but operations applying to the entire table such as `TRUNCATE` and `REFERENCES` are not subject to RLS: [Row Security Policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html). This explains why the present grants matter despite all 95 tables reporting RLS enabled.


### POS navigation and operational surface audit (2026-12-06)

A targeted UI/API review of the POS shell, checkout, catalogue, Marketplace store and order-management pages found a fragmented operational surface.

#### Current navigation and duplicate routes

- The shared `app/dashboard/pos/layout.tsx` navigation exposes four tabs only: checkout (`/dashboard/pos`), products (`/dashboard/pos/produtos`), Marketplace orders (`/dashboard/pos/pedidos`) and POS reports (`/dashboard/pos/overview`). There is no cash-session/closeout screen, inventory ledger/stocktake screen or refund workspace.
- `/dashboard/pos/produtos` implements product CRUD, stock quantity editing, low-stock metrics, publication visibility, Enterprise Marketplace featured placement and Marketplace sales-mode settings.
- `/dashboard/pos/loja` is a second store/catalogue workspace. It independently implements product CRUD/archive using the same `/api/marketplace/manage/products` routes; it also implements Marketplace order listing and its own status-advance/cancel operations using `/api/marketplace/orders` and `/api/marketplace/orders/[orderId]`.
- `/dashboard/pos/pedidos` is a third operational surface for Marketplace orders. It repeats order listing, filters, status progression, cancellation and event timeline with its own UI logic and the same API routes. The main POS navigation points here, not to `/dashboard/pos/loja`; repository search found no production in-app link to the `loja` route outside QA references. Treat `loja` as a legacy/parallel route to consolidate or redirect, not as a second permanent workflow.
- Both product interfaces allow `stockQuantity` to be edited through the same product API, which directly updates `inventory_products.stock_quantity` without appending an inventory adjustment event. The separate UI paths therefore multiply the number of ways to perform an unledgered stock correction.
- The Marketplace orders API GET returns tenant-wide results capped at 200 with no date/location/cursor filters. Both order UIs load the same capped collection; high-volume history is incomplete.
- The `/loja` page loads catalogue and orders together with `Promise.all`; one failed request blocks the whole page even if the other dataset loaded successfully. The dedicated `/pedidos` page avoids coupling product loading to order loading.
- The dedicated Marketplace order email is labelled an order-received/confirmation receipt and explicitly states it is not an invoice. This is a Marketplace fulfilment message, not POS sale settlement or a POS fiscal document.

#### Target POS information architecture

Consolidate the current routes into a single coherent operational workspace, with one canonical implementation for each workflow:

1. **Checkout** — fast product/service search, current location and cashier context, cart, linked client/appointment, professional attribution, discount approval, tender allocation, cash received/change, and idempotent completion.
2. **Sales & payments** — one canonical ledger/history across in-person POS, appointment settlement and later Marketplace captured payments, but with visible channel/status distinctions. Searchable cursor-paginated history and complete immutable transaction detail; no Marketplace fulfilment order is shown as a paid sale until actual settlement exists.
3. **Cash management** — open/register session, opening float, cash-in/out, cash receipts/refunds, expected vs counted balance, closeout and variance.
4. **Products & inventory** — one catalogue CRUD surface; stock by location; opening balances, receiving, adjustments, stocktakes, transfers, low-stock rules, SKU/barcode/cost/tax metadata and archive. Marketplace publication is a sales-channel configuration within the same product record, not another product-management page.
5. **Online orders** — one Marketplace order centre for fulfilment actions and status history. Keep order/fulfilment states distinct from payment settlement and refunds. Remove duplicate status-management UI from the legacy `loja` route and redirect old links once migration is complete.
6. **Returns & refunds** — dedicated line/amount-aware financial refund workflow, physical return disposition, approval and traceability. Do not reuse Marketplace cancellation as a sale refund.
7. **Reports & reconciliation** — dashboards backed by the canonical accounting projection; operational fulfilment KPIs separated from captured sales, refunds, net sales, tax, inventory cost, commissions and cash variance.
8. **Settings & fiscal integration** — location-specific register settings, permission profiles, payment provider configuration and approved invoicing integration. Fiscal emission remains disabled until its legal/provider scope is validated.

Navigation must be responsive and role-aware. A cashier should land directly in checkout; managers see operational tools for their assigned locations; owners/admins may explicitly switch organization-wide context. Avoid a 4-tab shell that hides or scatters required financial operations. The exact visual hierarchy and responsive interaction model will be specified during UX design after the domain/state machine is approved.

**No UI routes/components or API handlers were modified in this audit.**


### Stripe and merchant payment-provider boundary (2026-12-06)

A repository search and route inspection confirmed that the current Stripe integration is for **Silentra's own B2B plan subscriptions**, not for a barbershop collecting money from its customer.

- `/api/stripe/embedded-checkout` creates a Stripe Checkout Session with `mode: subscription`, a verified Silentra plan price, and metadata for the barbershop owner/subscription. The checkout return page explicitly says it is a subscription request.
- The Stripe webhook resolves the subscription to the barbershop billing account and synchronizes the subscription record. Subscription invoice payments also feed Silentra growth/subscription revenue reporting.
- No `PaymentIntent` creation/confirmation flow, Stripe Terminal integration, merchant connected-account payment flow or appointment/POS payment webhook was found in the repository search.
- The POS stores `cash`, `card`, `transfer` or `other` as a manually selected payment-method label; this does not establish that a payment provider actually captured/settled the amount.
- Appointment completion stores a manually selected `cash`, `mbway` or `card` label. The MB WAY prepayment process is manual proof/review with amount and expiry, not a PSP payment confirmation webhook.
- Marketplace order creation records fulfilment and amount but has no tender/payment provider record. The email says the shop handles payment questions directly.

Therefore, the POS architecture must treat payment capture/integration as a separate product capability from the existing Silentra subscription billing integration. It must not reuse Silentra's platform subscription Stripe customer or Checkout session as the barbershop merchant account. An integration decision must explicitly cover merchant onboarding/connected-account ownership, supported Portuguese payment methods, capture/refund webhooks, idempotency, settlement timing, fee reporting, provider outage recovery and reconciliation. The POS must continue to support accurately recorded external/manual tenders as a distinct state until a merchant payment provider is integrated; a method label alone must never imply provider-confirmed settlement.


### Marketplace retry safety and order idempotency (2026-12-06)

The public Marketplace checkout is also missing idempotent order creation:

- `POST /api/marketplace/orders` validates the customer/cart, applies a public rate limit (5 attempts per 300 seconds per shop/email), then invokes `create_marketplace_order_atomic`.
- The live RPC signature has no idempotency/request key parameter. Its database ACL is correctly restricted to postgres/service_role, but the operation itself has no replay key or request hash.
- `marketplace_orders` has only the primary key plus lifecycle/shop indexes and a unique tracking-token hash. No tenant-scoped unique checkout key exists.
- The RPC decrements shared inventory and inserts order/item records atomically. The subsequent API response and tracking/email steps occur after that committed database operation.
- Therefore, if the client loses the HTTP response after the RPC commits and retries the same cart, the rate limit may allow the retry and a second Marketplace order can be created, with stock decremented again. Rate limiting reduces abuse but is not idempotency.

Apply the same replay-safe pattern required by POS: client-generated stable request key scoped to tenant/checkout, normalized request hash, database uniqueness and a stored response/order reference. Reusing the same key/body returns the original order; reusing the key with a different body returns conflict. Ensure inventory is reserved exactly once. Email/tracking post-commit failures must not cause clients to submit a second order; expose the original order/tracking state on safe retry.

This requirement is shared by POS checkout and public Marketplace order creation, even though their payment/fulfilment states remain distinct.


### Marketplace order location assignment gap (2026-12-06)

A live `information_schema.columns` and FK scan confirms that neither `marketplace_orders` nor `marketplace_order_items` has `location_id`. The order is scoped only by `barbershop_id`; its item links to the organization-wide inventory product. There is no fulfillment-location assignment, pickup-location identity, origin warehouse snapshot or location-level operator attribution.

This is a material gap for Enterprise:
- Marketplace order creation decrements the product's shared `stock_quantity` without resolving which branch supplied the item.
- Pickup orders cannot be attributed to the location where the customer will collect.
- Delivery orders cannot identify the branch/warehouse responsible for reservation, packing and dispatch.
- The tenant-wide order API/UI provides no location filter and no membership check for managers. A branch manager can currently view/advance/cancel the organization's Marketplace orders via the same tenant-level module guard.
- A location-specific stock model must not introduce a guess-based branch selection. Order creation must resolve an explicit pickup location or a deterministic fulfillment origin under a documented organization policy, and persist the assignment in the order before reserving stock.

Target requirements:
1. Add a validated fulfillment location/warehouse reference to every Enterprise Marketplace order; retain organization-level tenant ownership.
2. For pickup, customer selects an active public pickup location; the location page or direct location URL may preselect it. For delivery, apply a tenant-defined fulfillment rule (explicit location, central warehouse, or deterministic eligible-stock selection) and store the chosen origin before stock reservation. Never silently decrement stock from an arbitrary branch.
3. Lock and decrement the stock balance at the chosen location in the same transaction that creates the order and its item snapshots. If an order spans locations, either split it into explicit fulfillment groups or reject it; do not aggregate branch stock invisibly.
4. Location membership and action permission must govern viewing, advancing, cancelling and dispatching orders. Organization-wide owner/admin access remains explicit.
5. The order history and email must retain the assigned location snapshot (name/address/timezone as appropriate) even if the location is later archived.
6. Keep fulfillment states separate from tender/settlement state; a location assignment and a completed delivery still do not prove captured payment.

The public Marketplace remains one organization storefront/brand identity; the order's fulfillment location is an operational assignment, not a second SEO identity.


### POS action permissions and catalogue authorization mismatch (2026-12-06)

A follow-up inspected `get_module_access_context`, the team permission editor, product APIs, the inventory API and the legacy advanced-permissions API.

#### Confirmed mismatch

- `requireModuleContext('pos', 'pos')` requires the exact canonical JSON permission `permissions.pos = true` for non-owners (or the matching legacy `staff_permissions.permission = 'pos'` if no canonical member-permission row exists). Owners bypass per-member permission checks as tenant administrators.
- Product creation and product update/archive routes at `/api/marketplace/manage/products` and `/api/marketplace/manage/products/[productId]` use only this POS permission. Their request model includes `stockQuantity`, and the PATCH writes `inventory_products.stock_quantity` directly. Therefore a non-owner with POS access but without the separate inventory permission can still create/edit/archive catalogue products and overwrite stock through those product APIs.
- The separate `/api/enterprise/inventory` endpoints require `requireModuleContext('inventory', 'inventory')`, but that guard does not protect the product CRUD route that also writes the same inventory table. This is inconsistent authorization for the same underlying resource and an alternate path around the inventory module permission.
- The main `TeamMembersManager` UI only exposes 13 general permissions: dashboard, agenda, clients, services, team, messages, marketing, loyalty, automations, analytics, QR, settings and billing. It does not expose `pos`, `inventory` or `commissions` toggles.
- The legacy `/api/enterprise/permissions` API supports `inventory`, `pos` and `commissions` in its allowlist and writes the legacy `staff_permissions` table, but repository search found no corresponding production UI caller. It is gated by `advanced_permissions` + `team`; the normal member editor persists canonical `barbershop_member_permissions` instead.
- The canonical permission table is keyed by user/tenant only, with one JSONB object and no `location_id`. It cannot express different POS/stock actions at different branches.
- Invite defaults and the canonical member editor's defaults do not include commerce permissions, so new members do not receive them by default. This is a safe default, but the absence of an integrated UI makes deliberate assignment unclear.

#### Live production state

- `barbershop_member_permissions`: 0 rows.
- `staff_permissions`: 0 rows.
- No live commerce permission grants or denials exist, so the mismatch is confirmed by code path rather than an observed misconfigured production member. Do not create a production user or permission fixture to test this.

#### Required permission architecture

Separate feature entitlements from action permissions and location scope:

- Keep the plan feature gate at Enterprise for POS, inventory, commissions and Enterprise reporting.
- Define granular actions, at minimum: `pos.checkout.create`, `pos.sales.read`, `pos.sales.void`, `pos.refunds.create`, `pos.refunds.approve`, `pos.discount.apply`, `pos.price.override`, `inventory.catalog.read`, `inventory.catalog.manage`, `inventory.stock.receive`, `inventory.stock.adjust`, `inventory.stock.transfer`, `inventory.stocktake.manage`, `marketplace.orders.read`, `marketplace.orders.fulfill`, `marketplace.settings.manage`, `cash.session.open`, `cash.session.close`, `cash.movement.create`, `commissions.read`, `commissions.override` and `reports.financial.export`.
- Enforce each action in the server handler and transactional RPC; UI visibility is not authorization. A user with checkout permission must not implicitly be able to edit catalogue/stock, issue refunds, override prices or close a cash session.
- Bind every action to organization + permitted location(s), with explicit owner/admin organization-wide scope. Add scoped membership and override rules instead of reusing a user-global JSON boolean as the only Enterprise authorization model.
- Replace or consolidate the unused legacy `staff_permissions` API with one canonical permission-management interface. Remove split-brain permission storage after a compatibility/backfill plan; never let a missing canonical row silently inherit a contradictory legacy allow.
- Add a dedicated permission editor UX grouped by operational responsibility (Checkout, Catalog/Stock, Cash, Refunds, Marketplace, Commissions, Reports), with safe defaults, confirmation for high-risk actions and explicit location assignment.

**No team permission, API, route, table, function or production row was changed by this audit.**


#### Legacy permission fallback can be shadowed by canonical member saves

The permission resolver uses canonical `barbershop_member_permissions` when a row exists and consults legacy `staff_permissions` only when the canonical row does not exist. The normal TeamMembersManager GET merges a fixed set of 13 visible permissions into each member object; it does not display `pos`, `inventory` or `commissions`. Its Save posts that visible object to `update_barbershop_member`, which upserts/replaces the canonical JSONB permission object for the user.

Consequently, if a legacy member has a `staff_permissions` allow for POS/inventory/commissions but no canonical row, saving that member in the normal editor creates the canonical row and causes the resolver to stop consulting their legacy grants. The hidden legacy access becomes ineffective. Conversely, the legacy advanced-permissions API writes `staff_permissions` without synchronizing the canonical object, so the two admin paths do not have one consistent source of truth.

The live database currently has 0 rows in both permission tables, so no production user is affected by this fallback-shadowing condition today. It must nevertheless be included in the migration/backfill plan: read both stores, resolve conflicts explicitly, migrate to one canonical action model and then disable legacy fallback only after QA proves effective permissions are preserved.


#### Legacy advanced-permissions API has different governance

The legacy `/api/enterprise/permissions` PUT route gates access with `requireModuleContext('advanced_permissions', 'team')`, then directly upserts a target user's legacy `staff_permissions` row. It does not itself enforce the owner-only rule used by the hardened `update_barbershop_member` RPC. A non-owner who has the `team` permission and Enterprise entitlement can therefore write legacy grants for another same-tenant member through this API. This may have been intended as delegated advanced-permission administration, but it is a different governance rule and storage path from the owner-only canonical editor.

The route accepts `pos`, `inventory` and `commissions` values. Because the current access resolver only uses legacy grants when the target has no canonical `barbershop_member_permissions` row, a legacy grant may or may not take effect depending on whether that target already has a canonical row. This is inconsistent and must not be left as an implicit permission escalation/assignment mechanism.

Required design decision: define whether high-risk commerce permissions are owner-only, delegated to explicitly authorized admins, or require two-person approval. Then enforce that same policy in one server API/RPC and persist one canonical action model. A team-read/manage permission must not implicitly mean authority to grant refunds, price overrides, stock transfers or financial exports.


#### Browser checkout reads bypass the POS action gate

The main checkout page's `loadData()` uses the browser Supabase client to query `inventory_products`, `services` and `users` before it calls the protected `GET /api/enterprise/pos`. Its client-side gate checks only the plan feature `hasFeature('pos')`; it does not check the member action permission.

The live RLS policy `inventory_products_staff_read` permits authenticated reads whenever `barbershop_id = get_my_barbershop_id()`. It does not call `private.has_barbershop_permission` for `pos` or `inventory`. Because authenticated roles have effective SELECT grants and the permissive RLS policy is tenant-only, any authenticated team member in the tenant whose session satisfies the restrictive MFA policy can query inventory product name, price and `stock_quantity` through the Data API even when the member has neither POS nor inventory permission. This conclusion is derived from effective grants and RLS policies; no real staff account was used to perform a behavioural Data API test. The API history/checkout endpoints do separately enforce `pos`, so this finding is specifically catalogue/stock read exposure, not permission to complete a sale or read transaction history.

The services table is separately exposed by an intentionally broad public SELECT policy; that is a distinct public-catalogue/tenant-scope concern already tracked under the service-visibility audit, and must not be conflated with POS access. The `users` table policies are more restricted and require self, client/agenda, or team-related permissions; no broad client list access is inferred from this POS query.

Required remediation:
- Make POS page and tab visibility resolve both Enterprise entitlement and the current member's `pos` action permission.
- Move the checkout's catalogue/client reads behind an authorized server loader or add narrowly scoped RLS read policies that explicitly enforce action and location access.
- Define whether a cashier may read product identity/prices but not stock/cost, or whether the same permission protects all stock quantities. Avoid returning cost/margin fields to checkout roles unless required.
- Add an RLS/Data API test for an authenticated tenant member without POS/inventory access attempting to select product rows, alongside a positive allowed-cashier test.


#### One POS permission currently authorizes checkout, history, full refund and void

The current `GET /api/enterprise/pos`, `POST /api/enterprise/pos` and `POST /api/enterprise/pos/[transactionId]/reversal` all call the same `requireModuleContext('pos', 'pos')` guard. There is no separate read-sales, checkout, refund or void action permission. The reversal API accepts only `mode: refund | void` and calls the full-reversal RPC; it does not require a reason, elevated approval, second actor or separate capability. The POS UI exposes these actions to every user who passes the common POS feature/permission gate.

Because the transaction history API and reversal RPC are tenant-wide and no location membership is resolved, a member with the POS permission can read the organization's last 200 transactions and fully refund/void any completed transaction in that tenant, including one created at another Enterprise location. The current stock reversal also restores all product lines in that transaction. This is a material privilege scope for a cashier role.

The checkout API also accepts a user-supplied flat discount amount under the same POS permission. The RPC clamps it to the subtotal, so it cannot make the final amount negative, but there is no separate discount capability, ceiling, reason or approval. Server-side product/service prices are checked against the catalogue and client-submitted unit prices are not authoritative; this price-integrity check should be preserved.

Acceptance requirements:
- Checkout permission does not imply sales-history access, void permission, refund permission, discount override or cash-session close.
- Refund creation and refund approval should be separately grantable for high-risk amounts/actions; require a reason and immutable actor/time audit event.
- Void should be available only before the defined settlement/capture boundary; a settled transaction must use a linked refund/reversal event.
- Every action must be scoped to the sale's location and current operator's location membership; organization-wide owners/admins need explicit scope.
- A cashier should see only permitted location(s) and the permitted level of history/detail. Cost/margin, customer PII and payment-provider metadata need field-level access where appropriate.
- Add negative tests proving a checkout-only member cannot read history, refund, void, apply an over-limit discount or affect another location's transaction.


#### Reversal API defaults malformed requests to full refund

The current reversal route parses JSON with `request.json().catch(() => null)` and then computes:
`mode = typeof body?.mode === 'string' ? body.mode : 'refund'`.
Consequently, a missing body, malformed JSON or a body without a string `mode` defaults to `refund`. If the caller is authenticated, has the POS permission and supplies a valid completed transaction ID, the handler can invoke a full refund even though the request did not explicitly ask for one. The normal UI sends a mode explicitly, but the server contract must be safe independently of the UI.

This must be treated as a high-priority API safety defect in the POS workstream. Require a bounded JSON object, an explicit allowlisted `mode`, a non-empty reason and the relevant action permission; reject malformed/missing mode with HTTP 400 before calling the RPC. Never default an absent destructive action to refund or void.

The checkout route has a related validation weakness: it reads unbounded JSON via `request.json()`, silently truncates the item array to the first 100 entries with `.slice(0, 100)`, and does not use the shared bounded `readJsonObject`/allowed-key parser. A payload with more than 100 lines can be accepted with later cart lines silently omitted; a large or malformed payload receives weaker/less predictable handling. Define a documented line limit, reject over-limit rather than truncate, bound body bytes, validate identifier formats and monetary/quantity ranges, and preserve the transactional RPC as final authority.


#### POS sales data is directly readable through RLS without POS permission

The live policy/grant verification found that this exposure is not limited to product catalogue reads:

- `pos_transactions_staff_read` is a PERMISSIVE authenticated SELECT policy with only `barbershop_id = get_my_barbershop_id()`.
- `pos_transaction_items_staff_read` is a PERMISSIVE authenticated SELECT policy that allows rows where the parent transaction belongs to `get_my_barbershop_id()`.
- Both tables also have the RESTRICTIVE `mfa_assurance_required` policy. Therefore, a same-tenant authenticated member with an MFA-assured session can read all POS transactions and their line items through the Supabase Data API, regardless of `permissions.pos`.
- Effective PostgreSQL grants for `authenticated` include SELECT on both tables. This does not depend on the server API route.
- The HTTP `GET /api/enterprise/pos` correctly checks the POS permission, but that route-level guard does not protect direct browser/PostgREST SELECT where the RLS policy grants access.
- The parent transaction data includes financial totals, payment method, status, operator/client/appointment references and location ID; line items include descriptions, quantities and unit prices. This is sensitive sales/operational data, and there is no location filter in the current policy.

Production has 0 rows in `pos_transactions` and 0 rows in `pos_transaction_items`, so no actual sale history is exposed at present. The authorization flaw is nevertheless confirmed from effective grants and live RLS policy definitions and must be fixed before the first POS sale is stored.

**Release blocker:** replace tenant-only SELECT policies with action-aware tenant + location checks (or revoke direct client SELECT and serve through authorized routes). Test both denial for a same-tenant member without POS/read-sales permission and acceptance for an explicitly authorized cashier/manager. Apply equivalent scope to child line-item rows, exports, realtime and all alternate query paths.


#### POS customer lookup currently depends on unrelated CRM/team permissions

The checkout page directly queries `public.users` for customer rows (`id,name_complete,email,num_phone`, up to 500). The live `users_read_self_or_authorized_tenant` SELECT policy does not include POS permission: client rows are visible to a member only through `clients`, `agenda` or `appointments` permission; staff rows use `team`/professional-management permissions. Thus a cashier who has only the POS permission cannot use the page's client lookup to select ordinary customers (the query is filtered by RLS to whatever rows they may otherwise read, potentially only their own account). The UI still treats this as a successful query and does not distinguish an empty permission-filtered result from a genuinely empty customer list.

Do not solve this by granting cashiers broad `clients` or `team` CRM access. Add a purpose-limited capability such as `pos.customer.lookup` or `clients.lookup_minimal`, scoped to the current tenant/location and returning only the fields needed for checkout. Define whether phone/email/name search is available, mask data where possible and log customer lookup where appropriate. The sale API must independently validate any linked customer belongs to the tenant and is visible in the selected operational context.

Acceptance test: a cashier with POS checkout and minimal customer lookup but without general CRM/team access can search/select a customer at their assigned location, cannot browse unrelated CRM fields or another location's restricted clients, and cannot use customer search without the designated action.


### Enterprise analytics and periodic reports bypass action/location scope (2026-12-06)

A route-level comparison of analytics, exports, periodic reports and the POS API found inconsistent authorization:

- `GET /api/analytics` calls `requireModuleContext('advanced_analytics', undefined, request)`. This checks authentication/tenant and plan feature, but passes no member action permission. The TeamMembersManager exposes an `analytics` permission, but this route does not enforce it. The response includes appointment revenue, payment-method breakdown, per-professional performance, customer age groups and, on Enterprise, POS revenue/transaction totals grouped by `location_id`.
- `GET /api/analytics/export` and `GET /api/analytics/export-excel` both require `requireModuleContext('advanced_analytics', 'analytics')`. Thus the dashboard analytics API and the exports disagree about whether the individual analytics permission is required.
- `GET/PATCH /api/periodic-reports` require only `requireModuleContext('basic_dashboard', 'dashboard')`. The default invite permission object grants `dashboard: true`, and the generated periodic-report snapshots include service/product/POS revenue and average-ticket metrics. A user with dashboard access can therefore read and mark tenant-wide reports viewed/completed without a separate finance/report permission.
- The analytics and periodic-report queries are organization-wide; neither resolves `location_members` or filters data to the member's assigned locations. Enterprise analytics even groups POS revenue by every location in the organization and returns the full list.
- `GET /api/enterprise/reports` and POST require the more explicit `analytics` permission, which shows that the platform already distinguishes report configuration access but does not apply the same guard consistently to the live analytics data.
- The POS overview page itself calls the POS endpoint and checks only plan access client-side; the protected endpoint then enforces `pos`. Other analytics/periodic routes can still expose POS-derived financial aggregates without requiring `pos` or `analytics` (periodic reports require only dashboard).

Production currently has 0 POS transactions, so there is no actual POS revenue to disclose yet. Existing appointment data and reports are non-empty, and the same tenant-wide pattern already applies to those metrics.

Required remediation:
1. Use a dedicated action key for financial/report access (for example `reports.analytics.read`) and require it in every analytics/periodic report/dashboard API and export. Do not equate base dashboard access with financial report access.
2. Resolve permitted location IDs for every report request and scope appointments, POS sales, client metrics, commissions and inventory to those locations. Organization-wide views require explicit owner/admin scope.
3. Separate operational dashboard summaries from financial KPIs; define which roles may see revenue, average ticket, payment mix, individual professional performance, customer demographics and inventory valuation.
4. Keep report snapshot access and mutation permissions separate: viewing, marking viewed, completing/dismissing and exporting are distinct actions.
5. Add negative tests for a member with `dashboard=true` but `analytics=false`, an Enterprise member without POS access, and a manager assigned to one location attempting to obtain another location's report.

This is a release blocker for Enterprise multi-location financial reporting.


### POS audit checkpoint — verified, pending and blocked work (2026-12-06)

**Verified complete (read-only audit):**
- Live POS, line-item, inventory, movement and commission schema/constraints/FKs/indexes; payment-like structures elsewhere in the public schema and key domain APIs.
- POS/stock RLS, effective table grants, direct Data API read paths and broad public-schema default ACL exposure.
- Main sale, full reversal, Marketplace order/cancel, product stock writes, appointment product capture, MB WAY manual prepayment, commission generation, analytics, periodic reports and HTML/Excel exports.
- Current POS UI surfaces, duplicate catalogue/order pages, payment provider boundary, customer document capability, permission-editor mismatch and core retention/delete risks.
- Portugal fiscal rules at product/engineering level from official sources; no legal opinion or provider decision is claimed.


- Verified the existing audit_logs schema, effective grants, RLS, indexes, writer coverage, mutability and retention behavior. Confirmed no current POS/inventory/commission event writes; dedicated append-only financial events remain a design requirement.

**Confirmed release blockers before storing real POS sales or enabling Enterprise multi-location financial access:**
- POS transaction and line-item RLS currently permits same-tenant authenticated reads without the POS action permission (MFA policy still applies).
- Analytics/periodic-report APIs do not consistently require a dedicated financial-report action and do not filter by authorized location.
- One `pos` permission currently covers checkout, sales history, full refund and void; reversal defaults missing/invalid mode to full refund.
- Catalogue APIs couple stock management to POS permission; direct product read policy does not enforce POS/inventory action permissions; role editor does not expose commerce permissions.
- Broad client-role TRUNCATE/DML grants and public-schema default ACLs need a reviewed, dependency-safe least-privilege migration.

**Still open before implementation approval:**
- Run deterministic Data API/API/DB tests for action permissions, tenant/location boundaries, refund/void state machine, concurrency and idempotency in a disposable environment. Production has 0 locations, 0 location_members and 0 POS sales, so do not fabricate these tests in production.
- Finalize one economic settlement/revenue ledger across appointments, deposits, POS and Marketplace; decide product catalog vs per-location stock model, tender/refund/cash state machines and tax snapshots.
- Decide whether POS fiscal document issuance is outside initial scope or uses an approved AT-compatible/certified provider, with Portuguese accounting validation.
- Complete final schema/API/state-machine specification, historical reconciliation/backfill and phased migration/rollback plan.
- Finish remaining rare/legacy writer scan and remaining cross-platform Enterprise audit areas (waitlist, walk-ins, reminders, calendar/customer portal, realtime and embeds) before declaring the overall Enterprise audit complete.

This checkpoint is not an approval to implement, migrate, merge or deploy.


### POS audit trail and audit-log retention (2026-12-06)

A live schema and repository-wide audit-log scan confirms that Silentra has a server-only public.audit_logs table, but it is not currently an audit ledger for POS, inventory or commissions.

#### Existing audit-log model and controls

- Columns: id, action, entity_type, entity_id, metadata, created_at, barbershop_id, actor_id, actor_type, actor_name.
- There is no location_id, request/correlation ID, immutable event sequence, explicit reason column, or dedicated before/after state representation.
- Current indexes cover primary key, action, entity type/entity ID, plus an appointment timeline index on tenant/entity/created_at for appointment events. There is no index for POS/inventory/location activity.
- Live RLS is enabled, FORCE RLS false, no client policies exist; anon and authenticated have no table privileges; service_role has the server-side privileges. This is the intended server-only pattern and should be preserved for financial audit events.
- Existing app writers cover appointment activity, platform subscription/payment administration, professional creation and loyalty redemption. No POS transaction, POS line, inventory product/movement or commission event writer was found.
- Live audit_logs count is 298: 236 appointment activity rows; 0 rows for pos_transaction, inventory_product, inventory_movement or commission. The current POS/commission tables are also empty in production.

#### Retention and mutability caveats

- barbershop_id references barbershops(id) ON DELETE CASCADE; the protected tenant deletion function also explicitly deletes some audit rows associated by metadata/entity. Ordinary organization deletion can therefore remove the corresponding audit history. This may be required for a properly governed tenant erasure workflow, but it must not be confused with ordinary location/product archive.
- Appointment notification-retry flows update audit_logs.metadata to rotate/remove retry tokens. So the generic table is not globally append-only today. A financial POS ledger should not inherit this mutable-token pattern.
- The appointment timeline is best-effort: recordAppointmentActivity catches/logs insert failures so a successful booking operation is not failed by an audit-write outage. Financial settlement, stock ledger and approval events have stronger atomicity requirements; their critical audit event must commit in the same transaction as the business mutation, or the business mutation must fail.
- Existing audit_logs is suitable for server-generated operational/admin audit events, but not a sufficient accounting journal or immutable POS event store. It has no location attribution and no dedicated monetary/payment/reference integrity.

#### POS design rule

Use a dedicated append-only operational/financial event model (or a strictly constrained append-only subtype) with tenant + location, entity/source type + ID, action/event type, actor, reason, request/idempotency key, timestamp, currency and immutable event snapshots. Financial mutations, inventory movement, refund approval, cash movement and commission adjustments must be transactionally linked to their event evidence. Do not log card numbers, CVV, secrets or unnecessary customer PII. Keep audit_logs server-only and avoid putting fiscal/accounting records solely in its free-form JSONB metadata.

A normal catalogue/location archive must preserve historic audit and financial references. Any tenant-level erasure must be an explicit, legally reviewed retention process with export/retention handling, not a side effect of deactivating a business or branch.


### Appointment completion, cancellation and confirmed deposit reconciliation (2026-12-06)

A live aggregate of appointment payment fields plus a review of booking, completion, cancellation, confirmation and reschedule routes confirms the current booking lifecycle is not a settlement ledger.

#### Current live payment-field distribution

There are 188 appointments in production. Grouped by appointment status/payment fields:
- 65 completed, 61 cancelled and 48 scheduled rows have both payment_method/payment_status unset.
- 4 completed rows have payment_method=mbway but no payment_status/payment_amount.
- 3 completed rows have payment_method=cash but no payment_status/payment_amount.
- 3 completed rows have payment_method=mbway, payment_status=confirmed and a total payment_amount of €53.
- 2 cancelled rows have payment_method=mbway, payment_status=confirmed and a total payment_amount of €26.
- 1 cancelled MB WAY row is expired (€13); 1 cancelled MB WAY row is rejected (€13).
- Only 7/188 appointments have payment_amount populated; five are confirmed, one expired and one rejected. None of the 5 confirmed rows is missing a payment method or amount.

This is an operational data snapshot, not proof of PSP settlement: the MB WAY review is manual confirmation of a customer's transfer evidence, not a provider webhook. The cash/MB WAY labels on completed appointments are also not provider settlement events.

#### Route behaviour confirmed

- Public booking with required MB WAY prepayment stores payment_method=mbway, payment_status=awaiting_review, payment_amount and a 15-minute expiry. The amount can be full, percentage or fixed.
- Staff confirmation turns a pending appointment into scheduled and changes awaiting_review to confirmed, recording payment_reviewed_at. It does not create a payment/tender row or provider reference.
- Staff cancellation marks an awaiting_review prepayment as rejected and stores a cancellation reason. However, when payment_status is already confirmed, the cancellation route updates appointment status to cancelled but leaves payment_status=confirmed and payment_amount unchanged. It does not create a refund, credit or retained-deposit record, nor does it call a payment provider.
- Confirmation expiry changes awaiting_review to expired. The appointment may then be cancelled. There is no general captured/settled/refunded monetary state machine.
- Appointment completion stores status=completed and a manually selected payment_method. It does not require the server to record an amount collected or remaining balance, nor does it link a tender/deposit to a payment allocation. The completion endpoint has no generic split-tender settlement contract.
- Rescheduling blocks service changes while a prepayment is awaiting_review or confirmed, which protects one important price/deposit mismatch. Moving the same service/time within existing rules remains possible; any future reschedule/branch move must retain the payment/deposit obligation against the same economic booking and explicitly handle changed price or provider settlement.

#### Implications and required target model

1. Appointment status (scheduled/completed/cancelled) and financial status (unpaid/partially paid/paid/refund pending/partially refunded/refunded/credited/write-off) must be separate state dimensions.
2. Store every deposit, balance payment, cash/card/MB WAY tender and refund in a payment ledger linked to the appointment's economic obligation and location. A manual MB WAY confirmation must have method=manual_external_transfer, evidence reference/actor/review timestamp, amount and idempotent settlement event; it must not be presented as processor-confirmed.
3. At POS checkout, compute the outstanding balance from the booking obligation less successful tender allocations. Reject duplicate/overcollection. A deposit of €X followed by a balance tender of €Y should settle exactly the due amount (subject to explicitly authorized rounding/write-off), with one economic service revenue event.
4. Cancellation with a confirmed deposit must require an explicit policy outcome: refund due, retain as cancellation fee, convert to customer credit, or mark manual review. Store the reason, actor, amount, liability and eventual refund/credit settlement. Do not silently leave a cancelled booking with an undifferentiated confirmed amount.
5. The booking state transition must not erase a financial record. The POS and customer portal should show the outstanding/refund/credit state consistently.
6. Existing historic appointments without payment_method/payment_status are legacy completion/payment facts only; do not infer payment amount/method or mark them paid solely from completed. Reconcile from source records where available and preserve unknown/unverified status when evidence is unavailable.

The target accounting projection must keep booking completion, payment capture, deposit liability, earned revenue, cancellation fee, refund and customer credit as distinct events.


#### Automatic completion is attendance lifecycle, not payment settlement

The full completion-path scan found multiple distinct ways an appointment becomes completed:

1. Staff completion route POST /api/appointments/[appointmentId]/complete updates status=completed and stores one payment_method label plus aggregate value_products/description_products. It does not create a payment amount/tender ledger.
2. Historical manual entry POST /api/appointments/register-completed inserts a past appointment directly as completed with a payment_method label and value_products, again without a captured amount or tender record.
3. The canonical SQL worker process_automatic_booking_completion() changes status from scheduled to completed for tenants with auto_complete_bookings=true. It sets only status and updated_at; it does not set payment_method, payment_status, payment_amount or create any financial record. The worker runs every 10 minutes via pg_cron; cron API routes also invoke the same RPC.
4. A legacy appointmentService.finalize helper still exists in the browser service and directly updates status/payment_method/value_products, but repository search found no caller. Treat it as legacy code to remove or route through the canonical settlement path after confirming no external usage.

The live join shows the only production tenant has auto_complete_bookings=true and all 75 completed appointments belong to it. Among those 75, 65 have no payment_method/payment_status; 10 have a method label, and only 3 have a confirmed MB WAY prepayment state. This does not prove which exact rows were individually transitioned by the cron worker, but it confirms that a completed appointment may exist with no payment data in a tenant using automatic completion.

The SQL status change fires operational triggers: appointment notifications, CRM synchronization, loyalty award, completed-booking automation outbox and the existing booking lifecycle side effects. These are attendance/booking domain events and should remain tied to actual service completion. They must not be used as evidence that money was received.

Target rule:
- Preserve AppointmentCompleted as an operational event used for CRM, reminders/automation/reviews and loyalty (subject to anti-abuse policy).
- Emit PaymentCaptured/ManualTenderRecorded only when a money event is recorded with amount, method, actor/provider reference and settlement state.
- A completed appointment with no successful tender remains financially unpaid/unknown; it must not contribute to captured sales or cash reconciliation.
- Historical manual completion and automatic completion must not fabricate a zero/paid payment entry or an assumed full service payment.
- The generic booking completion RPC must never be repurposed as a payment RPC; booking/attendance state and financial settlement are separate transactional domains.


#### Other Enterprise commerce tables also permit tenant-wide direct reads

A second live policy/grant scan expanded the direct Data API review beyond POS. It found these authenticated SELECT policies:

- inventory_products_staff_read: PERMISSIVE tenant-only SELECT.
- inventory_movements_staff_read: PERMISSIVE tenant-only SELECT.
- commissions_staff_read: PERMISSIVE tenant-only SELECT.
- marketplace_orders_staff_read: PERMISSIVE tenant-only SELECT.
- marketplace_order_items_staff_read: PERMISSIVE SELECT when the parent order belongs to the tenant.
- pos_transactions_staff_read and pos_transaction_items_staff_read: PERMISSIVE tenant-only SELECT / parent-tenant SELECT.
- All of the above also carry the restrictive MFA policy, and authenticated has effective SELECT grants. None of these permissive policies checks the matching module action (inventory, commissions, marketplace orders, POS) or the user's location membership.

This means an authenticated same-tenant member with an MFA-assured session can directly read stock catalogue/quantity, stock movement history, commission values/status, Marketplace order/customer data and POS sales/line items even if the user lacks that module permission. The exact data is bounded to the tenant by these policies, but it is not bounded to the assigned location or action permission. This is a material privacy/financial-data exposure. No behavioural Data API request was executed with a real staff account; this conclusion is based on live effective grants and RLS definitions.

The Marketplace order/item policies can expose customer-facing order details and line-level data; this is not equivalent to permission to operate/fulfil orders. The inventory movement policy exposes quantities/reasons/actors/references; commissions exposes professional payout amounts and statuses. Protecting only server-side mutation routes is not sufficient while direct SELECT remains tenant-wide.

Important distinction: live barbershop_period_reports has only the restrictive MFA policy and no permissive SELECT policy; authenticated has no effective SELECT table privilege. Direct browser SELECT is therefore denied by the current policy/grant combination. The financial-data issue there is the separate HTTP GET/PATCH route that requires only dashboard permission and reads/updates tenant-wide snapshots. Do not describe that route finding as a direct PostgREST/RLS bypass.

Required remediation:
1. Build a cross-table authorization matrix for read and write actions; replace tenant-only policies for sales, inventory, commissions and Marketplace order records with action-aware checks.
2. Enforce location membership at row level and in server handlers/RPCs. If a location-independent organizational overview is required, grant it only as explicit owner/admin action.
3. Return only minimal customer/order fields for staff who need fulfilment; customer PII should not be exposed merely because the user belongs to the tenant.
4. Either revoke direct authenticated SELECT and serve through scoped server loaders, or apply carefully tested RLS functions that enforce action + tenant + location. Preserve intended owner/admin, public booking and mobile app paths.
5. Test Data API denial for member without each module permission and for a location-A member querying location-B rows; positive tests for permitted roles/locations. Explicitly test that period reports remain denied directly while their server route permissions are tightened.


#### Appointment RLS permits full-row financial updates outside settlement endpoints

The live appointments table differs from POS/inventory: authenticated has SELECT/INSERT/UPDATE/DELETE/TRUNCATE grants, and RLS has an UPDATE policy whose USING and WITH CHECK clauses both only call private.has_barbershop_permission(barbershop_id, ['agenda','appointments']). The policy is tenant/permission-scoped but does not restrict which columns or allowed state transitions a member can update.

Current database CHECK constraints only require payment_amount >= 0 and restrict payment_status to awaiting_review/confirmed/rejected/expired. They do not prove a bank transfer occurred, require payment_reviewed_at, bind the amount to the service/deposit configuration, prevent direct conversion to confirmed, or link a confirmation to a payment event/provider reference.

Consequently, a member with agenda/appointments permission and an MFA-assured session can use the authenticated Data API UPDATE path to set/change appointment payment_method, payment_status and payment_amount (within basic column checks) without calling the dedicated MB WAY confirmation route. The route itself performs manual review and timestamps review; the RLS path does not enforce those semantics. It can also mutate other appointment columns subject to the existing triggers/checks. This is inferred from effective grants + RLS and schema constraints; no live staff account was used to make a test write.

The app's legacy appointmentService.update/finalize helpers expose generic client-side update methods, but repository search found no direct callers of these helpers. This reduces evidence of routine UI use, but does not remove the direct PostgREST authorization path granted by RLS.

This is a payment-integrity issue relevant to POS reconciliation:
- A payment_status='confirmed' value on appointments is not sufficiently trustworthy as a standalone monetary ledger event.
- A staff user with agenda permission may be able to fabricate/alter the manual confirmation and amount through direct API, bypassing evidence review metadata.
- All future payment/deposit field changes must be server-mediated with explicit action permission, state transition, actor, evidence reference and idempotent payment event; browser UPDATE should not be allowed for settlement fields.
- Prefer column/trigger-level guardrails or revoke broad authenticated UPDATE in favour of scoped server actions if maintaining direct browser appointment edits becomes too risky. Preserve non-financial agenda edit paths via narrowly scoped APIs/RPCs.
- Add negative Data API tests: agenda-only member cannot alter payment_method/payment_status/payment_amount, cannot mark an appointment paid, and cannot bypass confirmation timestamp/evidence; authorized payment-review action records one immutable event.


#### Appointment hard-delete permission can erase operational evidence and detach financial links

The live appointments RLS policy appointments_staff_delete_tenant allows authenticated DELETE when private.has_barbershop_permission(barbershop_id, ['agenda','appointments']) is true. Authenticated also has effective DELETE table privilege. The policy does not prohibit deleting completed or deposit-confirmed appointments, does not require owner approval, and does not check for linked financial/history records.

A live FK scan found the following delete effects:
- CASCADE delete: appointment_attendance_records, appointment_reminder_outbox, booking_automation_outbox, booking_waitlist_vacancies, review_submission_tokens.
- SET NULL: booking_waitlist.linked_appointment_id, commissions.appointment_id, marketing_campaign_vouchers.appointment_id, pos_transactions.appointment_id, walk_in_queue.appointment_id.

A hard delete can therefore erase attendance evidence, reminder/automation delivery state, vacancy history and review tokens, while silently detaching a commission or future POS sale from its booking source. The financial record may survive but no longer has a reliable appointment link. A confirmed manual deposit's only current amount/status fields live on appointments, so hard deleting that appointment can also erase the prepayment status and amount entirely.

The normal agenda cancellation UI calls the dedicated DELETE /api/appointments/[appointmentId]/cancel route, which performs a status transition to cancelled rather than a table DELETE. The legacy appointmentService.delete helper exists but repository search found no caller. However, the effective PostgREST grant + RLS DELETE policy still allows a same-tenant agenda/appointments member to issue a direct hard DELETE; the absence of a UI caller does not remove that database API path. No live DELETE test was executed.

Required remediation:
1. Remove direct authenticated DELETE on appointments; use cancellation/archive status transitions for normal operations.
2. If a legal hard-delete/erasure flow is required, route it through a dedicated owner/admin server action with retention/export checks and a preview of every dependent record.
3. Preserve immutable appointment/source snapshots on commissions, POS financial events, payments, vouchers and attendance before any permitted erasure; do not silently SET NULL critical financial references.
4. Keep audit/event evidence retained or legally redacted under an explicit retention policy. Hard deletion of a booking must not be a routine way to erase a payment or commission trail.
5. Add negative Data API tests: agenda-only member cannot DELETE completed, cancelled or confirmed-prepayment appointments; owner/admin retention workflow is explicit and records its own audit event.


### POS target state machines and transactional boundaries — proposal (2026-12-06)

This is the proposed domain contract for implementation planning. It is not yet a final approved schema and must be validated against the outstanding accounting, fiscal, authorization and disposable-environment tests.

#### 1. Separate operational, financial and fulfilment states

Do not overload appointment.status, marketplace_order.status or POS transaction.status as a payment indicator.

| Aggregate | Proposed states | Allowed principle |
|---|---|---|
| Appointment | pending → scheduled → completed / cancelled / no_show | Attendance/booking lifecycle only |
| Sale | open → awaiting_payment → paid → partially_refunded → refunded; open/awaiting_payment may become voided | A sale is paid only when every required amount is successfully settled or explicitly recorded as manual tender under policy |
| Payment attempt | initiated → pending_provider / pending_manual_review → captured / failed / cancelled / expired | Each provider/manual attempt is independently traceable and retry-safe |
| Tender allocation | pending → captured → partially_refunded / refunded / reversed | One record per payment method/allocation; sum of settled allocations must reconcile to due |
| Refund | requested → pending_approval → processing → succeeded / failed / rejected | Refund is a new event linked to original tender/sale; never erase the original payment |
| Physical return | expected → received → inspected → restocked / damaged / waste / rejected | Money refund and physical receipt/disposition are independent workflows |
| Cash session | open → closing → closed | One active session per configured register policy; closed snapshot immutable |
| Marketplace fulfilment | pending → confirmed → preparing → ready/shipped → delivered/completed / cancelled | Operational order progress does not imply captured payment |
| Inventory movement | append-only event types: opening, receipt, sale issue, order reserve/release, transfer out/in, adjustment, stocktake correction, return restock, waste | Correct history through compensating entries; never edit/delete prior movement |
| Commission | pending → approved → payable → paid, with explicit adjustment/void events | Source event, calculation policy and reversals remain traceable |

Payment state and sale state should be derived from append-only tender/refund events and a transactional projection, not independently edited by a generic API.

#### 2. Checkout invariant and server authority

1. Require an authenticated actor, Enterprise POS entitlement, action-specific capability, allowed location and an open cash session where tender policy requires one.
2. Require a client-generated idempotency key scoped to tenant + checkout context and persist a normalized request hash. The same key/body returns the original result; same key/different body is a conflict.
3. Validate each item, active catalogue status, tenant/location availability, current price, tax classification, discount policy, quantity and stock on the server. Client totals are display hints only.
4. Calculate server-side line/tax/discount totals with explicit decimal/currency rules and immutable snapshots. Do not trust browser arithmetic.
5. For a synchronous cash or manually confirmed external tender, create sale, sale items, tender allocation, inventory issue, commission source event (when policy says it is earned) and mandatory audit event in one DB transaction.
6. For asynchronous PSP payments, create an awaiting-payment sale/payment attempt and a location-scoped stock reservation with expiry. Use provider idempotency. Only a verified provider webhook/reconciliation job moves the tender to captured and converts reservation to sale issue; failure/expiry releases reservation exactly once.
7. For manual bank transfer/MB WAY confirmation, record method, amount, evidence reference, reviewer, timestamp and the fact it is manually verified. Never label this as processor-confirmed.
8. The API returns the persisted sale ID and status. If the response is lost, the retry key resolves to the same sale; the client must not create another cart.

#### 3. Appointment settlement contract

- Appointment service and products define the economic obligation and source facts; payment allocations define money received.
- Each booking has a server-calculated total obligation using service-price/product snapshots, discounts, tax and any applicable cancellation policy.
- Confirmed deposit, balance payment, cash/card/transfer and refund are distinct allocations/events. Outstanding balance = payable obligation − successful captured/manual-confirmed allocations + adjustments, with explicit policy for cancellation fee/credit/write-off.
- POS collection of a booking balance references the appointment and its existing obligation; it must not create a second economic service-sale line that analytics counts again.
- A service/product sale performed at checkout without an existing appointment creates a new economic sale source. Selling products through an appointment must use the same inventory and settlement ledger as POS.
- Cancellation of a booking with money received must select an explicit result (refund, retained fee, customer credit or manual review); no silent confirmed deposit remains on a cancelled booking.
- Keep AppointmentCompleted separate from PaymentCaptured/ManualTenderRecorded; an automatically completed booking with no tender remains financially unpaid/unknown.
- Decide and snapshot whether commissions accrue on service completion, payment capture or a policy-defined combination. The source and policy must be explicit, not inferred from the current status.

#### 4. Refund and return boundary

- Refund must lock the original sale and relevant tender rows, enforce refund action permission, require a reason and approval threshold, and calculate remaining refundable amount from successful captured tenders minus prior successful refunds.
- Refund amount and line allocations may be partial. Cumulative successful refunds can never exceed captured amount.
- Provider refunds are asynchronous: persist the refund request and provider idempotency reference; move to succeeded only on verified provider response/webhook. Do not immediately restock on request.
- Manual cash refunds require actor, cash session, amount and payout evidence/confirmation. If a sale was split tender, refund allocation must reconcile with the original tender policy.
- Physical return is separate. Only a received item classified as sellable creates a positive sellable-stock movement; damaged/waste items move to a non-sellable disposition. A refund without item receipt creates no stock increase.
- Void is allowed only before payment capture/settlement. After settlement, use a refund/reversal event; never repurpose void to erase a paid sale.

#### 5. Cash session and reconciliation invariant

Expected physical cash at close:

Opening float
+ cash tender allocations captured in the session
+ paid-in movements
− cash refunds paid out from the session
− paid-out movements
= expected closing cash.

Counted cash and variance are stored as an immutable close record with operator, approver, time and reason. Card/MB WAY/transfer tenders are reconciled separately against provider/manual settlement reports. A session must not close while a tender/refund operation is unresolved or an idempotency request is still in-flight. Concurrency policy (per operator register vs shared location drawer) must be explicit and enforced with a DB lock/unique active-session constraint.

#### 6. Inventory and marketplace reservation invariant

- Preferred model under evaluation: organization-wide product identity/catalogue plus per-location stock balance projection and append-only location inventory movements. Location-specific price/tax overrides must be explicit.
- A sale reserves or issues stock from exactly one authorized location. For multi-location fulfilment, split into explicit fulfilment groups or reject; never pull invisible quantities from arbitrary branches.
- Reservation, sale issue and release are distinct ledger events. Expired/failed checkout and Marketplace cancellation release only the reservation they own, exactly once.
- Marketplace order creation needs the same idempotency guarantee as POS. Pickup has a customer-selected active location; delivery has a deterministic, persisted fulfillment origin before stock is reserved. Fulfilment status stays distinct from payment settlement.
- Stock count/adjustment requires reason and permission; every scalar projection update must be in the same transaction as its movement.

#### 7. Commission and accounting projection invariant

- A commission is generated from a unique economic source event, with professional/location/base/rate/amount and policy snapshots. Enforce uniqueness at DB level, not read-before-insert.
- Refund/discount corrections create explicit negative adjustment/reversal events linked to the original commission. A paid commission is never overwritten.
- Maintain one canonical financial projection for dashboard, POS history, periodic reports, platform reports and CSV/HTML/XLS exports. Include captured tenders, successful refunds, tax liabilities, discounts, inventory cost and commission liabilities with explicit definitions.
- Booking completion, Marketplace fulfilment, item reservation and manual payment labels are not financial events.
- Use bounded pagination/database aggregates, stable ordering and location IANA timezone; no arbitrary 5k/10k caps for monthly or lifetime totals.

#### 8. Proposed logical components (names are conceptual)

- Organization product catalogue and per-location inventory balance + movement ledger.
- Sale header and immutable sale-item snapshots.
- Payment attempt/provider event + tender allocation ledger.
- Refund header and per-tender/per-line refund allocations.
- Physical return/inspection disposition records.
- Location cash register, cash session and paid-in/out movement records.
- Commission source events and adjustment/payment records.
- Financial audit events with append-only guarantees and tenant/location/source/actor/reason/request IDs.

The final physical table design may combine components where there is one well-defined state machine, but it must not collapse appointment, sale, payment, refund, return, cash or Marketplace fulfilment into one status column.


#### Live records currently subject to the commerce read policies

The 2026-12-06 read-only row count confirms that some of these policies already guard non-empty production data:
- inventory_products: 1 row.
- inventory_movements: 2 rows.
- marketplace_orders: 2 rows.
- marketplace_order_items: 2 rows.
- commissions: 0 rows.
- pos_transactions / pos_transaction_items: 0 rows.

The Marketplace order columns include customer_name, customer_email, customer_phone, optional shipping_address, shipping_city and shipping_postal_code, plus order totals/status and line-item descriptions/prices/quantities. Inventory movement rows include quantity, reason, reference_id, created_by and timestamp. Thus the direct-read policy scope already covers actual customer/order and stock-history records; commissions and POS remain a pre-activation risk because their tables are currently empty. No actual user session was used to read these rows, so this is not a claim that a particular staff member has accessed them; it is a confirmed RLS/grant reachability gap over existing data.


### POS payment notifications and realtime location scope (2026-12-06)

The live AFTER INSERT / UPDATE OF status trigger on pos_transactions invokes private.create_payment_dashboard_notification().

- On INSERT with status=completed it creates type payment.received; on status change to refunded/void it creates payment.refunded/payment.voided.
- The trigger writes only metadata.paymentMethod (no sale amount, customer fields or line items), and targets users in public.users within the same barbershop for whom private.user_has_barbershop_permission(user_id, barbershop_id, ['pos']) is true.
- private.can_read_dashboard_notification() checks recipient_user_id = auth.uid() at the RLS layer and requires the same organization-level POS permission for payment types. The notification table is not generally tenant-readable; per-user recipient isolation and MFA are positive controls to preserve.
- Neither the trigger nor helper uses transaction.location_id or location_members. Every org-level POS recipient is notified about sales/refunds/voids for all locations. Once location-specific staff roles are introduced, this becomes a cross-location activity side channel.
- The payment notification trigger semantics are based on transaction status, not a separate confirmed tender event. With the present POS model this means an internal status transition produces a payment.received event even though there is no provider/tender ledger. The metadata is minimal, but the event name should be aligned with the actual domain state (sale completed vs payment captured/manual tender recorded).
- Live dashboard_notifications contains 0 payment.received/refunded/voided rows. This is a future activation issue, not a claim that a real POS notification has been viewed.

Required target:
1. Add location_id to notification/event records or resolve a location-scoped recipient set from the sale.
2. Route a payment/refund notification only to users with the exact notification action and membership for that location; explicit organization owners/admins may opt into all locations.
3. Keep the payload minimal (event type, sale reference, no amount/customer data unless separately authorized).
4. Emit payment-captured/refund-succeeded notifications from the canonical tender/refund ledger, not merely from setting sale status to completed/refunded.
5. Keep RLS recipient-only plus MFA and test that a user assigned to location A receives no event for location B.



### QA coverage gap — current tests can pass with commerce authorization flaws (2026-12-06)

A targeted review of scripts/qa/database-security-contracts.mjs, security-audit.mjs, realtime-security.mjs, notification-center.mjs and related POS/report QA files confirms that the current QA suite does not assert the commerce-specific RLS/action/location requirements identified in this audit.

#### Existing checks that are useful but incomplete

- database-security-contracts.mjs verifies selected hardening migrations, appointment tenant policies, helper placement, owner-only team RPC, internal-table revokes, selected services/professionals grants, and server-side request-validation contracts. It does not assert the effective POS/inventory/commission/Marketplace read policies, client-role TRUNCATE privileges, or location membership checks for commerce data.
- security-audit.mjs scans tracked source files for secrets/sensitive logs, validates selected request-validation patterns and MFA route coverage, and confirms that the MFA migration includes POS, inventory, commissions, Marketplace and locations among its protected tables. It does not inspect the actual commerce SELECT policy predicates or require action/location scope; including a table in the MFA list only proves MFA gating, not module authorization.
- realtime-security.mjs verifies private tenant authorization for appointment Broadcast topics and minimal invalidation payloads. It does not cover POS payment notification recipients by location.
- notification-center.mjs verifies per-user recipient isolation, MFA, permission-based event access and that payment event types are restricted to pos. It does not assert location scope or that payment events originate from a captured tender/refund ledger rather than POS status.
- client-database.mjs verifies the POS client-history FK uses ON DELETE RESTRICT. It does not test POS transaction or line-item RLS/action access.
- Search across scripts/qa found no assertions for policies pos_transactions_staff_read, pos_transaction_items_staff_read, inventory_products_staff_read, inventory_movements_staff_read, commissions_staff_read or marketplace_orders_staff_read; no tests call create_pos_transaction_atomic/refund_pos_transaction_atomic; no QA route contract targets /api/enterprise/pos in an end-to-end authorization test.
- No deterministic transaction tests were found for duplicate requests, row-lock races, stock conservation, refunds greater than captured amount, cash close reconciliation or Marketplace retry idempotency.

Therefore, the current static suite can pass while a same-tenant member without POS/Inventory/Commissions/Marketplace permission can still read commerce tables through the Data API, and while one-location managers can query other locations. It also does not catch the broad TRUNCATE grants or the unsafe default-refund behavior. This is a confirmed test coverage gap; it is not evidence that the full suite was executed in this audit.

#### Required QA layers

1. **Static migration contract:** assert each table's exact role grants and RLS policies. Fail if client roles have TRUNCATE/REFERENCES/TRIGGER or unapproved DML, if commerce SELECT policies omit action/location checks, or if new internal tables inherit broad default ACLs. Verify public booking/catalog reads remain intentionally available.
2. **Data API integration:** create disposable owner/admin, cashier, inventory-only, finance-only, CRM-only and manager-at-location-A users; verify their allowed/denied SELECT/INSERT/UPDATE/DELETE paths using authenticated PostgREST sessions with MFA assurance. Assert A cannot read B's sales, commissions, orders, stock or movement history.
3. **Server API authorization:** test each capability independently: checkout, sales read, discount, override, void, refund create/approve, stock receive/adjust/transfer, cash open/close, Marketplace fulfilment, commission view/override, financial export and customer-minimal lookup.
4. **Database transaction behavior:** run concurrent same-product checkouts against limited stock; replay the same idempotency key and mutate its body; assert one sale/stock issue. Test partial/full refunds, no restock without physical return, cancellation/release idempotency, exact cash reconciliation and duplicate commission prevention.
5. **Financial invariants:** complete appointment without payment and assert no captured sales; manually confirm MB WAY evidence and then collect only outstanding balance; cancel a booking with confirmed deposit and assert explicit refund/fee/credit outcome; Marketplace completed fulfilment without tender must not count as paid revenue.
6. **Reporting and notifications:** compare canonical ledger sums across overview/periodic reports/platform admin/HTML/Excel; verify refunded/void rows and partial refund allocations. Verify location-A user receives no location-B payment notification; event appears only after captured payment/refund success.
7. **Retention:** test direct hard DELETE denial for appointments, products, locations, POS sales and inventory movements; verify archive preserves historical snapshots and explicit tenant-erasure path is separately audited.

Production currently has zero locations and location_members and zero POS sales/lines. These scenarios must run against a disposable Supabase project or isolated test schema, never by creating artificial fixtures or performing write tests in production.


#### Public Marketplace exposes exact stock quantities

The public GET /api/marketplace/products selects stock_quantity and spreads the full product row into both list and detail responses. The public listing page and product detail page display exact quantity strings such as "X em stock"/"units available", and use that exact value to cap cart quantity and reject empty stock. These routes intentionally use a service-role client and filter to active/publicly published products; this is not an RLS bypass. It is an explicit public response design.

Exact on-hand inventory is operationally sensitive: public visitors and competitors can scrape available quantities for every published product. For most commerce stores, the customer needs availability and a safe order quantity, not the seller's exact stock count.

Target recommendation:
- Public API exposes availability state or a coarse bucket (in stock / low stock / sold out), not the raw on-hand number by default.
- Server-side order creation remains the authority for stock and quantity. Cart UI may use a documented maximum purchase quantity, but must not depend on exposing exact stock.
- Let a shop explicitly opt into public quantity display if it has a legitimate business reason; default private.
- Keep exact available/reserved/on-hand values restricted to authorized inventory/POS roles and location scope.
