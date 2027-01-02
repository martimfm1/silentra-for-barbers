'use client';

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { parseFigure } from '@/lib/motion/count';
import { REDUCED_MOTION_QUERY } from '@/lib/motion/reduced-motion';

const DURATION = 500;

/** The server has no layout to measure. */
const useIsomorphicLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Counts a figure up when it first appears, and from the old to the new value
 * when it changes. The real value is always what React renders, so it is there
 * without JavaScript, for search engines and with reduced motion.
 */
export function AnimatedNumber({
  value,
  className,
  rootMargin = '0px',
}: {
  value: ReactNode;
  className?: string;
  /** Match the margin of a surrounding `Reveal`, so both start together. */
  rootMargin?: string;
}) {
  const text =
    typeof value === 'string' || typeof value === 'number'
      ? String(value)
      : null;
  const ref = useRef<HTMLSpanElement | null>(null);
  const shown = useRef(0);

  useIsomorphicLayoutEffect(() => {
    const element = ref.current;
    if (!element || text === null) return;

    const write = (next: string) => {
      if (element.firstChild) element.firstChild.nodeValue = next;
    };
    // A previous count may have left a step of it behind.
    write(text);

    const figure = parseFigure(text);
    if (!figure) return;
    if (
      window.matchMedia(REDUCED_MOTION_QUERY).matches ||
      figure.value === shown.current
    ) {
      shown.current = figure.value;
      return;
    }

    let frame = 0;
    const run = () => {
      const from = shown.current;
      const startedAt = performance.now();
      write(figure.format(from));
      const step = (now: number) => {
        const progress = Math.min(1, Math.max(0, now - startedAt) / DURATION);
        if (progress === 1) {
          shown.current = figure.value;
          write(text);
          return;
        }
        const eased = 1 - (1 - progress) ** 4;
        shown.current = from + (figure.value - from) * eased;
        write(figure.format(shown.current));
        frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };

    const box = element.getBoundingClientRect();
    let observer: IntersectionObserver | undefined;
    if (box.bottom > 0 && box.top < window.innerHeight) {
      run();
    } else {
      observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          observer?.disconnect();
          run();
        },
        { rootMargin },
      );
      observer.observe(element);
    }

    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [text, rootMargin]);

  if (text === null) return value;
  return (
    <span ref={ref} className={className}>
      {text}
    </span>
  );
}
