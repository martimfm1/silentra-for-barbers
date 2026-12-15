import { createHash } from 'node:crypto';
import type Stripe from 'stripe';
import { createAdminClient } from '@/lib/supabase/admin';
import { getStripeClient } from '@/lib/stripe/server';
import { BarbershopStripeService } from '@/services/billing/barbershop-stripe.service';

function fingerprint(parts: Array<string | number>) {
  return createHash('sha256').update(parts.join(':')).digest('hex');
}

export class EnterpriseContractStripeService {
  static async getOrCreateProduct() {
    const database = createAdminClient();
    const key = 'silentra_enterprise_contract';
    const { data: mapped, error } = await database
      .from('enterprise_stripe_products')
      .select('stripe_product_id')
      .eq('product_key', key)
      .maybeSingle();
    if (error) throw error;
    const stripe = getStripeClient();
    if (mapped?.stripe_product_id) {
      const existing = await stripe.products.retrieve(mapped.stripe_product_id);
      if (!existing.deleted) return existing;
    }

    const products = await stripe.products.list({ active: true, limit: 100 });
    const existing = products.data.find((item) =>
      item.metadata?.app === 'silentra-for-barbers' &&
      item.metadata?.product_key === key
    );
    const product = existing ?? await stripe.products.create({
      name: 'Silentra Enterprise',
      description: 'Subscrição Enterprise da Silentra for Barbers',
      metadata: { app: 'silentra-for-barbers', product_key: key },
    }, { idempotencyKey: 'silentra-enterprise-product-v1' });

    const { error: saveError } = await database.from('enterprise_stripe_products').upsert({
      product_key: key,
      stripe_product_id: product.id,
    }, { onConflict: 'product_key' });
    if (saveError) throw saveError;
    return product;
  }

  static async getOrCreatePrice(input: {
    productId: string;
    amountCents: number;
    interval: 'month' | 'year' | 'one_time';
  }) {
    if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) {
      throw new Error('INVALID_ENTERPRISE_STRIPE_AMOUNT');
    }
    const key = fingerprint(['EUR', input.amountCents, input.interval]);
    const database = createAdminClient();
    const { data: mapped, error } = await database.from('enterprise_stripe_prices')
      .select('stripe_price_id').eq('price_key', key).maybeSingle();
    if (error) throw error;
    const stripe = getStripeClient();
    if (mapped?.stripe_price_id) {
      const existing = await stripe.prices.retrieve(mapped.stripe_price_id);
      if (existing.active) return existing;
    }

    const listed = await stripe.prices.list({ product: input.productId, active: true, limit: 100 });
    const existing = listed.data.find((price) =>
      price.currency === 'eur' &&
      price.unit_amount === input.amountCents &&
      (input.interval === 'one_time'
        ? price.type === 'one_time' && !price.recurring
        : price.type === 'recurring' && price.recurring?.interval === input.interval)
    );
    const price = existing ?? await stripe.prices.create({
      product: input.productId,
      currency: 'eur',
      unit_amount: input.amountCents,
      ...(input.interval === 'one_time' ? {} : { recurring: { interval: input.interval } }),
      metadata: {
        app: 'silentra-for-barbers',
        price_key: key,
        billing_interval: input.interval,
      },
    }, { idempotencyKey: `silentra-enterprise-price-${key}` });

