import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const adminConsole = read('app/_silentra-admin/platform-admin-console.tsx');
const communicationsUi = read('app/_silentra-admin/communications-console.tsx');
const communicationsApi = read(
  'app/api/silentra-admin/communications/route.ts',
);
const emailTestApi = read('app/api/silentra-admin/email-tests/route.ts');
const emailTestService = read('services/admin/email-test.service.ts');
const notificationMigration = read(
  'supabase/migrations/20261202100000_dashboard_billing_and_announcements.sql',
);
const provider = read(
  'app/dashboard/_components/DashboardNotificationsProvider.tsx',
);
const notificationPage = read('app/dashboard/notificacoes/page.tsx');
const renewalApi = read('app/api/billing/renew/route.ts');
const manualPayments = read('services/billing/manual-payment.service.ts');
const expiryDispatcher = read(
  'services/billing/subscription-expiry-notification.service.ts',
);

assert.match(adminConsole, /id: 'communications'/);
assert.match(adminConsole, /<CommunicationsConsole \/>/);
assert.match(communicationsUi, /target === 'all'/);
assert.match(communicationsUi, /target === 'selected'/);
assert.match(communicationsUi, /Enviar comunicado/);
assert.match(communicationsApi, /requirePlatformAdmin\(\)/);
assert.match(communicationsApi, /assertSameOrigin\(request\)/);
assert.match(communicationsApi, /type: 'platform\.announcement'/);
assert.match(communicationsApi, /\.neq\('role', 'client'\)/);
assert.match(communicationsApi, /selectedShopIds/);
assert.match(communicationsApi, /parsed\.pathname !== '\/dashboard'/);
assert.match(communicationsApi, /12000/);
assert.match(notificationMigration, /'billing\.alert'/);
assert.match(notificationMigration, /'platform\.announcement'/);
assert.match(provider, /billing: typeof value\.billing/);
assert.match(provider, /announcements: typeof value\.announcements/);
assert.match(notificationPage, /Alertas de faturação/);
assert.match(notificationPage, /Comunicados Silentra/);

assert.match(emailTestApi, /requirePlatformAdmin\(\)/);
assert.match(emailTestApi, /assertSameOrigin\(request\)/);
assert.match(emailTestApi, /confirmation !== 'SEND_TEST_EMAIL'/);
assert.match(emailTestApi, /ADMIN_EMAIL_TEST_SENT/);
assert.match(emailTestService, /billing\.admin_request/);
assert.match(emailTestService, /billing\.payment_link/);
assert.match(emailTestService, /billing\.expiry/);
assert.match(emailTestService, /booking\.confirmed/);
assert.match(emailTestService, /booking\.cancelled/);
assert.match(emailTestService, /booking\.rescheduled/);
assert.match(emailTestService, /customer\.portal_code/);
assert.match(emailTestService, /loyalty\.access_code/);
assert.match(emailTestService, /security\.shop_deletion/);
assert.match(emailTestService, /marketing\.campaign/);
assert.match(emailTestService, /support\.notification/);
assert.match(emailTestService, /test-token-invalid/);
assert.match(
  emailTestService,
  /paymentLink: 'https:\/\/example\.com\/pagamento-teste'/,
);

assert.match(renewalApi, /type: 'billing\.alert'/);
assert.match(manualPayments, /type: 'billing\.alert'/);
assert.match(expiryDispatcher, /reminderOutboxId: event\.id/);
assert.match(expiryDispatcher, /type: 'billing\.alert'/);

console.log(
  '[ADMIN_COMMUNICATIONS_QA] targeted announcements, tenant notification inbox, billing alerts and safe email template test dispatch verified',
);
