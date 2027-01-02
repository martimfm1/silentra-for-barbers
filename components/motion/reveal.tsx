'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { REVEAL_MARGIN } from '@/components/motion/reveal-margin';
import { REDUCED_MOTION_QUERY } from '@/lib/motion/reduced-motion';

/**
 * Plays the entrance of its `data-rise`, `data-land` and `data-grow`
 * descendants once, when the block scrolls into view. Content is only hidden
 * after this runs, and only when it is still below the fold, so nothing depends
 * on JavaScript to be readable.
 */
export function Reveal({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || window.matchMedia(REDUCED_MOTION_QUERY).matches) return;
    if (element.getBoundingClientRect().top < window.innerHeight) return;

    element.dataset.reveal = 'wait';
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        element.dataset.reveal = 'in';
        observer.disconnect();
      },
      { rootMargin: REVEAL_MARGIN },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      delete element.dataset.reveal;
    };
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
