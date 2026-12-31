import type { Metadata } from 'next';
import { CustomerPortalPage } from '@/components/customer-portal/customer-portal-page';

export const metadata: Metadata = {
  title: 'Pontos e recompensas | Silentra',
  description: 'Consulta o teu saldo de pontos, histórico e recompensas de fidelização.',
};

export default async function CustomerPointsPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string | string[] }>;
}) {
  const params = await searchParams;
  const initialEmail = Array.isArray(params.email) ? params.email[0] : params.email;

  return <CustomerPortalPage section="points" initialEmail={initialEmail} />;
}
