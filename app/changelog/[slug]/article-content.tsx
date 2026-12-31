import { Fragment, type ReactNode } from 'react';

type ContentBlock =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'quote'; text: string }
  | { type: 'callout'; label: string; text: string };

const CALLOUT_LABELS: Record<string, string> = {
  nota: 'Nota',
  importante: 'Importante',
  dica: 'Dica',
  disponibilidade: 'Disponibilidade',
  beneficio: 'Benefício',
  atencao: 'Atenção',
  note: 'Note',
  important: 'Important',
  tip: 'Tip',
  availability: 'Availability',
  benefit: 'Benefit',
};

const KNOWN_HEADINGS = new Set([
  'o que mudou?',
  'porque fizemos esta mudança?',
  'por que fizemos esta mudança?',
  'o que significa para ti?',
  'como funciona?',
  'o que podes fazer agora?',
  'what changed?',
  'why did we make this change?',
  'what does this mean for you?',
  'how does it work?',
  'what can you do now?',
]);

function parseContent(content: string): ContentBlock[] {
  const blocks: ContentBlock[] = [];
  const lines = content.replace(/\r/g, '').split('\n');
  let paragraph: string[] = [];
  let list: string[] = [];

  const flushParagraph = () => {
    const value = paragraph.join(' ').trim();
    if (value) blocks.push({ type: 'paragraph', text: value });
    paragraph = [];
  };

  const flushList = () => {
    if (list.length) blocks.push({ type: 'list', items: [...list] });
    list = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    const markdownHeading = line.match(/^#{1,3}\s+(.+)$/);
    const normalized = (markdownHeading?.[1] ?? line)
      .replace(/[*_]/g, '')
      .trim()
      .toLocaleLowerCase('pt-PT');

    if (
      markdownHeading ||
      KNOWN_HEADINGS.has(normalized) ||
      (line.endsWith(':') && line.length <= 78)
    ) {
      flushParagraph();
      flushList();
      blocks.push({
        type: 'heading',
        text: markdownHeading
          ? markdownHeading[1].trim()
          : line.replace(/:$/, ''),
      });
      continue;
    }

    const callout = line.match(
      /^(Nota|Importante|Dica|Disponibilidade|Benefício|Atenção|Note|Important|Tip|Availability|Benefit):\s*(.*)$/i,
    );
    if (callout) {
      flushParagraph();
      flushList();
      const labelKey = callout[1]
        .toLocaleLowerCase('pt-PT')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      blocks.push({
        type: 'callout',
        label: CALLOUT_LABELS[labelKey] ?? callout[1],
        text: callout[2],
      });
      continue;
    }

    if (/^>\s?/.test(line)) {
      flushParagraph();
      flushList();
      blocks.push({ type: 'quote', text: line.replace(/^>\s?/, '') });
      continue;
    }

    const listItem = line.match(/^(?:[-*•]|\d+[.)])\s+(.+)$/);
    if (listItem) {
      flushParagraph();
      list.push(listItem[1].trim());
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  flushParagraph();
  flushList();
  return blocks;
}

function renderInlineMarkdown(value: string): ReactNode {
  const tokens = value.split(
    /(\*\*[^*]+\*\*|\*(?!\*)[^*]+\*|\x60[^\x60]+\x60)/g,
  );

  return tokens.map((token, index) => {
    if (token.startsWith('**') && token.endsWith('**')) {
      return (
        <strong key={index} className="font-semibold text-zinc-100">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('*') && token.endsWith('*')) {
      return <em key={index}>{token.slice(1, -1)}</em>;
    }
    if (token.startsWith('`') && token.endsWith('`')) {
      return (
        <code
          key={index}
          className="rounded-md border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[0.9em] text-emerald-200"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={index}>{token}</Fragment>;
  });
}

export function ChangelogArticleContent({
  content,
  isEnglish,
  compact = false,
}: {
  content: string;
  isEnglish: boolean;
  compact?: boolean;
}) {
  const blocks = parseContent(content);
  if (!blocks.length) return null;

  const hasHeadings = blocks.some((block) => block.type === 'heading');

  return (
    <div
      className={
        compact ? 'w-full max-w-none' : 'mx-auto mt-10 w-full max-w-[42rem]'
      }
    >
      {!compact ? (
        <div className="mb-6 flex items-center gap-3">
          <span aria-hidden="true" className="h-px w-8 bg-emerald-300/55" />
          <p className="text-xs font-semibold text-zinc-400">
            {isEnglish ? 'The details' : 'Os detalhes'}
          </p>
        </div>
      ) : null}

      <div
        className={
          compact
            ? 'space-y-4 text-sm leading-7 text-zinc-300'
            : 'space-y-6 text-[15px] leading-[1.9] text-zinc-300 sm:text-base'
        }
      >
        {!hasHeadings ? (
          <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
            {isEnglish ? 'What changed?' : 'O que mudou?'}
          </h2>
        ) : null}

        {blocks.map((block, index) => {
          if (block.type === 'heading') {
            return (
              <h2
                key={index}
                className={
                  compact
                    ? 'pt-2 text-base font-semibold leading-snug tracking-tight text-white'
                    : 'pt-4 text-xl font-semibold leading-snug tracking-tight text-white sm:pt-6 sm:text-2xl'
                }
              >
                {block.text}
              </h2>
            );
          }

          if (block.type === 'paragraph') {
            return (
              <p key={index} className="whitespace-pre-line">
                {renderInlineMarkdown(block.text)}
              </p>
            );
          }

          if (block.type === 'list') {
            return (
              <ul key={index} className="space-y-3 pl-1">
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex} className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-[0.82em] size-1.5 shrink-0 rounded-full bg-primary"
                    />
                    <span>{renderInlineMarkdown(item)}</span>
                  </li>
                ))}
              </ul>
            );
          }

          if (block.type === 'quote') {
            return (
              <blockquote
                key={index}
                className="border-l-2 border-emerald-300/55 py-1 pl-5 text-lg leading-8 text-zinc-200"
              >
                {block.text}
              </blockquote>
            );
          }

          return (
            <aside
              key={index}
              aria-label={block.label}
              className="rounded-2xl border border-emerald-300/15 bg-emerald-300/[0.045] px-5 py-4 sm:px-6"
            >
              <p className="text-xs font-semibold text-zinc-400">
                {block.label}
              </p>
              {block.text ? (
                <p className="mt-2 text-sm leading-7 text-zinc-200">
                  {block.text}
                </p>
              ) : null}
            </aside>
          );
        })}
      </div>
    </div>
  );
}
