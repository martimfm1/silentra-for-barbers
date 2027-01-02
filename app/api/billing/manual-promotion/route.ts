import { isPaidPlan } from '@/lib/billing/plan-tiers';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { withApiObservability } from '@/lib/observability/api';
import { createClient } from '@/lib/supabase/server';
import { BillingService } from '@/services/billing/billing.service';
import { PaymentModeService } from '@/services/billing/payment-mode.service';
import { BarbershopStripeService } from '@/services/billing/barbershop-stripe.service';
import {
  assertSameOrigin,
  billingErrorResponse,
  readJsonObject,
} from '@/services/billing/http';
import { verifyCheckoutIntent } from '@/lib/stripe/checkout-intent';
import { quoteManualPrice } from '@/lib/billing/manual-promotions';
import { ManualPaymentService } from '@/services/billing/manual-payment.service';
import { NEW_MEMBER_PRO_PROMOTION_CODE } from '@/lib/stripe/constants';
import {
  isNewYear2027CampaignActive,
  NEW_YEAR_2027_PROMOTION_CODE,
} from '@/lib/billing/new-year-2027-campaign';
import { isNewYear2027CampaignEnabled } from '@/services/billing/new-year-2027-campaign.service';
import { BillingError } from '@/types/stripe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);

    const supabase = await createClient();
    const user = await getCurrentUser(request);

    if (!user) {
      return NextResponse.json(
        { error: 'Inicia sessão para validar um código promocional.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const body = await readJsonObject(request);
    const token =
      typeof body.checkoutToken === 'string' ? body.checkoutToken.trim() : '';
    const rawCode =
      typeof body.promotionCode === 'string' ? body.promotionCode.trim() : '';

    if (!token || token.length > 4096) {
      return NextResponse.json(
        { error: 'O checkout expirou. Inicia novamente a partir dos planos.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (rawCode.length > 100) {
      return NextResponse.json(
        { error: 'O código promocional é demasiado longo.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const intent = verifyCheckoutIntent(token);
    if (!intent || intent.sub !== user.id || !intent.barbershopId) {
      return NextResponse.json(
        { error: 'O checkout expirou ou não pertence à tua conta.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const mode = await PaymentModeService.getPaymentMode();
    if (mode !== 'MANUAL') {
      return NextResponse.json(
        {
          error:
            'Os códigos promocionais deste checkout só estão disponíveis no pagamento manual.',
        },
        { status: 409, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    await BillingService.assertBillingOwner(user.id);
    const tenant = await BarbershopStripeService.getTenantContext(user.id);
    if (tenant.barbershopId !== intent.barbershopId) {
      return NextResponse.json(
        {
          error:
            'A barbearia associada ao checkout mudou. Inicia novamente o checkout.',
        },
        { status: 409, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (!isPaidPlan(intent.plan)) {
      return NextResponse.json(
        { error: 'O plano selecionado não é válido.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (rawCode.toUpperCase() === NEW_YEAR_2027_PROMOTION_CODE) {
      if (intent.plan !== 'pro' || intent.interval !== 'month') {
        throw new BillingError(
          'O código NEW2027 é exclusivo para novas subscrições Pro mensais.',
          'PROMOTION_NOT_ELIGIBLE',
        );
      }

      const campaignOffer = await ManualPaymentService.getNewYear2027CampaignOffer(
        user.id,
        intent.barbershopId,
        rawCode,
      );
      if (!campaignOffer) {
        throw new BillingError(
          'O código NEW2027 não está ativo ou esta conta não é elegível para a campanha.',
          'PROMOTION_NOT_ELIGIBLE',
        );
      }

      return NextResponse.json(
        { ok: true, pricing: campaignOffer },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const isTrialPromotion =
      rawCode.toUpperCase() === NEW_MEMBER_PRO_PROMOTION_CODE;
    const newYearCampaignEnabled =
      (await isNewYear2027CampaignEnabled()) && isNewYear2027CampaignActive();
    if (isTrialPromotion && newYearCampaignEnabled) {
      throw new BillingError(
        'A oferta TRIALPRO de 14 dias regressa após terminar a campanha NEW2027.',
        'PROMOTION_NOT_ELIGIBLE',
      );
    }
    const trialEligible = isTrialPromotion
      ? await ManualPaymentService.isEligibleForManualProTrial(
          user.id,
          intent.barbershopId,
        )
      : false;
    const quote = quoteManualPrice(intent.plan, intent.interval, rawCode, {
      newMemberEligible: trialEligible,
    });
    return NextResponse.json(
      { ok: true, pricing: quote },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const response =
      error instanceof BillingError
        ? billingErrorResponse(error)
        : NextResponse.json(
            {
              error:
                'Não foi possível validar o código promocional. Tenta novamente.',
            },
            { status: 500 },
          );
    response.headers.set('Cache-Control', 'no-store');
    return response;
  }
}

export const POST = withApiObservability(
  '/api/billing/manual-promotion',
  POST__unobserved,
);
