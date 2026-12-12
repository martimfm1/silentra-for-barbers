# Enterprise multi-location audit

**Scope:** organizations (the existing `barbershops` tenant root), locations, location memberships, professional/service assignments, booking availability, appointment persistence, RLS and server authorization.

**Audit baseline:** PR #506, branch `enterprise/multi-location-booking-foundation`, initially reviewed at `3556947e66d5b8ef1e12a934e759e76eac6ec051`. This report tracks the additional hardening commits on that branch. It does not claim that production migrations have been applied.

## Existing capabilities confirmed

- `barbershops` remains the organization/tenant boundary; `locations.parent_barbershop_id` ties every branch to one tenant. No second organization table is needed.
- Location records already support IANA timezone, weekly schedule, opening/lunch hours, closed days, booking notice, public visibility, booking enablement and default location.
- `professional_locations` and `location_services` provide active, tenant-bound assignments backed by composite foreign keys.
- Appointments and schedule blocks carry `location_id`; composite foreign keys prevent attaching a location from another tenant.
- Public booking resolves a location, applies its schedule/timezone and filters the assigned service/professional catalogue. The atomic booking RPC remains the final concurrency guard.
- Legacy tenants without locations retain the existing organization-wide flow; single-location tenants can infer their location. Multi-location public booking requires a location selection unless a default/single public location resolves it.
- Waitlist support is explicitly limited for multi-location until the location-aware matching path is complete.
- Location deletion is implemented as archival/deactivation to preserve historical records.

## Confirmed gaps and changes on this branch

### 1. Revoked memberships were still included in server-side access scopes

**Finding:** `resolveLocationAccessScope` queried `location_members` by user and location IDs but did not filter `active = true`. A revoked membership could therefore remain effective in POS, inventory, cash-session and other routes that use this helper.

**Change:** the membership query now constrains both `barbershop_id` and `active = true`. Historical access is retained only for an active membership to an archived location; deactivated memberships no longer grant either operational or historical access.

### 2. Location directory API was tenant-scoped, but not location-scoped

**Finding:** `GET /api/enterprise/locations` returned every location in the organization to any caller with the organization-level team permission. `PATCH` did not verify that a non-owner was assigned to the target location. `POST` also allowed any caller with that permission to create a new organization location.

**Change:** non-owner reads are restricted to locations for which the caller has an active membership. Non-owner updates require membership in the target location. Location creation, archival and default-location changes are owner-only; assigned members with the existing team permission can edit their own location's operational settings. No new permission key was introduced.

### 3. The legacy location administration endpoint bypassed the newer location scope

**Finding:** `/api/barbershops/[barbershopId]/locations` remained available alongside `/api/enterprise/locations`. Its organization-scoped context allowed every team member with the module permission to list all locations, create locations, edit any location and archive locations.

**Change:** the legacy endpoint now uses the same location-access helper. Non-owners see only their assigned locations and can edit only active assigned locations. Creation, archival and default-location changes are owner-only. Regression assertions cover this endpoint so it cannot silently become a bypass.

### 4. Location and membership RLS policies were broader than the intended scope

**Finding:** the earlier `locations_staff_read` and `location_members_staff_read` policies relied on tenant-wide team permission, allowing a team member to read branch and membership rows outside their assigned locations.

**Change:** a new additive migration replaces those policies with `private.has_location_permission(location_id, ['team'])`. The existing helper applies active membership, location-level permission overrides and owner semantics. Assignment-table read policies remain separately scoped.

### 5. Booking availability QA expected obsolete variable names

**Finding:** the current booking-data route uses `selectedLocation` and `bookingSettings`, but the contract asserted `effectiveLocationId` and `locationSettings`. This caused the latest observed CI run to fail even though the implementation had moved to the newer names.

**Change:** the contract now checks the actual location/timezone selection, assignment sets, restrictions and returned `selectedLocationId` rather than obsolete identifiers.

### 6. Staff appointment rescheduling used organization-wide agenda permission without checking location membership

