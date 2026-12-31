'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { CustomerBookingsNavigation } from '@/components/customer-portal/customer-bookings-navigation';

export function CustomerPortalNavigationGate({
  children,
}: {
  children: ReactNode;
}) {
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch('/api/customer-portal/session', {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
      .then((response) => {
        if (active) setAuthenticated(response.ok);
      })
      .catch(() => {
        if (active) setAuthenticated(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <div
        className={
          authenticated
            ? 'pb-[calc(7rem+env(safe-area-inset-bottom))] transition-[padding-left] duration-200 ease-out motion-reduce:transition-none lg:pb-0 lg:pl-[var(--customer-sidebar-width,16rem)]'
            : ''
        }
      >
        {children}
      </div>
      <CustomerBookingsNavigation authenticated={authenticated} />
    </>
  );
}
