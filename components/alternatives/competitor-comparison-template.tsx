import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { ComparisonTable } from '@/components/alternatives/comparison-table';
import { FAQAccordion } from '@/components/alternatives/faq-accordion';
import { FairnessNote } from '@/components/alternatives/fairness-note';
import { Button } from '@/components/ui/button';
import {
  alternativesBySlug,
  formatVerifiedDate,
  silentra,
  type CompetitorComparison,
  type PricePoint,
} from '@/data/alternatives';

const PRICE_SIZES = [1, 3, 5, 8] as const;
const container = 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8';
const heading =
  'text-balance text-[1.75rem] font-semibold leading-tight tracking-[-0.04em] sm:text-4xl';
const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]';

function Price({ price }: { price: PricePoint }) {
  return (
    <>
      <span className="block text-base font-semibold tabular-nums sm:text-lg">
        {price.amount}
        {price.tax ? (
          <span className="text-sm font-normal text-[var(--text-secondary)]">
            {' '}
            {price.tax}
          </span>
        ) : null}
      </span>
      <span className="mt-1 block text-sm leading-5 text-[var(--text-secondary)]">
        {price.plan}
      </span>
    </>
  );
}

function Choice({
  title,
  entry,
  reasons,
  action,
}: {
  title: string;
  entry: string;
  reasons: string[];
  action: React.ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-2xl bg-[var(--bg-surface)] p-6 sm:p-8">
      <h3 className="text-2xl font-semibold tracking-[-0.03em]">{title}</h3>
      <p className="mt-2 text-pretty text-sm leading-6 text-[var(--text-secondary)]">
        {entry}
      </p>
      <ul className="mb-8 mt-6 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
        {reasons.map((reason) => (
          <li key={reason} className="text-pretty py-4 text-base leading-7">
            {reason}
          </li>
        ))}
      </ul>
      <div className="mt-auto">{action}</div>
    </div>
  );
}

