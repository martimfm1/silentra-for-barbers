import Stripe from 'stripe';
import { STRIPE_API_VERSION } from './constants';
import { getDeploymentEnvironment } from '@/lib/runtime/deployment-environment';
import { BillingError } from '@/types/stripe';

let stripeClient: Stripe | undefined;

export function getStripeClient(): Stripe {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new BillingError(
      'Stripe is not configured.',
      'BILLING_NOT_CONFIGURED',
    );
  }

  const isLiveSecret =
    secretKey.startsWith('sk_live_') || secretKey.startsWith('rk_live_');
  const isTestSecret =
    secretKey.startsWith('sk_test_') || secretKey.startsWith('rk_test_');
  const deploymentEnvironment = getDeploymentEnvironment();
  const publishableKey =
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() ?? '';
  const publishableIsLive = publishableKey.startsWith('pk_live_');
  const publishableIsTest = publishableKey.startsWith('pk_test_');

  // Never let a Preview deployment create real charges, or let Production
  // silently use test credentials. This protects the platform even if
  // variables are accidentally shared across environments (Vercel or Workers).
  if (
    !isLiveSecret && !isTestSecret ||
    (deploymentEnvironment === 'preview' && isLiveSecret) ||
    (deploymentEnvironment === 'production' && isTestSecret) ||
    (publishableKey &&
      ((isLiveSecret && !publishableIsLive) ||
        (isTestSecret && !publishableIsTest)))
  ) {
    throw new BillingError(
      'A configuração Stripe não corresponde ao ambiente de execução.',
      'BILLING_NOT_CONFIGURED',
    );
  }

  try {
    stripeClient ??= new Stripe(secretKey, {
      apiVersion: STRIPE_API_VERSION,
      typescript: true,
      appInfo: { name: 'Silentra', version: '1.0.0' },
    });
  } catch (error) {
    console.error('[STRIPE_CLIENT_INIT_ERROR]', {
      name: error instanceof Error ? error.name : 'UnknownError',
      message: error instanceof Error ? error.message : String(error),
    });
    throw new BillingError(
      'Stripe could not be initialized.',
      'BILLING_NOT_CONFIGURED',
    );
  }

  return stripeClient;
}
