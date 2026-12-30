import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (file) =>
  fs.readFileSync(path.join(process.cwd(), file), 'utf8');

const config = read('lib/notifications/twilio/config.ts');
const provider = read('lib/notifications/providers/twilio.ts');
const migration = read(
  'supabase/migrations/20261230030000_twilio_notifications_foundation.sql',
);
const env = read('.env.example');
const docs = read('docs/TWILIO_NOTIFICATIONS.md');
const dispatch = read('lib/notifications/twilio/dispatch.ts');
const webhook = read('app/api/webhooks/twilio/status/route.ts');
const observability = read('app/api/silentra-admin/observability/route.ts');
const worker = read('app/api/cron/appointment-reminders/route.ts');
const bookingApi = read('app/api/bookings/route.ts');
const confirmationApi = read('app/api/appointments/[appointmentId]/confirm/route.ts');
const cancellationApi = read('app/api/appointments/[appointmentId]/cancel/route.ts');
const rescheduleApi = read('app/api/appointments/[appointmentId]/reschedule/route.ts');
const sender = read('lib/notifications/twilio/sender.ts');
const bookingPolicy = read('lib/legal/additional-policies.ts');
const marketingSms = read('lib/marketing/email-provider.ts');
const marketingDispatcher = read('lib/marketing/dispatcher.ts');
const birthdayMarketing = read('lib/marketing/birthday-delivery.ts');
const crypto = read('lib/notifications/twilio/crypto.ts');
const legacySms = read('lib/notifications/providers/sms.ts');
const oldSmsTransport = read('lib/sms/twilio.ts');
const marketingSms = read('lib/marketing/email-provider.ts');
const marketingDispatcher = read('lib/marketing/dispatcher.ts');
const birthdayMarketing = read('lib/marketing/birthday-delivery.ts');

assert.match(
  config,
  /SILENTRA_TWILIO_NOTIFICATIONS_ENABLED[\s\S]*?===\s*'true'/,
  'Twilio must require an explicit server-side opt-in.',
);
assert.match(config, /TWILIO_ACCOUNT_SID/);
assert.match(config, /TWILIO_AUTH_TOKEN/);
assert.match(config, /hasValidWhatsappTemplates/);
assert.match(config, /hasValidEncryptionKey/);
assert.match(config, /hasValidCallbackUrl/);
assert.match(config, /!callback\.username/);
assert.match(config, /!callback\.search/);
assert.match(config, /enabled: explicitlyEnabled && ready/);
assert.match(config, /TWILIO_SMS_MESSAGING_SERVICE_SID/);
assert.match(config, /getTwilioStatusCallbackBase/);
assert.match(config, /new URL\('\/api\/webhooks\/twilio\/status', origin\)/);
assert.match(config, /\^AC\[0-9a-f\]\{32\}\$/i);
assert.doesNotMatch(
  config + env,
  /NEXT_PUBLIC_TWILIO|NEXT_PUBLIC_SILENTRA_TWILIO/,
);
assert.match(env, /SILENTRA_TWILIO_NOTIFICATIONS_ENABLED=false/);
assert.match(env, /TWILIO_CREDENTIALS_ENCRYPTION_KEY/);

assert.match(provider, /if \(!config\.enabled\)/);
assert.match(provider, /status: 'disabled'/);
assert.match(provider, /sendTwilioWhatsAppTemplate/);
assert.match(provider, /sendTwilioSms/);
assert.match(provider, /ContentSid/);
assert.match(provider, /StatusCallback/);
assert.match(provider, /input\.subaccount \? '' : config\.whatsappFrom/);
assert.match(provider, /input\.subaccount \? undefined : config\.smsMessagingServiceSid/);
assert.match(provider, /input\.subaccount \? undefined : config\.smsFrom/);
assert.match(provider, /AbortSignal\.timeout/);
assert.match(provider, /response.status >= 500/);
assert.match(provider, /response.status === 429/);

