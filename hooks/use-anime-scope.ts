'use client';

import { createScope } from 'animejs';
import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/hooks/use-reduced-motion';


/**
 * Creates an Anime.js scope for a component subtree.
 * Keep `setup` stable with useCallback so the scope is not recreated on every render.
 */
export function useAnimeScope<T extends HTMLElement>(
  setup: (root: T) => void,
) {
  const root = useRef<T | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const element = root.current;
    if (!element || reducedMotion) return;

    const scope = createScope({ root }).add(() => {
      setup(element);
    });

    return () => scope.revert();
  }, [setup, reducedMotion]);

  return root;
}
