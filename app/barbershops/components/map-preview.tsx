'use client';

import dynamic from 'next/dynamic';
import { publicLink } from '@/components/marketing/public-ui';
import { SilentraLoading } from '@/components/ui/silentra-loading';
import type { MapPreviewProps } from '@/types/marketplace/components';

const MapInner = dynamic(() => import('./map-inner'), {
  ssr: false,
  loading: () => (
    <div
      className="flex h-full w-full items-center justify-center bg-[#191919] text-[var(--text-primary)]"
      aria-label="A carregar o mapa"
      role="status"
    >
      <SilentraLoading variant="compact" />
    </div>
  ),
});

export function MapPreview({
  shops,
  onSelectShop,
  userLocation,
}: MapPreviewProps) {
  return (
    <section aria-label="Mapa de barbearias">
      <div className="isolate h-[min(38rem,calc(100svh-12rem))] min-h-[24rem] overflow-hidden rounded-3xl bg-[#191919]">
        <MapInner
          shops={shops}
          onSelectShop={onSelectShop}
          userLocation={userLocation}
        />
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
        {userLocation
          ? 'O mapa está centrado na tua localização. '
          : 'Seleciona uma barbearia para veres os detalhes. '}
        Mapa ©{' '}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
          className={publicLink}
        >
          OpenStreetMap
        </a>{' '}
        e{' '}
        <a
          href="https://carto.com/attributions"
          target="_blank"
          rel="noreferrer"
          className={publicLink}
        >
          CARTO
        </a>
      </p>
    </section>
  );
}
