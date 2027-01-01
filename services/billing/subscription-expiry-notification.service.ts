import { isPaidPlan } from '@/lib/billing/plan-tiers';
import { sendEmail } from '@/lib/notifications';
import { sendWebPushToUser } from '@/lib/notifications/providers/push';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  customerSubscriptionExpiryReminderEmail,
  getBillingEmailBaseUrl,
} from '@/services/billing/email-templates';

type AdminClient = ReturnType<typeof createAdminClient>;

export type SubscriptionExpiryReminderEvent = {
  id: string;
  subscription_id: string;
  period_end: string;
  days_before: 0 | 1 | 3;
  attempts: number;
  plan_snapshot: string | null;
};

export type SubscriptionExpirySubscription = {
  id: string;
  user_id: string;
  barbershop_id: string | null;
  plan: string;
  status: string;
  payment_method: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  plan_override: string | null;
};

export type SubscriptionExpiryDispatchContext = {
  owner: {
    id: string;
    name_complete: string | null;
    email: string | null;
    barbershop_id: string | null;
    role: string | null;
  } | null;
  shop: {
    id: string;
    name: string | null;
    default_language: string | null;
  } | null;
  billingAccount: {
    barbershop_id: string;
    billing_owner_user_id: string | null;
    billing_email: string | null;
  } | null;
  hasActiveAssignment: boolean;
};

async function updateOutbox(
  admin: AdminClient,
  eventId: string,
  updates: Record<string, unknown>,
) {
  const { error } = await admin
    .from('subscription_expiry_reminder_outbox')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', eventId)
    .eq('status', 'processing');
  if (error) throw error;
}

function reminderCopy(daysBefore: 0 | 1 | 3, locale: 'pt' | 'en') {
  if (locale === 'en') {
    if (daysBefore === 0) {
      return {
        emailSubject: 'Your Silentra subscription has ended',
        title: 'Subscription ended',
        body: 'Your Silentra subscription has ended. Review your renewal options in billing.',
      };
    }
    if (daysBefore === 1) {
      return {
        emailSubject: 'Your Silentra subscription ends tomorrow',
        title: 'Subscription ends tomorrow',
        body: 'Your Silentra subscription ends tomorrow. Review your renewal options in billing.',
      };
    }
    return {
      emailSubject: 'Your Silentra subscription ends in 3 days',
      title: 'Subscription ends in 3 days',
      body: 'Your Silentra subscription ends in 3 days. Review your renewal options in billing.',
    };
  }

  if (daysBefore === 0) {
    return {
      emailSubject: 'A tua subscrição Silentra terminou',
      title: 'A subscrição terminou',
      body: 'A tua subscrição Silentra terminou. Consulta as opções de renovação na faturação.',
    };
  }
  if (daysBefore === 1) {
    return {
      emailSubject: 'A tua subscrição Silentra termina amanhã',
      title: 'A subscrição termina amanhã',
      body: 'A tua subscrição Silentra termina amanhã. Consulta as opções de renovação na faturação.',
    };
  }
  return {
    emailSubject: 'A tua subscrição Silentra termina daqui a 3 dias',
    title: 'A subscrição termina daqui a 3 dias',
    body: 'A tua subscrição Silentra termina daqui a 3 dias. Consulta as opções de renovação na faturação.',
  };
}