assert.match(dispatch, /sender\.whatsappFrom/);
assert.match(dispatch, /consume_notification_sms_credits/);
assert.match(dispatch, /hasCurrentBookingCommunicationConsent/);
assert.match(dispatch, /bookingTermsVersion === BOOKING_POLICY_VERSION/);
assert.match(dispatch, /bookingTermsAccepted === true/);
assert.match(dispatch, /booking_terms_version: BOOKING_POLICY_VERSION/);
assert.match(dispatch, /consent_required/);
assert.match(webhook, /message\.booking_terms_version === BOOKING_POLICY_VERSION/);
assert.match(migration, /booking_terms_version text not null/);
assert.match(bookingPolicy, /BOOKING_POLICY_VERSION = '2026-12-30-v2-communications'/);
assert.match(marketingSms, /SMS delivery is paused/);
assert.doesNotMatch(marketingSms, /api\.twilio\.com/);
assert.match(marketingDispatcher, /sendSms\(/);
assert.match(birthdayMarketing, /sendSms\(/);
assert.match(dispatch, /createHash\('sha256'\)/);
assert.match(dispatch, /Credit-ledger RPC references are bounded to 160 chars/);
assert.match(dispatch, /getAppointmentNotificationType/);
assert.match(dispatch, /type: audit\.type/);
assert.match(webhook, /template: \(\[/);
assert.match(dispatch, /refund_notification_sms_credits/);
assert.match(dispatch, /result\.status === 'disabled'/);
assert.match(dispatch, /areTwilioNotificationsEnabled/);
assert.match(dispatch, /plan !== 'pro'/);
assert.match(dispatch, /Network-ambiguous outcomes never trigger SMS/);
assert.match(dispatch, /contentSid\)\)/);

assert.equal(
  (migration.match(/create table if not exists public\.notification_messages/g) ?? []).length,
  1,
  'The notification migration must define each table only once.',
);
assert.equal(
  (migration.match(/\ncommit;/g) ?? []).length,
  1,
  'The notification migration must contain exactly one transaction terminator.',
);
assert.match(migration, /notification_senders/);
assert.match(migration, /notification_senders_messaging_service_sid_check/);
assert.match(migration, /whatsapp_templates jsonb not null default '\{\}'::jsonb/);
assert.match(sender, /whatsapp_templates/);
assert.match(sender, /function sanitizeWhatsAppTemplates\(value: unknown\)/);
assert.match(sender, /typeof candidate === 'string'/);
assert.match(sender, /input\.whatsappTemplates/);
assert.ok(
  dispatch.includes('sender.whatsappTemplates[\`\${input.template}_\${input.language}\`]'),
);
assert.match(dispatch, /templateLanguage: input\.language/);
assert.match(dispatch, /getCentralTemplateContentSid\(input\.template, input\.language\)/);
assert.match(migration, /template_language text not null default 'pt'/);
assert.match(webhook, /template_language/);
assert.match(webhook, /const language = message\.template_language === 'en' \? 'en' : 'pt'/);
assert.match(config, /TWILIO_WHATSAPP_TEMPLATE_BOOKING_CONFIRMATION_EN/);
assert.match(config, /TWILIO_WHATSAPP_TEMPLATE_RESCHEDULED_PT/);
assert.match(migration, /notification_messages/);
assert.match(migration, /notification_webhook_events/);
assert.match(migration, /notification_sms_wallets/);
assert.match(migration, /notification_sms_credit_ledger/);
assert.match(migration, /included_monthly_limit integer not null default 100/);
assert.match(migration, /sms_fallback_attempted_at timestamptz/);
assert.match(migration, /quota_period_start is distinct from v_start/);
assert.match(migration, /subscription_requests sr/);
assert.match(migration, /barbershop_plan_assignments/);
assert.match(migration, /order by a\.assigned_at desc/);
assert.match(migration, /SMS_PRO_REQUIRED/);
assert.match(migration, /SMS_CREDITS_EXHAUSTED/);
assert.match(migration, /grant_notification_sms_credits/);
assert.match(migration, /refund_notification_sms_credits/);
assert.match(migration, /enable row level security/i);
assert.match(migration, /to service_role/);
assert.match(
  migration,
  /status <> 'active' or whatsapp_from is not null/,
);

assert.match(webhook, /x-twilio-signature/i);
assert.match(webhook, /timingSafeEqual/);
assert.match(webhook, /notification_webhook_events/);
assert.match(webhook, /sendSmsFallback/);
assert.match(webhook, /sms_fallback_attempted_at/);
assert.match(webhook, /areTwilioNotificationsEnabled/);
assert.match(observability, /Twilio · WhatsApp e SMS/);
assert.match(observability, /TWILIO_WHATSAPP_TEMPLATE_RESCHEDULED_EN/);
assert.match(observability, /TWILIO_WHATSAPP_TEMPLATE_BOOKING_CONFIRMATION_PT/);
assert.match(observability, /notification_webhook_events/);
assert.match(observability, /TWILIO_STATUS_CALLBACK_URL/);
assert.match(observability, /!callback\\.username/);
assert.match(observability, /!callback\\.search/);
assert.match(observability, /!callback\\.hash/);
assert.ok(
  observability.includes(
    '!/^\\+[1-9]\\d{6,14}$/.test(configuration.whatsappFrom)',
  ),
);
assert.ok(
  observability.includes(
    '/^\\+[1-9]\\d{6,14}$/.test(configuration.smsFrom)',
  ),
);
assert.match(observability, /SILENTRA_TWILIO_NOTIFICATIONS_ENABLED/);
assert.match(webhook, /statusRank\(normalizedStatus\)/);
assert.match(webhook, /shouldAdvanceStatus/);
assert.match(webhook, /\.eq\('status', String\(message\.status/);
assert.match(webhook, /statusAdvanced = Boolean\(updatedMessage\?\.id\)/);

assert.ok(worker.includes("template: isTwoHourReminder ? 'reminder_2h' : 'reminder_24h',\n              language,"));
assert.match(worker, /!recipient[\s\S]*!appointment\.manual_phone/);
assert.match(worker, /noRecipientCustomerWebPushDelivery/);
assert.match(bookingApi, /dispatchAppointmentWhatsApp/);
assert.match(bookingApi, /language: whatsappLanguage/);
assert.match(bookingApi, /if \(!isPrepayment\)/);
assert.match(confirmationApi, /dispatchAppointmentWhatsApp/);
assert.match(confirmationApi, /language: whatsappLanguage/);
assert.match(cancellationApi, /dispatchAppointmentWhatsApp/);
assert.ok(cancellationApi.includes("template: 'cancellation',\n          language,"));
assert.ok(rescheduleApi.includes("template: 'rescheduled',\n          language,"));

assert.match(sender, /decryptTwilioSecret/);
assert.match(sender, /storeTenantTwilioSender/);
assert.match(sender, /plan === 'pro' \|\| plan === 'enterprise'/);
assert.match(sender, /A ligação WhatsApp própria requer o plano Pro ou Enterprise/);
assert.match(sender, /activateTenantTwilioSender/);
assert.match(sender, /booking_confirmation_pt/);
assert.match(sender, /rescheduled_en/);
assert.match(sender, /Invalid SMS Messaging Service SID/);
assert.match(sender, /missingTemplates\.length/);
assert.match(sender, /disconnectTenantTwilioSender/);
assert.match(crypto, /aes-256-gcm/);

assert.doesNotMatch(legacySms, /fetch\s*\(/);
assert.doesNotMatch(oldSmsTransport, /fetch\s*\(/);
assert.match(docs, /desativada por defeito/);
assert.match(docs, /Não são feitos pedidos à API Twilio enquanto `SILENTRA_TWILIO_NOTIFICATIONS_ENABLED` não estiver explicitamente definido como `true`/);
assert.match(docs, /Free e Enterprise: sem acesso a SMS nem a pacotes adicionais/);
assert.match(docs, /12 Content SIDs Utility/);
assert.match(docs, /Sender Pool/);
assert.match(docs, /estado Approved/);
assert.match(docs, /idioma da barbearia/);

console.log(
  '[TWILIO_NOTIFICATIONS_QA] Kill switch, tenant routing, Pro SMS wallet, callbacks and booking events verified.',
);
