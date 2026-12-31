'use client';

import { useEffect, useState } from 'react';
import { useLanguage } from '@/context/LanguageContext';

const HOURS = 6;

/**
 * Today as a page of the agenda: the real date and the real time, and no
 * bookings, because nobody is signed in yet.
 */
export function TodayPanel() {
  const { locale } = useLanguage();
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const timer = window.setInterval(tick, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const tag = locale === 'pt' ? 'pt-PT' : 'en-GB';
  const format = (options: Intl.DateTimeFormatOptions) =>
    now ? new Intl.DateTimeFormat(tag, options).format(now) : '\u00a0';
  const weekday = format({ weekday: 'long' });
  const month = format({ month: 'long', year: 'numeric' });
  const time = format({ hour: '2-digit', minute: '2-digit' });
  const day = now ? String(now.getDate()) : '\u00a0';

  // Keep the current time in the upper half, without running past midnight.
  const first = now ? Math.min(Math.max(now.getHours() - 1, 0), 24 - HOURS) : 0;
  const position = now
    ? ((now.getHours() + now.getMinutes() / 60 - first) / HOURS) * 100
    : 0;

  return (
    <div className="flex h-full items-center gap-4 rounded-3xl bg-[#F5F5F5] px-5 py-4 text-[#101010] lg:flex-col lg:items-stretch lg:justify-between lg:gap-10 lg:p-10">
      <div className="flex items-center gap-4 lg:block">
        <p className="hidden text-2xl font-medium tracking-[-0.03em] first-letter:uppercase lg:block">
          {weekday}
        </p>
        <p className="min-w-[1.1em] text-[4rem] font-semibold leading-none tracking-[-0.07em] tabular-nums lg:-ml-2 lg:mt-2 lg:text-[clamp(13rem,21vw,19rem)] lg:leading-[0.82]">
          {day}
        </p>
        <div className="text-base leading-snug lg:mt-8 lg:text-2xl lg:font-medium lg:tracking-[-0.03em]">
          <p className="font-semibold first-letter:uppercase lg:hidden">
            {weekday}
          </p>
          <p className="text-[#5C5C5C] first-letter:uppercase lg:text-[#101010]">
            {month}
          </p>
        </div>
      </div>

      <p className="ml-auto inline-flex items-center gap-2 text-base font-semibold tabular-nums lg:hidden">
        <span aria-hidden="true" className="size-2 rounded-full bg-[#1B8A5E]" />
        {time}
      </p>

      <div aria-hidden="true" className="relative hidden h-64 lg:block">
        {Array.from({ length: HOURS }, (_, index) => (
          <div
            key={index}
            className="absolute inset-x-0 flex items-start gap-4"
            style={{ top: (index / HOURS) * 100 + '%' }}
          >
            <span className="-mt-2.5 w-12 shrink-0 text-sm tabular-nums text-[#5C5C5C]">
              {/* The current time replaces an hour it would cover. */}
              {now && Math.abs(position - (index / HOURS) * 100) > 7
                ? String(first + index).padStart(2, '0') + ':00'
                : ''}
            </span>
            <span className="h-px flex-1 bg-[#101010]/15" />
          </div>
        ))}
        {now ? (
          <div
            className="absolute inset-x-0 flex -translate-y-1/2 items-center gap-2 transition-[top] duration-700 motion-reduce:transition-none"
            style={{ top: position + '%' }}
          >
            <span className="rounded-lg bg-[#174B37] px-2 py-1 text-sm font-semibold tabular-nums text-white">
              {time}
            </span>
            <span className="h-0.5 flex-1 rounded-full bg-[#174B37]" />
          </div>
        ) : null}
      </div>
    </div>
  );
}
