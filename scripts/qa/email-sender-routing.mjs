import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripElementContent } from '../../lib/email/html-cleaner.mjs';

const [
  transport,
  resend,
  booking,
  review,
  loyalty,
  portal,
  deletion,
  recovery,
  support,
  notificationTypes,
  notificationProvider,
  billing,
  receipt,
  expiryDispatcher,
  resendWebhook,
  marketingDelivery,
] = await Promise.all([
  readFile('lib/email/transport.ts', 'utf8'),
  readFile('lib/email/resend.ts', 'utf8'),
  readFile('lib/email/booking-confirmation.ts', 'utf8'),
  readFile('lib/email/review-email.ts', 'utf8'),
  readFile('lib/email/loyalty.ts', 'utf8'),
  readFile('lib/email/customer-booking-portal.ts', 'utf8'),
  readFile('lib/email/barbershop-deletion.ts', 'utf8'),
  readFile('app/api/auth/forgot-password/route.ts', 'utf8'),
  readFile('services/support/support-chat.service.ts', 'utf8'),
  readFile('lib/notifications/types.ts', 'utf8'),
  readFile('lib/notifications/providers/email.ts', 'utf8'),
  readFile('services/billing/manual-payment.service.ts', 'utf8'),
  readFile('services/billing/manual-payment-document.service.ts', 'utf8'),
  readFile('services/billing/subscription-expiry-notification.service.ts', 'utf8'),
  readFile('lib/marketing/resend-webhook.ts', 'utf8'),
  readFile('lib/marketing/delivery.ts', 'utf8'),
]);


const templateCoverage = new Map(
  await Promise.all([
    ['auth-password-reset', 'app/api/auth/forgot-password/route.ts'],
    ['security-shop-deletion', 'lib/email/barbershop-deletion.ts'],
    ['loyalty-voucher', 'lib/email/loyalty.ts'],
    ['loyalty-access-code', 'lib/email/loyalty.ts'],
    ['customer-portal-code', 'lib/email/customer-booking-portal.ts'],
    ['booking-confirmation', 'lib/email/booking-confirmation.ts'],
    ['booking-pending-confirmation', 'lib/email/booking-confirmation.ts'],
    ['customer-feedback', 'lib/email/review-email.ts'],
    ['appointment-cancellation', 'lib/email/appointment-cancellation.ts'],
    ['appointment-update', 'lib/email/appointment-change-notifications.ts'],
    ['team-appointment-change', 'lib/email/appointment-change-notifications.ts'],
    ['new-booking-alert', 'lib/email/barber-booking-notification.ts'],
    ['appointment-reminder', 'app/api/cron/appointment-reminders/route.ts'],
    ['booking-waitlist-offer', 'app/api/cron/booking-waitlist-offers/route.ts'],
    ['support-notification', 'services/support/support-chat.service.ts'],
    ['enterprise-team-invitation', 'app/api/enterprise/team/invites/route.ts'],
    ['enterprise-quote-request', 'app/api/public/enterprise-quote-requests/route.ts'],
    ['marketplace-order-receipt', 'app/api/marketplace/orders/route.ts'],
    ['marketplace-order-status', 'app/api/marketplace/orders/[orderId]/route.ts'],
    ['enterprise-periodic-report', 'app/api/cron/enterprise-periodic-reports/route.ts'],
    ['admin-order-review', 'services/billing/email-templates.ts'],
    ['subscription-payment-ready', 'services/billing/email-templates.ts'],
    ['subscription-active', 'services/billing/email-templates.ts'],
    ['free-trial-activation', 'services/billing/email-templates.ts'],
    ['subscription-rejected', 'services/billing/email-templates.ts'],
    ['payment-confirmation', 'services/billing/email-templates.ts'],
    ['subscription-renewal-notice', 'services/billing/email-templates.ts'],
    ['marketing-campaign', 'lib/marketing/email-provider.ts'],
    ['custom-marketing-automation', 'lib/automations/dispatch-appointment.ts'],
  ].map(async ([id, path]) => [id, await readFile(path, 'utf8')]),
));