    const { error: saveError } = await database.from('enterprise_stripe_prices').upsert({
      price_key: key,
      stripe_price_id: price.id,
      stripe_product_id: input.productId,
      amount_cents: input.amountCents,
      currency: 'eur',
      billing_interval: input.interval,
      active: true,
    }, { onConflict: 'price_key' });
    if (saveError) throw saveError;
    return price;
  }

  static async createCheckout(input: {
    contractId: string;
    barbershopId: string;
    ownerUserId: string;
    customerId: string;
    versionId: string;
    recurringAmountCents: number;
    oneTimeAmountCents: number;
    interval: 'month' | 'year';
    idempotencyKey: string;
    successUrl: string;
    cancelUrl: string;
  }) {
    const product = await this.getOrCreateProduct();
    const recurringPrice = await this.getOrCreatePrice({
      productId: product.id,
      amountCents: input.recurringAmountCents,
      interval: input.interval,
    });
    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
      { price: recurringPrice.id, quantity: 1 },
    ];
    if (input.oneTimeAmountCents > 0) {
      const oneTimePrice = await this.getOrCreatePrice({
        productId: product.id,
        amountCents: input.oneTimeAmountCents,
        interval: 'one_time',
      });
      lineItems.push({ price: oneTimePrice.id, quantity: 1 });
    }

    return getStripeClient().checkout.sessions.create({
      mode: 'subscription',
      customer: input.customerId,
      line_items: lineItems,
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      client_reference_id: input.contractId,
      metadata: {
        app: 'silentra-for-barbers',
        enterprise_contract_id: input.contractId,
        barbershop_id: input.barbershopId,
        contract_version_id: input.versionId,
      },
      subscription_data: {
        metadata: {
          app: 'silentra-for-barbers',
          enterprise_contract_id: input.contractId,
          barbershop_id: input.barbershopId,
          billing_owner_user_id: input.ownerUserId,
          contract_version_id: input.versionId,
        },
      },
    }, { idempotencyKey: input.idempotencyKey });
  }

  static async replaceExistingSubscription(input: {
    subscriptionId: string;
    contractId: string;
    barbershopId: string;
    versionId: string;
    recurringAmountCents: number;
    oneTimeAmountCents: number;
    interval: 'month' | 'year';
    idempotencyKey: string;
  }) {
    const stripe = getStripeClient();
    const current = await stripe.subscriptions.retrieve(input.subscriptionId);
    if (['canceled', 'incomplete_expired'].includes(current.status)) {
      throw new Error('EXISTING_STRIPE_SUBSCRIPTION_NOT_ACTIVE');
    }
    if (current.items.data.length !== 1) {
      throw new Error('EXISTING_STRIPE_SUBSCRIPTION_REQUIRES_MANUAL_RECONCILIATION');
    }
    const product = await this.getOrCreateProduct();
    const price = await this.getOrCreatePrice({
      productId: product.id,
      amountCents: input.recurringAmountCents,
      interval: input.interval,
    });
    const updated = await stripe.subscriptions.update(current.id, {
      items: [{ id: current.items.data[0].id, price: price.id, quantity: 1 }],
      proration_behavior: 'always_invoice',
      payment_behavior: 'pending_if_incomplete',
      metadata: {
        ...current.metadata,
        app: 'silentra-for-barbers',
        enterprise_contract_id: input.contractId,
        barbershop_id: input.barbershopId,
        contract_version_id: input.versionId,
      },
    }, { idempotencyKey: input.idempotencyKey });

    if (input.oneTimeAmountCents > 0) {
      const customerId = typeof current.customer === 'string' ? current.customer : current.customer.id;
      await stripe.invoiceItems.create({
        customer: customerId,
        subscription: current.id,
        currency: 'eur',
        amount: input.oneTimeAmountCents,
        description: 'Componente inicial do contrato Enterprise Silentra',
        metadata: {
          app: 'silentra-for-barbers',
          enterprise_contract_id: input.contractId,
          contract_version_id: input.versionId,
        },
      }, { idempotencyKey: input.idempotencyKey + ':one-time' });
    }
    return updated;
  }

  static async syncSubscription(subscription: Stripe.Subscription, eventId: string) {
    const contractId = subscription.metadata.enterprise_contract_id?.trim();
    const barbershopId = subscription.metadata.barbershop_id?.trim();
    if (!contractId || !barbershopId) return false;

    const fresh = await getStripeClient().subscriptions.retrieve(subscription.id);
    const status = fresh.status;
    const hasPendingUpdate = Boolean((fresh as Stripe.Subscription & { pending_update?: unknown }).pending_update);
    const contractStatus = hasPendingUpdate ? 'pending_payment' : fresh.pause_collection ? 'suspended' :
      status === 'canceled' ? 'cancelled' :
      status === 'incomplete_expired' ? 'expired' :
      status === 'past_due' || status === 'unpaid' ? 'past_due' :
      status === 'paused' ? 'suspended' :
      status === 'active' || status === 'trialing' ? 'active' :
      'pending_payment';
    const customerId = typeof fresh.customer === 'string' ? fresh.customer : fresh.customer.id;
    const periodEnd = fresh.items.data[0]?.current_period_end;
    const { error } = await createAdminClient().rpc('sync_enterprise_contract_subscription', {
      p_contract_id: contractId,
      p_barbershop_id: barbershopId,
      p_customer_id: customerId,
      p_subscription_id: fresh.id,
      p_stripe_status: status,
      p_contract_status: contractStatus,
      p_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
      p_event_id: eventId,
    });
    if (error) throw error;
    return true;
  }

  static async syncInvoice(invoice: Stripe.Invoice, eventId: string) {
    const latestInvoice = await getStripeClient().invoices.retrieve(invoice.id);
    const fields = latestInvoice as unknown as {
      id: string;
      subscription?: string | { id: string } | null;
      parent?: { subscription_details?: { subscription?: string | { id: string } | null } | null } | null;
      payment_intent?: string | { id: string } | null;
      number?: string | null;
      status?: string | null;
      currency?: string;
      amount_due?: number;
      amount_paid?: number;
      amount_remaining?: number;
      subtotal?: number;
      total_discount_amounts?: Array<{ amount: number }>;
      total_taxes?: Array<{ amount: number }>;
      total?: number;
      period_start?: number;
      period_end?: number;
      due_date?: number | null;
      status_transitions?: { paid_at?: number | null };
      hosted_invoice_url?: string | null;
      invoice_pdf?: string | null;
    };
    const subscriptionValue = fields.subscription ?? fields.parent?.subscription_details?.subscription;
    const subscriptionId = typeof subscriptionValue === 'string' ? subscriptionValue : subscriptionValue?.id;
    if (!subscriptionId) return false;
    const stripe = getStripeClient();
    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
    const latestInvoiceId = typeof subscription.latest_invoice === 'string'
      ? subscription.latest_invoice
      : subscription.latest_invoice?.id ?? null;
    const contractId = subscription.metadata.enterprise_contract_id?.trim();
    const barbershopId = subscription.metadata.barbershop_id?.trim();
    if (!contractId || !barbershopId) return false;

    const paymentIntent = typeof fields.payment_intent === 'string'
      ? fields.payment_intent
      : fields.payment_intent?.id ?? null;
    let paymentStatus: string | null = null;
    let paymentAmount = Number(fields.amount_due ?? 0);
    let paymentReceived = 0;
    let chargeId: string | null = null;
    if (paymentIntent) {
      const intent = await stripe.paymentIntents.retrieve(paymentIntent);
      paymentStatus = intent.status;
      paymentAmount = intent.amount;
      paymentReceived = intent.amount_received;
      chargeId = typeof intent.latest_charge === 'string'
        ? intent.latest_charge
        : intent.latest_charge?.id ?? null;
    }
    const discounts = (fields.total_discount_amounts ?? []).reduce((sum, item) => sum + item.amount, 0);
    const taxes = (fields.total_taxes ?? []).reduce((sum, item) => sum + item.amount, 0);
    const { error } = await createAdminClient().rpc('record_enterprise_contract_invoice', {
      p_contract_id: contractId,
      p_barbershop_id: barbershopId,
      p_event_id: eventId,
      p_invoice: {
        id: fields.id,
        is_latest: latestInvoiceId === fields.id,
        payment_intent: paymentIntent,
        payment_status: paymentStatus,
        payment_amount: paymentAmount,
        payment_received: paymentReceived,
        charge: chargeId,
        number: fields.number ?? null,
        status: fields.status ?? 'unknown',
        currency: (fields.currency ?? 'eur').toUpperCase(),
        amount_due: fields.amount_due ?? 0,
        amount_paid: fields.amount_paid ?? 0,
        amount_remaining: fields.amount_remaining ?? 0,
        subtotal: fields.subtotal ?? 0,
        discount: discounts,
        tax: taxes,
        total: fields.total ?? 0,
        period_start: fields.period_start ? new Date(fields.period_start * 1000).toISOString() : null,
        period_end: fields.period_end ? new Date(fields.period_end * 1000).toISOString() : null,
        due_at: fields.due_date ? new Date(fields.due_date * 1000).toISOString() : null,
        paid_at: fields.status_transitions?.paid_at
          ? new Date(fields.status_transitions.paid_at * 1000).toISOString()
          : null,
        hosted_invoice_url: fields.hosted_invoice_url ?? null,
        invoice_pdf: fields.invoice_pdf ?? null,
      },
    });
    if (error) throw error;
    return true;
  }

  static async syncRefund(refund: Stripe.Refund, eventId: string) {
    if (refund.status !== 'succeeded') return false;
    const paymentIntentId = typeof refund.payment_intent === 'string'
      ? refund.payment_intent
      : refund.payment_intent?.id ?? null;
    if (!paymentIntentId) return false;
    const { data, error } = await createAdminClient().rpc('record_enterprise_contract_refund', {
      p_refund_id: refund.id,
      p_payment_intent_id: paymentIntentId,
      p_amount_cents: refund.amount,
      p_status: refund.status,
      p_event_id: eventId,
    });
    if (error) throw error;
    if (data?.code === 'PAYMENT_NOT_FOUND') return false;
    return Boolean(data?.ok);
  }

  static async syncChargeRefunds(charge: Stripe.Charge, eventId: string) {
    const fresh = await getStripeClient().charges.retrieve(charge.id, { expand: ['refunds'] });
    const refunds = fresh.refunds?.data ?? [];
    for (const refund of refunds) {
      await this.syncRefund(refund, eventId);
    }
    return refunds.length > 0;
  }

  static async getOrCreateCustomer(ownerUserId: string) {
    return BarbershopStripeService.getOrCreateCustomer(ownerUserId);
  }
}
