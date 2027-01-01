import { withApiObservability } from '@/lib/observability/api';
import { getCurrentUser } from '@/lib/auth';
import { NextResponse } from 'next/server';
import { BillingService } from '@/services/billing/billing.service';
import { ManualPaymentService } from '@/services/billing/manual-payment.service';
import { BillingError } from '@/types/stripe';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await getCurrentUser(request);
    if (!user?.email) {
      return NextResponse.json(
        { error: 'Não tens sessão iniciada.' },
        { status: 401 },
      );
    }

    await BillingService.assertBillingOwner(user.id);
    const admin = (await import('@/lib/supabase/admin')).createAdminClient();
    const { data: profile, error: profileError } = await admin
      .from('users')
      .select('id,name_complete,email,barbershop_id')
      .eq('id', user.id)
      .maybeSingle();
    if (profileError || !profile?.barbershop_id) {
      throw new BillingError(
        'Não foi possível encontrar a tua barbearia.',
        'SUBSCRIPTION_NOT_FOUND',
      );
    }

    const { data: subscription, error: subscriptionError } = await admin
      .from('subscriptions')
      .select('id,plan,status,payment_method,current_period_end,barbershop_id')
      .eq('barbershop_id', profile.barbershop_id)
      .maybeSingle();
    if (subscriptionError) {
      throw new BillingError(
        'Não foi possível consultar a subscrição atual.',
        'DB_READ_FAILED',
      );
    }
    if (
      !subscription ||
      subscription.payment_method !== 'MANUAL' ||
      !['active', 'trialing'].includes(subscription.status) ||
      !subscription.current_period_end ||
      new Date(subscription.current_period_end).getTime() <= Date.now() ||
      !['pro', 'team', 'enterprise'].includes(subscription.plan)
    ) {
      throw new BillingError(
        'A renovação antecipada só está disponível para subscrições manuais ativas.',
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
        'Não foi possível confirmar os dados do último pagamento. Contacta o suporte.',
        'DB_READ_FAILED',
      );
    }

    const { data: shop } = await admin
      .from('barbershops')
      .select('name')
      .eq('id', profile.barbershop_id)
      .maybeSingle();

    const renewal = await ManualPaymentService.createRequest({
      userId: user.id,
      barbershopId: profile.barbershop_id,
      plan: subscription.plan as 'pro' | 'team' | 'enterprise',
      billingInterval: previous.billing_interval,
      requestType: 'RENEWAL',
      details: {
        billingName:
          previous.billing_name ||
          profile.name_complete ||
          profile.email ||
          'Cliente',
        taxId: previous.tax_id,
        billingEmail: previous.billing_email || profile.email || '',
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

    const { error: dashboardNotificationError } = await admin
      .from('dashboard_notifications')
      .insert({
        barbershop_id: profile.barbershop_id,
        recipient_user_id: user.id,
        type: 'billing.alert',
        metadata: {
          title: 'Pedido de renovação criado',
          description:
            'Recebemos o teu pedido de renovação antecipada. Vais receber um email assim que o link de pagamento estiver disponível.',
          href: '/dashboard/billing',
          category: 'renewal',
          requestId: renewal.id,
        },
      });
    if (dashboardNotificationError) {
      console.error('[EARLY_RENEWAL_DASHBOARD_NOTIFICATION_FAILED]', {
        requestId: renewal.id,
        code: dashboardNotificationError.code ?? null,
      });
    }

    const notification = await ManualPaymentService.notifyAdmin(renewal, {
      customerName: profile.name_complete || profile.email || 'Cliente',
      customerEmail: profile.email || '',
      barbershopName: shop?.name || 'Barbearia',
      appOrigin: new URL(request.url).origin,
    });

    return NextResponse.json(
      {
        ok: true,
        request: { id: renewal.id, status: renewal.status, plan: renewal.plan },
        adminNotificationSent: notification.sent,
        redirectUrl: `/dashboard/billing?manual=pending&request_id=${encodeURIComponent(renewal.id)}`,
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const status =
      error instanceof BillingError &&
      ['SUBSCRIPTION_NOT_ACTIVE', 'SUBSCRIPTION_NOT_FOUND'].includes(error.code)
        ? 409
        : error instanceof BillingError &&
            error.code === 'CSRF_VALIDATION_FAILED'
          ? 403
          : 500;
    return NextResponse.json(
      {
        error:
          error instanceof BillingError
            ? error.message
            : 'Não foi possível criar o pedido de renovação.',
      },
      { status, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const POST = withApiObservability(
  '/api/billing/renew',
  POST__unobserved,
);
