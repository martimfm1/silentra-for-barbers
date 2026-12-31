import { CustomerPortalPage } from '@/components/customer-portal/customer-portal-page';

export default async function CustomerAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string | string[] }>;
}) {
  const params = await searchParams;
  const initialEmail = Array.isArray(params.email) ? params.email[0] : params.email;

  return <CustomerPortalPage section="account" initialEmail={initialEmail} />;
}
