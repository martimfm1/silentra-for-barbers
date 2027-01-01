import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { SiteNavbar } from '@/components/site-navbar';
import { EnterpriseLanding } from './enterprise-landing';

export const metadata: Metadata = {
  title: 'Enterprise | Silentra for Barbers',
  description:
    'Uma solução comercial adaptada à dimensão, equipa e operação da tua rede de barbearias.',
  alternates: { canonical: 'https://barbers.silentra.me/enterprise' },
  openGraph: {
    title: 'Enterprise | Silentra for Barbers',
    description: 'Preços à medida para equipas e operações multi-localização.',
    url: 'https://barbers.silentra.me/enterprise',
    siteName: 'Silentra for Barbers',
    locale: 'pt_PT',
    type: 'website',
  },
};

export default async function EnterprisePage() {
  const locale = (await cookies()).get('locale')?.value === 'en' ? 'en' : 'pt';
  return (
    <div className="min-h-screen overflow-x-clip bg-[#101010] text-[#F5F5F5] antialiased">
      <SiteNavbar />
      <EnterpriseLanding locale={locale} />
    </div>
  );
}
