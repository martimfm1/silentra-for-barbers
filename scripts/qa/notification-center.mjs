import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const migration = read(
  'supabase/migrations/20261129160000_dashboard_notification_center.sql',
);
const hardeningMigration = read(
  'supabase/migrations/20261129163836_harden_realtime_public_booking_helper.sql',
);
const billingAndAnnouncementsMigration = read(
  'supabase/migrations/20261202100000_dashboard_billing_and_announcements.sql',
);
const platformAnnouncementRlsMigration = read(
  'supabase/migrations/20261202113000_allow_platform_announcement_notification_reads.sql',
);
const provider = read(
  'app/dashboard/_components/DashboardNotificationsProvider.tsx',
);
const realtime = read('lib/realtime/notifications.ts');
const bell = read('app/dashboard/_components/DashboardNotificationBell.tsx');
const page = read('app/dashboard/notificacoes/page.tsx');
const shell = read('app/dashboard/dashboard-content.tsx');
const topBar = read('app/dashboard/_components/DashboardTopBar.tsx');
const sidebar =
  read('app/dashboard/_components/DashboardSidebar.tsx') +
  read('app/dashboard/_components/dashboard-plan-navigation.ts');
const toaster = read('components/ui/sonner.tsx');
const clientShell = read('components/client-shell.tsx');
const toastStyles = read('app/globals.css');

assert.match(
  migration,
  /create table if not exists public\.dashboard_notifications/i,
);

assert.match(
  billingAndAnnouncementsMigration,
  /dashboard_notifications_type_check/i,
);
assert.match(billingAndAnnouncementsMigration, /'billing[.]alert'/i);
assert.match(billingAndAnnouncementsMigration, /'platform[.]announcement'/i);
assert.match(
  billingAndAnnouncementsMigration,
  /grant select, insert on public[.]dashboard_notifications to service_role/i,
);
assert.match(
  platformAnnouncementRlsMigration,
  /when p_type = 'platform[.]announcement' then true/i,
);
assert.match(
  platformAnnouncementRlsMigration,
  /when p_type = 'billing[.]alert' then[\s\S]*?array\['billing'\]::text\[\]/i,
);
assert.match(
  platformAnnouncementRlsMigration,
  /grant execute on function private[.]can_read_dashboard_notification\(uuid, text\)\s+to authenticated/i,
);
assert.match(provider, /'billing[.]alert'/);
assert.match(provider, /'platform[.]announcement'/);
assert.match(page, /'billing[.]alert'/);
assert.match(page, /'platform[.]announcement'/);
assert.match(
  migration,
  /recipient_user_id uuid not null references auth\.users/i,
);
assert.match(
  migration,
  /barbershop_id uuid not null references public\.barbershops/i,
);
assert.match(migration, /enable row level security/i);
assert.match(
  migration,
  /dashboard_notifications_select_own[\s\S]*?recipient_user_id = \(select auth\.uid\(\)\)/i,
);
assert.match(
  migration,
  /dashboard_notifications_update_own[\s\S]*?recipient_user_id = \(select auth\.uid\(\)\)/i,
);
assert.match(
  migration,
  /profile\.barbershop_id = dashboard_notifications\.barbershop_id/i,
);
assert.match(
  migration,
  /grant select on public\.dashboard_notifications to authenticated/i,
);
assert.match(
  migration,
  /grant update \(read_at\) on public\.dashboard_notifications to authenticated/i,
);
assert.match(
  migration,
  /revoke all on public\.dashboard_notifications from public, anon, authenticated, service_role/i,
);
assert.doesNotMatch(
  migration,
  /grant insert on public\.dashboard_notifications/i,
);
assert.doesNotMatch(
  migration,
  /grant delete on public\.dashboard_notifications/i,
);

for (const event of [
  'appointment.created',
  'appointment.cancelled',
  'appointment.rescheduled',
  'review.received',
  'payment.received',
  'payment.refunded',
  'payment.voided',
  'payment.updated',
  'subscription.updated',
]) {
  assert.ok(
    migration.includes(`'${event}'`),
    `Missing notification event ${event}`,
  );
  assert.ok(provider.includes(`'${event}'`), `Provider is missing ${event}`);
  assert.ok(page.includes(`'${event}'`), `UI is missing ${event}`);
}

