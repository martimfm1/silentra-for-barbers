import type { Metadata } from 'next';
import { CustomerPortalPage } from '@/components/customer-portal/customer-portal-page';

export const metadata: Metadata = {
  title: 'As minhas marcações | Silentra',
  description: 'Consulta e gere as tuas marcações, pagamentos e próximos serviços.',
};

export default async function CustomerAppointmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string | string[]; appointmentId?: string | string[] }>;
}) {
  const params = await searchParams;
  const initialEmail = Array.isArray(params.email) ? params.email[0] : params.email;
  const initialAppointmentId = Array.isArray(params.appointmentId)
    ? params.appointmentId[0]
    : params.appointmentId;

  return (
    <CustomerPortalPage
      section="appointments"
      initialEmail={initialEmail}
      initialAppointmentId={initialAppointmentId}
    />
  );
}
