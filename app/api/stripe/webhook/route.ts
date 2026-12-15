import { withApiObservability } from '@/lib/observability/api';
import type Stripe from 'stripe';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getStripeClient } from '@/lib/stripe/server';
import { BarbershopStripeService } from '@/services/billing/barbershop-stripe.service';
import { EnterpriseContractStripeService } from '@/services/billing/enterprise-contract-stripe.service';
import { billingErrorResponse } from '@/services/billing/http';
import { BillingError } from '@/types/stripe';
import { dispatchMoneyFlowOutboxBatch } from '@/services/moneyflow/outbox';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function markWebhookFailed(eventId: string, error: unknown) {
  const database = createAdminClient();
  // Persist only a bounded error identifier; provider exception messages can
  // contain customer details or request data and must not enter the ledger.
  const candidate: { name?: unknown; code?: unknown } =
    error && typeof error === 'object'
      ? (error as { name?: unknown; code?: unknown })
      : {};
  const safeName =
    typeof candidate.name === 'string' &&
    /^[A-Za-z0-9_.:-]{1,60}$/.test(candidate.name)
      ? candidate.name
      : 'UNKNOWN';
  const safeCode =
    typeof candidate.code === 'string' &&
    /^[A-Za-z0-9_.:-]{1,60}$/.test(candidate.code)
      ? candidate.code
      : null;
  const message = safeCode ? `${safeName}:${safeCode}` : safeName;
  const { error: markError } = await database.rpc('fail_stripe_webhook_event', {
    p_event_id: eventId,
    p_error: message,
  });
  if (markError)
    console.error(
      'billing.webhook_ledger_fail_mark_failed',
      markError.name ?? 'unknown',
    );
}

async function hydrateBillingMappingFromMetadata(
  metadata: Stripe.Metadata | null | undefined,
) {
  const barbershopId = metadata?.barbershop_id?.trim() || null;
  const metadataUserId =
    metadata?.user_id?.trim() ||
    metadata?.billing_owner_user_id?.trim() ||
    null;
  const customerId = metadata?.stripe_customer_id?.trim() || null;
  if (!barbershopId) return null;

  const database = createAdminClient();
  let ownerUserId = metadataUserId;

  if (!ownerUserId) {
    const { data: owner, error } = await database
      .from('users')
      .select('id')
      .eq('barbershop_id', barbershopId)
      .eq('role', 'owner')
      .limit(1)
      .maybeSingle();
    if (error)
      throw new BillingError(
        'Could not resolve barbershop billing owner.',
        'DB_READ_FAILED',
      );
    ownerUserId = owner?.id ?? null;
  }

  if (!ownerUserId)
    throw new BillingError(
      'Could not resolve barbershop billing owner.',
      'WEBHOOK_PROCESSING_FAILED',
    );

  const { data: owner, error: ownerError } = await database
    .from('users')
    .select('id, barbershop_id, role')
    .eq('id', ownerUserId)
    .maybeSingle();
  if (ownerError)
    throw new BillingError(
      'Could not resolve billing owner.',
      'DB_READ_FAILED',
    );
  if (
    !owner ||
    owner.barbershop_id !== barbershopId ||
    String(owner.role ?? '').toLowerCase() !== 'owner'
  ) {
    throw new BillingError(
      'Invalid billing owner for barbershop.',
      'WEBHOOK_PROCESSING_FAILED',
    );
  }

  let resolvedCustomerId = customerId;
  if (!resolvedCustomerId) {
    const { data: account, error } = await database
      .from('barbershop_billing_accounts')
      .select('stripe_customer_id')
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (error)
      throw new BillingError(
        'Could not load barbershop Stripe mapping.',
        'DB_READ_FAILED',
      );
    resolvedCustomerId = account?.stripe_customer_id ?? null;
  }

  if (resolvedCustomerId) {
    await BarbershopStripeService.findBarbershopByCustomerId(
      resolvedCustomerId,
    );
  }

  return { barbershopId, ownerUserId, customerId: resolvedCustomerId };
}

