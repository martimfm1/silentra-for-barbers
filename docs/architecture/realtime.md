# Silentra Realtime architecture

## Audit snapshot

Repository reviewed against `main` on 2026-11-29.

- Supabase Realtime is enabled in the local Supabase configuration (`supabase/config.toml`).
- The application already depends on `@supabase/supabase-js` `^2.107.0` and creates a singleton browser client in `lib/supabase/client.ts`.
- No application-level Realtime channel subscriptions or Broadcast handlers were found in the repository search at audit time.
- The dashboard agenda loads appointments through `appointmentService.getAll(barbershopId)` and refreshes through the local `silentra:appointments-updated` browser event.
- Manual dashboard appointment creation uses the authenticated browser Supabase client. Public booking is handled through `app/api/bookings/route.ts` and server-side privileged database operations. Staff cancel, reschedule and complete operations have dedicated API routes.
- Appointment rows are tenant-scoped. Existing migrations define `private.has_barbershop_permission(uuid, text[])` and use it in appointment RLS policies.
- The existing notification modules are delivery providers (email, SMS and web push). The dashboard shell/sidebar inspected during this audit does not expose a persistent in-app notification inbox. Therefore, the Realtime notification phase must first decide whether to add an inbox or limit the initial scope to updating existing push/delivery state; it must not assume a notifications table already exists.
- Appointment creation, updates and cancellations have several entry points. Database-originated invalidation events are preferable to publishing from individual UI handlers, because they cover both browser writes and server-side writes.

## Decisions

1. PostgreSQL remains the source of truth. Realtime events are invalidation hints; clients refetch authorized data after receiving them.
2. Use private Broadcast channels for staff dashboard updates, with topics following `barbershop:<uuid>:appointments`.
3. Never broadcast full appointment rows. Appointment records can contain customer names, phone numbers, emails and other private data. Broadcast only `appointmentId`, `operation` and `occurredAt`.
4. The tenant ID in a topic is not authorization. Private-channel access must be enforced by RLS on `realtime.messages`, using the authenticated user's actual tenant membership and agenda permission.
5. Public booking availability uses a private channel with a narrowly scoped RLS SELECT policy for `anon` and `authenticated`. A database helper only permits active public booking tenants; there is deliberately no INSERT policy, so visitors can receive invalidations but cannot forge them. The public payload contains only `changedAt`, never appointment IDs, customer data or raw appointment changes.
6. Do not add a generic in-app notification inbox as part of the transport layer. Audit the product requirement and persistence model first.
7. Do not introduce Presence, chat, a custom WebSocket server, or real-time analytics in this initiative.
8. Do not solve anonymous availability by opening a writable public Broadcast channel. Use the private read-only anonymous policy above and require `config.private: true`; never expose a writable public availability topic.

## Current implementation in this branch

- `lib/realtime/topics.ts` validates tenant IDs and centralizes staff appointments and public availability topics.
- `lib/realtime/appointments.ts` provides the staff private Broadcast subscription helper and validates the minimal event contract.
- `lib/realtime/availability.ts` provides a private read-only subscription for public booking clients; `BookingDrawerCanonical` clears its slot cache and refetches availability after an event or reconnect.
- `supabase/migrations/20261129143000_broadcast_appointment_changes.sql` adds the staff private-channel policy, read-only anonymous availability policy and a database trigger. Staff receive a minimal appointment invalidation; public booking clients receive only `changedAt`. Broadcast failures are best-effort and cannot roll back a booking write.
- `lib/realtime/availability.ts` and `BookingDrawerCanonical` subscribe to the read-only availability topic while the booking drawer is open, invalidate the local slot cache and refetch server availability after events or reconnects.
- `DashboardRealtimeBridge` subscribes once inside the authenticated dashboard shell and coalesces bursts of events before dispatching the existing `silentra:appointments-updated` event. The agenda listens to this event and refetches through its authorized service without showing the initial-load skeleton. A request sequence guard ignores stale responses when multiple refreshes overlap.

## Next implementation steps

1. Validate the migration against a disposable/local Supabase database and verify that the trigger works for authenticated and service-role writes.
2. Add automated database-level tests proving that staff with agenda permission can join only their own tenant topic and users without permission cannot subscribe.
3. Validate anonymous read-only availability authorization and ensure no browser role can publish to the topic.
4. Audit the existing push notification UX and decide whether an in-app notification inbox is actually required.
5. Add a visible connection indicator and exercise reconnect/resync behavior before production rollout.

## Supabase documentation checked

- [Broadcast](https://supabase.com/docs/guides/realtime/broadcast)
- [Realtime Authorization](https://supabase.com/docs/guides/realtime/authorization)
- [Subscribing to Database Changes](https://supabase.com/docs/guides/realtime/subscribing-to-database-changes)
- [Using Realtime with Next.js](https://supabase.com/docs/guides/realtime/realtime-with-nextjs)

Supabase currently recommends Broadcast over Postgres Changes for scalability and security. Private channels require authorization policies on `realtime.messages`; the project setting that allows public channel access must also be considered during rollout.
