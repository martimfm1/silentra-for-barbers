import { ChevronDown } from 'lucide-react';

type FAQItem = { question: string; answer: string };

export function FAQAccordion({
  items,
  label = 'Perguntas frequentes',
}: {
  items: readonly FAQItem[] | FAQItem[];
  label?: string;
}) {
  return (
    <div className="divide-y divide-white/10 border-y border-white/10" aria-label={label}>
      {items.map((item, index) => (
        <details key={item.question} className="group py-0">
          <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-5 py-5 text-left text-sm font-medium text-white/85 outline-none transition-colors hover:text-white focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-4 focus-visible:ring-offset-[#090b0a] [&::-webkit-details-marker]:hidden">
            <span className="flex items-start gap-4">
              <span className="pt-0.5 font-mono text-[10px] text-white/30">{String(index + 1).padStart(2, '0')}</span>
              <span>{item.question}</span>
            </span>
            <ChevronDown size={17} aria-hidden="true" className="shrink-0 text-white/40 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <div className="pb-6 pl-9 pr-8 text-sm leading-7 text-white/55">
            {item.answer}
          </div>
        </details>
      ))}
    </div>
  );
}
