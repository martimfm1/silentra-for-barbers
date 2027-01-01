import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(path, 'utf8');
const sidebar =
  read('app/dashboard/_components/DashboardSidebar.tsx') +
  read('app/dashboard/_components/dashboard-plan-navigation.ts');
const dashboard = read('app/dashboard/page.tsx');
const tools = read('app/dashboard/ferramentas/page.tsx');
const communication = read('app/dashboard/comunicacao/page.tsx');
const messages = read('app/dashboard/mensagens/page.tsx');
const marketingPage = read('app/dashboard/marketing/page.tsx');
const automationsPage = read('app/dashboard/automations/page.tsx');
const workspace = read('app/dashboard/marketing/marketing-workspace.tsx');
const campaignsApi = read('app/api/marketing/campaigns/route.ts');
const automationsApi = read('app/api/marketing/campaigns/automation/route.ts');
const lifecycleActions = read(
  'app/dashboard/marketing/campaign-lifecycle-actions.tsx',
);
const cancellationApi = read(
  'app/api/marketing/campaigns/[campaignId]/cancel/route.ts',
);
const marketingDispatcher = read('lib/marketing/dispatcher.ts');
const manualCampaignSendApi = read(
  'app/api/marketing/campaigns/[campaignId]/send/route.ts',
);
const marketingConsent = read('lib/marketing/consent.ts');
const channelPreferencesMigration = read(
  'supabase/migrations/20261206202214_marketing_channel_preferences.sql',
);
const customerCommunicationsApi = read(
  'app/api/customer-portal/communications/route.ts',
);
const customerCommunicationPreferences = read(
  'components/customer-portal/communication-preferences.tsx',
);
const marketingEmailTemplate = read('lib/marketing/email-template.ts');
const marketingUnsubscribeApi = read('app/api/marketing/unsubscribe/route.ts');
const crmMarketingPreferenceApi = read(
  'app/api/crm/clients/[clientId]/marketing-preference/route.ts',
);
const clientDetailsDialog = read(
  'components/dashboard/client-details-dialog.tsx',
);
const marketingMigration = read(
  'supabase/migrations/20261123010746_manual_marketing_campaigns_and_preferences.sql',
);
const manualCampaignRetirement = read(
  'supabase/migrations/20261111130000_disable_manual_marketing_communications.sql',
);
const productionOperations = read('docs/PRODUCTION_OPERATIONS.md');
const appointmentAutomationDispatcher = read(
  'lib/automations/dispatch-appointment.ts',
);
const inactiveAutomationCron = read('app/api/cron/automations/route.ts');
const appointmentReminderWorker = read(
  'app/api/cron/appointment-reminders/route.ts',
);
const appointmentReminderMigration = read(
  'supabase/migrations/20261103012145_automatic_appointment_reminders.sql',
);
const customerAppointmentActions = read(
  'app/api/customer-portal/appointments/[appointmentId]/route.ts',
);
const appointmentDeliveryActivity = read('lib/appointments/activity.ts');

for (const source of [communication, messages, marketingPage]) {
  assert.match(
    source,
    /redirect\('\/dashboard\/automations'\)/,
    'Retired manual communication routes must redirect to automations.',
  );
}

assert.match(sidebar, /feature: 'marketing_campaigns'/);
assert.doesNotMatch(
  sidebar,
  /Ferramentas e crescimento|Tools & growth|toolsOverviewItems|dashboard[/]ferramentas/,
  'The tools and growth overview must not appear in dashboard navigation.',
);
assert.match(sidebar, /titlePt: 'Crescimento'/);
assert.doesNotMatch(
  sidebar,
  /communicationItems|dashboard\/comunicacao|dashboard\/mensagens|dashboard\/marketing/,
);
assert.doesNotMatch(
  dashboard,
  /dashboard\/(mensagens|marketing)/,
  'Dashboard quick actions must not expose manual messaging or campaigns.',
);
assert.doesNotMatch(
  tools,
  /dashboard\/comunicacao/,
  'Tools overview must not link to the retired communication workspace.',
);
const orderManagement = read('app/dashboard/pos/pedidos/page.tsx');
const clientCards = read('app/dashboard/_components/cards/ClientsListCard.tsx');
const waitlist = read('app/dashboard/espera/page.tsx');
const appointmentDetails = read(
  'components/dashboard/appointment-detail-dialog.tsx',
);
assert.doesNotMatch(
  orderManagement,
  /openEmail|sendEmail|mailto:|Enviar email ao cliente/,
);
assert.doesNotMatch(clientCards, /wa\.me|mailto:|tel:/);
assert.doesNotMatch(clientCards, /navigator\.clipboard\.writeText/);
assert.doesNotMatch(waitlist, /mailto:|tel:/);
assert.equal(appointmentDetails.includes('href={`mailto:'), false);
assert.equal(appointmentDetails.includes('href={`tel:'), false);