**Finding:** the staff reschedule endpoint checked the caller's organization-level agenda permission and tenant ownership of the appointment, but did not check whether the caller was assigned to the appointment's location. Because the route uses the service-role client, RLS alone cannot enforce this boundary.

**Change:** before changing the appointment, the route now resolves the caller's active location scope and requires access to the appointment's assigned location. Owners retain organization-wide access; legacy tenants without locations retain the existing null-location behavior. Customer self-service rescheduling remains governed by ownership of the customer portal appointment session and is not restricted by staff membership.

### 7. Public website embeds use the current Enterprise integration registry

**Finding:** the branch originally introduced a second slug-based embed configuration and proxy-level Referer policy. The current `main` already contains the newer public-key integration registry, isolated `/embed/booking/{publicKey}` wrapper and versioned loader. Maintaining both mechanisms would create duplicate allowlists and incompatible Content Security Policies.

**Change:** removed the duplicate slug-based settings/API/loader and its unused migration. The public booking page now receives the validated integration key from the wrapper and passes it into location-scoped availability and booking requests. The proxy uses the `main` policy: public booking pages are frameable only same-origin; external websites must embed the public-key wrapper, which emits the tenant-specific `frame-ancestors` allowlist. The wrapper validates the inner iframe message source and origin before forwarding booking completion to the registered host origins.

## Compatibility and migration safety

- The hardening is additive and replaces only named RLS policies; it does not rewrite existing appointment rows or change booking identifiers.
- Existing legacy bookings with `location_id IS NULL` remain supported by the legacy organization-wide flow.
- The new RLS migration is transactional and can be reversed by restoring the previous tenant-wide policy definitions, although doing so would reintroduce the access gap.
- No production database migration or production deployment is claimed by this report.

## Remaining risks / validation still required

1. **Live database validation:** CI's Supabase Preview check reported `skipped` because this PR branch was not associated with a Supabase Branch. The migrations and RLS need to be applied to an isolated Supabase preview/staging database and tested using real authenticated users from two tenants and multiple locations.
2. **Organization vs location analytics:** verify every dashboard analytics/report/export query has an explicit organization aggregate mode and a location-filtered mode. The existing tenant-level reports are not, by themselves, proof that all analytics surfaces are location-aware.
3. **Service-role API coverage:** RLS is bypassed by server handlers using the Supabase service-role client. Appointment list/detail/activity, customer CRM, notifications, exports, calendar feeds, recurring bookings, waitlist, inventory, commissions, cash sessions, analytics and realtime routes still need an endpoint-by-endpoint location-scope review. The helper being correct does not secure routes that do not call it.
4. **Location membership administration UX:** confirm the intended owner/admin workflow for assigning staff to locations and granting existing location-level permission overrides. Do not expose a new role/permission vocabulary until the underlying API and RLS model are complete.
5. **Cross-location professional capacity:** a professional assigned to multiple locations must not be double-booked across branches, including cross-midnight shifts and differing IANA timezones. Existing overlap logic and timezone contracts need live concurrent booking tests.
6. **Production rollout:** verify migration ordering and the actual Supabase migration history before applying. Do not apply a migration twice manually or infer production state from the Git branch.

## Test status

- Static contract coverage exists for tenant foreign keys, location RPCs, assignment validation, RLS helper usage, public availability, timezone conversion, location selection, waitlist compatibility and booking persistence.
- Regression assertions were added for active membership filtering, the Enterprise and legacy location administration APIs, active-only edits, staff appointment rescheduling scope, and location-scoped RLS policies.
- The last observed CI run on the original PR head passed typecheck, lint, CodeQL and the multi-location booking contract, but failed the enterprise location booking contract on an obsolete regex assertion. A new CI run is required after these commits; this report intentionally does not mark it passed.
- A successful CodeQL run is not equivalent to a live RLS/IDOR integration test.
- The previous authenticated E2E run failed in the CSP test helper (overly broad `Vary: Referer` expectation and an incorrectly escaped directive regex); the helper has been corrected, but the authenticated E2E suite must be rerun on the current head.
