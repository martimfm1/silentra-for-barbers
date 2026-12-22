import { cookies } from 'next/headers';
import { EnterpriseQuoteExperience } from './quote-experience';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Proposta Enterprise | Silentra for Barbers',
  robots: { index: false, follow: false },
};

export default async function PublicEnterpriseQuotePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const [{ token }, cookieStore] = await Promise.all([params, cookies()]);
  const locale = cookieStore.get('locale')?.value === 'en' ? 'en' : 'pt';
  return <EnterpriseQuoteExperience token={token} locale={locale} />;
}
