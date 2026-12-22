import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (file) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

const notifications = read('app/api/customer-portal/notifications/route.ts');
const calendarSettings = read(
  'app/api/customer-portal/calendar/settings/route.ts',
);
const calendarFeed = read('app/api/customer-portal/calendar/route.ts');
const pushSender = read('lib/notifications/providers/push.ts');
const experience = read(
  'components/customer-portal/customer-experience-panel.tsx',
);
const migration = read(
  'supabase/migrations/20261129010000_customer_pwa_features.sql',
);
const login = read('app/login/page.tsx');
const pt = read('app/locales/pt.ts');
const pwaLayout = read('app/my-bookings/layout.tsx');
const bookingRoute = read('app/api/bookings/route.ts');
const confirmRoute = read(
  'app/api/appointments/[appointmentId]/confirm/route.ts',
);
const rescheduleRoute = read(
  'app/api/appointments/[appointmentId]/reschedule/route.ts',
);
const cancelRoute = read(
  'app/api/appointments/[appointmentId]/cancel/route.ts',
);
const reminderWorker = read('app/api/cron/appointment-reminders/route.ts');
const manualCustomerPush = read(
  'app/api/appointments/[appointmentId]/notifications/customer/route.ts',
);
const manualBookingHook = read('app/state/_hooks/dashboard/useAppointments.ts');
const serviceWorker = read('public/sw.js');
const customerManifest = JSON.parse(read('public/customer.webmanifest'));

assert.ok(login.includes('auth.customerAreaTitle'));
assert.ok(login.includes('relative isolate mt-5'));
assert.ok(pt.includes("customerAreaTitle: 'És cliente de uma barbearia?'"));
assert.ok(notifications.includes('getPortalSession(request)'));
assert.ok(notifications.includes('assertSameOrigin(request)'));
assert.ok(notifications.includes('customer_notification_subscriptions'));
assert.ok(calendarSettings.includes('getPortalSession(request)'));
assert.ok(calendarSettings.includes('hashPortalToken(token)'));
assert.ok(calendarFeed.includes('hashPortalToken(token)'));
assert.ok(calendarFeed.includes(".eq('manual_email', email)"));
assert.ok(calendarFeed.includes(".in('client_id', clientIds)"));
assert.ok(pushSender.includes('sendWebPushToCustomerEmail'));
assert.ok(pushSender.includes('isAllowedPushServiceEndpoint'));
assert.ok(pushSender.includes('WEB_PUSH_ENDPOINT_BLOCKED'));
assert.ok(pushSender.includes("host === 'fcm.googleapis.com'"));
assert.ok(!pushSender.includes("endsWith('.googleapis.com')"));
assert.ok(bookingRoute.includes('sendWebPushToCustomerEmail'));
assert.ok(confirmRoute.includes('sendWebPushToCustomerEmail'));
assert.ok(rescheduleRoute.includes('sendWebPushToCustomerEmail'));
assert.ok(cancelRoute.includes('sendWebPushToCustomerEmail'));
assert.ok(reminderWorker.includes('sendWebPushToCustomerEmail'));
assert.ok(manualCustomerPush.includes('requireTenantAuthorization'));
assert.ok(
  manualCustomerPush.includes(".eq('barbershop_id', tenant.barbershopId)"),
);
assert.ok(manualCustomerPush.includes('sendWebPushToCustomerEmail'));
assert.ok(manualBookingHook.includes('/notifications/customer'));
assert.ok(serviceWorker.includes('vibrate: [90, 45, 90]'));
assert.ok(experience.includes('Notification.requestPermission()'));
assert.ok(experience.includes('PushManager'));
assert.ok(experience.includes('webcal:'));
assert.ok(experience.includes('settings/addbyurl?url='));
assert.ok(migration.toLowerCase().includes('enable row level security'));
assert.ok(
  migration
    .toLowerCase()
    .includes('revoke all on table public.customer_notification_subscriptions'),
);
assert.ok(
  migration.includes('customer_notification_subscriptions_endpoint_uidx'),
);
assert.ok(notifications.includes("{ onConflict: 'endpoint' }"));
assert.ok(pwaLayout.includes("manifest: '/customer.webmanifest'"));
assert.equal(customerManifest.name, 'Marcações');
assert.equal(customerManifest.short_name, 'Marcações');
assert.equal(customerManifest.start_url, '/my-bookings');
assert.equal(customerManifest.id, '/my-bookings');

assert.ok(pushSender.includes('configured: boolean'));
assert.ok(pushSender.includes('subscriptions: number | null'));
assert.ok(pushSender.includes('lookupFailed: true'));
assert.ok(bookingRoute.includes('summarizeCustomerWebPushDelivery'));
assert.ok(confirmRoute.includes('recordAppointmentNotificationDelivery'));
assert.ok(rescheduleRoute.includes('recordAppointmentNotificationDelivery'));
assert.ok(cancelRoute.includes('recordAppointmentNotificationDelivery'));
assert.ok(reminderWorker.includes('recordAppointmentNotificationDelivery'));
assert.ok(manualCustomerPush.includes('summarizeCustomerWebPushDelivery'));

console.log('Customer PWA, Web Push and calendar contracts passed.');
