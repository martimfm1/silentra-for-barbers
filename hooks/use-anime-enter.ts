'use client';

import { animate, createScope } from 'animejs';
import { useEffect, useRef } from 'react';
import { SILENTRA_MOTION } from '@/lib/motion/tokens';
import { prefersReducedMotion } from '@/lib/motion/reduced-motion';

export function useAnimeEnter<T extends HTMLElement>(enabled = true) {
  const elementRef = useRef<T | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const element = elementRef.current;
    if (!element || prefersReducedMotion()) return;

    const scope = createScope({ root: elementRef }).add(() => {
      animate(element, {
        opacity: [0, 1],
        translateY: [8, 0],
        duration: SILENTRA_MOTION.duration.enter,
        ease: SILENTRA_MOTION.easing.enter,
      });
    });

    return () => scope.revert();
  }, [enabled]);

  return elementRef;
}
