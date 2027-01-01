'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import { AccountShell } from '@/components/auth/account-shell';
import {
  LightPanel,
  publicDark,
  publicLink,
} from '@/components/marketing/public-ui';

type CheckoutErrorReason =
  | 'payment_failed'
  | 'confirmation_pending'
  | 'session_expired'
  | 'checkout_unavailable';

type CheckoutErrorState = {
  reason: CheckoutErrorReason;
  intent: string | null;
  sessionId: string | null;
};

const DEFAULT_STATE: CheckoutErrorState = {
  reason: 'checkout_unavailable',
  intent: null,
  sessionId: null,
};

export default function CheckoutErrorPage() {
  const { locale } = useLanguage();
  const english = locale === 'en';
  const [state, setState] = useState<CheckoutErrorState>(DEFAULT_STATE);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedReason = params.get('reason');
    const allowedReasons: CheckoutErrorReason[] = [
      'payment_failed',
      'confirmation_pending',
      'session_expired',
      'checkout_unavailable',
    ];
    const reason = allowedReasons.includes(
      requestedReason as CheckoutErrorReason,
    )
      ? (requestedReason as CheckoutErrorReason)
      : 'checkout_unavailable';

    setState({
      reason,
      intent: params.get('intent')?.trim() || null,
      sessionId: params.get('session_id')?.trim() || null,
    });
  }, []);

  const isPending = state.reason === 'confirmation_pending';
  const isPaymentFailure = state.reason === 'payment_failed';

  const copy = {
    payment_failed: {
      eyebrow: english ? 'Payment not accepted' : 'Pagamento não aceite',
      title: english
        ? 'The payment could not be completed.'
        : 'Não foi possível concluir o pagamento.',
      description: english
        ? 'Stripe could not complete this payment attempt. Check your payment details or choose another payment method. Your plan only becomes active after Stripe confirms the payment.'
        : 'A Stripe não conseguiu concluir esta tentativa. Confirma os dados do método de pagamento ou escolhe outro. O teu plano só fica ativo depois de a Stripe confirmar o pagamento.',
      detail: english
        ? 'You can safely return to the same checkout and try again. An unsuccessful attempt does not activate your subscription.'
        : 'Podes regressar ao mesmo checkout e tentar novamente. Uma tentativa sem sucesso não ativa a tua subscrição.',
      primary: english ? 'Try payment again' : 'Tentar novamente',
    },
    confirmation_pending: {
      eyebrow: english ? 'Confirmation pending' : 'Confirmação pendente',
      title: english
        ? 'We are still confirming your payment.'
        : 'Ainda estamos a confirmar o pagamento.',
      description: english
        ? 'Stripe received the operation, but we do not have its final status yet. Do not submit another payment while we verify the result.'
        : 'A Stripe recebeu a operação, mas ainda não temos o estado final. Não repitas o pagamento enquanto verificamos o resultado.',
      detail: english
        ? 'Check the status again or open billing. If the payment was completed, your subscription will sync automatically.'
        : 'Volta a consultar o estado ou abre a faturação. Se o pagamento tiver sido concluído, a subscrição será sincronizada automaticamente.',
      primary: english ? 'Check payment status' : 'Verificar estado',
    },
    session_expired: {
      eyebrow: english ? 'Session expired' : 'Sessão expirada',
      title: english
        ? 'This checkout session has expired.'
        : 'Esta sessão de pagamento expirou.',
      description: english
        ? 'The payment session is no longer available. Start a new checkout to continue with your subscription.'
        : 'A sessão de pagamento já não está disponível. Inicia um novo checkout para continuares com a subscrição.',
      detail: english
        ? 'An expired session does not activate a new subscription.'
        : 'Uma sessão expirada não ativa uma nova subscrição.',
      primary: english ? 'Start a new checkout' : 'Iniciar novo checkout',
    },
    checkout_unavailable: {
      eyebrow: english ? 'Checkout unavailable' : 'Checkout indisponível',
      title: english
        ? 'We could not start checkout.'
        : 'Não foi possível iniciar o checkout.',
      description: english
        ? 'The secure checkout session could not be prepared. Your billing details have not been changed.'
        : 'Não foi possível preparar a sessão de pagamento em segurança. Os teus dados de faturação não foram alterados.',
      detail: english
        ? 'Return to the plans page or open billing to review your subscription.'
        : 'Volta à página de planos ou abre a faturação para consultares a tua subscrição.',
      primary: english ? 'Try again' : 'Tentar novamente',
    },
  }[state.reason];

  const primaryHref = isPending
    ? state.sessionId
      ? `/checkout/success?session_id=${encodeURIComponent(state.sessionId)}`
      : '/dashboard/billing'
    : (isPaymentFailure || state.reason === 'checkout_unavailable') &&
        state.intent
      ? `/checkout?intent=${encodeURIComponent(state.intent)}`
      : '/plans';

  return (
    <AccountShell
      navbar={false}
      title={copy.title}
      intro={<p aria-live="polite">{copy.description}</p>}
    >
      <LightPanel>
        <p className="flex items-center gap-3 text-xl font-semibold tracking-[-0.03em]">
          <span
            aria-hidden="true"
            className={
              'size-2.5 shrink-0 rounded-full ' +
              (isPending ? 'bg-[#B45309]' : 'bg-[#B91C1C]')
            }
          />
          {copy.eyebrow}
        </p>
        <p className="mt-4 text-base leading-relaxed text-[#5C5C5C]">
          {copy.detail}
        </p>
        <Link href={primaryHref} className={'mt-8 w-full ' + publicDark}>
          {copy.primary}
        </Link>
      </LightPanel>
      <Link
        href="/dashboard/billing"
        className={'mt-6 inline-flex min-h-11 items-center ' + publicLink}
      >
        {english ? 'Open billing' : 'Abrir faturação'}
      </Link>
    </AccountShell>
  );
}
