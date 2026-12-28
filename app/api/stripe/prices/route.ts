import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { StripePriceService } from '@/services/billing/stripe-price.service';
import { getManualPrices } from '@/lib/billing/manual-pricing';
import { PaymentModeService } from '@/services/billing/payment-mode.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function GET__unobserved() {
  try {
    const paymentMode = await PaymentModeService.getPaymentMode();
    if (paymentMode === 'MANUAL') {
      const manualPrices = getManualPrices();
      const campaignActive = false;
      return NextResponse.json(
        {
          mode: paymentMode,
          campaign: {
            active: campaignActive,
            promotionalPrice: 450,
            regularPrice: 990,
            promotionalCycles: 3,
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
    return NextResponse.json(
      {
        mode: paymentMode,
        campaign: {
          active: false,
          promotionalPrice: 450,
          regularPrice: 990,
          promotionalCycles: 3,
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
