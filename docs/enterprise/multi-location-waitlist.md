# Multi-location smart waitlist

## Rollout status

The multi-location waitlist is deliberately **disabled by default**. Migration
`20261213010000_multi_location_smart_waitlist.sql` adds
`locations.waitlist_enabled` with `DEFAULT false`. Do not enable it for any
tenant until the database isolation and concurrent-booking test suite has passed
against a production-like Supabase environment.

The existing single-location/legacy waitlist remains available. In organizations
with multiple active locations, the public API only accepts entries for locations
whose `waitlist_enabled` flag is true.

## Location isolation

- A vacancy copies `appointments.location_id` and the absolute `date_hour`
  into `slot_starts_at`.
- The worker converts the instant to the location's IANA timezone before matching
  the customer's local preferred date/time.
- Candidate entries, overlapping offers, appointments and schedule blocks are
  compared only within the same location. Legacy null-location records are only
  eligible for tenants without active locations.
- Services and professionals must remain assigned to the selected location.
- The notification URL carries the exact location identifier and preselects it
  in the booking flow. No cross-location fallback is performed.

## Required release gates

Run the repository waitlist and booking QA scripts, then execute database-backed
tests in a disposable Supabase project for every scenario below:

1. Same service/date/time in two locations: cancelling at A must never offer to
   an entry at B.
2. Same professional at two locations: overlap at A must not suppress a valid
   offer at B; the reverse must also hold.
3. Different IANA timezones, including a DST transition: matching uses the
   local date/time of the location, not UTC or Lisbon.
4. Location closed, booking disabled, service removed, professional unassigned,
   schedule block inserted, or a booking created after cancellation: no offer.
5. Two workers claim the same vacancy concurrently: exactly one offer is created.
6. Two customers attempt the same offered slot concurrently: the existing
   atomic booking RPC allows at most one booking; the losing request receives
   the normal unavailable-slot response.
7. Offer expires while a booking request is in flight: transaction/availability
   validation still prevents double booking.
8. Retry after provider timeout: delivery state and idempotency prevent duplicate
   invitations; expired offers can be reclaimed safely.
9. Cross-tenant location, service, professional and vacancy identifiers are
   rejected by composite tenant constraints and API validation.

Only after all tests pass, enable the flag explicitly for a canary location:

```sql
update public.locations
set waitlist_enabled = true
where parent_barbershop_id = '<verified-tenant-uuid>'
  and id = '<verified-location-uuid>'
  and active = true
  and booking_enabled = true;
```

Never use a broad update across all tenants as a rollout shortcut.

## Current implementation boundaries

The database claim path and email invitation are location-aware. The booking
submission still relies on the existing atomic availability validation; the
invitation is a time-limited priority, not a reservation hold. Dashboard API and
dashboard UI support location filtering, assigned-location scoping, conversion
rate and average wait-time aggregates. The public drawer supports any-professional
matching and broad local-time windows (any time, morning, afternoon or evening).

Push delivery now has a separate durable outbox with a unique vacancy key,
worker leases, bounded exponential retry, stale-lease recovery and terminal
sent/failed/cancelled states. The email delivery path remains independent and
authoritative: a push retry never re-enters the email send path. Provider-level
partial success is recorded without retrying successful subscriptions, and the
browser notification tag remains stable per vacancy.

The database-backed release suite currently exercises cross-location matching,
composite cross-tenant assignment rejection, concurrent worker claims,
concurrent public booking attempts, push outbox claim/retry/idempotency and
expired-offer recovery. The remaining release gates above (including all schedule,
DST, inactive-resource and full tenant-isolation permutations) must still pass
before general availability. None of these tests enables the rollout flag in
production.
