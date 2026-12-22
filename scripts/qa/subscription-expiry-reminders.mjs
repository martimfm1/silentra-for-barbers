import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [
  route,
  dispatcher,
  templates,
  originalMigration,
  lifecycleMigration,
  idleDispatchMigration,
  stripeService,
  vercel,
  banner,
  dashboardLayout,
] = await Promise.all([
  readFile('app/api/cron/subscription-expiry-reminders/route.ts', 'utf8'),
  readFile(
    'services/billing/subscription-expiry-notification.service.ts',
    'utf8',
  ),
  readFile('services/billing/email-templates.ts', 'utf8'),
  readFile(
    'supabase/migrations/20261111230000_subscription_expiry_email_reminders.sql',
    'utf8',
  ),
  readFile(
    'supabase/migrations/20261211070000_subscription_expiry_multichannel_notifications.sql',
    'utf8',
  ),
  readFile(
    'supabase/migrations/20261218194851_gate_idle_worker_dispatch.sql',
    'utf8',
  ),
  readFile('services/billing/barbershop-stripe.service.ts', 'utf8'),
  readFile('vercel.json', 'utf8').then(JSON.parse),
  readFile('components/billing/subscription-expiry-banner.tsx', 'utf8'),
  readFile('app/dashboard/dashboard-content.tsx', 'utf8'),
]);

assert.match(route, /process\.env\.SUBSCRIPTION_EXPIRY_CRON_SECRET/);
assert.match(route, /x-subscription-expiry-timestamp/);
assert.match(route, /x-subscription-expiry-signature/);
assert.match(route, /timingSafeEqual/);
assert.match(route, /export const POST/);
assert.match(route, /expire_manual_subscriptions/);
assert.ok(
  route.indexOf("'expire_manual_subscriptions'") <
    route.indexOf("'claim_subscription_expiry_reminder_events'"),
);
assert.match(route, /claim_subscription_expiry_reminder_events/);
assert.match(route, /dispatchSubscriptionExpiryReminder/);
assert.match(route, /PROCESS_CONCURRENCY = 10/);
assert.match(route, /status: exhausted \? 'failed' : 'pending'/);
assert.match(dispatcher, /sendEmail\(/);
assert.match(dispatcher, /sendWebPushToUser\(/);
assert.match(dispatcher, /from\('dashboard_notifications'\)\.insert/);
assert.match(dispatcher, /reminderOutboxId: event\.id/);
assert.match(dispatcher, /days_before === 0/);
assert.match(dispatcher, /Your Silentra subscription has ended/);
assert.match(dispatcher, /A tua subscrição Silentra terminou/);
assert.match(dispatcher, /role \?\? ''\)\.toLowerCase\(\) !== 'owner'/);
assert.match(dispatcher, /context\.hasActiveAssignment/);
assert.match(templates, /daysRemaining: 0 \| 1 \| 3/);
assert.match(templates, /Your subscription has ended/);
assert.match(templates, /A tua subscrição terminou/);
assert.match(templates, /timeZone: 'Europe\/Lisbon'/);
assert.match(templates, /lang: isEnglish \? 'en' : 'pt'/);
assert.match(
  originalMigration,
  /unique \(subscription_id, period_end, days_before\)/,
);
assert.match(originalMigration, /for update skip locked/i);
assert.match(
  originalMigration,
  /grant execute on function public\.claim_subscription_expiry_reminder_events\(integer\)[\s\S]*?to service_role/i,
);
assert.match(
  lifecycleMigration,
  /add column if not exists plan_snapshot text/i,
);
assert.match(lifecycleMigration, /check \(days_before in \(7, 3, 1, 0\)\)/i);
assert.match(lifecycleMigration, /values \(3::smallint\), \(1::smallint\)/i);
assert.match(lifecycleMigration, /'seven_day_reminder_retired'/);
assert.match(lifecycleMigration, /silentra-subscription-expiry-notifications/);
assert.ok(lifecycleMigration.includes("'*/5 * * * *'"));
assert.match(lifecycleMigration, /silentra_subscription_expiry_cron_secret/);
assert.match(lifecycleMigration, /silentra_subscription_expiry_url/);
assert.match(lifecycleMigration, /extensions\.hmac/);
assert.match(
  lifecycleMigration,
  /days_before,\s*plan_snapshot[\s\S]*?\n\s*0,/i,
);
assert.match(
  lifecycleMigration,
  /create or replace function public\.expire_manual_subscriptions/,
);
assert.match(lifecycleMigration, /s\.status in \('active', 'trialing'\)/);
assert.match(
  lifecycleMigration,
  /grant execute on function public\.expire_manual_subscriptions\(\)[\s\S]*?to service_role/i,
);
assert.match(stripeService, /days_before: 0/);
assert.match(stripeService, /dispatchSubscriptionExpiryReminder/);

assert.ok(banner.includes("timeZone: 'Europe/Lisbon'"));
assert.ok(
  banner.includes('getLisbonDateKey(periodEnd) !== getLisbonDateKey(now)'),
);
assert.ok(banner.includes('!isBillingOwner'));
assert.ok(
  banner.includes("planSource !== 'manual' && planSource !== 'stripe'"),
);
assert.ok(banner.includes('your own barbershop page'));
assert.ok(banner.includes('your barbershop website'));
assert.ok(banner.includes('a página própria da tua barbearia'));
assert.ok(banner.includes('o website da tua barbearia'));
assert.ok(banner.includes('href="/dashboard/billing"'));
assert.ok(dashboardLayout.includes('<SubscriptionExpiryBanner />'));

const manualCron = vercel.crons.find(
  (cron) => cron.path === '/api/cron/manual-subscriptions',
);
const expiryCron = vercel.crons.find(
  (cron) => cron.path === '/api/cron/subscription-expiry-reminders',
);
assert.equal(
  manualCron,
  undefined,
  'Manual subscription expiry is now executed by Supabase Cron.',
);
assert.equal(
  expiryCron,
  undefined,
  'Subscription expiry reminders must not wake Vercel while idle.',
);
assert.match(
  idleDispatchMigration,
  /expire_manual_subscriptions\(\)[\s\S]*subscription_expiry_reminder_outbox[\s\S]*workload\.ready/,
  'Supabase Cron must expire manual subscriptions in Postgres and dispatch the Vercel worker only when reminders are due.',
);
assert.match(
  idleDispatchMigration,
  /silentra-subscription-expiry-notifications[\s\S]*'\*\/5 \* \* \* \*'/,
  'The database scheduler should retain the five-minute workload check.',
);
console.log(
  '[SUBSCRIPTION_EXPIRY_QA] three-day, one-day and ended email/dashboard/PWA lifecycle contracts passed.',
);
