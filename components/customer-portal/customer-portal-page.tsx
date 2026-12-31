import Link from 'next/link';
import { SiteNavbar } from '@/components/site-navbar';
import { MyBookingsPage, type CustomerPortalSection } from '@/components/customer-portal/my-bookings-page';

type CustomerPortalPageProps = {
  section: CustomerPortalSection;
  initialEmail?: string;
  initialAppointmentId?: string;
};

export function CustomerPortalPage({
  section,
  initialEmail = '',
  initialAppointmentId,
}: CustomerPortalPageProps) {
  return (
    <div className="silentra-page-shell min-h-screen text-foreground">
      <SiteNavbar />
      <div className="silentra-page-grid" aria-hidden="true" />
      <div className="relative z-[1] w-full px-4 pb-4 pt-24 sm:px-6 sm:pt-28 lg:px-8">
        <MyBookingsPage
          section={initialAppointmentId ? 'appointments' : section}
          initialEmail={initialEmail}
          initialAppointmentId={initialAppointmentId}
        />
      </div>
      <footer className="relative z-[1] mx-auto flex max-w-6xl items-center justify-center border-t border-white/[0.06] px-4 py-8 text-xs text-zinc-600 sm:px-6 lg:px-8">
        <Link href="/barbershops" className="transition-colors hover:text-zinc-400">
          Explorar barbearias
        </Link>
      </footer>
    </div>
  );
}
