'use client';

import { animate, createScope } from 'animejs';
import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { SILENTRA_MOTION } from '@/lib/motion/tokens';


export function useAnimeHeight<T extends HTMLElement>(
  heightPercent: number,
  enabled = true,
) {
  const elementRef = useRef<T | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const element = elementRef.current;
    if (!element || !enabled) return;

    const targetHeight = `${Math.max(0, Math.min(100, heightPercent))}%`;
    if (reducedMotion) {
      element.style.height = targetHeight;
      return;
    }

    const scope = createScope({ root: elementRef }).add(() => {
      animate(element, {
        height: ['0%', targetHeight],
        duration: SILENTRA_MOTION.duration.enter,
        ease: SILENTRA_MOTION.easing.enter,
      });
    });

    return () => scope.revert();
  }, [heightPercent, enabled, reducedMotion]);

  return elementRef;
}
