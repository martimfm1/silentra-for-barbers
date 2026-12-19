# Silentra Realtime architecture

## Audit snapshot

Repository reviewed against `main` on 2026-11-29.

- Supabase Realtime is enabled in the local Supabase configuration (`supabase/config.toml`).
- The application already depends on `@supabase/supabase-js` `^2.107.0` and creates a singleton browser client in `lib/supabase/client.ts`.
- No application-level Realtime channel subscriptions or Broadcast handlers were found in the repository search at audit time.
- The dashboard agenda loads appointments through `appointmentService.getAll(barbershopId)` and refreshes through the local `silentra:appointments-updated` browser event.
- Manual dashboard appointment creation uses the authenticated browser Supabase client. Public booking is handled through `app/api/bookings/route.ts` and server-side privileged database operations. Staff cancel, reschedule and complete operations have dedicated API routes.
- Appointment rows are tenant-scoped. Existing migrations define `private.has_barbershop_permission(uuid, text[])` and use it in appointment RLS policies.
- The existing notification modules are delivery providers (email, SMS and web push), and `notification_queue` remains the backend delivery queue. This branch adds a separate `dashboard_notifications` inbox for staff-facing, persistent in-app activity; it does not replace email, SMS, push or automation delivery.
- Appointment creation, updates and cancellations have several entry points. Database-originated invalidation events are preferable to publishing from individual UI handlers, because they cover both browser writes and server-side writes.

## Decisions

1. PostgreSQL remains the source of truth. Realtime events are invalidation hints; clients refetch authorized data after receiving them.
2. Use private Broadcast channels for staff dashboard updates, with topics following `barbershop:<uuid>:appointments`.
3. Never broadcast full appointment rows. Appointment records can contain customer names, phone numbers, emails and other private data. Broadcast only `appointmentId`, `operation` and `occurredAt`.
4. The tenant ID in a topic is not authorization. Private-channel access must be enforced by RLS on `realtime.messages`, using the authenticated user's actual tenant membership and agenda permission.
5. Public booking availability uses a private channel with a narrowly scoped RLS SELECT policy for `anon` and `authenticated`. A private-schema database helper only permits active public booking tenants; its narrow execute grant is required for anonymous Realtime authorization, but it is not exposed as a PostgREST RPC. there is deliberately no INSERT policy, so visitors can receive invalidations but cannot forge them. The public payload contains only `changedAt`, never appointment IDs, customer data or raw appointment changes.
6. The staff inbox is a separate persistence layer (`dashboard_notifications`); it stores event type, entity reference and minimal metadata, not customer contact details or message-delivery payloads.
7. Do not introduce Presence, chat, a custom WebSocket server, or real-time analytics in this initiative.
8. Public Broadcast is used only for anonymous availability invalidation with the minimal timestamp payload. Do not place booking/customer data on this topic or trust a client Broadcast as evidence of a booking mutation. Staff appointment topics remain private and RLS-authorized.

## Current implementation in this branch

- `lib/realtime/topics.ts` validates tenant IDs and centralizes staff appointments and public availability topics.
- `lib/realtime/appointments.ts` provides the staff private Broadcast subscription helper and validates the minimal event contract.
- `lib/realtime/availability.ts` provides an anonymous public Broadcast subscription for availability invalidations; `BookingDrawerCanonical` clears its slot cache and refetches availability after an event or reconnect, throttled to one refresh per second.
- `supabase/migrations/20261129143000_broadcast_appointment_changes.sql` adds the staff private-channel policy and database trigger. The forward-only migration `20261210195500_realtime_public_availability_forward_fix.sql` makes availability Broadcast public for no-account visitors while preserving private staff appointment events; public payloads contain only `changedAt`. Broadcast failures are best-effort and cannot roll back a booking write.
- `platform_maintenance_notice` emits a public `platform:maintenance` Broadcast invalidation with only `changedAt`; `PlatformMaintenanceBanner` fetches the notice through the server API after an event or channel reconnect. The banner has no idle polling, and its countdown timer exists only while a notice is visible. Realtime failure falls back to tab focus/visibility refresh; the public event never contains maintenance text or contact details.
- `DashboardRealtimeBridge` subscribes once inside the authenticated dashboard shell, coalesces bursts of events and refetches on successful subscription/re-subscription. It does not poll while Realtime is disconnected. The agenda refetches through its authorized service without showing the initial-load skeleton; a request sequence guard ignores stale responses. Connection state remains internal to the dashboard bridge and is not exposed as a persistent top-bar indicator.
- `dashboard_notifications` stores per-recipient notification history. RLS permits a user to select only their own rows and update only `read_at`; browser INSERT/DELETE is revoked. Appointment, review, POS payment (received/refunded/voided), MB WAY prepayment and subscription database triggers create the records. A private helper mirrors the existing `private.has_barbershop_permission` rules for target users, including the JSON permissions model and legacy fallback, so admin/manager roles do not receive events without the relevant permission. Read/update RLS rechecks the recipient's current permission by event type, so removing access also hides older notifications. The private `user:<uuid>:notifications` topic broadcasts only minimal invalidation payloads and is readable only by the matching authenticated user. All `SECURITY DEFINER` notification trigger functions live in the non-exposed `private` schema and have execution revoked from browser roles.
- `DashboardNotificationsProvider` loads the latest 50 rows, coalesces Realtime bursts, resyncs on reconnect/tab focus, and exposes unread count plus mark-one/all-as-read actions. The top-bar bell and `/dashboard/notificacoes` history share this provider; pt-PT and English copy are included.
- New inbox events can display contextual Sonner toasts with distinct icons and semantic accents for appointments, reviews, payments and subscriptions. MB WAY prepayment state changes use status-specific copy/icons. Toast preferences are stored per authenticated user in browser-local storage; they affect only transient UI and never suppress persistent inbox records or backend emails.
- The agenda bridge listens for browser online and visibility changes. It performs an immediate authorized refetch after each channel join/rejoin; Supabase Realtime handles reconnects, so there is no periodic polling fallback. PostgreSQL remains the source of truth.

## Next implementation steps

1. Validate the migration against a disposable/local Supabase database and verify that the trigger works for authenticated and service-role writes.
2. Add automated database-level tests proving that staff with agenda permission can join only their own tenant topic and users without permission cannot subscribe.
3. Validate anonymous read-only availability authorization and ensure no browser role can publish to the topic.
4. Validate the notification migration on a disposable/local Supabase database and exercise the appointment, review, POS payment and subscription triggers.
5. Exercise notification delivery/read-state synchronization across multiple tabs and verify recipient isolation with two users from different tenants.
6. Confirm actual Supabase Realtime quotas and measure message/connection usage before enabling the feature for more tenants.

## Supabase documentation checked

- [Broadcast](https://supabase.com/docs/guides/realtime/broadcast)
- [Realtime Authorization](https://supabase.com/docs/guides/realtime/authorization)
- [Subscribing to Database Changes](https://supabase.com/docs/guides/realtime/subscribing-to-database-changes)
- [Using Realtime with Next.js](https://supabase.com/docs/guides/realtime/realtime-with-nextjs)

Supabase currently recommends Broadcast over Postgres Changes for scalability and security. Private channels require authorization policies on `realtime.messages`; the project setting that allows public channel access must also be considered during rollout.
