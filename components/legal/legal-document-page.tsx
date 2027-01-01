'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { SiteNavbar } from '@/components/site-navbar';
import { useLanguage } from '@/context/LanguageContext';
import { legalFocus, legalLink } from '@/components/legal/legal-styles';
import { cn } from '@/lib/utils';

type Locale = 'pt' | 'en';
type LocalizedText = Record<Locale, string>;

type LegalSection = {
  title: string;
  paragraphs: readonly string[];
};

type LegalDocument = {
  lastUpdated: string;
  intro: string;
  sections: readonly LegalSection[];
};

type Highlight = {
  label: LocalizedText;
  value: LocalizedText;
};

type LegalDocumentPageProps = {
  title: LocalizedText;
  subtitle: LocalizedText;
  documentByLocale: Record<Locale, LegalDocument>;
  highlights: Highlight[];
  headerAction?: React.ReactNode;
  supportLabel: LocalizedText;
  supportValue: string;
};

const ui = {
  pt: {
    centre: 'Centro legal',
    updated: 'Atualizado a',
    summary: 'Em resumo',
    contents: 'Nesta página',
    print: 'Imprimir ou guardar em PDF',
    search: 'Procurar neste documento',
    results: 'secções encontradas',
    result: 'secção encontrada',
    clear: 'Limpar',
    noResults: 'Nenhuma secção fala disso. Experimenta outra palavra.',
    supportHint:
      'Para pedidos, esclarecimentos ou exercício de direitos, utiliza o contacto indicado. Não envies palavras-passe, códigos de autenticação ou dados de cartão por email.',
  },
  en: {
    centre: 'Legal centre',
    updated: 'Updated on',
    summary: 'At a glance',
    contents: 'On this page',
    print: 'Print or save as PDF',
    search: 'Search this document',
    results: 'sections found',
    result: 'section found',
    clear: 'Clear',
    noResults: 'No section mentions that. Try another word.',
    supportHint:
      'For requests, questions, or to exercise your rights, use the contact below. Do not email passwords, authentication codes, or card details.',
  },
} satisfies Record<Locale, Record<string, string>>;

