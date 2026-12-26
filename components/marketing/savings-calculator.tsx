'use client';

import { useMemo, useState } from 'react';
import { useAnimePulse } from '@/hooks/use-anime-pulse';
import { Calculator, TrendingDown } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

const PRO_MONTHLY_PRICE = 9.9;

export function SavingsCalculator() {
  const { locale } = useLanguage();
  const pt = locale === 'pt';
  const [currentMonthlyCost, setCurrentMonthlyCost] = useState('');
  const comparison = useMemo(() => {
    const normalizedCost = currentMonthlyCost.trim().replace(',', '.');
    const hasValidDecimalFormat =
      /^\d*(?:\.\d{0,2})?$/.test(normalizedCost) &&
      /\d/.test(normalizedCost) &&
      !normalizedCost.endsWith('.');
    const current = Number(normalizedCost);

    if (
      !hasValidDecimalFormat ||
      !Number.isFinite(current) ||
      current < 0 ||
      current > 100000
    )
      return null;

    const monthly = current - PRO_MONTHLY_PRICE;
    return { monthly, yearly: monthly * 12 };
  }, [currentMonthlyCost]);
  const currency = (value: number) =>
    new Intl.NumberFormat(pt ? 'pt-PT' : 'en-IE', {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 2,
    }).format(value);
  const monthlySavingsRef = useAnimePulse<HTMLSpanElement>(
    comparison?.monthly ?? 'empty',
  );
  const yearlySavingsRef = useAnimePulse<HTMLSpanElement>(
    comparison?.yearly ?? 'empty',
  );

  return (
    <section
      id="calculadora-poupanca"
      className="mx-auto max-w-7xl scroll-mt-24 px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
      aria-labelledby="savings-calculator-title"
    >
      <div className="silentra-section-block relative grid gap-8 overflow-hidden rounded-[1.5rem] bg-[var(--bg-surface)] p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:items-center lg:p-10">
        <div>
          <div className="flex size-11 items-center justify-center rounded-xl border border-[color-mix(in_srgb,var(--color-primary)_20%,transparent)] bg-[color-mix(in_srgb,var(--color-primary)_10%,transparent)] text-[var(--color-light)]">
            <Calculator className="size-5" />
          </div>
          <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--color-light)]/75">
            {pt ? 'Faz as contas' : 'Run the numbers'}
          </p>
          <h2
            id="savings-calculator-title"
            className="mt-2 max-w-xl text-3xl font-semibold tracking-[-0.05em] text-[var(--text-primary)] sm:text-4xl"
          >
            {pt
              ? 'Quanto pagas hoje pela tua agenda?'
              : 'How much do you pay for your booking software?'}
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--text-secondary)]">
            {pt
              ? 'Introduz o valor mensal que aparece na tua fatura atual. Compara-o com o Pro da Silentra, sem estimativas escondidas.'
              : 'Enter the monthly amount on your current invoice. Compare it with Silentra Pro, with no hidden estimates.'}
          </p>
          <p className="mt-4 text-xs text-[var(--text-primary)]0">
            {pt
              ? 'O cálculo usa o valor que introduzires e o preço mensal apresentado para o Pro. Não representa uma cotação de outros fornecedores.'
              : 'The calculation uses your input and the listed Pro monthly price. It is not a quote from other providers.'}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[var(--bg-canvas)] p-5 sm:p-6">
          <label
            htmlFor="current-booking-cost"
            className="text-sm font-medium text-[var(--text-primary)]"
          >
            {pt
              ? 'Quanto pagas atualmente por mês?'
              : 'How much do you currently pay per month?'}
          </label>
          <div className="mt-2 flex items-center rounded-xl border border-white/10 bg-[color-mix(in_srgb,var(--bg-surface)_90%,transparent)] px-4 focus-within:border-[color-mix(in_srgb,var(--color-primary)_45%,transparent)]">
            <span className="text-sm text-[var(--text-primary)]0">€</span>
            <input
              id="current-booking-cost"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              maxLength={9}
              value={currentMonthlyCost}
              onChange={(event) => setCurrentMonthlyCost(event.target.value)}
              placeholder={pt ? 'Ex.: 39,90' : 'e.g. 39.90'}
              className="min-h-12 w-full bg-transparent px-3 text-lg font-semibold text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)]"
            />
            <span className="text-xs text-[var(--text-primary)]0">
              {pt ? '/ mês' : '/ month'}
            </span>
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-white/8 pt-4 text-sm">
            <span className="text-[var(--text-secondary)]">Silentra Pro</span>
            <span className="font-semibold text-[var(--text-primary)]">
              {currency(PRO_MONTHLY_PRICE)} / {pt ? 'mês' : 'month'}
            </span>
          </div>
          {comparison ? (
            <div
              className="mt-4 rounded-xl border border-[color-mix(in_srgb,var(--color-primary)_20%,transparent)] bg-[color-mix(in_srgb,var(--color-primary)_8%,transparent)] p-4"
              aria-live="polite"
            >
              {comparison.monthly > 0 ? (
                <>
                  <div className="flex items-center gap-2 text-[var(--color-light)]">
                    <TrendingDown className="size-4" />
                    <span className="text-sm font-semibold">
                      {pt ? 'Poupança estimada' : 'Estimated savings'}
                    </span>
                  </div>
                  <p className="mt-2 text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
                    <span ref={monthlySavingsRef} className="inline-block">
                      {currency(comparison.monthly)}
                    </span>
                    <span className="ml-1 text-sm font-normal text-[var(--text-secondary)]">
                      / {pt ? 'mês' : 'month'}
                    </span>
                  </p>
                  <p className="mt-1 text-sm text-[var(--color-light)]/70">
                    {pt ? 'Cerca de' : 'Around'}{' '}
                    <span ref={yearlySavingsRef} className="inline-block">
                      {currency(comparison.yearly)}
                    </span>{' '}
                    {pt ? 'por ano' : 'per year'}.
                  </p>
                </>
              ) : comparison.monthly === 0 ? (
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  {pt
                    ? 'O custo mensal é igual ao preço do Pro.'
                    : 'The monthly cost matches the Pro price.'}
                </p>
              ) : (
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  {pt
                    ? 'O valor introduzido é inferior ao preço mensal do Pro. O plano Free pode ser uma opção para começar.'
                    : 'The amount entered is below the Pro monthly price. The Free plan may be a good place to start.'}
                </p>
              )}
            </div>
          ) : (
            <p className="mt-4 text-xs leading-5 text-[var(--text-primary)]0">
              {pt
                ? 'Introduz o valor da tua fatura para veres a diferença.'
                : 'Enter your current invoice amount to see the difference.'}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
