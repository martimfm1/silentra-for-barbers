import { ChevronDown } from 'lucide-react';

type FAQItem = { question: string; answer: string };

export function FAQAccordion({ items }: { items: readonly FAQItem[] }) {
  return (
    <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
      {items.map((item) => (
        <details key={item.question} className="group">
          <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-5 py-4 text-base font-medium text-[var(--text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] [&::-webkit-details-marker]:hidden">
            {item.question}
            <ChevronDown
              size={18}
              aria-hidden="true"
              className="shrink-0 text-[var(--text-secondary)] transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
            />
          </summary>
          <p className="max-w-[68ch] pb-6 text-sm leading-7 text-[var(--text-secondary)]">
            {item.answer}
          </p>
        </details>
      ))}
    </div>
  );
}
