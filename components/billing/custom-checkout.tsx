'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';
import {
  CheckoutElementsProvider,
  BillingAddressElement,
  PaymentElement,
  useCheckout,
} from '@stripe/react-stripe-js/checkout';
import { loadStripe } from '@stripe/stripe-js';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  CreditCard,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

const stripePromise = loadStripe(
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '',
);

function readBackendError(
  body: unknown,
  fallback: string,
): { code: string | null; message: string } {
  if (typeof body !== 'object' || body === null || !('error' in body)) {
    return { code: null, message: fallback };
  }

  const error = (body as { error?: unknown }).error;

  if (typeof error === 'string') {
    return { code: null, message: error };
  }

  if (typeof error === 'object' && error !== null) {
    const code =
      'code' in error && typeof (error as { code?: unknown }).code === 'string'
        ? (error as { code: string }).code
        : null;
    const message =
      'message' in error &&
      typeof (error as { message?: unknown }).message === 'string'
        ? (error as { message: string }).message
        : fallback;

    return { code, message };
  }

  return { code: null, message: fallback };
}

const PLAN_COPY = {
  pro: {
    name: 'Barbers Pro',
    shortName: 'Pro',
    price: '9,90 € / mês',
    description:
      'Para equipas até 5 profissionais que querem aprofundar a relação com clientes e automatizar operações.',
    trial:
      '14 dias de Pro grátis para novos utilizadores elegíveis em subscrições mensais.',
    highlights: [
      'Até 5 profissionais e gestão de equipa',
      'CRM avançado, segmentos e fidelização',
      'Lembretes, follow-ups e automações de email',
      'Pré-pagamento MB WAY e controlo de visibilidade no diretório',
    ],
  },
  enterprise: {
    name: 'Barbers Enterprise',
    shortName: 'Enterprise',
    price: 'Conforme proposta aprovada',
    description:
      'Para operações com profissionais e localizações ilimitados, gestão avançada e presença online profissional.',
    trial: null,
    highlights: [
      'Profissionais e localizações ilimitados',
      'Lista de espera e recuperação automática de vagas',
      'POS, stock, comissões e relatórios empresariais',
      'Landing page e endereço público Silentra incluídos',
      'Site próprio com ativação única de 50 €',
    ],
  },
} as const;

const PLAN_COPY_EN = {
  pro: {
    name: 'Barbers Pro',
    shortName: 'Pro',
    price: '€9.90 / month',
    description:
      'For teams of up to 5 barbers that want stronger customer relationships and automated operations.',
    trial:
      '14 days of Pro free for eligible new users on monthly subscriptions.',
    highlights: [
      'Up to 5 professionals and team management',
      'Advanced CRM, segments and loyalty',
      'Reminders, follow-ups and email automations',
      'Manual MB WAY prepayment and directory visibility controls',
    ],
  },
  enterprise: {
    name: 'Barbers Enterprise',
    shortName: 'Enterprise',
    price: 'As stated in the approved proposal',
    description:
      'For operations with unlimited professionals and locations, advanced management and a professional online presence.',
    trial: null,
    highlights: [
      'Unlimited professionals and locations',
      'Waitlist and automatic cancelled-slot recovery',
      'POS, inventory, commissions and business reports',
      'Landing page and public Silentra address included',
      'Custom website with a one-time €50 setup fee',
    ],
  },
} as const;

type CheckoutFormProps = {
  plan: keyof typeof PLAN_COPY;
  allowPromotionCodes: boolean;
  checkoutToken: string;
  sessionId: string;
};