async function recordGrowthStripeEvent(input: {
  stripeEventId: string;
  eventType: 'subscription_started' | 'subscription_changed' | 'subscription_cancelled' | 'subscription_reactivated' | 'trial_started' | 'payment_succeeded' | 'payment_failed';
  subscription: Stripe.Subscription;
  occurredAt: string;
  payload?: Record<string, unknown>;
}) {
  const customerId = stripeObjectId(input.subscription.customer);
  const mapping = input.subscription.metadata.barbershop_id?.trim()
    ? await hydrateBillingMappingFromMetadata(input.subscription.metadata)
    : customerId
      ? await BarbershopStripeService.findBarbershopByCustomerId(customerId)
      : null;
  if (!mapping) return;

  const database = createAdminClient();
  const { data: localSubscription, error: subscriptionError } = await database
    .from('subscriptions')
    .select('id')
    .eq('barbershop_id', mapping.barbershopId)
    .maybeSingle();
  if (subscriptionError) {
    throw new BillingError('Could not resolve local subscription for growth event.', 'DB_READ_FAILED');
  }

  const { error } = await database.from('growth_events').upsert({
    event_key: `stripe:${input.stripeEventId}`,
    event_type: input.eventType,
    user_id: mapping.ownerUserId,
    barbershop_id: mapping.barbershopId,
    subscription_id: localSubscription?.id ?? null,
    occurred_at: input.occurredAt,
    source: 'stripe',
    payload: {
      stripe_event_id: input.stripeEventId,
      stripe_subscription_id: input.subscription.id,
      plan: input.subscription.metadata.plan ?? null,
      status: input.subscription.status,
      ...input.payload,
    },
  }, { onConflict: 'event_key', ignoreDuplicates: true });
  if (error) {
    throw new BillingError('Could not persist Stripe growth event.', 'DB_WRITE_FAILED');
  }
}

async function processCheckoutSessionCompleted(
  session: Stripe.Checkout.Session,
) {
  if (!session.subscription) return;
  const stripeSubscription =
    typeof session.subscription === 'string'
      ? await getStripeClient().subscriptions.retrieve(session.subscription)
      : session.subscription;
  const metadata = session.metadata ?? stripeSubscription.metadata ?? {};
  if (stripeSubscription.metadata.enterprise_contract_id?.trim()) {
    await EnterpriseContractStripeService.syncSubscription(stripeSubscription, session.id);
    return;
  }
  const mapping = await hydrateBillingMappingFromMetadata(metadata);
  if (!mapping)
    throw new BillingError(
      'Checkout session does not contain the barbershop billing mapping.',
      'WEBHOOK_PROCESSING_FAILED',
    );
  await BarbershopStripeService.syncFromStripe(
    mapping.barbershopId,
    mapping.ownerUserId,
    stripeSubscription,
  );
}

type InvoiceMoneyFlowFields = {
  id: string;
  amount_paid?: number;
  currency?: string;
  created?: number;
  number?: string | null;
  customer?: string | { id: string } | null;
  subscription?: string | { id: string } | null;
  parent?: {
    subscription_details?: {
      subscription?: string | { id: string } | null;
    } | null;
  } | null;
  status_transitions?: { paid_at?: number | null } | null;
};

function stripeObjectId(value: string | { id: string } | null | undefined) {
  return typeof value === 'string' ? value : value?.id ?? null;
}

