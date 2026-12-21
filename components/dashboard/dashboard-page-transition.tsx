'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

const DASHBOARD_HIERARCHY = [
  '/dashboard',
  '/dashboard/agenda',
  '/dashboard/clientes',
  '/dashboard/qr-code',
  '/dashboard/servicos',
  '/dashboard/equipa',
  '/dashboard/analytics',
  '/dashboard/loyalty',
  '/dashboard/pos',
  '/dashboard/billing',
  '/dashboard/settings',
] as const;

function getSection(pathname: string) {
  return pathname.replace(/^\/dashboard\/?/, '').split('/')[0] || 'home';
}

function getHierarchyIndex(pathname: string) {
  const exact = DASHBOARD_HIERARCHY.indexOf(
    pathname as (typeof DASHBOARD_HIERARCHY)[number],
  );
  if (exact !== -1) return exact;

  let bestIndex = 0;
  let bestLength = 0;
  DASHBOARD_HIERARCHY.forEach((item, index) => {
    if (
      item !== '/dashboard' &&
      pathname.startsWith(`${item}/`) &&
      item.length > bestLength
    ) {
      bestIndex = index;
      bestLength = item.length;
    }
  });
  return bestIndex;
}

function getTransitionKey(pathname: string, searchParams: URLSearchParams) {
  if (pathname === '/dashboard/agenda') {
    return `${pathname}?view=${searchParams.get('view') === 'calendar' ? 'calendar' : 'lines'}`;
  }
  return pathname;
}

type TransitionState = {
  key: string;
  direction: 1 | -1;
};

export function DashboardPageTransition({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const reducedMotion = useReducedMotion();
  const section = getSection(pathname);
  const targetKey = getTransitionKey(pathname, searchParams);
  const targetIndex = getHierarchyIndex(pathname);

  const [transition, setTransition] = useState<TransitionState>(() => ({
    key: targetKey,
    direction: 1,
  }));

  useEffect(() => {
    setTransition((previous) => {
      if (previous.key === targetKey) return previous;

      const previousPath = previous.key.split('?')[0];
      const previousIndex = getHierarchyIndex(previousPath);
      const movingInHierarchy = targetIndex - previousIndex;

      const direction: 1 | -1 =
        movingInHierarchy === 0
          ? targetKey.includes('view=calendar')
            ? 1
            : -1
          : movingInHierarchy > 0
            ? 1
            : -1;

      return { key: targetKey, direction };
    });
  }, [targetIndex, targetKey]);

  return (
    <div
      className={cn('grid w-full min-w-0 [perspective:1400px]', className)}
      style={{ transformStyle: 'preserve-3d' }}
    >
      <AnimatePresence
        initial={false}
        mode="popLayout"
        custom={transition.direction}
      >
        <motion.div
          key={transition.key}
          custom={transition.direction}
          initial={
            reducedMotion
              ? { opacity: 0 }
              : {
                  opacity: 0,
                  y: transition.direction > 0 ? 72 : -72,
                  scale: 0.965,
                  rotateX: transition.direction > 0 ? -7 : 7,
                  transformOrigin:
                    transition.direction > 0 ? '50% 0%' : '50% 100%',
                  filter: 'blur(8px)',
                }
          }
          animate={
            reducedMotion
              ? { opacity: 1 }
              : {
                  opacity: 1,
                  y: 0,
                  scale: 1,
                  rotateX: 0,
                  filter: 'blur(0px)',
                }
          }
          exit={
            reducedMotion
              ? { opacity: 0 }
              : {
                  opacity: 0,
                  y: transition.direction > 0 ? -48 : 48,
                  scale: 0.975,
                  rotateX: transition.direction > 0 ? 6 : -6,
                  transformOrigin:
                    transition.direction > 0 ? '50% 100%' : '50% 0%',
                  filter: 'blur(6px)',
                  transition: {
                    duration: 0.2,
                    ease: [0.7, 0, 0.84, 0],
                  },
                }
          }
          transition={
            reducedMotion
              ? { duration: 0.01 }
              : {
                  opacity: { duration: 0.3, ease: [0.16, 1, 0.3, 1] },
                  y: { duration: 0.4, ease: [0.16, 1, 0.3, 1] },
                  scale: { duration: 0.4, ease: [0.16, 1, 0.3, 1] },
                  rotateX: { duration: 0.4, ease: [0.16, 1, 0.3, 1] },
                  filter: { duration: 0.3, ease: [0.16, 1, 0.3, 1] },
                }
          }
          className="dashboard-transition-panel col-start-1 row-start-1 w-full min-w-0 will-change-transform [backface-visibility:hidden]"
          data-dashboard-section={section}
          data-dashboard-direction={transition.direction > 0 ? 'down' : 'up'}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
