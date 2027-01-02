import { isPaidPlan } from '@/lib/billing/plan-tiers';
import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';
import { ManualPaymentService } from '@/services/billing/manual-payment.service';
import { BillingError } from '@/types/stripe';
import { createAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const { user: actor } = await requirePlatformAdmin();
    const body = (await request.json().catch(() => null)) as {
      ownerUserId?: unknown;
      barbershopId?: unknown;
      plan?: unknown;
      planCatalogId?: unknown;
      promotionCode?: unknown;
      paymentLink?: unknown;
    } | null;

    const ownerUserId = typeof body?.ownerUserId === 'string' ? body.ownerUserId.trim() : '';
    const barbershopId = typeof body?.barbershopId === 'string' ? body.barbershopId.trim() : '';
    const plan = body?.plan;
    const planCatalogId = typeof body?.planCatalogId === 'string' ? body.planCatalogId.trim() : '';
    const promotionCode = typeof body?.promotionCode === 'string'
      ? body.promotionCode.trim().toUpperCase().slice(0, 40)
      : '';
    const paymentLink = typeof body?.paymentLink === 'string' ? body.paymentLink.trim() : '';

    if (!UUID_RE.test(ownerUserId) || !UUID_RE.test(barbershopId)) {
      return NextResponse.json({ ok: false, error: 'A conta ou a barbearia são inválidas.' }, { status: 400 });
    }
    if (!isPaidPlan(plan)) {
      return NextResponse.json({ ok: false, error: 'Só é possível criar pedidos pagos para os planos Pro e Enterprise.' }, { status: 400 });
    }
    if (!paymentLink || paymentLink.length > 2048) {
      return NextResponse.json({ ok: false, error: 'Introduz um link de pagamento válido antes de enviar o email.' }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: manualOffer, error: offerError } = await admin
      .from('platform_plan_catalog')
      .select('id,name,tier,pricing_mode,monthly_price_eur')
      .eq('id', planCatalogId)
      .eq('tier', plan)
      .eq('pricing_mode', 'manual')
      .eq('is_active', true)
      .is('archived_at', null)
      .maybeSingle();
    if (offerError) throw offerError;
    if (!manualOffer || typeof manualOffer.monthly_price_eur !== 'number' || !Number.isFinite(manualOffer.monthly_price_eur) || manualOffer.monthly_price_eur < 0 || manualOffer.monthly_price_eur > 10000) {
      return NextResponse.json({ ok: false, error: 'A oferta selecionada não existe, não está ativa, não corresponde ao plano ou não tem um preço mensal válido para faturação manual.' }, { status: 409 });
    }

    const [{ data: owner, error: ownerError }, { data: shop, error: shopError }] = await Promise.all([
      admin.from('users').select('id,name_complete,email,barbershop_id').eq('id', ownerUserId).maybeSingle(),
      admin.from('barbershops').select('id,name').eq('id', barbershopId).maybeSingle(),
    ]);
    if (ownerError || shopError) throw new Error('Não foi possível validar a conta e a barbearia.');
    if (!owner || !shop || owner.barbershop_id !== barbershopId) {
      return NextResponse.json({ ok: false, error: 'A conta não está associada à barbearia indicada.' }, { status: 409 });
    }
    if (!owner.email) {
      return NextResponse.json({ ok: false, error: 'A conta não tem um email de contacto válido.' }, { status: 409 });
    }

    const { data: existing, error: existingError } = await admin
      .from('subscription_requests')
      .select('*')
      .eq('user_id', ownerUserId)
      .eq('barbershop_id', barbershopId)
      .eq('request_type', 'NEW')
      .eq('plan', plan)
      .in('status', ['PENDING', 'PAYMENT_SENT'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existingError) throw existingError;

    let paymentRequest = existing;
    if (paymentRequest && ((paymentRequest.promotion_code ?? '') !== promotionCode || Number(paymentRequest.original_price) !== Number(manualOffer.monthly_price_eur) || paymentRequest.plan_catalog_id !== manualOffer.id)) {
      return NextResponse.json({
        ok: false,
        error: 'Já existe um pedido pendente com outro código promocional. Trata-o primeiro em Finanças.',
        requestId: paymentRequest.id,
      }, { status: 409 });
    }

    if (!paymentRequest) {
      paymentRequest = await ManualPaymentService.createRequest({
        userId: ownerUserId,
        barbershopId,
        plan,
        billingInterval: 'month',
        catalogPrice: manualOffer.monthly_price_eur,
        catalogOfferId: manualOffer.id,
        catalogOfferName: manualOffer.name,
        requestType: 'NEW',
        promotionCode: promotionCode || null,
        details: {
          billingName: owner.name_complete || owner.email,
          billingEmail: owner.email,
          phone: '',
          addressLine1: '',
          postalCode: '',
          city: '',
          country: 'PT',
        },
      });
    }

    const delivery = await ManualPaymentService.sendPayment(
      paymentRequest.id,
      paymentLink,
      actor.id,
    );
    if (!delivery.sent) {
      return NextResponse.json({
        ok: false,
        requestCreated: true,
        requestId: paymentRequest.id,
        error: delivery.error || 'O pedido foi criado, mas o email não foi enviado.',
      }, { status: 502 });
    }

    return NextResponse.json({
      ok: true,
      requestCreated: true,
      requestId: paymentRequest.id,
      status: 'PAYMENT_SENT',
      emailSent: true,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
    }
    if (error instanceof BillingError) {
      return NextResponse.json({ ok: false, error: error.message, code: error.code }, { status: 400 });
    }
    console.error('[SILENTRA_ADMIN_PROVISIONING_PAYMENT]', error);
    return NextResponse.json({
      ok: false,
      error: error instanceof Error ? error.message : 'Não foi possível preparar o pagamento.',
    }, { status: 500 });
  }
}

export const POST = withApiObservability(
  '/api/silentra-admin/provisioning/payment',
  POST__unobserved,
);
