'use client';

import Link from 'next/link';
import { ChevronRight, Minus, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FactStatusLabel } from '@/components/alternatives/fact-status';
import type { CriterionKey, FactStatus, PricePoint } from '@/data/alternatives';
import { cn } from '@/lib/utils';

export type FinderPlatform = {
  id: string;
  name: string;
  tagline: string;
  href: string;
  linkLabel: string;
  /** Índice 0 = 1 barbeiro. */
  prices: PricePoint[];
  statuses: Partial<Record<CriterionKey, FactStatus>>;
};

type Need = { key: CriterionKey; label: string };

const weight = (status: FactStatus | undefined) => {
  if (status === 'yes') return 3;
  if (status === 'plan' || status === 'extra') return 2;
  if (status === 'partial') return 1;
  return 0;
};

const stepButton =
  'grid size-12 place-items-center rounded-[10px] border border-[var(--border-strong)] text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-floating)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-35';

export function PlatformFinder({
  platforms,
  needs,
}: {
  platforms: FinderPlatform[];
  needs: Need[];
}) {
  const maxTeam = platforms[0]?.prices.length ?? 1;
  const [team, setTeam] = useState(3);
  const [selected, setSelected] = useState<CriterionKey[]>([]);
  const activeNeeds = needs.filter(({ key }) => selected.includes(key));

  const ordered = useMemo(() => {
    const score = (platform: FinderPlatform) =>
      selected.reduce((sum, key) => sum + weight(platform.statuses[key]), 0);
    return [...platforms].sort(
      (a, b) => score(b) - score(a) || a.name.localeCompare(b.name, 'pt'),
    );
  }, [platforms, selected]);

  const toggle = (key: CriterionKey) =>
    setSelected((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );

  const teamLabel = `${team} ${team === 1 ? 'barbeiro' : 'barbeiros'}`;

  return (
    <div className="grid gap-10 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-16">
      <div className="lg:sticky lg:top-28 lg:self-start">
        <div role="group" aria-labelledby="finder-team">
          <h3 id="finder-team" className="text-base font-semibold">
            Quantos barbeiros são?
          </h3>
          <div className="mt-4 flex items-center gap-4">
            <button
              type="button"
              className={stepButton}
              onClick={() => setTeam((value) => Math.max(1, value - 1))}
              disabled={team === 1}
              aria-label="Menos um barbeiro"
            >
              <Minus size={18} aria-hidden="true" />
            </button>
            <output
              aria-live="polite"
              className="min-w-[2ch] text-center text-4xl font-semibold tabular-nums tracking-[-0.04em]"
            >
              {team}
              <span className="sr-only">
                {team === 1 ? ' barbeiro' : ' barbeiros'}
              </span>
            </output>
            <button
              type="button"
              className={stepButton}
              onClick={() => setTeam((value) => Math.min(maxTeam, value + 1))}
              disabled={team === maxTeam}
              aria-label="Mais um barbeiro"
            >
              <Plus size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div role="group" aria-labelledby="finder-needs" className="mt-9">
          <h3 id="finder-needs" className="text-base font-semibold">
            O que não podes dispensar?
          </h3>
          <div className="mt-4 flex flex-wrap gap-2">
            {needs.map(({ key, label }) => {
              const active = selected.includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggle(key)}
                  className={cn(
                    'min-h-11 rounded-[10px] border px-3.5 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]',
                    active
                      ? 'border-[var(--color-primary)] bg-[color-mix(in_srgb,var(--color-primary)_12%,transparent)] text-[var(--text-primary)]'
                      : 'border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
          {selected.length > 0 ? (
            <button
              type="button"
              onClick={() => setSelected([])}
              className="mt-3 min-h-11 text-sm text-[var(--text-secondary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
            >
              Limpar escolhas
            </button>
          ) : null}
        </div>
      </div>

      <div>
        <p
          className="text-sm leading-6 text-[var(--text-secondary)]"
          aria-live="polite"
        >
          Preço mensal publicado para {teamLabel}.{' '}
          {selected.length > 0
            ? 'Primeiro, quem responde melhor ao que escolheste.'
            : 'Por ordem alfabética, sem destaques.'}
        </p>
        <ul className="mt-4 border-b border-[var(--border-subtle)]">
          {ordered.map((platform) => {
            const price = platform.prices[team - 1];
            return (
              <li
                key={platform.id}
                className="border-t border-[var(--border-subtle)]"
              >
                <Link
                  href={platform.href}
                  className="group grid grid-cols-[minmax(0,1fr)_1.25rem] items-center gap-x-4 gap-y-3 py-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] sm:grid-cols-[minmax(0,1fr)_13rem_1.25rem] sm:gap-x-8"
                >
                  <span className="min-w-0">
                    <span className="block text-lg font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                      {platform.name}
                    </span>
                    <span className="mt-1 block text-pretty text-sm leading-6 text-[var(--text-secondary)]">
                      {platform.tagline}
                    </span>
                  </span>
                  <span className="col-start-1 sm:col-start-2 sm:row-start-1 sm:text-right">
                    <span className="block text-lg font-semibold tabular-nums tracking-[-0.02em] text-[var(--text-primary)]">
                      {price.amount}
                      {price.tax ? (
                        <span className="text-sm font-normal tracking-normal text-[var(--text-secondary)]">
                          {' '}
                          {price.tax}
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-1 block text-sm leading-6 text-[var(--text-secondary)]">
                      {price.plan}
                    </span>
                  </span>
                  <ChevronRight
                    size={18}
                    aria-hidden="true"
                    className="col-start-2 row-span-2 row-start-1 text-[var(--text-secondary)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--text-primary)] motion-reduce:transition-none sm:col-start-3 sm:row-span-1"
                  />
                  {activeNeeds.length > 0 ? (
                    <span className="col-span-full grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
                      {activeNeeds.map(({ key, label }) => {
                        const status = platform.statuses[key] ?? 'unknown';
                        return (
                          <span
                            key={key}
                            className="flex items-baseline justify-between gap-3 sm:block"
                          >
                            <span className="block text-sm text-[var(--text-secondary)]">
                              {label}
                            </span>
                            <FactStatusLabel
                              status={status === 'info' ? 'unknown' : status}
                            />
                          </span>
                        );
                      })}
                    </span>
                  ) : null}
                  <span className="sr-only">{platform.linkLabel}</span>
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="mt-5 max-w-[68ch] text-sm leading-7 text-[var(--text-secondary)]">
          Os planos não incluem todos o mesmo. Mostramos o plano mais barato que
          serve essa equipa, na moeda em que foi publicado, e não convertemos
          valores. Comissões e complementos estão na página de cada plataforma.
        </p>
      </div>
    </div>
  );
}
