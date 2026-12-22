import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripElementContent } from '../../lib/email/html-cleaner.mjs';

const paths = [
  'lib/email/brevo.ts',
  'lib/brevo/brevo.ts',
  'lib/brevo/review-email.ts',
  'lib/brevo/loyalty.ts',
  'lib/brevo/customer-booking-portal.ts',
  'lib/brevo/barbershop-deletion.ts',
  'app/api/auth/forgot-password/route.ts',
  'app/api/loyalty/request-code/route.ts',
  'app/api/dashboard/barbershop-deletion/request-code/route.ts',
  'services/support/support-chat.service.ts',
  'services/billing/manual-payment.service.ts',
  'services/billing/manual-payment-document.service.ts',
  'services/billing/subscription-expiry-notification.service.ts',
  'lib/notifications/types.ts',
  'lib/notifications/providers/email.ts',
  'lib/brevo/appointment-cancellation.ts',
  'lib/brevo/appointment-change-notifications.ts',
  'lib/brevo/barber-booking-notification.ts',
  'lib/automations/dispatch-appointment.ts',
  'lib/marketing/brevo.ts',
  'lib/marketing/email-template.ts',
  'lib/marketing/dispatcher.ts',
  'lib/marketing/birthday-delivery.ts',
  'app/api/cron/automations/route.ts',
  'app/api/bookings/route.ts',
  'app/api/cron/appointment-reminders/route.ts',
  'app/api/cron/booking-waitlist-offers/route.ts',
  'app/api/marketplace/orders/route.ts',
  'app/api/marketplace/orders/[orderId]/route.ts',
];
const [files, theme] = await Promise.all([
  Promise.all(paths.map((path) => readFile(path, 'utf8'))),
  readFile('lib/email/silentra-template.ts', 'utf8'),
]);
const [
  transport,
  booking,
  review,
  loyalty,
  portal,
  deletion,
  recovery,
  loyaltyRoute,
  deletionRoute,
  support,
  billing,
  receipt,
  expiryDispatcher,
  notificationTypes,
  notificationProvider,
] = files;

assert.match(transport, /BREVO_TRANSACTIONAL_FROM_EMAIL/);
assert.match(transport, /noreply@silentra\.me/);
assert.match(transport, /BREVO_SUPPORT_FROM_EMAIL/);
assert.match(transport, /support@silentra\.me/);
assert.match(transport, /BREVO_BILLING_FROM_EMAIL/);
assert.match(transport, /billing@silentra\.me/);
assert.match(transport, /replyTo:\s*\{/);
assert.match(transport, /BREVO_HTTP_\$\{response\.status\}/);
assert.match(transport, /EMAIL_INPUT_INVALID/);
assert.match(transport, /textContent\?: string/);
assert.match(
  transport,
  /renderSilentraEmail\(input\.htmlContent, input\.subject\)/,
);
assert.match(theme, /SILENTRA/);
assert.match(theme, /FOR BARBERS/);
assert.match(theme, /#0b0b0b/);
assert.match(theme, /#141414/);
assert.match(theme, /support@silentra\.me/);
assert.match(theme, /color-scheme.*dark/);
assert.match(theme, /normalizeInlineStyle/);
assert.match(theme, /extractHeadStyles/);
assert.match(theme, /preheaderMatch/);
assert.match(theme, /unwrapRootDivs/);
assert.match(theme, /safeSubject/);
assert.match(theme, /isButtonLink/);
assert.match(theme, /background-color:#ffffff;color:#111111;border-radius:8px/);
assert.match(theme, /<h1 style=/);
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

const nonTransport = files.slice(1).join('\n');
assert.doesNotMatch(
  nonTransport,
  /api\.brevo\.com\/v3\/smtp\/email/,
  'Every application email must go through the shared Brevo transport.',
);
for (const source of [
  booking,
  review,
  loyalty,
  portal,
  deletion,
  recovery,
  loyaltyRoute,
  deletionRoute,
]) {
  assert.match(
    source,
    /sendBrevoEmail|sendTransactionalBrevoEmail|sendLoyaltyCodeEmail|sendBarbershopDeletionCodeEmail|isBrevoEmailConfigured/,
  );
}
assert.match(support, /senderPurpose: 'support'/);
assert.match(notificationTypes, /senderPurpose\?: EmailSenderPurpose/);
assert.match(notificationProvider, /senderPurpose: message\.senderPurpose/);
assert.equal(
  (billing.match(/await sendEmail\(/g) ?? []).length,
  (billing.match(/senderPurpose: 'billing'/g) ?? []).length,
  'Every manual billing notification must use the billing sender.',
);
assert.match(receipt, /senderPurpose: 'billing'/);
assert.match(expiryDispatcher, /senderPurpose: 'billing'/);
assert.match(recovery, /senderPurpose: 'transactional'/);
assert.match(loyaltyRoute, /isBrevoEmailConfigured\('transactional'\)/);
assert.match(deletionRoute, /isBrevoEmailConfigured\('transactional'\)/);

const [packageJson, workflow] = await Promise.all([
  readFile('package.json', 'utf8').then(JSON.parse),
  readFile('.github/workflows/ci.yml', 'utf8'),
]);
assert.equal(
  packageJson.scripts['qa:email-senders'],
  'node scripts/qa/email-sender-routing.mjs',
);
assert.match(packageJson.scripts.qa, /pnpm qa:email-senders/);
assert.match(
  workflow,
  /Unified email sender routing contracts\s+run: pnpm qa:email-senders/,
);

console.log(
  '[EMAIL_SENDER_ROUTING_QA] unified sender and Reply-To contracts passed.',
);