export async function dispatchSubscriptionExpiryReminder(
  admin: AdminClient,
  event: SubscriptionExpiryReminderEvent,
  subscription: SubscriptionExpirySubscription,
  context: SubscriptionExpiryDispatchContext,
): Promise<'sent' | 'skipped'> {
  const plan = (event.plan_snapshot || subscription.plan).toLowerCase();
  const hasPaidPlan = isPaidPlan(plan);
  const isEndedEvent = event.days_before === 0;
  const hasExpectedStatus = isEndedEvent
    ? ['canceled', 'cancelled'].includes(subscription.status.toLowerCase())
    : ['active', 'trialing'].includes(subscription.status.toLowerCase());
  const hasExpectedCancellation =
    isEndedEvent ||
    subscription.payment_method === 'MANUAL' ||
    (subscription.payment_method === 'STRIPE' &&
      subscription.cancel_at_period_end === true);

  if (
    !subscription.barbershop_id ||
    !subscription.current_period_end ||
    new Date(subscription.current_period_end).getTime() !==
      new Date(event.period_end).getTime() ||
    !hasPaidPlan ||
    !hasExpectedStatus ||
    !hasExpectedCancellation ||
    subscription.plan_override !== null ||
    context.hasActiveAssignment
  ) {
    await updateOutbox(admin, event.id, {
      status: 'skipped',
      locked_at: null,
      last_error: 'subscription_no_longer_ending',
    });
    return 'skipped';
  }

  const owner = context.owner;
  if (
    !owner ||
    owner.id !== subscription.user_id ||
    owner.barbershop_id !== subscription.barbershop_id ||
    String(owner.role ?? '').toLowerCase() !== 'owner'
  ) {
    await updateOutbox(admin, event.id, {
      status: 'skipped',
      locked_at: null,
      last_error: 'billing_owner_not_found',
    });
    return 'skipped';
  }

  const billingEmail =
    context.billingAccount?.billing_owner_user_id === owner.id
      ? context.billingAccount.billing_email?.trim()
      : null;
  const recipient = billingEmail || owner.email?.trim() || null;
  const locale: 'pt' | 'en' =
    context.shop?.default_language === 'en' ? 'en' : 'pt';
  const copy = reminderCopy(event.days_before, locale);
  const expiryDate = new Intl.DateTimeFormat(
    locale === 'en' ? 'en-GB' : 'pt-PT',
    { dateStyle: 'medium', timeZone: 'Europe/Lisbon' },
  ).format(new Date(event.period_end));
  const description =
    event.days_before === 0
      ? locale === 'en'
        ? `Your ${plan} plan ended on ${expiryDate}. You can renew it from the billing area to restore paid features.`
        : `O teu plano ${plan} terminou a ${expiryDate}. Podes renová-lo na área de faturação para recuperar as funcionalidades pagas.`
      : locale === 'en'
        ? `Your ${plan} plan is scheduled to end on ${expiryDate}. Review your renewal options to avoid interruption.`
        : `O teu plano ${plan} está previsto terminar a ${expiryDate}. Consulta as opções de renovação para evitares uma interrupção.`;

  const { data: existingAlert, error: existingAlertError } = await admin
    .from('dashboard_notifications')
    .select('id')
    .eq('recipient_user_id', owner.id)
    .eq('type', 'billing.alert')
    .contains('metadata', { reminderOutboxId: event.id })
    .maybeSingle();
  if (existingAlertError) throw existingAlertError;

  if (!existingAlert) {
    const { error } = await admin.from('dashboard_notifications').insert({
      barbershop_id: subscription.barbershop_id,
      recipient_user_id: owner.id,
      type: 'billing.alert',
      metadata: {
        title: copy.title,
        description,
        href: '/dashboard/billing',
        category: 'expiry',
        reminderOutboxId: event.id,
        daysRemaining: event.days_before,
        plan,
        periodEnd: event.period_end,
      },
    });
    if (error) throw error;
  }

  try {
    await sendWebPushToUser(owner.id, {
      title: copy.title,
      body: description,
      url: '/dashboard/billing',
      tag: `subscription-expiry-${event.subscription_id}-${new Date(event.period_end).getTime()}-${event.days_before}`,
    });
  } catch (error) {
    console.error('[SUBSCRIPTION_EXPIRY_PUSH_FAILED]', {
      eventId: event.id,
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
  }

  if (!recipient) {
    await updateOutbox(admin, event.id, {
      status: 'skipped',
      locked_at: null,
      last_error: 'billing_email_missing',
    });
    return 'skipped';
  }

  const template = customerSubscriptionExpiryReminderEmail({
    customerName: owner.name_complete,
    plan: plan as 'pro' | 'team' | 'enterprise',
    expiresAt: event.period_end,
    daysRemaining: event.days_before,
    locale,
    dashboardUrl: new URL(
      '/dashboard/billing',
      getBillingEmailBaseUrl(),
    ).toString(),
  });
  const result = await sendEmail(
    { email: recipient, userId: owner.id },
    {
      subject: copy.emailSubject,
      body: template.text,
      html: template.html,
      templateId: template.templateId,
      templateVariables: template.templateVariables,
      senderName: 'Silentra Billing',
      senderPurpose: 'billing',
    },
  );

  if (result.success) {
    await updateOutbox(admin, event.id, {
      status: 'sent',
      sent_at: new Date().toISOString(),
      email_message_id: result.messageId ?? null,
      locked_at: null,
      last_error: null,
    });
    return 'sent';
  }

  if (result.skipped) {
    await updateOutbox(admin, event.id, {
      status: 'skipped',
      locked_at: null,
      last_error: 'email_notifications_disabled',
    });
    return 'skipped';
  }

  throw new Error('EMAIL_DELIVERY_FAILED');
}
