'use client';

import { useMemo } from 'react';
import { usePathname } from 'next/navigation';
import { useDashboardLocation } from '@/context/DashboardLocationContext';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { getPlanNavigation } from '@/app/dashboard/_components/dashboard-plan-navigation';

/** Navigation of the barbershop's current plan, for this person's role. */
export function usePlanNavigation() {
  const pathname = usePathname();
  const { plan, hasFeature, loading } = useFeatureAccess();
  const { isAdmin, deniedAreas, resolving } = useDashboardLocation();
  const navigation = useMemo(
    () =>
      getPlanNavigation({ plan, hasFeature, isAdmin, deniedAreas, pathname }),
    [deniedAreas, hasFeature, isAdmin, pathname, plan],
  );
  return { navigation, loading: loading || resolving };
}
