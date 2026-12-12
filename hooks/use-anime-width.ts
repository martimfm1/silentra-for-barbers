'use client';

import { animate, createScope } from 'animejs';
import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { SILENTRA_MOTION } from '@/lib/motion/tokens';


export function useAnimeWidth<T extends HTMLElement>(widthPercent: number) {
  const elementRef = useRef<T | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;

    const targetWidth = `${Math.max(0, Math.min(100, widthPercent))}%`;
    if (reducedMotion) {
      element.style.width = targetWidth;
      return;
    }

    const scope = createScope({ root: elementRef }).add(() => {
      animate(element, {
        width: ['0%', targetWidth],
        duration: SILENTRA_MOTION.duration.enter,
        ease: SILENTRA_MOTION.easing.enter,
      });
    });

    return () => scope.revert();
  }, [widthPercent, reducedMotion]);

  return elementRef;
}