assert.match(
  migration,
  /after insert or update of read_at on public\.dashboard_notifications/i,
);
assert.match(
  migration,
  /event => case when tg_op = 'INSERT' then 'notification\.created' else 'notification\.read' end/i,
);
assert.match(
  migration,
  /realtime\.topic\(\)[\s\S]*?split_part\(realtime\.topic\(\), ':', 2\)::uuid = \(select auth\.uid\(\)\)/i,
);
assert.match(
  migration,
  /topic => 'user:' \|\| new\.recipient_user_id::text \|\| ':notifications'/i,
);
assert.match(migration, /private => true/i);
assert.match(migration, /for select\s+to authenticated/i);
assert.doesNotMatch(migration, /for insert\s+to authenticated/i);
assert.match(
  migration,
  /create or replace function private\.create_appointment_dashboard_notifications/i,
);
assert.match(
  migration,
  /create or replace function private\.create_review_dashboard_notifications/i,
);
assert.match(
  migration,
  /create or replace function private\.create_payment_dashboard_notification/i,
);
assert.match(
  migration,
  /create or replace function private\.create_subscription_dashboard_notification/i,
);
assert.match(
  migration,
  /create or replace function private\.broadcast_dashboard_notification/i,
);
assert.doesNotMatch(
  migration,
  /create or replace function public\.(?:broadcast_dashboard_notification|create_appointment_dashboard_notifications|create_review_dashboard_notifications|create_payment_dashboard_notification|create_subscription_dashboard_notification)/i,
);
assert.match(
  migration,
  /create or replace function private\.user_has_barbershop_permission/i,
);
assert.match(
  migration,
  /create or replace function private\.can_read_dashboard_notification/i,
);
assert.match(migration, /dashboard_notifications_recipient_created_idx/i);
assert.match(
  hardeningMigration,
  /create or replace function private\.is_public_booking_tenant/i,
);
assert.match(
  hardeningMigration,
  /drop function (?:if exists )?public\.is_public_booking_tenant\(uuid\)/i,
);
assert.match(hardeningMigration, /dashboard_notifications_barbershop_idx/i);
assert.match(
  migration,
  /grant execute on function private\.can_read_dashboard_notification\(uuid, text\)\s+to authenticated/i,
);
assert.match(
  migration,
  /private\.can_read_dashboard_notification\(barbershop_id, type\)/i,
);
assert.match(migration, /public\.barbershop_member_permissions/i);
assert.match(
  migration,
  /permissions\.permissions ->> requested\.permission_key = 'true'/i,
);
assert.match(migration, /legacy\.permission = any/i);
assert.match(migration, /array\['agenda', 'appointments'\]::text\[\]/i);
assert.match(migration, /array\['clients'\]::text\[\]/i);
assert.match(migration, /array\['billing'\]::text\[\]/i);
assert.match(migration, /array\['pos'\]::text\[\]/i);
assert.match(
  migration,
  /p_type in \('payment\.received', 'payment\.refunded', 'payment\.voided'\)/i,
);
assert.doesNotMatch(
  migration,
  /profile\.role in \('owner', 'admin', 'manager'\)/i,
);
assert.match(migration, /new\.status::text/i);
assert.match(migration, /new\.date_hour/i);
assert.match(migration, /new\.rating/i);
assert.match(migration, /new\.payment_method/i);
assert.match(migration, /new\.payment_status/i);
assert.match(migration, /new\.current_period_end/i);
assert.match(migration, /set search_path = ''/i);

assert.match(realtime, /config: \{ private: true \}/);
assert.match(realtime, /notification\.created/);
assert.match(realtime, /notification\.read/);
assert.match(realtime, /isNotificationEvent/);
assert.match(provider, /\.eq\('recipient_user_id', userId\)/);
assert.match(provider, /\.limit\(50\)/);
assert.match(provider, /loadMore/);
assert.match(provider, /hasMore/);
assert.match(provider, /created_at\.lt/);
assert.match(page, /Carregar notificações anteriores/);
assert.match(page, /Load older notifications/);
assert.match(provider, /subscribeToDashboardNotifications/);
assert.match(provider, /subscription\.unsubscribe\(\)/);
assert.match(provider, /markAllAsRead/);
assert.match(provider, /read_at: readAt/);
assert.match(provider, /refreshTimerRef/);
assert.match(bell, /unreadCount/);
assert.match(bell, /99\+/);
assert.match(page, /Marcar todas como lidas/);
assert.match(page, /Mark all as read/);
assert.match(page, /aria-pressed/);
assert.match(shell, /DashboardNotificationsProvider/);
assert.match(topBar, /DashboardNotificationBell/);
assert.match(sidebar, /dashboard\/notificacoes/);

assert.match(provider, /presentToast/);
assert.match(provider, /toast\(title/);
assert.match(provider, /CalendarPlus/);
assert.match(provider, /status === 'awaiting_review'/);
assert.match(provider, /toastPreferencesRef\.current\.enabled/);
assert.match(provider, /updateToastPreferences/);
assert.match(provider, /silentra:notification-toasts:/);
assert.match(page, /Definições de notificações/);
assert.match(page, /Notification settings/);
assert.match(page, /toastPreferences\[key\]/);
// The global mobile dashboard rule makes form controls full-width. Keep preference
// checkboxes at their intrinsic size so their labels remain readable in Safari/PWA.
assert.match(page, /notification-preference-option/);
assert.match(page, /!size-4 !min-w-4 !max-w-4/);
assert.match(page, /<span className="min-w-0 flex-1">/);
assert.match(page, /grid gap-x-8 pb-3 sm:grid-cols-2/);

assert.match(toaster, /visibleToasts=\{3\}/);
assert.match(toaster, /richColors=\{false\}/);
assert.match(clientShell, /<Toaster\s*\/>/);
assert.doesNotMatch(clientShell, /<Toaster[^>]*richColors/);
assert.match(
  toastStyles,
  /\.silentra-toast-close\s*\{[\s\S]*?min-height:\s*1\.75rem\s*!important/,
);
assert.match(
  toastStyles,
  /\[data-sonner-toast\]\.silentra-notification-toast\s*\{[\s\S]*?grid-template-columns:\s*2\.5rem/,
);
assert.doesNotMatch(toastStyles, /animation:\s*silentra-toast-enter/);
console.log(
  '[NOTIFICATION_CENTER_QA] tenant-scoped inbox, private realtime, toast preferences, event-specific presentation and dashboard UI verified',
);
