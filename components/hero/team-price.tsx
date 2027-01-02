'use client';

import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';

const PRO_MONTHLY_PRICE = 9.9;
const TEAM_MONTHLY_PRICE = 19.9;
const PRO_BARBERS = 5;
const TEAM_BARBERS = 10;
const MAX_BARBERS = TEAM_BARBERS + 1;

const stepButton =
  'flex size-12 items-center justify-center rounded-[var(--silentra-radius-control)] border border-[var(--border-strong)] outline-none transition-colors hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] disabled:pointer-events-none disabled:opacity-35';

/** Answers "how much would I pay?" from the only number that changes it. */
export function TeamPrice({ locale }: { locale: 'pt' | 'en' }) {
  const pt = locale === 'pt';
  const [barbers, setBarbers] = useState(3);
  const currency = (value: number) =>
    new Intl.NumberFormat(pt ? 'pt-PT' : 'en-IE', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: value === 0 ? 0 : 2,
    }).format(value);

  const paid =
    barbers <= PRO_BARBERS
      ? { name: 'Pro', price: PRO_MONTHLY_PRICE }
      : { name: pt ? 'Equipa' : 'Team', price: TEAM_MONTHLY_PRICE };

  const answer =
    barbers === 1
      ? {
          price: currency(0),
          note: pt
            ? 'No Free, sozinho não pagas nada. As marcações são ilimitadas.'
            : 'On Free, working alone costs nothing. Bookings are unlimited.',
        }
      : barbers < MAX_BARBERS
        ? {
            price: currency(paid.price),
            note: pt
              ? `Por mês, no ${paid.name}, para a equipa toda. Dá ${currency(paid.price / barbers)} por barbeiro.`
              : `Per month, on ${paid.name}, for the whole team. That is ${currency(paid.price / barbers)} per barber.`,
          }
        : {
            price: pt ? 'Sob consulta' : 'By quote',
            note: pt
              ? 'Com mais de 10 barbeiros ou várias lojas, fazemos uma proposta Enterprise.'
              : 'With more than 10 barbers or several shops, we prepare an Enterprise quote.',
          };

  return (
    <div className="flex flex-col gap-8 sm:flex-row sm:items-center sm:gap-14">
      <div role="group" aria-labelledby="team-price-label" className="shrink-0">
        <p
          id="team-price-label"
          className="text-sm text-[var(--text-secondary)]"
        >
          {pt ? 'Quantos barbeiros são?' : 'How many barbers are you?'}
        </p>
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            aria-label={pt ? 'Menos um barbeiro' : 'One barber fewer'}
            disabled={barbers === 1}
            onClick={() => setBarbers((current) => Math.max(1, current - 1))}
            className={stepButton}
          >
            <Minus className="size-5" aria-hidden="true" />
          </button>
          <span className="w-20 text-center text-5xl font-semibold tracking-[-0.05em] tabular-nums">
            {barbers === MAX_BARBERS ? `${MAX_BARBERS}+` : barbers}
          </span>
          <button
            type="button"
            aria-label={pt ? 'Mais um barbeiro' : 'One barber more'}
            disabled={barbers === MAX_BARBERS}
            onClick={() =>
              setBarbers((current) => Math.min(MAX_BARBERS, current + 1))
            }
            className={stepButton}
          >
            <Plus className="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div aria-live="polite" className="min-w-0 sm:min-h-[7.5rem]">
        <p className="text-5xl font-semibold tracking-[-0.05em] tabular-nums sm:text-6xl">
          {answer.price}
        </p>
        <p className="mt-3 max-w-[38ch] text-pretty text-base leading-7 text-[var(--text-secondary)]">
          {answer.note}
        </p>
      </div>
    </div>
  );
}
