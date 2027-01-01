'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { publicLink } from '@/components/marketing/public-ui';
import type { UserCoordinates } from '@/types/marketplace/filters';

interface LocationRequestProps {
  value: UserCoordinates | null;
  onChange: (value: UserCoordinates | null) => void;
  autoRequest?: boolean;
  className?: string;
}

type LocationState =
  'idle' | 'requesting' | 'granted' | 'denied' | 'unsupported';

const AUTO_REQUEST_KEY = 'silentra:location-auto-requested';

function wasAutoRequestStarted() {
  try {
    return sessionStorage.getItem(AUTO_REQUEST_KEY) === '1';
  } catch {
    return false;
  }
}

function markAutoRequestStarted() {
  try {
    sessionStorage.setItem(AUTO_REQUEST_KEY, '1');
  } catch {
    // Optional client storage.
  }
}

export function LocationRequest({
  value,
  onChange,
  autoRequest = false,
  className,
}: LocationRequestProps) {
  const [state, setState] = useState<LocationState>(value ? 'granted' : 'idle');
  const requestedRef = useRef(false);

  const requestLocation = useCallback(() => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setState('unsupported');
      return;
    }
    if (requestedRef.current && state === 'requesting') return;
    requestedRef.current = true;
    setState('requesting');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const location: UserCoordinates = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        onChange(location);
        setState('granted');
      },
      (error) => {
        console.warn('[LOCATION_PERMISSION]', error.code, error.message);
        setState(error.code === 1 ? 'denied' : 'idle');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 120000 },
    );
  }, [onChange, state]);

  useEffect(() => {
    // Remove coordinates saved by older versions; precise location stays in memory only.
    try {
      sessionStorage.removeItem('silentra:user-location');
    } catch {
      // Optional client storage.
    }

    if (
      autoRequest &&
      !value &&
      !requestedRef.current &&
      !wasAutoRequestStarted()
    ) {
      markAutoRequestStarted();
      const timer = window.setTimeout(requestLocation, 250);
      return () => window.clearTimeout(timer);
    }
  }, [autoRequest, onChange, requestLocation, value]);

  const row =
    'flex flex-wrap items-center gap-x-4 gap-y-1 text-base leading-relaxed text-[var(--text-secondary)]';

  if (state === 'granted' && value) {
    return (
      <div className={className}>
        <p className={row}>
          <span>
            <span className="font-medium text-[var(--text-primary)]">
              Localização ativa.
            </span>{' '}
            Podes ordenar os resultados pela distância.
          </span>
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setState('idle');
              requestedRef.current = false;
            }}
            className={`${publicLink} min-h-11`}
          >
            Remover localização
          </button>
        </p>
      </div>
    );
  }

  if (state === 'unsupported') {
    return (
      <div className={className}>
        <p className={row}>
          Este navegador não disponibiliza a localização. Podes continuar a
          pesquisar por cidade ou morada.
        </p>
      </div>
    );
  }

  return (
    <div className={className}>
      <p className={row}>
        <span>Queres ver primeiro as barbearias perto de ti?</span>
        <button
          type="button"
          onClick={requestLocation}
          disabled={state === 'requesting'}
          className={`${publicLink} inline-flex min-h-11 items-center gap-2 disabled:opacity-60`}
        >
          {state === 'requesting' ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : null}
          {state === 'requesting' ? 'A localizar…' : 'Ativar localização'}
        </button>
      </p>
      {state === 'denied' ? (
        <p className="text-sm text-[var(--text-secondary)]" role="status">
          A localização foi bloqueada. Ativa-a nas permissões do navegador e
          tenta novamente.
        </p>
      ) : null}
    </div>
  );
}
