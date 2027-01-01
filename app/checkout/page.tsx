import Link from 'next/link';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { AccountShell, BrandBar } from '@/components/auth/account-shell';
import { publicPrimary } from '@/components/marketing/public-ui';
import { CustomWebsiteNote } from '@/components/billing/custom-website-note';
import { CustomCheckout } from '@/components/billing/custom-checkout';
import { verifyCheckoutIntent } from '@/lib/stripe/checkout-intent';
import { PaymentModeService } from '@/services/billing/payment-mode.service';
import { BarbershopStripeService } from '@/services/billing/barbershop-stripe.service';

export const dynamic = 'force-dynamic';

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{
    intent?: string;
    checkout?: string;
    session_id?: string;
  }>;
}) {
  const cookieStore = await cookies();
  const english = cookieStore.get('locale')?.value === 'en';
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect('/registo');
  }

  const params = await searchParams;

  const paymentMode = await PaymentModeService.getPaymentMode();
  const tenant = await BarbershopStripeService.getTenantContext(user.id);
  const existingSubscription =
    await BarbershopStripeService.getSubscriptionForBarbershop(
      tenant.barbershopId,
    );
  const existingStripeSubscription = Boolean(
    existingSubscription?.payment_method === 'STRIPE' &&
    existingSubscription.stripe_subscription_id &&
    existingSubscription.plan !== 'free' &&
    ['active', 'trialing', 'past_due', 'unpaid', 'incomplete'].includes(
      existingSubscription.status,
    ),
  );

  if (params.checkout === 'return') {
    if (params.session_id) {
      redirect(
        `/checkout/success?session_id=${encodeURIComponent(params.session_id)}`,
      );
    }
    redirect('/checkout/error?reason=confirmation_pending');
  }

  const token = params.intent?.trim() ?? '';
  const intent = token ? verifyCheckoutIntent(token) : null;

  if (!intent || intent.sub !== user.id) {
    return (
      <AccountShell
        navbar={false}
        title={english ? 'Checkout unavailable' : 'Checkout indisponível'}
        intro={
          english
            ? 'This checkout has expired or does not belong to your account. Start a new checkout from the plans page.'
            : 'Este checkout expirou ou não pertence à tua conta. Inicia um novo checkout a partir dos planos.'
        }
      >
        <Link href="/plans" className={publicPrimary}>
          {english ? 'Back to plans' : 'Voltar aos planos'}
        </Link>
      </AccountShell>
    );
  }

  if (paymentMode === 'MANUAL' && !existingStripeSubscription) {
    redirect(`/checkout/manual?intent=${encodeURIComponent(token)}`);
  }

  if (intent.barbershopId !== tenant.barbershopId) {
    return (
      <AccountShell
        navbar={false}
        title={english ? 'Checkout unavailable' : 'Checkout indisponível'}
        intro={
          english
            ? 'This checkout does not match the barbershop currently linked to your account.'
            : 'O checkout não corresponde à barbearia atualmente associada à tua conta.'
        }
      >
        <Link href="/dashboard/billing" className={publicPrimary}>
          {english ? 'Go to billing' : 'Ir para faturação'}
        </Link>
      </AccountShell>
    );
  }

  return (
    <main className="min-h-dvh bg-[#101010] text-[var(--text-primary)]">
      <BrandBar />
      <div className="mx-auto w-full max-w-7xl px-4 pb-20 pt-10 sm:px-6 lg:px-8 lg:pb-32 lg:pt-16">
        <CustomCheckout checkoutToken={token} plan={intent.plan} />
        {intent.plan === 'enterprise' ? (
          <CustomWebsiteNote english={english} />
        ) : null}
      </div>
    </main>
  );
}
