'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQuery } from '@tanstack/react-query';
import { useBarbershop } from '@/context/BarbershopContext';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import type { NavigationPermission } from '@/app/dashboard/_components/dashboard-plan-navigation';

export interface DashboardLocation {
  id: string;
  name: string;
  address: string | null;
  is_default: boolean;
}

interface LocationPayload {
  locations: DashboardLocation[];
  canSwitch: boolean;
  isAdmin: boolean;
  /** Areas this person cannot open, left out of the navigation. */
  deniedAreas: NavigationPermission[];
}

interface DashboardLocationContextValue extends LocationPayload {
  /** False while the barbershops of this person are still being resolved. */
  ready: boolean;
  /** True while access is being loaded for an account that needs it. */
  resolving: boolean;
  /** Selected barbershop, or null for all of them. */
  activeLocationId: string | null;
  activeLocation: DashboardLocation | null;
  setActiveLocation: (locationId: string | null) => void;
}

const EMPTY: LocationPayload = {
  locations: [],
  canSwitch: false,
  isAdmin: false,
  deniedAreas: [],
};

const DashboardLocationContext = createContext<DashboardLocationContextValue>({
  ...EMPTY,
  ready: false,
  resolving: false,
  activeLocationId: null,
  activeLocation: null,
  setActiveLocation: () => undefined,
});

async function fetchLocations(): Promise<LocationPayload> {
  const response = await fetch('/api/dashboard/location-context', {
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error('LOCATION_CONTEXT_LOAD_FAILED');
  const payload = (await response.json()) as Partial<LocationPayload>;
  return {
    locations: Array.isArray(payload.locations) ? payload.locations : [],
    canSwitch: payload.canSwitch === true,
    isAdmin: payload.isAdmin === true,
    deniedAreas: Array.isArray(payload.deniedAreas) ? payload.deniedAreas : [],
  };
}

const storageKey = (barbershopId: string) =>
  `silentra:dashboard-location:${barbershopId}`;

/** Browsers can refuse storage; the choice then lasts until the page closes. */
function readSavedLocation(barbershopId: string): string | null {
  try {
    return window.localStorage.getItem(storageKey(barbershopId));
  } catch {
    return null;
  }
}

function saveLocation(barbershopId: string, locationId: string | null) {
  try {
    if (locationId)
      window.localStorage.setItem(storageKey(barbershopId), locationId);
    else window.localStorage.removeItem(storageKey(barbershopId));
  } catch {
    // Keep the in-memory choice.
  }
}

export function DashboardLocationProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { barbershopId } = useBarbershop();
  const { hasFeature, loading: planLoading } = useFeatureAccess();
  const enabled =
    !planLoading &&
    Boolean(barbershopId) &&
    (hasFeature('multi_location') || hasFeature('pos'));
  const { data = EMPTY, isPending } = useQuery({
    queryKey: ['dashboard-location-context', barbershopId],
    queryFn: fetchLocations,
    enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  const [saved, setSaved] = useState<{
    barbershopId: string;
    locationId: string | null;
  } | null>(null);

  useEffect(() => {
    if (!barbershopId) return;
    setSaved({
      barbershopId,
      locationId: readSavedLocation(barbershopId),
    });
  }, [barbershopId]);

  const ready =
    !planLoading &&
    Boolean(barbershopId) &&
    saved?.barbershopId === barbershopId &&
    (!enabled || !isPending);

  // A saved choice only counts while the server still lists that barbershop.
  const activeLocation =
    ready && data.canSwitch
      ? (data.locations.find(({ id }) => id === saved?.locationId) ?? null)
      : null;

  const setActiveLocation = useCallback(
    (locationId: string | null) => {
      if (!barbershopId) return;
      saveLocation(barbershopId, locationId);
      setSaved({ barbershopId, locationId });
    },
    [barbershopId],
  );

  const value = useMemo(
    () => ({
      ...data,
      ready,
      resolving: enabled && isPending,
      activeLocationId: activeLocation?.id ?? null,
      activeLocation,
      setActiveLocation,
    }),
    [activeLocation, data, enabled, isPending, ready, setActiveLocation],
  );

  return (
    <DashboardLocationContext.Provider value={value}>
      {children}
    </DashboardLocationContext.Provider>
  );
}

export function useDashboardLocation() {
  return useContext(DashboardLocationContext);
}

/**
 * Location filter of a page. Whoever can switch shares one choice with the
 * sidebar; everyone else keeps a filter that only lives on the page.
 * An empty string means every barbershop the person can see.
 */
export function useLocationFilter() {
  const { canSwitch, activeLocationId, setActiveLocation, ready } =
    useDashboardLocation();
  const [pageLocationId, setPageLocationId] = useState('');
  const setLocationId = useCallback(
    (locationId: string) => {
      if (canSwitch) setActiveLocation(locationId || null);
      else setPageLocationId(locationId);
    },
    [canSwitch, setActiveLocation],
  );
  return [
    canSwitch ? (activeLocationId ?? '') : pageLocationId,
    setLocationId,
    ready,
  ] as const;
}
