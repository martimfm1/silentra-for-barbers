import { isPaidPlan } from '@/lib/billing/plan-tiers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyCheckoutIntent } from '@/lib/stripe/checkout-intent';
import { PaymentModeService } from '@/services/billing/payment-mode.service';
import { AccountShell, BrandBar } from '@/components/auth/account-shell';
import { CustomWebsiteNote } from '@/components/billing/custom-website-note';
import { publicPrimary } from '@/components/marketing/public-ui';
import { ManualCheckout } from '@/components/billing/manual-checkout';
import { getManualPrice } from '@/lib/billing/manual-pricing';
import { quoteManualPrice } from '@/lib/billing/manual-promotions';
import { isNewYear2027CampaignActive } from '@/lib/billing/new-year-2027-campaign';
import { isNewYear2027CampaignEnabled } from '@/services/billing/new-year-2027-campaign.service';

export const dynamic = 'force-dynamic';

export default async function ManualCheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ intent?: string }>;
}) {
  const cookieStore = await cookies();
  const english = cookieStore.get('locale')?.value === 'en';
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/registo');

  const params = await searchParams;
  const token = params.intent?.trim() ?? '';
  const intent = token ? verifyCheckoutIntent(token) : null;

  if (!intent || intent.sub !== user.id || intent.barbershopId === '') {
    return (
      <AccountShell
        navbar={false}
        title={english ? 'Checkout unavailable' : 'Checkout indisponível'}
        intro={
          english
            ? 'This checkout has expired or does not belong to your account. Return to the plans page and start a new request.'
            : 'Este checkout expirou ou não pertence à tua conta. Volta aos planos e inicia um novo pedido.'
        }
      >
        <Link href="/plans" className={publicPrimary}>
          {english ? 'Back to plans' : 'Voltar aos planos'}
        </Link>
      </AccountShell>
    );
  }

  const mode = await PaymentModeService.getPaymentMode();
  if (mode !== 'MANUAL' && intent.plan !== 'enterprise')
    redirect(`/checkout?intent=${encodeURIComponent(token)}`);

  if (!isPaidPlan(intent.plan)) {
    redirect('/plans');
  }

  const configuredPrice = getManualPrice(intent.plan, intent.interval);
  if (!configuredPrice) redirect('/plans?error=price_unavailable');
  const { data: profile } = await createAdminClient()
    .from('users')
    .select('barbershop_id')
    .eq('id', user.id)
    .maybeSingle();
  const campaignCodeAvailable =
    intent.plan === 'pro' &&
    intent.interval === 'month' &&
    Boolean(profile?.barbershop_id) &&
    (await isNewYear2027CampaignEnabled()) &&
    isNewYear2027CampaignActive();
  const initialPricing = quoteManualPrice(intent.plan, intent.interval);

  return (
    <main className="min-h-dvh bg-[#101010] text-[var(--text-primary)]">
      <BrandBar />
      <div className="mx-auto w-full max-w-7xl px-4 pb-20 pt-10 sm:px-6 lg:px-8 lg:pb-32 lg:pt-16">
        <ManualCheckout
          checkoutToken={token}
          plan={intent.plan}
          interval={intent.interval}
          initialPricing={initialPricing}
          campaignCodeAvailable={campaignCodeAvailable}
        />
        {intent.plan === 'enterprise' ? (
          <CustomWebsiteNote english={english} />
        ) : null}
      </div>
    </main>
  );
}