const EMAIL = /([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/;
const LABELLED = /^([^.:;—]{2,48}:)( [\s\S]+)$/;
// Suppliers are written as "Name — what they do".
const NAMED = /^([^.:;—]{2,60})( — [\s\S]+)$/;

function sectionId(index: number) {
  return `legal-section-${index + 1}`;
}

/** Clause numbers are part of the document, so they move to the margin. */
function splitNumber(title: string) {
  const match = /^(\d+)\.\s+([\s\S]+)$/.exec(title);
  return match ? { number: match[1], text: match[2] } : { text: title };
}

/** The exact text, with email addresses you can tap. */
function LegalText({ children }: { children: string }) {
  return children.split(EMAIL).map((part, index) =>
    index % 2 ? (
      <a key={index} href={`mailto:${part}`} className={legalLink}>
        {part}
      </a>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );
}

function SectionBody({ paragraphs }: { paragraphs: readonly string[] }) {
  // Sections that list "Name: explanation" several times read as a table.
  const isList =
    paragraphs.filter((paragraph) => LABELLED.test(paragraph)).length >= 3;

  return (
    <div className="mt-5 space-y-5 text-base leading-[1.75] text-[#C9C9C9] print:text-[#222] sm:text-[1.0625rem]">
      {paragraphs.map((paragraph, index) => {
        const labelled =
          (isList && LABELLED.exec(paragraph)) || NAMED.exec(paragraph);
        return (
          <p key={index}>
            {labelled ? (
              <>
                <strong className="font-semibold text-[var(--text-primary)]">
                  {labelled[1]}
                </strong>
                <LegalText>{labelled[2]}</LegalText>
              </>
            ) : (
              <LegalText>{paragraph}</LegalText>
            )}
          </p>
        );
      })}
    </div>
  );
}

export function LegalDocumentPage({
  title,
  subtitle,
  documentByLocale,
  highlights,
  headerAction,
  supportLabel,
  supportValue,
}: LegalDocumentPageProps) {
  const { locale } = useLanguage();
  const activeLocale: Locale = locale === 'en' ? 'en' : 'pt';
  const legalDocument = documentByLocale[activeLocale];
  const copy = ui[activeLocale];
  const [search, setSearch] = useState('');
  const [current, setCurrent] = useState(0);
  const query = search.trim().toLocaleLowerCase(activeLocale);

  const matches = useMemo(
    () =>
      legalDocument.sections.map(
        (section) =>
          !query ||
          `${section.title} ${section.paragraphs.join(' ')}`
            .toLocaleLowerCase(activeLocale)
            .includes(query),
      ),
    [activeLocale, legalDocument.sections, query],
  );
  const found = matches.filter(Boolean).length;

  useEffect(() => {
    // The section being read is the last one whose heading passed the bar.
    const update = () => {
      let index = 0;
      legalDocument.sections.forEach((_, position) => {
        const section = window.document.getElementById(sectionId(position));
        if (section?.offsetParent && section.getBoundingClientRect().top < 160)
          index = position;
      });
      setCurrent(index);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [legalDocument.sections]);

  const contents = (
    <ol>
      {legalDocument.sections.map((section, index) => {
        const { number, text } = splitNumber(section.title);
        return (
          <li key={section.title}>
            <a
              href={`#${sectionId(index)}`}
              onClick={() => setSearch('')}
              aria-current={current === index ? 'location' : undefined}
              className={cn(
                'grid min-h-11 grid-cols-[1.75rem_1fr] items-center rounded-lg py-2 text-base leading-snug text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] aria-[current=location]:font-medium aria-[current=location]:text-[var(--text-primary)] lg:min-h-0 lg:text-[0.9375rem]',
                legalFocus,
              )}
            >
              <span className="self-start tabular-nums">{number}</span>
              {text}
            </a>
          </li>
        );
      })}
    </ol>
  );

  return (
    <main className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased print:bg-white print:[--border-subtle:#ccc] print:[--text-primary:#000] print:[--text-secondary:#444]">
      <div className="print:hidden">
        <SiteNavbar />
      </div>

      <div className="mx-auto w-full max-w-7xl px-4 pb-20 pt-28 sm:px-6 sm:pt-36 lg:px-8 lg:pb-32 print:pt-0">
        <header className="max-w-5xl">
          <Link
            href="/legal"
            className={cn(
              'inline-flex min-h-11 items-center print:hidden',
              legalLink,
            )}
          >
            {copy.centre}
          </Link>
          <h1 className="mt-4 text-balance text-[clamp(2rem,10.5vw,5.25rem)] font-semibold leading-[1.02] tracking-[-0.055em]">
            {title[activeLocale]}
          </h1>
          <p className="mt-6 max-w-2xl text-pretty text-lg leading-relaxed text-[var(--text-secondary)] sm:text-xl">
            {subtitle[activeLocale]}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-base text-[var(--text-secondary)]">
            <p>
              {copy.updated} {legalDocument.lastUpdated}
            </p>
            <button
              type="button"
              onClick={() => window.print()}
              className={cn(
                'inline-flex min-h-11 items-center print:hidden',
                legalLink,
              )}
            >
              {copy.print}
            </button>
          </div>
          {headerAction ? (
            <div className="mt-6 print:hidden">{headerAction}</div>
          ) : null}
        </header>

        <div className="mt-12 rounded-3xl bg-[#F5F5F5] p-6 text-[#101010] sm:p-8 lg:mt-16 lg:p-10">
          <h2 className="text-2xl font-semibold tracking-[-0.04em] lg:text-[2rem]">
            {copy.summary}
          </h2>
          <dl className="mt-6 grid md:grid-cols-3 md:gap-8 lg:mt-10 lg:gap-12">
            {highlights.map((highlight) => (
              <div
                key={highlight.label.pt}
                className="border-t border-[#101010]/15 py-5 last:pb-0 md:py-6 md:last:pb-6"
              >
                <dt className="text-lg font-semibold leading-snug tracking-[-0.02em] lg:text-xl">
                  {highlight.label[activeLocale]}
                </dt>
                <dd className="mt-2 text-base leading-relaxed text-[#4A4A4A]">
                  {highlight.value[activeLocale]}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mt-14 grid items-start gap-10 lg:mt-24 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-20">
          <div className="lg:sticky lg:top-28 print:hidden">
            <label
              className="block text-base font-medium"
              htmlFor="legal-search"
            >
              {copy.search}
            </label>
            <div className="relative mt-3">
              <Search
                className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-[var(--text-secondary)]"
                aria-hidden="true"
              />
              <input
                id="legal-search"
                type="search"
                autoComplete="off"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className={cn(
                  'h-14 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-12 pr-4 text-base text-[var(--text-primary)] transition-colors hover:border-[#6F6F6F] focus-visible:border-[var(--color-primary)] [&::-webkit-search-cancel-button]:appearance-none',
                  search && 'pr-20',
                  legalFocus,
                )}
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    window.document.getElementById('legal-search')?.focus();
                  }}
                  className={cn(
                    'absolute right-1.5 top-1/2 inline-flex min-h-11 -translate-y-1/2 items-center rounded-lg px-3 text-sm font-medium',
                    legalFocus,
                  )}
                >
                  {copy.clear}
                </button>
              ) : null}
            </div>
            <p
              role="status"
              className="mt-2 text-sm text-[var(--text-secondary)] empty:hidden"
            >
              {query && found
                ? `${found} ${found === 1 ? copy.result : copy.results}`
                : null}
            </p>

            <nav aria-label={copy.contents} className="mt-6">
              <details className="group border-y border-[var(--border-subtle)] lg:hidden">
                <summary
                  className={cn(
                    'flex min-h-14 cursor-pointer list-none items-center justify-between rounded-lg text-base font-medium [&::-webkit-details-marker]:hidden',
                    legalFocus,
                  )}
                >
                  {copy.contents}
                  <span
                    aria-hidden="true"
                    className="text-2xl font-normal leading-none transition-transform group-open:rotate-45 motion-reduce:transition-none"
                  >
                    +
                  </span>
                </summary>
                <div className="pb-4">{contents}</div>
              </details>
              <div className="hidden max-h-[calc(100dvh-19rem)] overflow-y-auto overscroll-contain lg:block">
                {contents}
              </div>
            </nav>
          </div>

          <article className="min-w-0 max-w-[46rem]">
            <p
              className={cn(
                'text-pretty text-lg leading-relaxed sm:text-xl',
                query && 'hidden print:block',
              )}
            >
              <LegalText>{legalDocument.intro}</LegalText>
            </p>

            <div className={query ? undefined : 'mt-12 lg:mt-16'}>
              {legalDocument.sections.map((section, index) => {
                const { number, text } = splitNumber(section.title);
                return (
                  <section
                    key={section.title}
                    id={sectionId(index)}
                    aria-labelledby={`${sectionId(index)}-title`}
                    // Printing always includes the whole document.
                    className={cn(
                      'scroll-mt-20 border-t border-[var(--border-subtle)] py-10 lg:py-14',
                      !matches[index] && 'hidden print:block',
                    )}
                  >
                    <h2
                      id={`${sectionId(index)}-title`}
                      className="flex gap-3 text-balance text-2xl font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]"
                    >
                      {number ? (
                        <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">
                          {number}.
                        </span>
                      ) : null}
                      <span className="min-w-0">{text}</span>
                    </h2>
                    <SectionBody paragraphs={section.paragraphs} />
                  </section>
                );
              })}
            </div>

            {query && !found ? (
              <p className="border-t border-[var(--border-subtle)] pt-10 text-lg text-[var(--text-secondary)] print:hidden">
                {copy.noResults}
              </p>
            ) : null}

            <div className="border-t border-[var(--border-subtle)] pt-10 lg:pt-14">
              <h2 className="text-2xl font-semibold tracking-[-0.035em] sm:text-[2rem]">
                {supportLabel[activeLocale]}
              </h2>
              <p className="mt-4 text-base leading-relaxed text-[var(--text-secondary)] sm:text-[1.0625rem]">
                {copy.supportHint}
              </p>
              <a
                href={`mailto:${supportValue}`}
                className={cn(
                  'mt-4 inline-flex min-h-11 items-center text-lg',
                  legalLink,
                )}
              >
                {supportValue}
              </a>
            </div>
          </article>
        </div>
      </div>
    </main>
  );
}