function CheckoutForm({
  plan,
  allowPromotionCodes,
  checkoutToken,
  sessionId,
}: CheckoutFormProps) {
  const router = useRouter();
  const { locale } = useLanguage();
  const english = locale === 'en';
  const checkoutState = useCheckout();
  const [promotionCode, setPromotionCode] = useState('');
  const [promotionError, setPromotionError] = useState<string | null>(null);
  const [promotionApplied, setPromotionApplied] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const checkoutErrorUrl = (
    reason: 'payment_failed' | 'confirmation_pending',
  ) => {
    const params = new URLSearchParams({
      reason,
      intent: checkoutToken,
      session_id: sessionId,
    });
    return `/checkout/error?${params.toString()}`;
  };

  const applyPromotion = async () => {
    setPromotionError(null);
    if (
      !allowPromotionCodes ||
      checkoutState.type !== 'success' ||
      !promotionCode.trim()
    )
      return;
    if (promotionCode.trim().toUpperCase() === 'TRIALPRO') {
      setPromotionError(
        english
          ? 'TRIALPRO is automatic for eligible new accounts outside the NEW2027 campaign; the offers cannot be combined.'
          : 'O TRIALPRO é automático para novas contas elegíveis fora da campanha NEW2027; as ofertas não acumulam.',
      );
      return;
    }
    const response = await checkoutState.checkout.applyPromotionCode(
      promotionCode.trim(),
    );
    if (response.type === 'error') {
      setPromotionApplied(false);
      setPromotionError(response.error.message);
      return;
    }
    setPromotionApplied(true);
    setPromotionCode('');
  };

  const removePromotion = async () => {
    setPromotionError(null);
    if (!allowPromotionCodes || checkoutState.type !== 'success') return;
    const response = await checkoutState.checkout.removePromotionCode();
    if (response.type === 'error') {
      setPromotionError(response.error.message);
      return;
    }
    setPromotionApplied(false);
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (checkoutState.type !== 'success' || submitting) return;
    setSubmitting(true);
    setPaymentError(null);
    setPromotionError(null);
    try {
      const result = await checkoutState.checkout.confirm({
        redirect: 'if_required',
      });
      if (result.type === 'error') {
        const errorType =
          'type' in result.error && typeof result.error.type === 'string'
            ? result.error.type
            : null;

        if (errorType === 'validation_error') {
          setPaymentError(
            english
              ? 'Check the required billing and payment details, then try again.'
              : 'Confirma os dados de faturação e pagamento obrigatórios e tenta novamente.',
          );
          setSubmitting(false);
          return;
        }

        router.replace(
          checkoutErrorUrl(
            errorType === 'card_error'
              ? 'payment_failed'
              : 'confirmation_pending',
          ),
        );
        return;
      }

      router.replace(
        `/checkout/success?session_id=${encodeURIComponent(sessionId)}`,
      );
    } catch {
      router.replace(checkoutErrorUrl('confirmation_pending'));
    }
  };

  if (checkoutState.type === 'loading')
    return (
      <div className="grid min-h-[540px] place-items-center rounded-2xl border border-white/8 bg-[#151515] px-6 text-center">
        <div>
          <div className="mx-auto flex size-11 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-200">
            <Sparkles className="size-5 animate-pulse" />
          </div>
          <p className="mt-4 text-sm font-semibold text-white">
            {english ? 'Preparing your checkout' : 'A preparar o teu checkout'}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            {english
              ? 'Loading your payment details securely.'
              : 'A carregar os dados de pagamento em segurança.'}
          </p>
        </div>
      </div>
    );
  if (checkoutState.type === 'error')
    return (
      <div className="rounded-2xl border border-red-400/20 bg-red-400/[0.05] p-5 sm:p-6">
        <p className="text-sm font-semibold text-red-100">
          {english
            ? 'Could not load checkout'
            : 'Não foi possível carregar o checkout'}
        </p>
        <p className="mt-1 text-sm leading-6 text-red-200/70">
          {checkoutState.error.message}
        </p>
        <button
          aria-label="Confirmar checkout"
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 inline-flex min-h-10 items-center justify-center rounded-lg border border-red-300/20 bg-red-300/5 px-4 text-sm font-semibold text-red-100 hover:bg-red-300/10"
        >
          {english ? 'Try again' : 'Tentar novamente'}
        </button>
      </div>
    );

  const totalAmount = checkoutState.checkout.total.total.minorUnitsAmount;
  const currency = checkoutState.checkout.currency.toUpperCase();
  const isZeroTotal = totalAmount === 0;
  const formattedTotal = new Intl.NumberFormat(english ? 'en-GB' : 'pt-PT', {
    style: 'currency',
    currency,
  }).format(totalAmount / 100);

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-400">
        <span className="flex size-6 items-center justify-center rounded-full bg-emerald-400 text-[10px] font-bold text-zinc-950">
          1
        </span>
        <span className="text-zinc-300">
          {english ? 'Billing' : 'Faturação'}
        </span>
        <ChevronRight className="size-3.5" />
        <span>{english ? 'Payment' : 'Pagamento'}</span>
        <ChevronRight className="size-3.5" />
        <span>{english ? 'Confirmation' : 'Confirmação'}</span>
      </div>
      <div className="rounded-2xl border border-emerald-300/15 bg-[#202020] p-4 sm:p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-300/80">
              {english ? 'Today' : 'Hoje'}
            </p>
            <p className="mt-1 text-sm font-semibold text-white">
              {english ? 'Due today' : 'A pagar hoje'}
            </p>
            <p className="mt-1 max-w-xl text-xs leading-5 text-zinc-400">
              {isZeroTotal
                ? english
                  ? 'No payment is due today. Review the recurring price and renewal terms shown in your subscription summary.'
                  : 'Não há qualquer valor a pagar hoje. Confirma o preço recorrente e as condições de renovação apresentados no resumo da subscrição.'
                : english
                  ? 'Total automatically updated to include discounts and taxes.'
                  : 'Total atualizado automaticamente com descontos e impostos.'}
            </p>
          </div>
          <p className="shrink-0 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            {formattedTotal}
          </p>
        </div>
        {isZeroTotal ? (
          <div className="mt-4 inline-flex items-center gap-2 rounded-lg border border-emerald-300/15 bg-emerald-300/5 px-3 py-2 text-xs font-medium text-emerald-200">
            <Check className="size-3.5" />
            {english ? 'No initial charge' : 'Sem cobrança inicial'}
          </div>
        ) : null}
      </div>
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#191919]">
        <div className="border-b border-white/8 px-4 py-4 sm:px-5">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-xl border border-white/10 bg-[#202020] text-zinc-300">
              <ShieldCheck className="size-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                {english ? 'Billing details' : 'Dados de faturação'}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                {english
                  ? 'Required for subscription billing.'
                  : 'Necessários para a faturação da subscrição.'}
              </p>
            </div>
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <BillingAddressElement />
        </div>
      </section>
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#191919]">
        <div className="border-b border-white/8 px-4 py-4 sm:px-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl border border-white/10 bg-[#202020] text-zinc-300">
                <CreditCard className="size-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">
                  {english ? 'Payment' : 'Pagamento'}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  {english
                    ? 'Processed directly by Stripe.'
                    : 'Processado diretamente pela Stripe.'}
                </p>
              </div>
            </div>
            <span className="hidden items-center gap-1.5 text-[11px] text-zinc-400 sm:inline-flex">
              <LockKeyhole className="size-3.5 text-emerald-300" />{' '}
              {english ? 'Secure' : 'Seguro'}
            </span>
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <PaymentElement options={{ layout: 'accordion' }} />
        </div>
      </section>
      {allowPromotionCodes ? (
        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#191919]">
          <div className="px-4 py-4 sm:px-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  {english ? 'Promo code' : 'Código promocional'}
                </h2>
                <p className="mt-1 text-xs leading-5 text-zinc-400">
                  {english
                    ? 'Have a code? Apply it before confirming your subscription.'
                    : 'Tens um código? Aplica-o antes de confirmar a subscrição.'}
                </p>
              </div>
              {promotionApplied ? (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-300/15 bg-emerald-300/5 px-2.5 py-1 text-[11px] font-semibold text-emerald-200">
                  <Check className="size-3" />
                  {english ? 'Applied' : 'Aplicado'}
                </span>
              ) : null}
            </div>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <label className="sr-only" htmlFor="promotion-code">
                {english ? 'Promo code' : 'Código promocional'}
              </label>
              <input
                id="promotion-code"
                value={promotionCode}
                onChange={(event) => setPromotionCode(event.target.value)}
                placeholder={english ? 'e.g. SILENTRA20' : 'Ex.: SILENTRA20'}
                autoComplete="off"
                className="min-h-11 flex-1 rounded-xl border border-white/10 bg-[#202020] px-3.5 text-sm text-white outline-none placeholder:text-zinc-400 transition focus:border-emerald-300/30 focus:ring-2 focus:ring-emerald-300/10 disabled:opacity-60"
                disabled={promotionApplied || submitting}
              />
              {promotionApplied ? (
                <button
                  type="button"
                  onClick={() => void removePromotion()}
                  disabled={submitting}
                  className="min-h-11 rounded-xl border border-white/10 bg-[#202020] px-4 text-sm font-semibold text-zinc-200 transition hover:bg-[#292929] disabled:opacity-50"
                >
                  {english ? 'Remove' : 'Remover'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void applyPromotion()}
                  disabled={submitting || !promotionCode.trim()}
                  className="min-h-11 rounded-xl border border-white/10 bg-[#202020] px-4 text-sm font-semibold text-zinc-100 transition hover:bg-[#292929] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {english ? 'Apply' : 'Aplicar'}
                </button>
              )}
            </div>
            {promotionError ? (
              <p role="alert" className="mt-2 text-xs leading-5 text-red-300">
                {promotionError}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}
      <div className="rounded-xl border border-white/8 bg-[#151515] p-4 text-xs leading-5 text-zinc-400">
        <div className="flex gap-3">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-300" />
          <p>
            {english
              ? 'Payment details are processed directly by Stripe. Silentra does not store your full card number.'
              : 'Os dados de pagamento são processados diretamente pela Stripe. A Silentra não guarda o número completo do teu cartão.'}
          </p>
        </div>
      </div>
      {paymentError ? (
        <p
          role="alert"
          className="rounded-xl border border-red-400/20 bg-red-400/[0.05] px-4 py-3 text-sm leading-6 text-red-200"
        >
          {paymentError}
        </p>
      ) : null}
      <div className="sticky bottom-0 z-10 -mx-4 border-t border-white/8 bg-[#101010] px-4 py-3  sm:static sm:m-0 sm:border-0 sm:bg-transparent sm:p-0 sm:pt-1">
        <button
          aria-label={
            submitting
              ? english
                ? 'Confirming subscription'
                : 'A confirmar subscrição'
              : english
                ? 'Subscribe'
                : 'Subscrever'
          }
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 text-sm font-semibold text-zinc-950 shadow-[0_10px_35px_rgba(52,211,153,0.12)] transition hover:-translate-y-0.5 hover:bg-emerald-300 active:translate-y-0 disabled:cursor-wait disabled:opacity-60"
        >
          <LockKeyhole className="size-4" />
          {submitting
            ? english
              ? 'Confirming subscription…'
              : 'A confirmar subscrição…'
            : isZeroTotal
              ? english
                ? 'Confirm subscription'
                : 'Confirmar subscrição'
              : plan === 'pro'
                ? english
                  ? 'Confirm and subscribe to Pro'
                  : 'Confirmar e subscrever Pro'
                : english
                  ? 'Confirm and subscribe to Enterprise'
                  : 'Confirmar e subscrever Enterprise'}
        </button>
        <p className="mt-2 text-center text-[11px] leading-5 text-zinc-400">
          {english
            ? 'By confirming, you agree to the recurring charges applicable to the selected plan.'
            : 'Ao confirmar, aceitas a cobrança recorrente aplicável ao plano selecionado.'}
        </p>
      </div>
    </form>
  );
}

export function CustomCheckout({
  checkoutToken,
  plan,
}: {
  checkoutToken: string;
  plan: keyof typeof PLAN_COPY;
}) {
  const { locale } = useLanguage();
  const english = locale === 'en';
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [allowPromotionCodes, setAllowPromotionCodes] = useState(false);
  const [initializationError, setInitializationError] = useState<string | null>(
    null,
  );
  const initializedKey = useRef<string | null>(null);
  const checkoutAttemptIdRef = useRef<string | null>(null);
  const englishRef = useRef(english);

  useEffect(() => {
    englishRef.current = english;
  }, [english]);

  useEffect(() => {
    if (!checkoutToken || initializedKey.current === checkoutToken) return;
    initializedKey.current = checkoutToken;
    checkoutAttemptIdRef.current = crypto.randomUUID();
    const checkoutAttemptId = checkoutAttemptIdRef.current;
    let cancelled = false;
    const initialize = async () => {
      try {
        setInitializationError(null);
        const response = await fetch('/api/stripe/embedded-checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ checkoutToken, checkoutAttemptId }),
          cache: 'no-store',
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) {
          const backendError = readBackendError(
            body,
            englishRef.current
              ? 'Could not start checkout.'
              : 'Não foi possível iniciar o checkout.',
          );
          const error = new Error(backendError.message) as Error & {
            code?: string | null;
          };
          error.code = backendError.code;
          throw error;
        }
        if (
          typeof body.clientSecret !== 'string' ||
          typeof body.sessionId !== 'string' ||
          !body.clientSecret ||
          !body.sessionId
        ) {
          throw new Error(
            englishRef.current
              ? 'Stripe did not return a valid checkout session.'
              : 'O Stripe não devolveu uma sessão de checkout válida.',
          );
        }
        if (!cancelled) {
          setAllowPromotionCodes(body.allowPromotionCodes === true);
          setSessionId(body.sessionId);
          setClientSecret(body.clientSecret);
        }
      } catch (error) {
        if (!cancelled) {
          initializedKey.current = null;
          checkoutAttemptIdRef.current = null;
          setInitializationError(
            error instanceof Error
              ? error.message
              : englishRef.current
                ? 'Could not start checkout.'
                : 'Não foi possível iniciar o checkout.',
          );
        }
      }
    };
    void initialize();
    return () => {
      cancelled = true;
    };
  }, [checkoutToken]);

  const copy = english ? PLAN_COPY_EN[plan] : PLAN_COPY[plan];
  if (initializationError)
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-red-400/20 bg-red-400/[0.04] p-6">
        <p className="text-sm font-semibold text-red-100">
          {english
            ? 'Could not start checkout'
            : 'Não foi possível iniciar o checkout'}
        </p>
        <p className="mt-1 text-sm leading-6 text-red-200/70">
          {initializationError}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-5 inline-flex min-h-10 items-center justify-center rounded-lg border border-red-300/20 bg-red-300/5 px-4 text-sm font-semibold text-red-100 hover:bg-red-300/10"
        >
          {english ? 'Try again' : 'Tentar novamente'}
        </button>
      </div>
    );
  if (!clientSecret || !sessionId)
    return (
      <div className="mx-auto grid min-h-[540px] max-w-6xl place-items-center rounded-2xl border border-white/8 bg-[#191919] px-6 text-center">
        <div>
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-200">
            <Sparkles className="size-5 animate-pulse" />
          </div>
          <p className="mt-4 text-sm font-semibold text-white">
            {english
              ? 'Preparing secure checkout…'
              : 'A preparar o checkout seguro…'}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            {english
              ? 'We are creating a secure session for your plan.'
              : 'Estamos a criar uma sessão segura para o teu plano.'}
          </p>
        </div>
      </div>
    );

  return (
    <CheckoutElementsProvider
      stripe={stripePromise}
      options={{
        clientSecret,
        elementsOptions: {
          loader: 'auto',
          appearance: {
            theme: 'night',
            variables: {
              colorPrimary: '#34d399',
              colorBackground: '#09090b',
              colorText: '#f4f4f5',
              colorTextSecondary: '#a1a1aa',
              colorDanger: '#f87171',
              borderRadius: '12px',
              fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
            },
          },
        },
      }}
    >
      <div className="mx-auto grid max-w-6xl gap-5 lg:grid-cols-[0.78fr_1.22fr]">
        <aside className="rounded-2xl border border-white/10 bg-[#191919] p-5 shadow-[0_24px_90px_rgba(0,0,0,0.28)] sm:p-7 lg:sticky lg:top-6 lg:h-fit">
          <div className="flex size-10 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-200">
            <Sparkles className="size-4" />
          </div>
          <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-300/80">
            {english ? 'Silentra checkout' : 'Checkout Silentra'}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.05em] text-white">
            {copy.name}
          </h1>
          <p className="mt-3 text-sm leading-6 text-zinc-400">
            {copy.description}
          </p>
          {copy.trial ? (
            <div className="mt-5 rounded-xl border border-emerald-400/15 bg-emerald-400/[0.05] p-4">
              <p className="text-xs font-semibold text-emerald-200">
                {copy.trial}
              </p>
            </div>
          ) : null}
          <div className="mt-6 space-y-3 border-t border-white/8 pt-5">
            {copy.highlights.map((item) => (
              <div
                key={item}
                className="flex items-center gap-2 text-sm text-zinc-300"
              >
                <Check className="size-4 text-emerald-300" />
                {item}
              </div>
            ))}
          </div>
          <Link
            href="/plans"
            className="mt-7 inline-flex min-h-10 items-center gap-2 text-xs font-semibold text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="size-3.5" />
            {english ? 'Back to plans' : 'Voltar aos planos'}
          </Link>
        </aside>
        <div className="min-w-0">
          <CheckoutForm
            plan={plan}
            allowPromotionCodes={allowPromotionCodes}
            checkoutToken={checkoutToken}
            sessionId={sessionId}
          />
        </div>
      </div>
    </CheckoutElementsProvider>
  );
}
