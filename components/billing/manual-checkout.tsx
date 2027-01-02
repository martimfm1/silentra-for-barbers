'use client';

import { type FormEvent, type ReactNode, useState } from 'react';
import type { ManualPricingQuote } from '@/lib/billing/manual-promotions';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';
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

const COPY = {
  pro: {
    name: 'Barbers Pro',
    features: [
      'Até 5 profissionais e gestão de equipa',
      'Ficha de cliente avançada, fidelização e lista de espera',
      'Lembretes, follow-ups e automações de email',
      'Analytics, relatórios avançados e pré-pagamento MB WAY',
      'Controlo de visibilidade no diretório',
    ],
  },
  team: {
    name: 'Barbers Equipa',
    features: [
      'Até 10 profissionais e gestão de equipa',
      'Comissões da equipa',
      'Ponto de venda, caixa e gestão de stock',
      'Tudo do plano Pro, incluindo lista de espera',
    ],
  },
  enterprise: {
    name: 'Barbers Enterprise',
    features: [
      'Profissionais e localizações ilimitados',
      'Tudo do plano Equipa, incluindo caixa, stock e comissões',
      'Painel global, permissões e relatórios por localização',
      'Landing page e endereço público Silentra incluídos',
      'Site próprio com ativação única de 50 €',
    ],
  },
} as const;

const COPY_EN = {
  pro: {
    name: 'Barbers Pro',
    features: [
      'Up to 5 professionals and team management',
      'Advanced customer records, loyalty and waitlist',
      'Reminders, follow-ups and email automations',
      'Analytics, advanced reports and manual MB WAY prepayment',
      'Directory visibility controls',
    ],
  },
  team: {
    name: 'Barbers Team',
    features: [
      'Up to 10 professionals and team management',
      'Team commissions',
      'Point of sale, cash register and stock management',
      'Everything in Pro, including the waitlist',
    ],
  },
  enterprise: {
    name: 'Barbers Enterprise',
    features: [
      'Unlimited professionals and locations',
      'Everything in Team, including sales, stock and commissions',
      'Global dashboard, permissions and reports by location',
      'Landing page and public Silentra address included',
      'Custom website with a one-time €50 setup fee',
    ],
  },
} as const;

type Plan = keyof typeof COPY;

const countries = [
  ['PT', 'Portugal'],
  ['ES', 'Espanha'],
  ['FR', 'França'],
  ['DE', 'Alemanha'],
  ['GB', 'Reino Unido'],
  ['BR', 'Brasil'],
  ['AO', 'Angola'],
  ['CH', 'Suíça'],
  ['US', 'Estados Unidos'],
] as const;

function Field({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="flex min-h-10 items-center text-base font-medium">
        {label}
        {required ? (
          <span aria-hidden="true" className="ml-1 text-[var(--color-primary)]">
            *
          </span>
        ) : null}
      </span>
      {children}
      {hint ? (
        <span className="mt-2 block text-sm leading-relaxed text-[var(--text-secondary)]">
          {hint}
        </span>
      ) : null}
    </label>
  );
}

function FormSection({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className="border-t border-[var(--border-subtle)] py-10"
    >
      <h2 className="text-2xl font-semibold tracking-[-0.04em]">{title}</h2>
      <p className="mt-2 text-base leading-relaxed text-[var(--text-secondary)]">
        {intro}
      </p>
      <div className="mt-6">{children}</div>
    </section>
  );
}

const inputClass = accountSelect;

function formatMoney(amount: number, currency = 'EUR', locale = 'pt-PT') {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(amount);
}

