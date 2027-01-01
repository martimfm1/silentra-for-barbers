'use client';

import { useId, useState } from 'react';

const currency = new Intl.NumberFormat('pt-PT', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

function parse(value: string, max: number): number | null {
  const clean = value.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const number = Number(clean);
  return number >= 0 && number <= max ? number : null;
}

function Field({
  label,
  unit,
  value,
  onChange,
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-base text-[var(--text-secondary)]">
        {label}
      </label>
      <div className="mt-2 flex items-baseline gap-3 border-b border-[var(--border-strong)] pb-2 focus-within:border-[var(--color-primary)]">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          maxLength={6}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="min-h-14 w-full min-w-0 bg-transparent text-4xl font-semibold tabular-nums tracking-[-0.05em] text-[var(--text-primary)] outline-none! sm:text-5xl"
        />
        <span className="shrink-0 text-base text-[var(--text-secondary)]">
          {unit}
        </span>
      </div>
    </div>
  );
}

/** Uses only what the visitor types: no sector averages. */
export function MissedCalculator() {
  const [missed, setMissed] = useState('');
  const [price, setPrice] = useState('');
  const missedPerWeek = parse(missed, 200);
  const pricePerService = parse(price, 1000);
  const monthly =
    missedPerWeek !== null && pricePerService !== null
      ? (missedPerWeek * pricePerService * 52) / 12
      : null;

  return (
    <div className="mt-8">
      <div className="grid gap-8 sm:grid-cols-2">
        <Field
          label="Faltas numa semana"
          unit="faltas"
          value={missed}
          onChange={setMissed}
        />
        <Field
          label="Preço do serviço"
          unit="€"
          value={price}
          onChange={setPrice}
        />
      </div>
      <div aria-live="polite" className="mt-8 min-h-20">
        {monthly === null ? (
          <p className="text-base leading-relaxed text-[var(--text-secondary)]">
            Preenche os dois campos para veres o valor.
          </p>
        ) : (
          <p className="text-2xl font-semibold leading-snug tracking-[-0.03em]">
            Ficam por faturar {currency.format(monthly)} por mês, ou{' '}
            {currency.format(monthly * 12)} por ano.
          </p>
        )}
      </div>
      <p className="max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
        A conta assume que nenhuma dessas horas voltou a ser ocupada. Se
        preenches algumas vagas, o valor real é menor.
      </p>
    </div>
  );
}
