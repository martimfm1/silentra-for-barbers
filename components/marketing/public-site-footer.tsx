'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';

const PUBLIC_FOOTER_PATHS = new Set([
  '/',
  '/plans',
  '/enterprise',
  '/barbershops',
  '/software-gestao-barbearia',
  '/agenda-online-barbearia',
  '/marcacoes-online-barbearia',
  '/instalar',
  '/changelog',
  '/help',
  '/guias',
  '/security',
  '/legal',
  '/terms',
  '/privacy',
  '/cookies',
  '/booking-terms',
  '/billing-policy',
  '/acceptable-use',
  '/dpa',
  '/subprocessors',
  '/alternatives',
]);

export function PublicSiteFooter({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isPublicRoute =
    PUBLIC_FOOTER_PATHS.has(pathname) ||
    pathname.startsWith('/changelog/') ||
    pathname.startsWith('/alternatives/') ||
    pathname.startsWith('/guias/');

  if (!isPublicRoute) return null;
  return <>{children}</>;
}
