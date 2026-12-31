'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import {
  AlertTriangle,
  ArrowLeft,
  Clock3,
  CreditCard,
  RefreshCw,
  Sparkles,
} from 'lucide-react';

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
  const StatusIcon = isPending ? Clock3 : AlertTriangle;
  const PrimaryIcon = isPending
    ? RefreshCw
    : isPaymentFailure
      ? CreditCard
      : RefreshCw;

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
    <main className="grid min-h-screen place-items-center bg-[#101010] px-4 py-12 text-white sm:px-6">
      <div className="w-full max-w-xl">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-200">
            <Sparkles className="size-4" />
          </div>
          <div>
            <p className="text-xs font-semibold tracking-[0.18em] text-white">
              SILENTRA
            </p>
            <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-400">
              {english ? 'For Barbers · Billing' : 'For Barbers · Faturação'}
            </p>
          </div>
        </div>

        <section
          aria-live="polite"
          className={`rounded-[2rem] border bg-[#191919] p-7 shadow-none sm:p-10 ${
            isPending ? 'border-amber-300/20' : 'border-red-400/15'
          }`}
        >
          <div
            className={`flex size-14 items-center justify-center rounded-2xl border ${
              isPending
                ? 'border-amber-300/20 bg-amber-300/10 text-amber-200'
                : 'border-red-400/20 bg-red-400/10 text-red-200'
            }`}
          >
            <StatusIcon className="size-7" />
          </div>

          <p
            className={`mt-6 text-[11px] font-semibold uppercase tracking-[0.22em] ${
              isPending ? 'text-amber-200/80' : 'text-red-300/80'
            }`}
          >
            {copy.eyebrow}
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-white sm:text-4xl">
            {copy.title}
          </h1>
          <p className="mt-4 text-sm leading-7 text-zinc-400">
            {copy.description}
          </p>

          <div className="mt-7 rounded-2xl border border-white/8 bg-[#151515] p-4 text-sm leading-6 text-zinc-400">
            {copy.detail}
          </div>

          <div className="mt-7 flex flex-col gap-2 sm:flex-row">
            <Link
              href={primaryHref}
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-300"
            >
              <PrimaryIcon className="size-4" />
              {copy.primary}
            </Link>
            <Link
              href="/dashboard/billing"
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#202020] px-5 text-sm font-semibold text-zinc-100 transition hover:bg-[#292929]"
            >
              <ArrowLeft className="size-4" />
              {english ? 'Open billing' : 'Abrir faturação'}
            </Link>
          </div>
        </section>

        <p className="mt-5 text-center text-[11px] tracking-wide text-zinc-400">
          SILENTRA FOR BARBERS · SECURE BILLING
        </p>
      </div>
    </main>
  );
}
