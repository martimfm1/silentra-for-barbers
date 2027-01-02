import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { ManualPaymentService } from '@/services/billing/manual-payment.service';
import { BillingError } from '@/types/stripe';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function GET__unobserved() {
  try {
    await requirePlatformAdmin();
    const admin = createAdminClient();
    const now = new Date().toISOString();
    const { data: subscriptions, error } = await admin
      .from('subscriptions')
      .select('id,user_id,barbershop_id,plan,status,current_period_end')
      .eq('payment_method', 'MANUAL')
      .in('status', ['active', 'trialing'])
      .in('plan', ['pro', 'team', 'enterprise'])
      .gt('current_period_end', now)
      .order('current_period_end', { ascending: true })
      .limit(200);
    if (error) throw error;

    const subscriptionIds = (subscriptions ?? []).map((item) => item.id);
    const userIds = [
      ...new Set((subscriptions ?? []).map((item) => item.user_id)),
    ];
    const shopIds = [
      ...new Set((subscriptions ?? []).map((item) => item.barbershop_id)),
    ];
    const [{ data: users }, { data: shops }, { data: requests }] =
      await Promise.all([
        userIds.length
          ? admin
              .from('users')
              .select('id,name_complete,email')
              .in('id', userIds)
          : Promise.resolve({ data: [] }),
        shopIds.length
          ? admin.from('barbershops').select('id,name').in('id', shopIds)
          : Promise.resolve({ data: [] }),
        subscriptionIds.length
          ? admin
              .from('subscription_requests')
              .select(
                'id,subscription_id,plan,billing_interval,status,request_type',
              )
              .in('subscription_id', subscriptionIds)
              .in('status', ['PAID', 'TRIAL', 'PENDING', 'PAYMENT_SENT'])
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [] }),
      ]);
    const usersById = new Map((users ?? []).map((item) => [item.id, item]));
    const shopsById = new Map((shops ?? []).map((item) => [item.id, item]));
    const requestBySubscription = new Map<
      string,
      { plan: string; billing_interval: 'month' | 'year' }
    >();
    const pendingSubscriptionIds = new Set<string>();
    for (const request of requests ?? []) {
      if (!request.subscription_id) continue;
      if (request.status === 'PENDING' || request.status === 'PAYMENT_SENT') {
        pendingSubscriptionIds.add(request.subscription_id);
      }
      if (
        ['PAID', 'TRIAL'].includes(request.status) &&
        !requestBySubscription.has(request.subscription_id)
      ) {
        requestBySubscription.set(request.subscription_id, {
          plan: request.plan,
          billing_interval: request.billing_interval,
        });
      }
    }

    return NextResponse.json(
      {
        ok: true,
        renewals: (subscriptions ?? []).map((subscription) => {
          const previous = requestBySubscription.get(subscription.id);
          return {
            id: subscription.id,
            barbershopId: subscription.barbershop_id,
            barbershopName:
              shopsById.get(subscription.barbershop_id)?.name ?? 'Barbearia',
            userId: subscription.user_id,
            customerName:
              usersById.get(subscription.user_id)?.name_complete ??
              'Responsável',
            customerEmail: usersById.get(subscription.user_id)?.email ?? '',
            plan: subscription.plan,
            status: subscription.status,
            currentPeriodEnd: subscription.current_period_end,
            billingInterval: previous?.billing_interval ?? 'month',
            hasPendingRequest: pendingSubscriptionIds.has(subscription.id),
          };
        }),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    console.error('[SILENTRA_ADMIN_RENEWALS_GET]', error);
    return NextResponse.json(
      { error: 'Não foi possível carregar as subscrições renováveis.' },
      { status: 500 },
    );
  }
}

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    await requirePlatformAdmin();
    const body = (await request.json().catch(() => null)) as {
      subscriptionId?: unknown;
    } | null;
    const subscriptionId =
      typeof body?.subscriptionId === 'string'
        ? body.subscriptionId.trim()
        : '';
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        subscriptionId,
      )
    ) {
      return NextResponse.json(
        { error: 'Subscrição inválida.' },
        { status: 400 },
      );
    }

    const admin = createAdminClient();
    const { data: subscription, error } = await admin
      .from('subscriptions')
      .select(
        'id,user_id,barbershop_id,plan,status,payment_method,current_period_end',
      )
      .eq('id', subscriptionId)
      .maybeSingle();
    if (error || !subscription)
      throw new BillingError(
        'Subscrição não encontrada.',
        'SUBSCRIPTION_NOT_FOUND',
      );
    if (
      subscription.payment_method !== 'MANUAL' ||
      !['active', 'trialing'].includes(subscription.status) ||
      !subscription.current_period_end ||
      new Date(subscription.current_period_end).getTime() <= Date.now() ||
      !['pro', 'team', 'enterprise'].includes(subscription.plan)
    ) {
      throw new BillingError(
        'Esta subscrição já não é elegível para renovação antecipada.',
        'SUBSCRIPTION_NOT_ACTIVE',
      );
    }

    const { data: previous, error: previousError } = await admin
      .from('subscription_requests')
      .select('*')
      .eq('subscription_id', subscription.id)
      .in('status', ['PAID', 'TRIAL'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (previousError || !previous || previous.plan !== subscription.plan) {
      throw new BillingError(
        'Não foi possível confirmar o último período de faturação.',
        'DB_READ_FAILED',
      );
    }

    const renewal = await ManualPaymentService.createRequest({
      userId: subscription.user_id,
      barbershopId: subscription.barbershop_id,
      plan: subscription.plan as 'pro' | 'team' | 'enterprise',
      billingInterval: previous.billing_interval,
      requestType: 'RENEWAL',
      details: {
        billingName: previous.billing_name || 'Responsável',
        taxId: previous.tax_id,
        billingEmail: previous.billing_email || '',
        phone: previous.phone || '',
        addressLine1: previous.address_line1 || '',
        addressLine2: previous.address_line2,
        postalCode: previous.postal_code || '',
        city: previous.city || '',
        country: previous.country || 'PT',
        website: previous.website,
        businessType: previous.business_type,
        locationCount: previous.location_count,
        teamSize: previous.team_size,
      },
    });

    const [{ data: customer }, { data: shop }] = await Promise.all([
      admin
        .from('users')
        .select('name_complete,email')
        .eq('id', subscription.user_id)
        .maybeSingle(),
      admin
        .from('barbershops')
        .select('name')
        .eq('id', subscription.barbershop_id)
        .maybeSingle(),
    ]);
    const notification = await ManualPaymentService.notifyAdmin(renewal, {
      customerName: customer?.name_complete ?? customer?.email ?? 'Responsável',
      customerEmail: customer?.email ?? '',
      barbershopName: shop?.name ?? 'Barbearia',
      appOrigin: new URL(request.url).origin,
    });

    return NextResponse.json(
      {
        ok: true,
        request: { id: renewal.id, status: renewal.status },
        adminNotificationSent: notification.sent,
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    const status =
      error instanceof BillingError &&
      ['SUBSCRIPTION_NOT_ACTIVE', 'SUBSCRIPTION_NOT_FOUND'].includes(error.code)
        ? 409
        : 500;
    console.error('[SILENTRA_ADMIN_RENEWALS_POST]', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Não foi possível criar a renovação.',
      },
      { status, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/renewals',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/silentra-admin/renewals',
  POST__unobserved,
);