assert.match(automationsPage, /MarketingWorkspace initialView="automation"/);
assert.match(automationsPage, /title: 'Automações de clientes'/);
assert.match(workspace, /initialView !== 'automation'/);
assert.match(workspace, /Automações de clientes/);
assert.match(workspace, /birthdayAudience/);
assert.match(workspace, /const \[loading, setLoading\] = useState\(true\)/);
assert.match(
  workspace,
  /const \[hasLoaded, setHasLoaded\] = useState\(false\)/,
);
assert.match(
  workspace,
  /const \[loadError, setLoadError\] = useState<string \| null>\(null\)/,
);
assert.match(workspace, /!Array\.isArray\(campaignData\.campaigns\)/);
assert.match(workspace, /!Array\.isArray\(automationData\.campaigns\)/);
assert.match(workspace, /setHasLoaded\(true\)/);
assert.match(workspace, /setLoadError\(message\)/);
assert.match(workspace, /!hasLoaded && loading/);
assert.match(workspace, /!hasLoaded && loadError/);
assert.match(workspace, /loadError && hasLoaded/);
assert.match(workspace, /view === 'automation' && !hasLoaded/);
assert.match(workspace, /view === 'automation' && hasLoaded/);
assert.match(workspace, /Tentar novamente/);
assert.match(workspace, /Aniversários a enviar hoje/);
assert.match(workspace, /birthdaysToday/);
assert.match(workspace, /canManageAutomation/);
assert.match(sidebar, /label: 'Automações'/);
assert.match(automationsApi, /birthdayAudience/);
assert.match(automationsApi, /withBirthDate/);
assert.match(automationsApi, /birthdayReady/);
assert.match(workspace, /triggerType: 'birthday'/);
const automationSection = workspace.slice(
  workspace.indexOf("{view === 'automation' && hasLoaded && ("),
  workspace.indexOf(
    "{initialView !== 'automation' && view === 'performance' && (",
  ),
);
assert.ok(
  automationSection.length > 0,
  'Automation workspace section must exist.',
);
assert.doesNotMatch(automationSection, /Ações rápidas|Enviar agora/);
assert.match(workspace, /triggerType: 'manual'/);
assert.match(workspace, /quota\.monthlyLimit/);
assert.match(workspace, /Audiência autorizada/);
assert.match(campaignsApi, /body\?\.triggerType === 'manual'/);
assert.match(campaignsApi, /trigger_type: 'manual'/);
assert.match(campaignsApi, /trigger_type: 'birthday'/);
assert.match(campaignsApi, /export const PATCH/);
assert.match(campaignsApi, /export const DELETE/);
assert.match(campaignsApi, /marketing_campaign_monthly_usage/);
assert.match(
  cancellationApi,
  /\.in\('trigger_type', \['interval', 'event', 'birthday'\]\)/,
);
assert.match(lifecycleActions, /campaign\.trigger_type/);
assert.match(automationsPage, /CampaignLifecycleActions/);
assert.ok(
  automationsApi.includes(
    ".in('trigger_type', ['interval', 'event', 'birthday'])",
  ),
);
assert.ok(manualCampaignSendApi.includes('requireModuleContext'));
assert.ok(manualCampaignSendApi.includes('reserve_marketing_campaign_send'));
assert.ok(manualCampaignSendApi.includes('queueManualCampaignRecipients'));
assert.ok(manualCampaignSendApi.includes('MARKETING_MONTHLY_QUOTA_REACHED'));
assert.ok(
  marketingDispatcher.includes(
    "!['manual', 'interval', 'event', 'birthday'].includes(campaign.trigger_type)",
  ),
);
assert.ok(marketingDispatcher.includes('marketing_contact_preferences'));
assert.ok(marketingDispatcher.includes('getMarketingUnsubscribeUrl'));
assert.ok(marketingConsent.includes('email_consent_at'));
assert.ok(marketingConsent.includes('email_unsubscribed_at'));
assert.ok(marketingConsent.includes('normalizeMarketingPhone'));
assert.ok(channelPreferencesMigration.includes('sms_consent_at timestamptz'));
assert.ok(
  channelPreferencesMigration.includes('sms_unsubscribed_at timestamptz'),
);
assert.ok(
  channelPreferencesMigration.includes('grant select, insert, update, delete'),
);
assert.ok(channelPreferencesMigration.includes('to service_role;'));
assert.doesNotMatch(channelPreferencesMigration, /create policy/i);
assert.ok(customerCommunicationsApi.includes('getPortalSession'));
assert.ok(customerCommunicationsApi.includes('assertSameOrigin'));
assert.ok(customerCommunicationsApi.includes('session.emails'));
assert.ok(
  customerCommunicationsApi.includes(
    "channel !== 'email' && channel !== 'sms'",
  ),
);
assert.ok(customerCommunicationsApi.includes('sms_phone'));
assert.ok(
  customerCommunicationsApi.includes("sms_consent_source: 'customer_portal'"),
);
assert.ok(
  customerCommunicationPreferences.includes(
    '/api/customer-portal/communications',
  ),
);
assert.ok(customerCommunicationPreferences.includes("channel: 'email'"));
assert.ok(customerCommunicationPreferences.includes("channel: 'sms'"));
assert.ok(
  customerCommunicationPreferences.includes(
    'Confirmações, alterações, cancelamentos e lembretes',
  ),
);
assert.ok(marketingDispatcher.includes('normalizeMarketingPhone'));
assert.ok(marketingDispatcher.includes("not('sms_consent_at', 'is', null)"));
assert.ok(marketingDispatcher.includes("is('sms_unsubscribed_at', null)"));
assert.ok(
  marketingDispatcher.includes('autorização de marketing por SMS ativa'),
);
assert.ok(marketingDispatcher.includes('destinationPhone !== currentPhone'));
assert.ok(customerCommunicationsApi.includes('smsPhoneChanged'));
assert.ok(customerCommunicationsApi.includes('SMS'));
assert.doesNotMatch(
  channelPreferencesMigration,
  /update public\.marketing_contact_preferences/i,
);
assert.ok(customerCommunicationsApi.includes(".not('sms_phone', 'is', null)"));
assert.ok(
  customerCommunicationsApi.includes(".not('sms_consent_at', 'is', null)"),
);
assert.ok(marketingEmailTemplate.includes('Cancelar subscrição'));
assert.ok(marketingUnsubscribeApi.includes('verifyMarketingUnsubscribeToken'));
assert.ok(crmMarketingPreferenceApi.includes('confirmedByCustomer !== true'));
assert.ok(clientDetailsDialog.includes('Registar autorização'));
assert.ok(clientDetailsDialog.includes('Revogar autorização'));
assert.ok(
  marketingMigration.includes('marketing_contact_preferences to service_role;'),
);
assert.ok(
  marketingMigration.includes(
    'marketing_campaign_monthly_usage to service_role;',
  ),
);
assert.ok(marketingMigration.includes('security invoker'));
assert.doesNotMatch(marketingMigration, /security definer/);
assert.ok(marketingMigration.includes('claim_birthday_marketing_campaign'));
assert.match(manualCampaignRetirement, /status = 'skipped'/);
assert.match(manualCampaignRetirement, /active = false/);

