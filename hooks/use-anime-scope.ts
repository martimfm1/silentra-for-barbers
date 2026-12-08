'use client';

import { createScope } from 'animejs';
import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '@/lib/motion/reduced-motion';

/**
 * Creates an Anime.js scope for a component subtree.
 * Keep `setup` stable with useCallback so the scope is not recreated on every render.
 */
export function useAnimeScope<T extends HTMLElement>(
  setup: (root: T) => void,
) {
  const root = useRef<T | null>(null);

  useEffect(() => {
    const element = root.current;
    if (!element || prefersReducedMotion()) return;

    const scope = createScope({ root }).add(() => {
      setup(element);
    });

    return () => scope.revert();
  }, [setup]);

  return root;
}