async function processPaidSubscriptionInvoice(invoice: Stripe.Invoice, stripeEventId: string) {
  const fields = invoice as unknown as InvoiceMoneyFlowFields;
  if (!fields.id) return;

  const subscriptionId = stripeObjectId(
    fields.subscription ??
      fields.parent?.subscription_details?.subscription,
  );
  if (!subscriptionId) return;

  const subscription = await getStripeClient().subscriptions.retrieve(
    subscriptionId,
  );
  if (subscription.metadata.enterprise_contract_id?.trim()) {
    await EnterpriseContractStripeService.syncInvoice(invoice, stripeEventId);
  }
  if (!Number.isFinite(fields.amount_paid) || (fields.amount_paid ?? 0) <= 0) return;
  const paidAt =
    fields.status_transitions?.paid_at ??
    fields.created ??
    Math.floor(Date.now() / 1000);
  const occurredAt = new Date(paidAt * 1000).toISOString();

  // Enterprise contract revenue is recorded in its own immutable invoice/payment ledger.
  // Existing plan subscriptions continue to feed Growth Intelligence.
  if (!subscription.metadata.enterprise_contract_id?.trim()) {
    await recordGrowthStripeEvent({
      stripeEventId,
      eventType: 'payment_succeeded',
      subscription,
      occurredAt,
      payload: {
        stripe_invoice_id: fields.id,
        amount_minor: fields.amount_paid,
        currency: String(fields.currency ?? '').toUpperCase(),
        invoice_number: fields.number ?? null,
      },
    });
  }

  // MoneyFlow currently links an EUR account in the Silentra finance context.
  // Non-EUR invoices are deliberately left out rather than converted silently.
  if (String(fields.currency ?? '').toUpperCase() !== 'EUR') return;

  // A subscription carrying a barbershop mapping is never platform revenue.
  if (subscription.metadata.barbershop_id?.trim()) return;

  const customerId = stripeObjectId(fields.customer);
  if (!customerId) return;
  const customerMapping =
    await BarbershopStripeService.findBarbershopByCustomerId(customerId);
  // Customer-linked invoices are operational barbershop revenue, not platform revenue.
  if (customerMapping) return;

  const plan = subscription.metadata.plan?.trim().toLowerCase();
  const description = plan
    ? `Subscrição Silentra for Barbers · ${plan}`
    : 'Subscrição Silentra for Barbers';

  const admin = createAdminClient();
  const eventKey = `stripe-invoice:${fields.id}`;
  const { error } = await admin.from('moneyflow_sync_outbox').upsert(
    {
      event_key: eventKey,
      event_type: 'subscription_payment',
      payload: {
        eventId: eventKey,
        amount: (fields.amount_paid ?? 0) / 100,
        currency: 'EUR',
        occurredAt,
        description,
        externalReference: fields.number ?? fields.id,
      },
    },
    { onConflict: 'event_key', ignoreDuplicates: true },
  );

  if (error) {
    throw new BillingError(
      'Could not queue the confirmed subscription payment for MoneyFlow.',
      'DB_WRITE_FAILED',
    );
  }

  try {
    await dispatchMoneyFlowOutboxBatch(10);
  } catch (error) {
    // The durable outbox and scheduled retry keep the Stripe webhook independent
    // from MoneyFlow availability.
    console.error('[MONEYFLOW_STRIPE_PAYMENT_DISPATCH_FAILED]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
  }
}

async function POST__unobserved(request: Request) {
  const signature = request.headers.get('stripe-signature');
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!signature || !webhookSecret)
    return NextResponse.json(
      { error: 'Invalid webhook request.' },
      { status: 400 },
    );

  let event: Stripe.Event;
  try {
    event = getStripeClient().webhooks.constructEvent(
      await request.text(),
      signature,
      webhookSecret,
    );
  } catch {
    return billingErrorResponse(
      new BillingError(
        'Webhook signature verification failed.',
        'WEBHOOK_VERIFICATION_FAILED',
      ),
    );
  }

  try {
    const database = createAdminClient();
    const { data: claimStatus, error: claimError } = await database.rpc(
      'claim_stripe_webhook_event',
      {
        p_event_id: event.id,
        p_event_type: event.type,
        p_lease_seconds: 300,
      },
    );

    if (claimError)
      return billingErrorResponse(
        new BillingError(
          'Webhook ledger unavailable.',
          'WEBHOOK_PROCESSING_FAILED',
        ),
      );
    if (claimStatus === 'processed')
      return NextResponse.json({ received: true, duplicate: true });
    if (claimStatus === 'processing')
      return NextResponse.json({ received: true, processing: true });
    if (claimStatus !== 'claimed')
      return billingErrorResponse(
        new BillingError(
          'Webhook claim could not be established.',
          'WEBHOOK_PROCESSING_FAILED',
        ),
      );

    try {
      if (
        event.type === 'checkout.session.completed' ||
        event.type === 'checkout.session.async_payment_succeeded'
      ) {
        await processCheckoutSessionCompleted(
          event.data.object as Stripe.Checkout.Session,
        );
      } else if (event.type === 'invoice.paid') {
        await processPaidSubscriptionInvoice(
          event.data.object as Stripe.Invoice,
          event.id,
        );
      } else if (
        [
          'customer.subscription.created',
          'customer.subscription.updated',
          'customer.subscription.deleted',
        ].includes(event.type)
      ) {
        const subscription = event.data.object as Stripe.Subscription;
        const isEnterpriseContract = Boolean(subscription.metadata.enterprise_contract_id?.trim());
        if (isEnterpriseContract) {
          await EnterpriseContractStripeService.syncSubscription(subscription, event.id);
        } else {
          await BarbershopStripeService.processWebhookEvent(event);
        }
        const occurredAt = new Date(event.created * 1000).toISOString();
        const previousStatus = (
          event.data.previous_attributes as
            | Partial<Stripe.Subscription>
            | null
            | undefined
        )?.status;
        const eventType =
          event.type === 'customer.subscription.deleted'
            ? 'subscription_cancelled'
            : subscription.status === 'trialing' &&
                event.type === 'customer.subscription.created'
              ? 'trial_started'
              : subscription.status === 'active' &&
                  (event.type === 'customer.subscription.created' ||
                    (previousStatus && previousStatus !== 'active'))
                ? 'subscription_started'
                : 'subscription_changed';
        if (!isEnterpriseContract) {
          await recordGrowthStripeEvent({
            stripeEventId: event.id,
            eventType,
            subscription,
            occurredAt,
            payload: {
              stripe_status: subscription.status,
              cancel_at_period_end: subscription.cancel_at_period_end,
              current_period_end: subscription.items.data[0]?.current_period_end ?? null,
            },
          });
        }
      } else if (event.type === 'refund.created' || event.type === 'refund.updated') {
        await EnterpriseContractStripeService.syncRefund(event.data.object as Stripe.Refund, event.id);
      } else if (event.type === 'charge.refunded') {
        await EnterpriseContractStripeService.syncChargeRefunds(event.data.object as Stripe.Charge, event.id);
      } else if (event.type === 'invoice.payment_failed') {
        const invoice = event.data.object as Stripe.Invoice;
        const fields = invoice as unknown as InvoiceMoneyFlowFields & { amount_due?: number };
        const subscriptionId = stripeObjectId(
          fields.subscription ?? fields.parent?.subscription_details?.subscription,
        );
        if (subscriptionId) {
          const subscription = await getStripeClient().subscriptions.retrieve(subscriptionId);
          if (subscription.metadata.enterprise_contract_id?.trim()) {
            await EnterpriseContractStripeService.syncInvoice(invoice, event.id);
          }
          if (!subscription.metadata.enterprise_contract_id?.trim()) await recordGrowthStripeEvent({
            stripeEventId: event.id,
            eventType: 'payment_failed',
            subscription,
            occurredAt: new Date(event.created * 1000).toISOString(),
            payload: {
              stripe_invoice_id: fields.id,
              amount_minor: fields.amount_due ?? null,
              currency: String(fields.currency ?? '').toUpperCase(),
            },
          });
        }
      }
    } catch (error) {
      await markWebhookFailed(event.id, error);
      throw error;
    }

    const { error: completeError } = await database.rpc(
      'complete_stripe_webhook_event',
      { p_event_id: event.id },
    );
    if (completeError)
      return billingErrorResponse(
        new BillingError(
          'Webhook acknowledgement could not be persisted.',
          'WEBHOOK_PROCESSING_FAILED',
        ),
      );
    return NextResponse.json({ received: true });
  } catch (error) {
    if (error instanceof BillingError) return billingErrorResponse(error);
    console.error(
      'billing.webhook_processing_failed',
      error instanceof Error ? error.name : 'unknown',
    );
    return billingErrorResponse(
      new BillingError(
        'Webhook processing failed.',
        'WEBHOOK_PROCESSING_FAILED',
      ),
    );
  }
}

export const POST = withApiObservability(
  '/api/stripe/webhook',
  POST__unobserved,
);