for (const path of [
  'app/api/messages/send/route.ts',
  'app/api/messages/status/route.ts',
  'app/api/marketplace/orders/[orderId]/email/route.ts',
]) {
  assert.equal(fs.existsSync(path), false, path + ' must be removed.');
}

for (const route of [
  '/dashboard/qr-code',
  '/dashboard/espera',
  '/dashboard/loyalty',
  '/dashboard/loyalty/points',
  '/dashboard/loyalty/validate',
  '/dashboard/pos',
  '/dashboard/website',
]) {
  assert.ok(tools.includes(route), 'Tools overview must keep ' + route);
}

assert.ok(
  productionOperations.includes(
    '20261123010746_manual_marketing_campaigns_and_preferences',
  ),
);
assert.ok(
  productionOperations.includes('Não executar um down migration destrutivo'),
);
assert.ok(productionOperations.includes('SECURITY INVOKER'));
assert.ok(productionOperations.includes('A verificação foi read-only'));

assert.ok(
  appointmentAutomationDispatcher.includes('getConsentedMarketingEmails'),
);
assert.ok(
  appointmentAutomationDispatcher.includes('consentedEmails.has(email)'),
);
assert.ok(
  appointmentAutomationDispatcher.includes('getMarketingUnsubscribeUrl'),
);
assert.ok(appointmentAutomationDispatcher.includes('cancelar a subscrição'));
assert.ok(inactiveAutomationCron.includes('getConsentedMarketingEmails'));
assert.ok(
  inactiveAutomationCron.includes('consentedEmails.has(recipientEmail)'),
);
assert.ok(inactiveAutomationCron.includes('getMarketingUnsubscribeUrl'));
assert.ok(
  inactiveAutomationCron.includes('30 * 86400000'),
  'Inactive follow-ups must have a 30-day tenant/customer cooldown.',
);
assert.ok(
  inactiveAutomationCron.includes(".eq('barbershop_id', rule.barbershop_id)"),
);
assert.ok(
  inactiveAutomationCron.includes('followUpCandidates.map'),
  'Consent lookups should only include inactive clients with contact emails.',
);
assert.ok(inactiveAutomationCron.includes('cancelar a subscrição'));
assert.ok(
  inactiveAutomationCron.includes(
    'if (recent.has(client.id) || !recipientEmail || !consentedEmails.has(recipientEmail))',
  ),
);

