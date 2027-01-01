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
  AccountNotice,
  accountSelect,
  accountSubmit,
} from '@/components/auth/account-shell';
import {
  LightPanel,
  publicLink,
  publicOutline,
} from '@/components/marketing/public-ui';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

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
      'Ficha de cliente avançada, fidelização e lista de espera',
      'Lembretes, follow-ups e automações de email',
      'Pré-pagamento MB WAY e controlo de visibilidade no diretório',
    ],
  },
  team: {
    name: 'Barbers Equipa',
    shortName: 'Equipa',
    price: '19,90 € / mês',
    description:
      'Para equipas até 10 profissionais que querem comissões, caixa e stock no mesmo sítio da agenda.',
    trial: null,
    highlights: [
      'Até 10 profissionais e gestão de equipa',
      'Comissões da equipa',
      'Ponto de venda, caixa e gestão de stock',
      'Tudo do plano Pro, incluindo lista de espera',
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
      'Tudo do plano Equipa, incluindo caixa, stock e comissões',
      'Painel global, permissões e relatórios por localização',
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
      'Advanced customer records, loyalty and waitlist',
      'Reminders, follow-ups and email automations',
      'Manual MB WAY prepayment and directory visibility controls',
    ],
  },
  team: {
    name: 'Barbers Team',
    shortName: 'Team',
    price: '€19.90 / month',
    description:
      'For teams of up to 10 professionals that want commissions, sales and stock next to the schedule.',
    trial: null,
    highlights: [
      'Up to 10 professionals and team management',
      'Team commissions',
      'Point of sale, cash register and stock management',
      'Everything in Pro, including the waitlist',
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
      'Everything in Team, including sales, stock and commissions',
      'Global dashboard, permissions and reports by location',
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
      <p
        role="status"
        className="flex items-center gap-3 border-t border-[var(--border-subtle)] pt-8 text-lg text-[var(--text-secondary)]"
      >
        <Spinner className="size-4" aria-hidden="true" />
        {english
          ? 'Loading your payment details securely'
          : 'A carregar os dados de pagamento em segurança'}
      </p>
    );
  if (checkoutState.type === 'error')
    return (
      <div className="border-t border-[var(--border-subtle)] pt-8">
        <h2 className="text-2xl font-semibold tracking-[-0.04em]">
          {english
            ? 'Could not load checkout'
            : 'Não foi possível carregar o checkout'}
        </h2>
        <div className="mt-4">
          <AccountNotice tone="error">
            {checkoutState.error.message}
          </AccountNotice>
        </div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className={'mt-6 ' + publicOutline}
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
    <form onSubmit={submit} className="min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3 pb-10">
        <div className="max-w-sm">
          <h2 className="text-2xl font-semibold tracking-[-0.04em]">
            {english ? 'Due today' : 'A pagar hoje'}
          </h2>
          <p className="mt-2 text-base leading-relaxed text-[var(--text-secondary)]">
            {isZeroTotal
              ? english
                ? 'No payment is due today. Review the recurring price and renewal terms shown in your subscription summary.'
                : 'Não há qualquer valor a pagar hoje. Confirma o preço recorrente e as condições de renovação apresentados no resumo da subscrição.'
              : english
                ? 'Includes discounts and taxes.'
                : 'Já inclui descontos e impostos.'}
          </p>
        </div>
        <p
          aria-live="polite"
          className="text-[clamp(2.75rem,6vw,4.5rem)] font-semibold leading-none tracking-[-0.06em]"
        >
          {formattedTotal}
        </p>
      </div>
      <section className="border-t border-[var(--border-subtle)] py-10">
        <h2 className="text-2xl font-semibold tracking-[-0.04em]">
          {english ? 'Billing details' : 'Dados de faturação'}
        </h2>
        <div className="mt-6">
          <BillingAddressElement />
        </div>
      </section>
      <section className="border-t border-[var(--border-subtle)] py-10">
        <h2 className="text-2xl font-semibold tracking-[-0.04em]">
          {english ? 'Payment' : 'Pagamento'}
        </h2>
        <p className="mt-2 text-base leading-relaxed text-[var(--text-secondary)]">
          {english
            ? 'Processed directly by Stripe. Silentra does not store your full card number.'
            : 'Processado diretamente pela Stripe. A Silentra não guarda o número completo do teu cartão.'}
        </p>
        <div className="mt-6">
          <PaymentElement options={{ layout: 'accordion' }} />
        </div>
      </section>
      {allowPromotionCodes ? (
        <section className="border-t border-[var(--border-subtle)] py-10">
          <h2 className="text-2xl font-semibold tracking-[-0.04em]">
            <label htmlFor="promotion-code">
              {english ? 'Promo code' : 'Código promocional'}
            </label>
          </h2>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <input
              id="promotion-code"
              value={promotionCode}
              onChange={(event) => setPromotionCode(event.target.value)}
              autoComplete="off"
              className={accountSelect + ' flex-1 disabled:opacity-60'}
              disabled={promotionApplied || submitting}
            />
            {promotionApplied ? (
              <button
                type="button"
                onClick={() => void removePromotion()}
                disabled={submitting}
                className={publicOutline + ' !min-h-14 disabled:opacity-50'}
              >
                {english ? 'Remove' : 'Remover'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void applyPromotion()}
                disabled={submitting || !promotionCode.trim()}
                className={
                  publicOutline +
                  ' !min-h-14 disabled:cursor-not-allowed disabled:opacity-50'
                }
              >
                {english ? 'Apply' : 'Aplicar'}
              </button>
            )}
          </div>
          {promotionApplied ? (
            <div className="mt-4">
              <AccountNotice tone="success">
                {english ? 'Code applied.' : 'Código aplicado.'}
              </AccountNotice>
            </div>
          ) : null}
          {promotionError ? (
            <div className="mt-4">
              <AccountNotice tone="error">{promotionError}</AccountNotice>
            </div>
          ) : null}
        </section>
      ) : null}
      <div className="border-t border-[var(--border-subtle)] pt-10">
        {paymentError ? (
          <div className="mb-6">
            <AccountNotice tone="error">{paymentError}</AccountNotice>
          </div>
        ) : null}
        <Button type="submit" disabled={submitting} className={accountSubmit}>
          {submitting
            ? english
              ? 'Confirming subscription'
              : 'A confirmar subscrição'
            : english
              ? 'Confirm subscription'
              : 'Confirmar subscrição'}
          {submitting || isZeroTotal
            ? null
            : ` ${(english ? PLAN_COPY_EN : PLAN_COPY)[plan].shortName}`}
        </Button>
        <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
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
      <div className="max-w-3xl">
        <h1 className="text-balance text-[clamp(2.5rem,7vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.055em]">
          {english
            ? 'Could not start checkout'
            : 'Não foi possível iniciar o checkout'}
        </h1>
        <div className="mt-8">
          <AccountNotice tone="error">{initializationError}</AccountNotice>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className={publicOutline}
          >
            {english ? 'Try again' : 'Tentar novamente'}
          </button>
          <Link
            href="/plans"
            className={'inline-flex min-h-11 items-center ' + publicLink}
          >
            {english ? 'Back to plans' : 'Voltar aos planos'}
          </Link>
        </div>
      </div>
    );
  if (!clientSecret || !sessionId)
    return (
      <div role="status" className="max-w-3xl">
        <h1 className="text-balance text-[clamp(2.5rem,7vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.055em]">
          {copy.name}
        </h1>
        <p className="mt-6 flex items-center gap-3 text-lg text-[var(--text-secondary)]">
          <Spinner className="size-4" aria-hidden="true" />
          {english
            ? 'Preparing secure checkout'
            : 'A preparar o checkout seguro'}
        </p>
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
              colorPrimary: '#36E6A0',
              colorBackground: '#101010',
              colorText: '#F5F5F5',
              colorTextSecondary: '#A3A3A3',
              colorDanger: '#f87171',
              borderRadius: '12px',
              fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
            },
          },
        },
      }}
    >
      <Link
        href="/plans"
        className={'inline-flex min-h-11 items-center ' + publicLink}
      >
        {english ? 'Back to plans' : 'Voltar aos planos'}
      </Link>
      <h1 className="mt-6 max-w-4xl text-balance text-[clamp(2.5rem,7vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.055em]">
        {english
          ? `Activate ${copy.shortName} in your barbershop`
          : `Ativa o ${copy.shortName} na tua barbearia`}
      </h1>
      <div className="mt-12 grid gap-12 lg:mt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:gap-16">
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <LightPanel>
            <h2 className="text-2xl font-semibold tracking-[-0.04em]">
              {copy.name}
            </h2>
            <p className="mt-2 text-base leading-relaxed text-[#5C5C5C]">
              {copy.description}
            </p>
            {copy.trial ? (
              <p className="mt-6 border-t border-[#D4D4D4] pt-6 text-base font-medium leading-relaxed">
                {copy.trial}
              </p>
            ) : null}
            <ul className="mt-6 divide-y divide-[#D4D4D4] border-t border-[#D4D4D4]">
              {copy.highlights.map((item) => (
                <li key={item} className="py-3 text-base leading-snug">
                  {item}
                </li>
              ))}
            </ul>
          </LightPanel>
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
