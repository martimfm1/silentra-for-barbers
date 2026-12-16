import { cookies } from 'next/headers';
import { EnterpriseCommercialPortal } from './enterprise-commercial-portal';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Área comercial | Silentra for Barbers' };

export default async function EnterpriseCommercialPage() {
  const locale = (await cookies()).get('locale')?.value === 'en' ? 'en' : 'pt';
  return <EnterpriseCommercialPortal locale={locale} />;
}