export function CompetitorComparisonTemplate({
  competitor,
}: {
  competitor: CompetitorComparison;
}) {
  const { name, article } = competitor;
  const isManual = competitor.kind === 'manual';
  const related = competitor.relatedSlugs
    .map((slug) => alternativesBySlug[slug])
    .filter((item): item is CompetitorComparison => Boolean(item));

  const steps = [
    isManual
      ? {
          title: 'Escreve os teus serviços',
          body: 'Lista cada serviço com preço, duração e quem o faz. Não precisas de passar conversas antigas.',
        }
      : {
          title: 'Pede uma cópia dos teus dados',
          body: `Pergunta ${article === 'a' ? 'à' : 'ao'} ${name} como exportar clientes e marcações, e em que formato. A Silentra não tem importação automática.`,
        },
    {
      title: 'Prepara a nova agenda com calma',
      body: 'Cria a equipa, os serviços e os horários. Faz uma marcação de teste no telemóvel antes de partilhares o link.',
    },
    {
      title: 'Troca o link, sem fechar logo a porta',
      body: isManual
        ? 'Guarda uma resposta rápida no WhatsApp com o teu link de marcação. As marcações já combinadas passam à mão para a agenda.'
        : `Atualiza o Instagram, o Google e o WhatsApp. Mantém ${article} ${name} até cumprires as marcações que já lá estão.`,
    },
  ];

  return (
    <main className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header>
        <div className={`${container} pt-28 sm:pt-36`}>
          <nav aria-label="Localização na página">
            <Link
              href="/alternatives"
              className={`inline-flex min-h-11 items-center text-sm text-[var(--text-secondary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--text-primary)] ${focusRing}`}
            >
              Todas as comparações
            </Link>
          </nav>
          <h1 className="mt-5 max-w-5xl text-balance text-[clamp(2.5rem,6vw,4rem)] font-semibold leading-[1.02] tracking-[-0.05em]">
            Silentra ou {name}?
          </h1>
          <p className="mt-6 max-w-[62ch] text-pretty text-base leading-7 text-[var(--text-secondary)] sm:text-lg sm:leading-8">
            {competitor.summary}
          </p>
          <p className="mt-6 text-sm text-[var(--text-secondary)]">
            Verificado a {formatVerifiedDate(competitor.lastVerified)} nas{' '}
            <a
              href="#fontes"
              className={`text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:decoration-current ${focusRing}`}
            >
              fontes oficiais
            </a>
          </p>
        </div>
      </header>

      <section aria-labelledby="choice-heading">
        <div className={`${container} py-14 sm:py-20`}>
          <h2 id="choice-heading" className={heading}>
            Qual faz mais sentido para ti
          </h2>
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <Choice
              title="Silentra"
              entry={silentra.facts.entry.text}
              reasons={competitor.chooseSilentra}
              action={
                <Button asChild size="lg">
                  <Link href="/registo">Criar barbearia grátis</Link>
                </Button>
              }
            />
            <Choice
              title={name}
              entry={competitor.facts.entry.text}
              reasons={competitor.chooseCompetitor}
              action={
                <Button asChild size="lg" variant="outline">
                  <a
                    href={competitor.website}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Abrir o site oficial
                    <ArrowUpRight aria-hidden="true" />
                  </a>
                </Button>
              }
            />
          </div>
        </div>
      </section>

      <section
        aria-labelledby="price-heading"
        className="border-t border-[var(--border-subtle)]"
      >
        <div className={`${container} py-14 sm:py-20`}>
          <h2 id="price-heading" className={heading}>
            Quanto custa por mês
          </h2>
          <table className="mt-8 w-full table-fixed border-collapse text-left">
            <caption className="sr-only">
              Preço mensal da Silentra e de {name} por número de barbeiros
            </caption>
            <thead>
              <tr className="border-b border-[var(--border-strong)] align-bottom">
                <th
                  scope="col"
                  className="w-[26%] py-4 pr-3 text-sm font-normal text-[var(--text-secondary)]"
                >
                  Barbeiros
                </th>
                <th scope="col" className="py-4 pr-3 text-base font-semibold">
                  Silentra
                </th>
                <th scope="col" className="py-4 text-base font-semibold">
                  {name}
                </th>
              </tr>
            </thead>
            <tbody>
              {PRICE_SIZES.map((size) => (
                <tr
                  key={size}
                  className="border-b border-[var(--border-subtle)] align-top"
                >
                  <th
                    scope="row"
                    className="py-5 pr-3 text-base font-semibold tabular-nums sm:text-lg"
                  >
                    {size}
                  </th>
                  <td className="py-5 pr-3">
                    <Price price={silentra.price(size)} />
                  </td>
                  <td className="py-5">
                    <Price price={competitor.price(size)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="mt-6 grid gap-5 text-sm leading-7 md:grid-cols-2 md:gap-12">
            <div>
              <dt className="font-medium">Silentra</dt>
              <dd className="text-pretty text-[var(--text-secondary)]">
                {silentra.priceNote}
              </dd>
            </div>
            <div>
              <dt className="font-medium">{name}</dt>
              <dd className="text-pretty text-[var(--text-secondary)]">
                {competitor.priceNote}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section
        id="comparacao"
        aria-labelledby="comparison-heading"
        className="scroll-mt-20 border-t border-[var(--border-subtle)]"
      >
        <div className={`${container} py-14 sm:py-20`}>
          <h2 id="comparison-heading" className={heading}>
            Lado a lado
          </h2>
          <p className="mb-5 mt-4 max-w-[62ch] text-pretty text-base leading-7 text-[var(--text-secondary)]">
            «Não confirmado» quer dizer que não encontrámos a informação nas
            páginas oficiais. A função pode existir.
          </p>
          <ComparisonTable
            silentraFacts={silentra.facts}
            competitorFacts={competitor.facts}
            competitorName={name}
          />
        </div>
      </section>

      <section
        aria-labelledby="switch-heading"
        className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      >
        <div className={`${container} py-14 sm:py-20`}>
          <h2 id="switch-heading" className={heading}>
            Se decidires mudar para a Silentra
          </h2>
          <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-12">
            {steps.map((step, index) => (
              <li key={step.title}>
                <h3 className="text-lg font-semibold tracking-[-0.02em]">
                  {index + 1}. {step.title}
                </h3>
                <p className="mt-3 text-pretty text-sm leading-7 text-[var(--text-secondary)]">
                  {step.body}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div
        className={`${container} grid gap-14 py-14 sm:py-20 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-20`}
      >
        <section aria-labelledby="faq-heading">
          <h2
            id="faq-heading"
            className="mb-6 text-2xl font-semibold tracking-[-0.03em]"
          >
            Perguntas frequentes
          </h2>
          <FAQAccordion items={competitor.faqs} />
        </section>
        <section
          id="fontes"
          aria-labelledby="sources-heading"
          className="scroll-mt-28"
        >
          <h2
            id="sources-heading"
            className="mb-6 text-2xl font-semibold tracking-[-0.03em]"
          >
            Fontes oficiais
          </h2>
          <ul className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {competitor.sources.map((source) => (
              <li key={source.url}>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex min-h-12 items-center justify-between gap-4 py-3 text-sm leading-6 text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] ${focusRing}`}
                >
                  {source.label}
                  <ArrowUpRight
                    size={16}
                    aria-hidden="true"
                    className="shrink-0"
                  />
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-6">
            <FairnessNote
              company={isManual ? undefined : `${article} ${name}`}
            />
          </div>
        </section>
      </div>

      <section
        aria-labelledby="related-heading"
        className="border-t border-[var(--border-subtle)]"
      >
        <div className={`${container} py-12`}>
          <h2
            id="related-heading"
            className="text-lg font-semibold tracking-[-0.02em]"
          >
            Comparar a Silentra com
          </h2>
          <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-1">
            {related.map((item) => (
              <li key={item.slug}>
                <Link
                  href={`/alternatives/${item.slug}`}
                  className={`inline-flex min-h-11 items-center text-base text-[var(--text-secondary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--text-primary)] ${focusRing}`}
                >
                  {item.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
