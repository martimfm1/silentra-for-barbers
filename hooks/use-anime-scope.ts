'use client';

import { createScope } from 'animejs';
import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '@/lib/motion/reduced-motion';

export function useAnimeScope<T extends HTMLElement>(
  setup: (root: T) => void,
) {
  const root = useRef<T | null>(null);
  const setupRef = useRef(setup);

  setupRef.current = setup;

  useEffect(() => {
    const element = root.current;
    if (!element || prefersReducedMotion()) return;

    const scope = createScope({ root }).add(() => {
      setupRef.current(element);
    });

    return () => scope.revert();
  }, []);

  return root;
}
