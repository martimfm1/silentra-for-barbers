import { SiteNavbar } from '@/components/site-navbar';
import {
  MyBookingsPage,
  type CustomerPortalSection,
} from '@/components/customer-portal/my-bookings-page';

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
    <div className="min-h-[100svh] overflow-x-clip bg-[#101010] text-[var(--text-primary)] antialiased">
      <SiteNavbar />
      <div className="w-full pb-12 pt-28 sm:pt-36">
        <MyBookingsPage
          section={initialAppointmentId ? 'appointments' : section}
          initialEmail={initialEmail}
          initialAppointmentId={initialAppointmentId}
        />
      </div>
    </div>
  );
}