// Retention lifecycle contracts: retries, idempotency, stale leases and state changes.
assert.ok(
  appointmentReminderMigration.includes(
    'appointment_reminder_outbox_idempotency_idx',
  ),
);
assert.ok(
  appointmentReminderMigration.toLowerCase().includes('for update skip locked'),
);
assert.ok(
  appointmentReminderMigration.includes('recover_stale_appointment_reminders'),
);
assert.ok(appointmentReminderMigration.includes("set status = 'cancelled'"));
assert.ok(appointmentReminderWorker.includes('MAX_ATTEMPTS = 8'));
assert.ok(
  appointmentReminderWorker.includes("appointment.status !== 'scheduled'"),
);
assert.ok(appointmentReminderWorker.includes('idempotencyKey: event.id'));
assert.ok(
  appointmentReminderWorker.includes(
    "status: exhausted ? 'failed' : 'pending'",
  ),
);
assert.ok(appointmentReminderWorker.includes('delayMinutes * 60_000'));
assert.ok(customerAppointmentActions.includes("event: 'cancelled'"));
assert.ok(customerAppointmentActions.includes("event: 'rescheduled'"));
assert.ok(
  customerAppointmentActions.includes(
    'sendCustomerAppointmentRescheduledEmail',
  ),
);
assert.ok(
  customerAppointmentActions.includes('notifyBarberOfAppointmentChange'),
);
assert.ok(appointmentDeliveryActivity.includes('classifyEmailDelivery'));
assert.ok(
  appointmentDeliveryActivity.includes('summarizeCustomerWebPushDelivery'),
);
assert.ok(appointmentDeliveryActivity.includes("status = 'partial'"));
assert.ok(
  appointmentAutomationDispatcher.indexOf('getConsentedMarketingEmails') <
    appointmentAutomationDispatcher.indexOf('for (const rule of rules ?? [])'),
);

console.log(
  '[COMMUNICATION_GROWTH_QA] Marketing consents are channel-specific, SMS delivery is consent-gated at queue and send time, and transactional booking notifications remain independent.',
);
