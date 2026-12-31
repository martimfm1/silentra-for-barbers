'use client';

import { useState } from 'react';
import { FactStatusLabel } from '@/components/alternatives/fact-status';
import {
  criteriaGroups,
  type CriterionKey,
  type Fact,
  type Facts,
} from '@/data/alternatives';

function Cell({ name, fact }: { name: string; fact: Fact }) {
  return (
    <div role="cell" className="min-w-0">
      <p
        aria-hidden="true"
        className="mb-1.5 text-xs text-[var(--text-secondary)] md:hidden"
      >
        {name}
      </p>
      {fact.status !== 'info' ? <FactStatusLabel status={fact.status} /> : null}
      <p
        className={
          fact.status === 'info'
            ? 'text-pretty text-sm leading-6 text-[var(--text-primary)]'
            : 'mt-1 text-pretty text-sm leading-6 text-[var(--text-secondary)]'
        }
      >
        {fact.text}
      </p>
    </div>
  );
}

const columns =
  'grid grid-cols-2 gap-x-5 gap-y-3 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1fr)] md:gap-x-10';

export function ComparisonTable({
  silentraFacts,
  competitorFacts,
  competitorName,
}: {
  silentraFacts: Facts;
  competitorFacts: Facts;
  competitorName: string;
}) {
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const isVisible = (key: CriterionKey) =>
    !onlyDifferences ||
    silentraFacts[key].status === 'info' ||
    silentraFacts[key].status !== competitorFacts[key].status;

  const groups = criteriaGroups
    .map((group) => ({
      title: group.title,
      criteria: group.criteria.filter(({ key }) => isVisible(key)),
    }))
    .filter((group) => group.criteria.length > 0);

  return (
    <div>
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-sm text-[var(--text-primary)]">
        <input
          type="checkbox"
          checked={onlyDifferences}
          onChange={(event) => setOnlyDifferences(event.target.checked)}
          className="size-5 cursor-pointer rounded accent-[var(--color-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
        />
        Mostrar só o que é diferente
      </label>

      <div
        role="table"
        aria-label={`Silentra e ${competitorName}, critério a critério`}
        className="mt-4"
      >
        <div
          role="rowgroup"
          className="sr-only md:not-sr-only md:sticky md:top-[76px] md:z-10"
        >
          <div
            role="row"
            className={`${columns} border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] py-4 text-base font-semibold text-[var(--text-primary)]`}
          >
            <span role="columnheader">
              <span className="sr-only">Critério</span>
            </span>
            <span role="columnheader">Silentra</span>
            <span role="columnheader">{competitorName}</span>
          </div>
        </div>

        {groups.map((group) => (
          <div
            role="rowgroup"
            key={group.title}
            className="pt-10 first-of-type:pt-6"
          >
            <div role="row">
              <h3
                role="columnheader"
                aria-colspan={3}
                className="pb-3 text-lg font-semibold tracking-[-0.02em] text-[var(--text-primary)]"
              >
                {group.title}
              </h3>
            </div>
            {group.criteria.map(({ key, label }) => (
              <div
                role="row"
                key={key}
                className={`${columns} border-t border-[var(--border-subtle)] py-5`}
              >
                <p
                  role="rowheader"
                  className="col-span-2 text-sm font-medium leading-6 text-[var(--text-primary)] md:col-span-1"
                >
                  {label}
                </p>
                <Cell name="Silentra" fact={silentraFacts[key]} />
                <Cell name={competitorName} fact={competitorFacts[key]} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
