import type { Metadata } from 'next';
import { CustomerPortalPage } from '@/components/customer-portal/customer-portal-page';

export const metadata: Metadata = {
  title: 'A minha conta | Silentra',
  description: 'Gere os teus dados pessoais, preferências e segurança da conta.',
};

export default async function CustomerAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string | string[] }>;
}) {
  const params = await searchParams;
  const initialEmail = Array.isArray(params.email) ? params.email[0] : params.email;

  return <CustomerPortalPage section="account" initialEmail={initialEmail} />;
}
