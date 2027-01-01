import Link from 'next/link';
import { MissedCalculator } from '@/components/guides/missed-calculator';
import { PriceTable } from '@/components/guides/price-table';
import {
  LightPanel,
  PublicHero,
  QuestionList,
  RuledSection,
  publicLink,
  publicMain,
  publicOutline,
  publicPrimary,
} from '@/components/marketing/public-ui';
import { TrackedMarketingLink } from '@/components/marketing/tracked-marketing-link';
import type { Guide, GuideBlock } from '@/data/guides';

export function formatGuideDate(value: string): string {
  return new Intl.DateTimeFormat('pt-PT', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
}

const body =
  'max-w-2xl text-pretty text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg';

function Block({ block }: { block: GuideBlock }) {
  switch (block.kind) {
    case 'text':
      return <p className={body}>{block.text}</p>;
    case 'list':
      return (
        <ul className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
          {block.items.map((item) => (
            <li
              key={item}
              className="text-pretty py-4 text-base leading-relaxed sm:text-lg"
            >
              {item}
            </li>
          ))}
        </ul>
      );
    case 'steps':
      return (
        <ol className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
          {block.items.map((item) => (
            <li
              key={item.title}
              className="grid gap-2 py-6 sm:grid-cols-[14rem_1fr] sm:gap-8"
            >
              <h3 className="text-lg font-semibold leading-snug tracking-[-0.02em]">
                {item.title}
              </h3>
              <p className="text-pretty text-base leading-relaxed text-[var(--text-secondary)]">
                {item.text}
              </p>
            </li>
          ))}
        </ol>
      );
    case 'template':
      return (
        <blockquote className="max-w-2xl whitespace-pre-line rounded-2xl border border-[var(--border-strong)] p-6 text-base leading-relaxed sm:p-8 sm:text-lg">
          {block.text}
        </blockquote>
      );
    case 'missed-calculator':
      return <MissedCalculator />;
    case 'price-table':
      return <PriceTable />;
  }
}

export function GuideArticle({ guide }: { guide: Guide }) {
  return (
    <main>
      <div className={publicMain}>
        <nav aria-label="Navegação estrutural" className="mb-8 text-base">
          <Link href="/guias" className={publicLink}>
            Guias
          </Link>
        </nav>
        <PublicHero title={guide.title} />
        <p className="mt-6 text-sm text-[var(--text-secondary)]">
          Escrito pela equipa da Silentra. Atualizado a{' '}
          <time dateTime={guide.updated}>{formatGuideDate(guide.updated)}</time>
          .
        </p>

        <LightPanel className="mb-12 mt-12 lg:mb-20">
          <h2 className="text-xl font-semibold tracking-[-0.03em]">
            Resposta curta
          </h2>
          <p className="mt-4 max-w-4xl text-pretty text-xl leading-relaxed tracking-[-0.015em] sm:text-2xl sm:leading-relaxed">
            {guide.answer}
          </p>
        </LightPanel>

        {guide.sections.map((section) => (
          <RuledSection key={section.id} id={section.id} title={section.title}>
            <div className="space-y-6">
              {section.blocks.map((block, index) => (
                <Block key={index} block={block} />
              ))}
            </div>
          </RuledSection>
        ))}

        <RuledSection title="Perguntas frequentes">
          <QuestionList items={guide.faqs} />
        </RuledSection>

        <RuledSection title="Continua a ler">
          <ul className="space-y-4 text-lg">
            {guide.links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={publicLink}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
          {guide.sources?.length ? (
            <div className="mt-10">
              <h3 className="text-base font-semibold">Fontes</h3>
              <ul className="mt-3 space-y-2 text-base">
                {guide.sources.map((source) => (
                  <li key={source.url}>
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={publicLink}
                    >
                      {source.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <TrackedMarketingLink
              href="/registo"
              ctaId={`guide_${guide.slug}_start_free`}
              ctaLocation="guide_end"
              className={publicPrimary}
            >
              Criar barbearia grátis
            </TrackedMarketingLink>
            <Link href="/plans" className={publicOutline}>
              Ver planos e preços
            </Link>
          </div>
        </RuledSection>
      </div>
    </main>
  );
}
