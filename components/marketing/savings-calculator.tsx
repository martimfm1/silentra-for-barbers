'use client';

import { useMemo, useState } from 'react';
import { useAnimePulse } from '@/hooks/use-anime-pulse';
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
      className="scroll-mt-20 border-t border-[var(--border-subtle)]"
      aria-labelledby="savings-calculator-title"
    >
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-2 lg:gap-16 lg:px-8">
        <div>
          <h2
            id="savings-calculator-title"
            className="max-w-[16ch] text-balance text-[clamp(2rem,4.2vw,3.5rem)] font-semibold leading-[1.04] tracking-[-0.05em]"
          >
            {pt
              ? 'Quanto pagas hoje pela tua agenda?'
              : 'How much do you pay for your booking software?'}
          </h2>
          <p className="mt-6 max-w-[48ch] text-pretty text-base leading-7 text-[var(--text-secondary)]">
            {pt
              ? 'Vê o valor na tua última fatura e compara com o Pro, que custa '
              : 'Check the amount on your last invoice and compare it with Pro, which costs '}
            {currency(PRO_MONTHLY_PRICE)}
            {pt
              ? ' por mês até 5 barbeiros.'
              : ' per month for up to 5 barbers.'}
          </p>
        </div>
        <div>
          <label
            htmlFor="current-booking-cost"
            className="text-sm text-[var(--text-secondary)]"
          >
            {pt
              ? 'Quanto pagas atualmente por mês?'
              : 'How much do you currently pay per month?'}
          </label>
          <div className="mt-2 flex items-baseline gap-3 border-b border-[var(--border-strong)] pb-2 transition-colors focus-within:border-[var(--color-primary)]">
            <input
              id="current-booking-cost"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              maxLength={9}
              value={currentMonthlyCost}
              onChange={(event) => setCurrentMonthlyCost(event.target.value)}
              placeholder={pt ? '39,90' : '39.90'}
              className="min-h-16 w-full min-w-0 bg-transparent text-5xl font-semibold tracking-[-0.05em] tabular-nums text-[var(--text-primary)] outline-none! placeholder:text-white/45 sm:text-6xl"
            />
            <span className="shrink-0 text-base text-[var(--text-secondary)]">
              {pt ? '€ por mês' : '€ per month'}
            </span>
          </div>
          <div aria-live="polite" className="mt-6 min-h-[5.5rem]">
            {comparison ? (
              comparison.monthly > 0 ? (
                <>
                  <p className="text-2xl font-semibold leading-snug tracking-[-0.03em]">
                    {pt ? 'Pagarias menos ' : 'You would pay '}
                    <span
                      ref={yearlySavingsRef}
                      className="inline-block text-[var(--color-primary)]"
                    >
                      {currency(comparison.yearly)}
                    </span>
                    {pt ? ' por ano.' : ' less per year.'}
                  </p>
                  <p className="mt-1 text-base text-[var(--text-secondary)]">
                    {pt ? 'São ' : 'That is '}
                    <span ref={monthlySavingsRef} className="inline-block">
                      {currency(comparison.monthly)}
                    </span>
                    {pt ? ' por mês.' : ' per month.'}
                  </p>
                </>
              ) : (
                <p className="max-w-[44ch] text-base leading-7">
                  {comparison.monthly === 0
                    ? pt
                      ? 'O custo mensal é igual ao preço do Pro.'
                      : 'The monthly cost matches the Pro price.'
                    : pt
                      ? 'O valor introduzido é inferior ao preço mensal do Pro. O plano Free pode ser uma opção para começar.'
                      : 'The amount entered is below the Pro monthly price. The Free plan may be a good place to start.'}
                </p>
              )
            ) : (
              <p className="text-base leading-7 text-[var(--text-secondary)]">
                {pt
                  ? 'Introduz o valor da tua fatura para veres a diferença.'
                  : 'Enter your current invoice amount to see the difference.'}
              </p>
            )}
          </div>
          <p className="mt-4 max-w-[60ch] text-pretty text-sm leading-6 text-[var(--text-secondary)]">
            {pt
              ? 'O cálculo usa o valor que introduzires e o preço mensal apresentado para o Pro. Não representa uma cotação de outros fornecedores.'
              : 'The calculation uses your input and the listed Pro monthly price. It is not a quote from other providers.'}
          </p>
        </div>
      </div>
    </section>
  );
}
