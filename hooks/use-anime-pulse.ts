'use client';

import { animate, createScope } from 'animejs';
import { useEffect, useRef } from 'react';
import { SILENTRA_MOTION } from '@/lib/motion/tokens';
import { prefersReducedMotion } from '@/lib/motion/reduced-motion';

export function useAnimePulse<T extends HTMLElement>(value: number | string) {
  const elementRef = useRef<T | null>(null);
  const previousValue = useRef(value);

  useEffect(() => {
    if (Object.is(previousValue.current, value)) return;
    previousValue.current = value;

    const element = elementRef.current;
    if (!element || prefersReducedMotion()) return;

    const scope = createScope({ root: elementRef }).add(() => {
      animate(element, {
        scale: [
          {
            to: 1.035,
            duration: SILENTRA_MOTION.duration.micro / 2,
            ease: SILENTRA_MOTION.easing.standard,
          },
          {
            to: 1,
            duration: SILENTRA_MOTION.duration.micro / 2,
            ease: SILENTRA_MOTION.easing.standard,
          },
        ],
      });
    });

    return () => scope.revert();
  }, [value]);

  return elementRef;
}
