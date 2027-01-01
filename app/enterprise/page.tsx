import { pageMetadata } from '@/lib/seo/metadata';
import { cookies } from 'next/headers';
import { SiteNavbar } from '@/components/site-navbar';
import { EnterpriseLanding } from './enterprise-landing';

export const metadata = pageMetadata('/enterprise');

export default async function EnterprisePage() {
  const locale = (await cookies()).get('locale')?.value === 'en' ? 'en' : 'pt';
  return (
    <div className="min-h-screen overflow-x-clip bg-[#101010] text-[#F5F5F5] antialiased">
      <SiteNavbar />
      <EnterpriseLanding locale={locale} />
    </div>
  );
}
