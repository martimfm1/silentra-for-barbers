import { CustomerPortalPage } from '@/components/customer-portal/customer-portal-page';

export default async function CustomerBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    email?: string | string[];
    appointmentId?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const initialEmail = Array.isArray(params.email) ? params.email[0] : params.email;
  const initialAppointmentId = Array.isArray(params.appointmentId)
    ? params.appointmentId[0]
    : params.appointmentId;

  return (
    <CustomerPortalPage
      section="home"
      initialEmail={initialEmail}
      initialAppointmentId={initialAppointmentId}
    />
  );
}