export function ManualCheckout({
  checkoutToken,
  plan,
  interval,
  initialPricing,
  campaignCodeAvailable = false,
}: {
  checkoutToken: string;
  plan: Plan;
  interval: 'month' | 'year';
  initialPricing: ManualPricingQuote;
  campaignCodeAvailable?: boolean;
}) {
  const router = useRouter();
  const { locale } = useLanguage();
  const english = locale === 'en';
  const copy = english ? COPY_EN[plan] : COPY[plan];
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [country, setCountry] = useState('PT');
  const [pricing, setPricing] = useState(initialPricing);
  const [promotionCode, setPromotionCode] = useState('');
  const [appliedPromotionCode, setAppliedPromotionCode] = useState<
    string | null
  >(null);
  const [promotionLoading, setPromotionLoading] = useState(false);
  const [promotionError, setPromotionError] = useState<string | null>(null);
  const [promotionMessage, setPromotionMessage] = useState<string | null>(null);
  const [form, setForm] = useState({
    billingName: '',
    taxId: '',
    billingEmail: '',
    phone: '',
    addressLine1: '',
    addressLine2: '',
    postalCode: '',
    city: '',
    website: '',
    businessType: '',
    locationCount: '',
    teamSize: '',
    customerMessage: '',
  });

  const set = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  async function applyPromotion() {
    const code = promotionCode.trim();
    setPromotionError(null);
    setPromotionMessage(null);

    if (!code) {
      setPricing(initialPricing);
      setAppliedPromotionCode(null);
      setPromotionCode('');
      return;
    }

    setPromotionLoading(true);
    try {
      const response = await fetch('/api/billing/manual-promotion', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        cache: 'no-store',
        body: JSON.stringify({ checkoutToken, promotionCode: code }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body?.pricing) {
        throw new Error(
          typeof body?.error === 'string'
            ? body.error
            : english
              ? 'Could not validate the promo code.'
              : english
                ? 'Could not validate the promo code.'
                : 'Não foi possível validar o código promocional.',
        );
      }

      const quote = body.pricing as ManualPricingQuote;
      setPricing(quote);
      setAppliedPromotionCode(quote.promotionCode);
      setPromotionCode(quote.promotionCode ?? '');
      setPromotionMessage(
        quote.discountAmount > 0
          ? english
            ? `Code ${quote.promotionCode} applied: ${quote.discountDescription}.`
            : `Código ${quote.promotionCode} aplicado: ${quote.discountDescription}.`
          : english
            ? 'This code does not change the plan price.'
            : 'Este código não altera o preço do plano.',
      );
    } catch (err) {
      setPricing(initialPricing);
      setAppliedPromotionCode(null);
      setPromotionError(
        err instanceof Error
          ? err.message
          : 'Não foi possível validar o código promocional.',
      );
    } finally {
      setPromotionLoading(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (
      promotionCode.trim() &&
      promotionCode.trim().toUpperCase() !== appliedPromotionCode
    ) {
      setError(
        english
          ? 'Apply the promo code or clear the field before continuing.'
          : 'Aplica o código promocional ou limpa o campo antes de continuar.',
      );
      return;
    }
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch('/api/billing/manual-checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        cache: 'no-store',
        body: JSON.stringify({
          checkoutToken,
          promotionCode: appliedPromotionCode,
          details: { ...form, country },
        }),
      });

      const body = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          typeof body?.error === 'string'
            ? body.error
            : english
              ? 'Could not submit the request.'
              : 'Não foi possível enviar o pedido.',
        );

      router.replace(body.redirectUrl || '/dashboard/billing?manual=pending');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : english
            ? 'Could not submit the request.'
            : 'Não foi possível enviar o pedido.',
      );
      setSubmitting(false);
    }
  }

  const money = (amount: number) =>
    formatMoney(amount, 'EUR', english ? 'en-GB' : 'pt-PT');
  const period =
    interval === 'year'
      ? english
        ? 'year'
        : 'ano'
      : english
        ? 'month'
        : 'mês';

  return (
    <div>
      <Link
        href="/plans"
        className={'inline-flex min-h-11 items-center ' + publicLink}
      >
        {english ? 'Back to plans' : 'Voltar aos planos'}
      </Link>
      <h1 className="mt-6 max-w-4xl text-balance text-[clamp(2.5rem,7vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.055em]">
        {english
          ? 'Tell us how to bill your barbershop'
          : 'Diz-nos como faturar a tua barbearia'}
      </h1>
      <p className="mt-6 max-w-2xl text-pretty text-lg leading-relaxed text-[var(--text-secondary)]">
        {english
          ? 'Fill in these details once. We will review your request and email you payment instructions or a payment link.'
          : 'Preenche estes dados uma única vez. Depois analisamos o pedido e enviamos-te por email as instruções ou o link de pagamento.'}
      </p>

      <div className="mt-12 grid gap-12 lg:mt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:gap-16">
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <LightPanel>
            <h2 className="text-2xl font-semibold tracking-[-0.04em]">
              {copy.name}
            </h2>
            <p className="mt-1 text-base text-[#5C5C5C]">
              {interval === 'year'
                ? english
                  ? 'Annual billing'
                  : 'Faturação anual'
                : english
                  ? 'Monthly billing'
                  : 'Faturação mensal'}
            </p>
            <div aria-live="polite" className="mt-8">
              {pricing.discountAmount > 0 ? (
                <p className="text-lg text-[#5C5C5C] line-through">
                  {money(pricing.originalPrice)}
                </p>
              ) : null}
              <p className="flex flex-wrap items-baseline gap-x-3">
                <span className="text-[clamp(3rem,6vw,4.5rem)] font-semibold leading-none tracking-[-0.06em]">
                  {money(pricing.finalPrice)}
                </span>
                <span className="text-lg text-[#5C5C5C]">/ {period}</span>
              </p>
            </div>

            {campaignCodeAvailable && !appliedPromotionCode ? (
              <div className="mt-8 border-t border-[#D4D4D4] pt-6">
                <p className="text-lg font-semibold tracking-[-0.02em]">
                  {english
                    ? 'New Year 2027 offer: code NEW2027'
                    : 'Campanha Ano Novo 2027: código NEW2027'}
                </p>
                <p className="mt-2 text-base leading-relaxed text-[#5C5C5C]">
                  {english
                    ? 'Enter NEW2027 in the promo code field to unlock €4.95/month for the first 3 paid months, then €9.90/month. New customers only; payments and renewals are confirmed manually.'
                    : 'Introduz NEW2027 no campo de código promocional para ativar 4,95 €/mês nos primeiros 3 pagamentos e depois 9,90 €/mês. Exclusivo para novos clientes; os pagamentos e renovações são confirmados manualmente.'}
                </p>
              </div>
            ) : null}
            {interval === 'year' ? (
              <p className="mt-8 border-t border-[#D4D4D4] pt-6 text-base leading-relaxed text-[#5C5C5C]">
                {english
                  ? 'The annual amount is paid upfront and covers 12 months. If this is a renewal, the new period starts when the current one ends. There is no automatic renewal or charge.'
                  : 'O valor anual é pago antecipadamente e cobre 12 meses. Se for uma renovação, o novo período começa quando terminar o atual. Não existe renovação nem cobrança automática.'}
              </p>
            ) : null}

            <ul className="mt-8 divide-y divide-[#D4D4D4] border-t border-[#D4D4D4]">
              {copy.features.map((feature) => (
                <li key={feature} className="py-3 text-base leading-snug">
                  {feature}
                </li>
              ))}
            </ul>
          </LightPanel>
        </aside>

        <form onSubmit={submit} className="min-w-0">
          <FormSection
            title={english ? 'Barbershop details' : 'Dados da barbearia'}
            intro={
              english
                ? 'Information to help prepare your subscription.'
                : 'Informação que ajuda a preparar a subscrição.'
            }
          >
            <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
              <Field
                label={
                  english
                    ? 'Company / barbershop name'
                    : 'Nome da empresa / barbearia'
                }
                required
              >
                <input
                  className={inputClass}
                  required
                  maxLength={160}
                  value={form.billingName}
                  onChange={(e) => set('billingName', e.target.value)}
                  placeholder={
                    english
                      ? 'e.g. Central Barbershop'
                      : 'Ex.: Barbearia Central'
                  }
                  autoComplete="organization"
                />
              </Field>
              <Field
                label="NIF / VAT ID"
                hint={
                  english
                    ? 'Optional, but recommended for invoicing.'
                    : 'Opcional, mas recomendado para faturação.'
                }
              >
                <input
                  className={inputClass}
                  maxLength={40}
                  value={form.taxId}
                  onChange={(e) => set('taxId', e.target.value)}
                  placeholder={
                    english ? 'e.g. PT123456789' : 'Ex.: PT123456789'
                  }
                  autoComplete="tax-id"
                />
              </Field>
              <Field label={english ? 'Business type' : 'Tipo de negócio'}>
                <select
                  className={inputClass}
                  value={form.businessType}
                  onChange={(e) => set('businessType', e.target.value)}
                >
                  <option value="">{english ? 'Select' : 'Selecionar'}</option>
                  <option value="barbershop">
                    {english ? 'Barbershop' : 'Barbearia'}
                  </option>
                  <option value="salon">{english ? 'Salon' : 'Salão'}</option>
                  <option value="barbershop_salon">
                    {english ? 'Barbershop + salon' : 'Barbearia + salão'}
                  </option>
                  <option value="other">{english ? 'Other' : 'Outro'}</option>
                </select>
              </Field>
              <Field label="Website" hint={english ? 'Optional.' : 'Opcional.'}>
                <input
                  className={inputClass}
                  type="url"
                  maxLength={300}
                  value={form.website}
                  onChange={(e) => set('website', e.target.value)}
                  placeholder="https://..."
                  autoComplete="url"
                />
              </Field>
              <Field
                label={
                  english ? 'Number of locations' : 'Número de localizações'
                }
                hint={
                  english
                    ? 'Helps us understand your plan needs.'
                    : 'Ajuda-nos a enquadrar o plano.'
                }
              >
                <input
                  className={inputClass}
                  type="number"
                  min={1}
                  max={10000}
                  value={form.locationCount}
                  onChange={(e) => set('locationCount', e.target.value)}
                  placeholder="1"
                  inputMode="numeric"
                />
              </Field>
              <Field
                label={english ? 'Team size' : 'Elementos da equipa'}
                hint={english ? 'Approximate.' : 'Aproximado.'}
              >
                <input
                  className={inputClass}
                  type="number"
                  min={1}
                  max={100000}
                  value={form.teamSize}
                  onChange={(e) => set('teamSize', e.target.value)}
                  placeholder="5"
                  inputMode="numeric"
                />
              </Field>
            </div>
          </FormSection>

          <FormSection
            title={english ? 'Billing details' : 'Dados de faturação'}
            intro={
              english
                ? 'Where billing should be associated.'
                : 'Onde devemos associar a faturação.'
            }
          >
            <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
              <Field
                label={english ? 'Billing email' : 'Email de faturação'}
                required
              >
                <input
                  className={inputClass}
                  required
                  type="email"
                  maxLength={254}
                  value={form.billingEmail}
                  onChange={(e) => set('billingEmail', e.target.value)}
                  placeholder={
                    english ? 'billing@company.com' : 'faturacao@empresa.pt'
                  }
                  autoComplete="email"
                />
              </Field>
              <Field label={english ? 'Phone number' : 'Telefone'} required>
                <input
                  className={inputClass}
                  required
                  type="tel"
                  maxLength={40}
                  value={form.phone}
                  onChange={(e) => set('phone', e.target.value)}
                  placeholder="+351 912 345 678"
                  autoComplete="tel"
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label={english ? 'Address' : 'Morada'} required>
                  <input
                    className={inputClass}
                    required
                    maxLength={200}
                    value={form.addressLine1}
                    onChange={(e) => set('addressLine1', e.target.value)}
                    placeholder={
                      english
                        ? 'Street, number and unit'
                        : 'Rua, número e complemento'
                    }
                    autoComplete="street-address"
                  />
                </Field>
              </div>
              <Field label={english ? 'Address line 2' : 'Complemento'}>
                <input
                  className={inputClass}
                  maxLength={200}
                  value={form.addressLine2}
                  onChange={(e) => set('addressLine2', e.target.value)}
                  placeholder={
                    english ? 'Floor, unit, etc.' : 'Andar, porta, etc.'
                  }
                  autoComplete="address-line2"
                />
              </Field>
              <Field label={english ? 'Postal code' : 'Código postal'} required>
                <input
                  className={inputClass}
                  required
                  maxLength={30}
                  value={form.postalCode}
                  onChange={(e) => set('postalCode', e.target.value)}
                  placeholder="4000-000"
                  autoComplete="postal-code"
                />
              </Field>
              <Field label={english ? 'City' : 'Cidade'} required>
                <input
                  className={inputClass}
                  required
                  maxLength={100}
                  value={form.city}
                  onChange={(e) => set('city', e.target.value)}
                  placeholder="Porto"
                  autoComplete="address-level2"
                />
              </Field>
              <Field label={english ? 'Country' : 'País'} required>
                <select
                  className={inputClass}
                  required
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                >
                  {countries.map(([code, name]) => (
                    <option key={code} value={code}>
                      {english
                        ? ({
                            PT: 'Portugal',
                            ES: 'Spain',
                            FR: 'France',
                            DE: 'Germany',
                            GB: 'United Kingdom',
                            BR: 'Brazil',
                            AO: 'Angola',
                            CH: 'Switzerland',
                            US: 'United States',
                          }[code] ?? name)
                        : name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </FormSection>

          <FormSection
            title={english ? 'Promo code' : 'Código promocional'}
            intro={
              english
                ? 'Enter a valid code to update the total.'
                : 'Introduz um código válido para atualizar o total.'
            }
          >
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                className={inputClass}
                value={promotionCode}
                maxLength={100}
                autoCapitalize="characters"
                autoComplete="off"
                aria-label={english ? 'Promo code' : 'Código promocional'}
                placeholder={
                  campaignCodeAvailable
                    ? 'NEW2027'
                    : english
                      ? 'e.g. WELCOME10'
                      : 'Ex.: WELCOME10'
                }
                onChange={(event) => {
                  const value = event.target.value;
                  setPromotionCode(value);
                  setPromotionError(null);
                  setPromotionMessage(null);
                  if (appliedPromotionCode) {
                    setAppliedPromotionCode(null);
                    setPricing(initialPricing);
                  }
                }}
              />
              <button
                type="button"
                onClick={() => void applyPromotion()}
                disabled={promotionLoading || submitting}
                className={
                  publicOutline +
                  ' !min-h-14 shrink-0 disabled:cursor-wait disabled:opacity-60'
                }
              >
                {promotionLoading
                  ? english
                    ? 'Validating'
                    : 'A validar'
                  : english
                    ? 'Apply code'
                    : 'Aplicar código'}
              </button>
            </div>
            {promotionError ? (
              <div className="mt-4">
                <AccountNotice tone="error">{promotionError}</AccountNotice>
              </div>
            ) : null}
            {promotionMessage ? (
              <div className="mt-4">
                <AccountNotice tone="success">{promotionMessage}</AccountNotice>
              </div>
            ) : null}
            {pricing.discountAmount > 0 ? (
              <p className="mt-4 flex items-baseline justify-between gap-3 text-base">
                <span className="text-[var(--text-secondary)]">
                  {english ? 'Discount applied' : 'Desconto aplicado'}
                </span>
                <span className="text-lg font-semibold">
                  −{money(pricing.discountAmount)}
                </span>
              </p>
            ) : null}
          </FormSection>

          <FormSection
            title={english ? 'Additional information' : 'Informação adicional'}
            intro={
              english
                ? 'Optional. Share any useful context with the team.'
                : 'Opcional. Deixa qualquer contexto útil para a equipa.'
            }
          >
            <textarea
              aria-label={
                english ? 'Additional information' : 'Informação adicional'
              }
              className={inputClass + ' min-h-32 resize-y py-3.5'}
              maxLength={2000}
              value={form.customerMessage}
              onChange={(e) => set('customerMessage', e.target.value)}
              placeholder={
                english
                  ? 'e.g. We have two locations and need company invoicing'
                  : 'Ex.: temos duas localizações e precisamos de faturação para a empresa'
              }
            />
          </FormSection>

          <div className="border-t border-[var(--border-subtle)] pt-10">
            {error ? (
              <div className="mb-6">
                <AccountNotice tone="error">{error}</AccountNotice>
              </div>
            ) : null}
            <h2 className="text-2xl font-semibold tracking-[-0.04em]">
              {english ? 'What happens next?' : 'O que acontece depois?'}
            </h2>
            <p className="mt-2 text-base leading-relaxed text-[var(--text-secondary)]">
              {english
                ? 'We receive your request, validate the details and send a payment link or instructions to the email you provided.'
                : 'Recebemos o teu pedido, validamos os dados e a equipa envia o link ou as instruções de pagamento para o email indicado.'}
            </p>
            <Button
              type="submit"
              disabled={submitting}
              className={'mt-6 ' + accountSubmit}
            >
              {submitting
                ? english
                  ? 'Sending request'
                  : 'A enviar pedido'
                : english
                  ? 'Submit subscription request'
                  : 'Enviar pedido de subscrição'}
            </Button>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
              {english
                ? 'By submitting, you confirm the details are accurate and may be used to process your subscription.'
                : 'Ao enviar, confirmas que os dados fornecidos são corretos e podem ser usados para processar a tua subscrição.'}{' '}
              {english
                ? 'Payment, renewal and refund rules are in the'
                : 'As regras de pagamento, renovação e reembolso estão na'}{' '}
              <Link
                href="/billing-policy"
                target="_blank"
                className="text-[var(--text-primary)] underline underline-offset-4"
              >
                {english ? 'Billing Policy' : 'Política de Faturação'}
              </Link>{' '}
              {english ? 'and the' : 'e nos'}{' '}
              <Link
                href="/terms"
                target="_blank"
                className="text-[var(--text-primary)] underline underline-offset-4"
              >
                {english ? 'Terms' : 'Termos'}
              </Link>
              .
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
