import Link from 'next/link';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyCheckoutIntent } from '@/lib/stripe/checkout-intent';
import { PaymentModeService } from '@/services/billing/payment-mode.service';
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
      <main className="grid min-h-screen place-items-center bg-[#101010] px-4 py-10 text-zinc-50">
        <div className="w-full max-w-xl rounded-3xl border border-red-400/20 bg-[#191919] p-7 text-center shadow-none">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-red-300/80">
            {english ? 'Manual payment' : 'Pagamento manual'}
          </p>
          <h1 className="mt-3 text-2xl font-semibold text-white">
            {english ? 'Checkout unavailable' : 'Checkout indisponível'}
          </h1>
          <p className="mt-2 text-sm leading-6 text-zinc-400">
            {english
              ? 'This checkout has expired or does not belong to your account. Return to the plans page and start a new request.'
              : 'Este checkout expirou ou não pertence à tua conta. Volta aos planos e inicia um novo pedido.'}
          </p>
          <Link
            href="/plans"
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#36E6A0] px-5 text-sm font-semibold text-[#101010]"
          >
            {english ? 'Back to plans' : 'Voltar aos planos'}
          </Link>
        </div>
      </main>
    );
  }

  const mode = await PaymentModeService.getPaymentMode();
  if (mode !== 'MANUAL' && intent.plan !== 'enterprise')
    redirect(`/checkout?intent=${encodeURIComponent(token)}`);

  if (intent.plan !== 'pro' && intent.plan !== 'enterprise') {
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
    <>
      {intent.plan === 'enterprise' && (
        <div className="mx-auto mb-5 flex max-w-6xl flex-col gap-3 rounded-2xl border border-emerald-400/20 bg-[#202020] p-4 text-zinc-100 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <p className="text-sm font-semibold">
              {english
                ? 'Would you also like a custom website?'
                : 'Queres também um site próprio?'}
            </p>
            <p className="mt-1 text-xs leading-5 text-zinc-400">
              {english
                ? 'Enterprise includes a landing page and a public address on the Silentra domain. A custom website has a one-time €50 activation fee, with no additional monthly charge.'
                : 'O Enterprise inclui a landing page e um endereço público no domínio Silentra. O site próprio tem uma ativação única de 50 €, sem mensalidade adicional.'}
            </p>
          </div>
          <a
            href={`mailto:support@silentra.me?subject=${encodeURIComponent(english ? 'Custom website Enterprise' : 'Site próprio Enterprise')}`}
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-emerald-300 px-4 text-sm font-semibold text-zinc-950 hover:bg-emerald-200"
          >
            {english ? 'Contact Silentra' : 'Contactar a Silentra'}
          </a>
        </div>
      )}
      <ManualCheckout
        checkoutToken={token}
        plan={intent.plan}
        interval={intent.interval}
        initialPricing={initialPricing}
        campaignCodeAvailable={campaignCodeAvailable}
      />
    </>
  );
}
