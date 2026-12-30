'use client';

import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { CompetitorComparison } from '@/data/alternatives';

const categoryLabels = {
  marketplace: 'Marketplace',
  agenda: 'Agenda online',
  manual: 'Processo manual',
} as const;

export function AlternativeCardGrid({ items }: { items: CompetitorComparison[] }) {
  const reduceMotion = useReducedMotion();

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item, index) => (
        <motion.article
          key={item.slug}
          initial={reduceMotion ? false : { opacity: 0, y: 16 }}
          whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.18 }}
          transition={{ duration: reduceMotion ? 0 : 0.32, delay: reduceMotion ? 0 : (index % 3) * 0.045 }}
          whileHover={reduceMotion ? undefined : { y: -3 }}
          className="group relative min-h-[18rem] overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025] transition-colors duration-200 hover:border-emerald-200/30 hover:bg-white/[0.045] motion-reduce:transform-none motion-reduce:transition-none"
        >
          <Link href={`/alternatives/${item.slug}`} className="flex h-full min-h-[18rem] flex-col p-6 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-300 sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <span className="rounded-full border border-white/10 bg-white/[0.025] px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.13em] text-white/50 backdrop-blur-sm">
                {categoryLabels[item.category]}
              </span>
              <span className="font-mono text-[10px] tracking-wider text-white/25">{String(index + 1).padStart(2, '0')}</span>
            </div>
            <div className="mt-auto pt-12">
              <h3 className="text-2xl font-semibold tracking-[-0.045em] text-white">{item.name}</h3>
              <p className="mt-3 max-w-sm text-sm leading-6 text-white/50">{item.tagline}</p>
              <div className="mt-7 flex items-center justify-between border-t border-white/10 pt-5">
                <span className="text-xs font-medium text-white/60 transition-colors group-hover:text-white">Ver comparação</span>
                <span className="grid size-9 place-items-center rounded-full border border-white/15 text-white/55 transition-all duration-200 group-hover:border-emerald-300/40 group-hover:bg-emerald-300 group-hover:text-[#08110d]">
                  <ArrowUpRight size={16} aria-hidden="true" />
                </span>
              </div>
            </div>
          </Link>
        </motion.article>
      ))}
    </div>
  );
}
