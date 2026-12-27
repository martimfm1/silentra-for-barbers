import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { StripePriceService } from '@/services/billing/stripe-price.service';
import { getManualPrices } from '@/lib/billing/manual-pricing';
import { PaymentModeService } from '@/services/billing/payment-mode.service';
import {
  isNewYear2027CampaignActive,
  NEW_YEAR_2027_PRO_CAMPAIGN,
} from '@/lib/billing/new-year-2027-campaign';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function GET__unobserved() {
  try {
    const paymentMode = await PaymentModeService.getPaymentMode();
    if (paymentMode === 'MANUAL') {
      const manualPrices = getManualPrices();
      const campaignActive =
        isNewYear2027CampaignActive() &&
        manualPrices.some(
          (price) =>
            price.plan === 'pro' &&
            price.interval === 'month' &&
            price.unitAmount === NEW_YEAR_2027_PRO_CAMPAIGN.regularMonthlyPrice,
        );
      return NextResponse.json(
        {
          mode: paymentMode,
          campaign: {
            active: campaignActive,
            promotionalPrice: Math.round(
              NEW_YEAR_2027_PRO_CAMPAIGN.promotionalMonthlyPrice * 100,
            ),
            regularPrice: Math.round(
              NEW_YEAR_2027_PRO_CAMPAIGN.regularMonthlyPrice * 100,
            ),
            promotionalCycles: NEW_YEAR_2027_PRO_CAMPAIGN.promotionalCycles,
          },
          data: manualPrices.map((price) => ({
            plan: price.plan,
            interval: price.interval,
            unitAmount: Math.round(price.unitAmount * 100),
            currency: price.currency,
          })),
        },
        {
          status: 200,
          headers: {
            // Campaign eligibility is time-bound; do not serve stale offer state.
            'Cache-Control': 'no-store',
          },
        },
      );
    }

    const prices = await StripePriceService.getAvailablePrices();
    const campaignActive =
      isNewYear2027CampaignActive() &&
      prices.some(
        (price) =>
          price.plan === 'pro' &&
          price.interval === 'month' &&
          price.unitAmount ===
            Math.round(NEW_YEAR_2027_PRO_CAMPAIGN.regularMonthlyPrice * 100),
      );
    return NextResponse.json(
      {
        mode: paymentMode,
        campaign: {
          active: campaignActive,
          promotionalPrice: Math.round(
            NEW_YEAR_2027_PRO_CAMPAIGN.promotionalMonthlyPrice * 100,
          ),
          regularPrice: Math.round(
            NEW_YEAR_2027_PRO_CAMPAIGN.regularMonthlyPrice * 100,
          ),
          promotionalCycles: NEW_YEAR_2027_PRO_CAMPAIGN.promotionalCycles,
        },
        data: prices,
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    console.error('[STRIPE_PRICES_ERROR]', {
      error: error instanceof Error ? error.name : 'unknown',
    });
    return NextResponse.json(
      { error: 'Não foi possível carregar os preços.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability('/api/stripe/prices', GET__unobserved);
