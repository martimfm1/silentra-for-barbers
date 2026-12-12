'use client';

import { animate, createScope } from 'animejs';
import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { SILENTRA_MOTION } from '@/lib/motion/tokens';


export function useAnimeEnter<T extends HTMLElement>(enabled = true) {
  const elementRef = useRef<T | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!enabled) return;

    const element = elementRef.current;
    if (!element || reducedMotion) return;

    const scope = createScope({ root: elementRef }).add(() => {
      animate(element, {
        opacity: [0, 1],
        translateY: [8, 0],
        duration: SILENTRA_MOTION.duration.enter,
        ease: SILENTRA_MOTION.easing.enter,
      });
    });

    return () => scope.revert();
  }, [enabled, reducedMotion]);

  return elementRef;
}
