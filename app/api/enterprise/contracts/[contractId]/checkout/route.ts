import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { createAdminClient } from '@/lib/supabase/admin';
import { getStripeClient } from '@/lib/stripe/server';
import { EnterpriseContractStripeService } from '@/services/billing/enterprise-contract-stripe.service';
import { BarbershopStripeService } from '@/services/billing/barbershop-stripe.service';
import { moduleErrorResponse, requireModuleContext } from '@/services/modules/authorization';

export const runtime = 'nodejs';

async function POST__unobserved(request: Request, { params }: { params: Promise<{ contractId: string }> }) {
  try {
    const { contractId } = await params;
    const { admin, barbershopId, userId, role } = await requireModuleContext('multi_location', 'team', request);
    if (role !== 'owner') return NextResponse.json({ error: 'Owner access required' }, { status: 403 });

    const secretKey = process.env.STRIPE_SECRET_KEY?.trim() ?? '';
    if (!secretKey) return NextResponse.json({ error: 'Stripe is not configured' }, { status: 503 });
    if (secretKey.startsWith('sk_live_') && process.env.ENTERPRISE_STRIPE_LIVE_ENABLED !== 'true') {
      return NextResponse.json({ error: 'Enterprise live billing is disabled until explicitly authorized' }, { status: 403 });
    }
    if (!secretKey.startsWith('sk_test_') && !secretKey.startsWith('sk_live_')) {
      return NextResponse.json({ error: 'Stripe key mode is not recognized' }, { status: 503 });
    }

    const requestKey = request.headers.get('idempotency-key')?.trim() || '';
    if (requestKey.length < 8 || requestKey.length > 120) {
      return NextResponse.json({ error: 'An Idempotency-Key header is required' }, { status: 400 });
    }
    const { data: contract, error: contractError } = await admin.from('enterprise_contracts')
      .select('*').eq('id', contractId).eq('barbershop_id', barbershopId).maybeSingle();
    if (contractError) throw contractError;
    if (!contract) return NextResponse.json({ error: 'Contract not found' }, { status: 404 });
    if (contract.payment_method !== 'stripe') return NextResponse.json({ error: 'This contract uses manual payments' }, { status: 409 });
    if (contract.stripe_subscription_id) return NextResponse.json({ error: 'A Stripe subscription is already linked to this contract' }, { status: 409 });
    const { data: existingPlanSubscription, error: existingSubscriptionError } = await admin.from('subscriptions')
      .select('stripe_subscription_id,status')
      .eq('barbershop_id', barbershopId)
      .not('stripe_subscription_id', 'is', null)
      .in('status', ['active', 'trialing', 'past_due', 'incomplete'])
      .limit(1).maybeSingle();
    if (existingSubscriptionError) throw existingSubscriptionError;
    let existingStripeSubscriptionId = existingPlanSubscription?.stripe_subscription_id ?? null;
    if (existingStripeSubscriptionId) {
      const { data: linkedContract, error: linkedContractError } = await admin.from('enterprise_contracts')
        .select('id').eq('stripe_subscription_id', existingStripeSubscriptionId).neq('id', contractId).maybeSingle();
      if (linkedContractError) throw linkedContractError;
      if (linkedContract) return NextResponse.json({ error: 'This Stripe subscription is already linked to another Enterprise contract' }, { status: 409 });
    }
    if (!['pending_payment', 'past_due'].includes(contract.status)) return NextResponse.json({ error: 'Contract is not awaiting Stripe checkout' }, { status: 409 });
    if (Number(contract.tax_amount_cents ?? 0) > 0) {
      return NextResponse.json({ error: 'Tax collection is not configured for this Stripe checkout. Keep this contract on manual billing until the tax setup is validated.' }, { status: 409 });
    }

    const { data: version, error: versionError } = await admin.from('enterprise_contract_versions')
      .select('id,pricing_result,billing_interval,recurring_amount_cents,one_time_amount_cents')
      .eq('id', contract.current_version_id).eq('contract_id', contractId).maybeSingle();
    if (versionError) throw versionError;
    if (!version || Number(version.recurring_amount_cents) <= 0) {
      return NextResponse.json({ error: 'Contract has no valid recurring amount' }, { status: 409 });
    }

    const customerId = contract.stripe_customer_id || await BarbershopStripeService.getOrCreateCustomer(userId);
    if (!existingStripeSubscriptionId) {
      const remoteSubscriptions = await getStripeClient().subscriptions.list({
        customer: customerId, status: 'all', limit: 100,
      });
      const activeSubscriptions = remoteSubscriptions.data.filter((subscription) =>
        !['canceled', 'incomplete_expired'].includes(subscription.status)
      );
      if (activeSubscriptions.length > 1) {
        return NextResponse.json({ error: 'Multiple Stripe subscriptions exist for this customer. Manual reconciliation is required.' }, { status: 409 });
      }
      existingStripeSubscriptionId = activeSubscriptions[0]?.id ?? null;
    }
    if (existingStripeSubscriptionId) {
      const { data: linkedContract, error: linkedContractError } = await admin.from('enterprise_contracts')
        .select('id').eq('stripe_subscription_id', existingStripeSubscriptionId).neq('id', contractId).maybeSingle();
      if (linkedContractError) throw linkedContractError;
      if (linkedContract) return NextResponse.json({ error: 'This Stripe subscription is already linked to another Enterprise contract' }, { status: 409 });
    }

    const idempotencyKey = `enterprise-contract-checkout:${contractId}:${version.id}:${requestKey}`;
    const requestSnapshot = {
      contractId, versionId: version.id, recurringAmountCents: Number(version.recurring_amount_cents),
      oneTimeAmountCents: Number(version.one_time_amount_cents), interval: version.billing_interval,
    };
    const { error: operationInsertError } = await admin.from('enterprise_contract_billing_operations').upsert({
      contract_id: contractId, barbershop_id: barbershopId, operation_type: 'checkout',
      idempotency_key: idempotencyKey, request_snapshot: requestSnapshot,
      status: 'processing', updated_at: new Date().toISOString(),
    }, { onConflict: 'idempotency_key', ignoreDuplicates: true });
    if (operationInsertError) throw operationInsertError;

    const { data: operation, error: operationReadError } = await admin.from('enterprise_contract_billing_operations')
      .select('*').eq('idempotency_key', idempotencyKey).eq('barbershop_id', barbershopId).single();
    if (operationReadError) throw operationReadError;
    if (operation.status === 'succeeded' && operation.stripe_object_id) {
      const operationResult = operation.result_snapshot as Record<string, unknown> | null;
      if (operationResult?.kind === 'subscription_update') {
        const subscription = await getStripeClient().subscriptions.retrieve(operation.stripe_object_id);
        return NextResponse.json({ subscriptionId: subscription.id, updated: true, status: subscription.status, reused: true }, {
          headers: { 'Cache-Control': 'private, no-store' },
        });
      }
      const session = await getStripeClient().checkout.sessions.retrieve(operation.stripe_object_id);
      if (session.status === 'open' && session.url) {
        return NextResponse.json({ url: session.url, sessionId: session.id, reused: true }, { headers: { 'Cache-Control': 'private, no-store' } });
      }
      if (session.status === 'complete') return NextResponse.json({ error: 'Checkout has already been completed' }, { status: 409 });
      return NextResponse.json({ error: 'This checkout session expired. Start a new attempt with a new Idempotency-Key.' }, { status: 409 });
    }

    if (existingStripeSubscriptionId) {
      const existingSubscription = await getStripeClient().subscriptions.retrieve(existingStripeSubscriptionId);
      const existingCustomerId = typeof existingSubscription.customer === 'string'
        ? existingSubscription.customer : existingSubscription.customer.id;
      if (existingCustomerId !== customerId ||
        (existingSubscription.metadata.barbershop_id && existingSubscription.metadata.barbershop_id !== barbershopId)) {
        return NextResponse.json({ error: 'Existing Stripe subscription does not belong to this organization billing account' }, { status: 409 });
      }
      if (existingSubscription.items.data.length !== 1) {
        return NextResponse.json({ error: 'Existing subscription has multiple items or a pending change. Manual reconciliation is required before linking this contract.' }, { status: 409 });
      }
      const updated = await EnterpriseContractStripeService.replaceExistingSubscription({
        subscriptionId: existingStripeSubscriptionId,
        contractId,
        barbershopId,
        versionId: version.id,
        recurringAmountCents: Number(version.recurring_amount_cents),
        oneTimeAmountCents: Number(version.one_time_amount_cents),
        interval: version.billing_interval,
        idempotencyKey,
      });
      const customerId = typeof updated.customer === 'string' ? updated.customer : updated.customer.id;
      const now = new Date().toISOString();
      const [operationUpdate, contractUpdate] = await Promise.all([
        admin.from('enterprise_contract_billing_operations').update({
          operation_type: 'subscription_update', status: 'succeeded', stripe_object_id: updated.id,
          result_snapshot: { kind: 'subscription_update', subscriptionId: updated.id, status: updated.status },
          updated_at: now,
        }).eq('id', operation.id).eq('barbershop_id', barbershopId),
        admin.from('enterprise_contracts').update({
          stripe_customer_id: customerId, stripe_subscription_id: updated.id,
          stripe_status: updated.status, status: 'pending_payment', last_payment_status: 'pending',
          updated_at: now,
        }).eq('id', contractId).eq('barbershop_id', barbershopId),
      ]);
      if (operationUpdate.error || contractUpdate.error) throw operationUpdate.error ?? contractUpdate.error;
      return NextResponse.json({ subscriptionId: updated.id, updated: true, status: updated.status, pendingPayment: true }, {
        status: 200, headers: { 'Cache-Control': 'private, no-store' },
      });
    }

    const origin = process.env.NEXT_PUBLIC_APP_URL?.trim() || new URL(request.url).origin;
    const successUrl = new URL(`/dashboard/enterprise/contracts/${contractId}`, origin);
    successUrl.searchParams.set('checkout', 'success');
    successUrl.searchParams.set('session_id', '{CHECKOUT_SESSION_ID}');
    const cancelUrl = new URL(`/dashboard/enterprise/contracts/${contractId}`, origin);
    cancelUrl.searchParams.set('checkout', 'cancelled');

    const session = await EnterpriseContractStripeService.createCheckout({
      contractId, barbershopId, ownerUserId: userId, customerId, versionId: version.id,
      recurringAmountCents: Number(version.recurring_amount_cents),
      oneTimeAmountCents: Number(version.one_time_amount_cents),
      interval: version.billing_interval,
      idempotencyKey,
      successUrl: successUrl.toString().replace('%7BCHECKOUT_SESSION_ID%7D', '{CHECKOUT_SESSION_ID}'),
      cancelUrl: cancelUrl.toString(),
    });
    if (!session.url) throw new Error('STRIPE_CHECKOUT_URL_MISSING');

    const now = new Date().toISOString();
    const [operationUpdate, contractUpdate] = await Promise.all([
      admin.from('enterprise_contract_billing_operations').update({
        status: 'succeeded', stripe_object_id: session.id,
        result_snapshot: { sessionId: session.id, url: session.url, expiresAt: session.expires_at },
        updated_at: now,
      }).eq('id', operation.id).eq('barbershop_id', barbershopId),
      admin.from('enterprise_contracts').update({
        stripe_customer_id: customerId,
        stripe_checkout_session_id: session.id,
        stripe_checkout_url: session.url,
        updated_at: now,
      }).eq('id', contractId).eq('barbershop_id', barbershopId),
    ]);
    if (operationUpdate.error || contractUpdate.error) throw operationUpdate.error ?? contractUpdate.error;
    return NextResponse.json({ url: session.url, sessionId: session.id, reused: false }, {
      status: 201, headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    const candidate = error && typeof error === 'object' ? error as { code?: unknown } : {};
    const safeCode = typeof candidate.code === 'string' && /^[A-Za-z0-9_.:-]{1,60}$/.test(candidate.code)
      ? candidate.code : 'CHECKOUT_FAILED';
    return NextResponse.json({ error: safeCode }, { status: 500 });
  }
}

export const POST = withApiObservability('/api/enterprise/contracts/[contractId]/checkout', POST__unobserved);