assert.equal(templateCoverage.size, 29, 'All published Resend templates must be wired to production flows');
assert.equal([...resend.matchAll(/^  '[a-z0-9-]+': '[0-9a-f-]{36}',?$/gm)].length, 29, 'All 29 published template IDs must be registered');
assert.match(resend, /process\.env\.RESEND_API_KEY/);
assert.match(resend, /https:\/\/api\.resend\.com\/emails/);
assert.match(resend, /Idempotency-Key/);
assert.match(resend, /RESEND_CONFIGURATION_MISSING/);
assert.match(resend, /sanitizeResendTemplateVariables/);
assert.match(resend, /RESEND_TEMPLATE_HTML_VARIABLES/);
assert.match(resend, /RESEND_HTTP_\$\{response\.status\}/);
assert.match(resend, /RESEND_NETWORK_ERROR/);
assert.match(transport, /noreply@silentra\.me/);
assert.match(transport, /support@silentra\.me/);
assert.match(transport, /billing@silentra\.me/);
assert.match(transport, /security@silentra\.me/);
assert.match(transport, /renderSilentraEmail\(input\.htmlContent, input\.subject\)/);
assert.match(transport, /sendResendEmail\(/);
assert.match(transport, /sendResendTemplateEmail\(/);
assert.match(transport, /templateId\?: string/);
assert.match(transport, /isResendEmailConfigured\(/);
assert.match(transport, /provider', value: 'resend'/);
assert.doesNotMatch(
  [transport, resend, booking, review, loyalty, portal, deletion, recovery, support].join('\n'),
  /BREVO|api\.brevo\.com/,
);
assert.match(recovery, /sendResendTemplateEmail\(/);
assert.match(recovery, /auth-password-reset/);
for (const source of [booking, review, loyalty, portal, deletion, support, billing, receipt, expiryDispatcher]) {
  assert.match(source, /sendEmail\(/);
}
assert.match(support, /senderPurpose: 'support'/);
assert.match(portal, /senderPurpose: 'security'/);
assert.match(deletion, /senderPurpose: 'security'/);
assert.match(loyalty, /senderPurpose: 'security'/);
assert.match(notificationTypes, /senderPurpose\?: EmailSenderPurpose/);
assert.match(notificationProvider, /senderPurpose: message\.senderPurpose/);
assert.match(receipt, /senderPurpose: 'billing'/);
assert.match(expiryDispatcher, /senderPurpose: 'billing'/);
assert.match(resendWebhook, /RESEND_WEBHOOK_SECRET/);
assert.match(resendWebhook, /svix-signature/);
assert.match(resendWebhook, /applyProviderDeliveryEvent/);
assert.match(marketingDelivery, /\.select\('id,campaign_id'\)/);
assert.match(marketingDelivery, /\.select\('id,campaign_id,destination'\)/);
assert.doesNotMatch(marketingDelivery, /\.select\([^\n]*barbershop_id/);
for (const [id, source] of templateCoverage) {
  assert.ok(source.includes(`'${id}'`) || source.includes(`\"${id}\"`), `Missing production Resend template mapping: ${id}`);
}
assert.match(billing, /admin-order-review/);
assert.match(billing, /subscription-payment-ready/);
assert.match(billing, /subscription-active/);
assert.match(billing, /free-trial-activation/);
assert.match(billing, /subscription-rejected/);
assert.match(billing, /payment-confirmation/);
assert.match(billing, /subscription-renewal-notice/);

assert.equal(
  stripElementContent(
    '<p>before</p><script data-note="x > y">run()</script\t\n ><p>after</p>',
    'script',
  ),
  '<p>before</p><p>after</p>',
);
assert.equal(
  stripElementContent(
    '<style media="screen">body { color: red; }</style ><p>safe</p>',
    'style',
  ),
  '<p>safe</p>',
);
assert.equal(
  stripElementContent('<p>safe</p><script>unterminated()', 'script'),
  '<p>safe</p>',
);

console.log('[EMAIL_SENDER_ROUTING_QA] Resend transport and sender contracts passed.');
