import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { SiteNavbar } from '@/components/site-navbar';
import { LocalizedHomepage } from '@/components/hero/localized-homepage';
import { LocalizedPricingSection } from '@/components/hero/localized-pricing-section';
import { PlatformMaintenancePage } from '@/components/platform-maintenance-page';
import { getPlatformMaintenanceState } from '@/lib/internal/platform-maintenance';

export const metadata: Metadata = {
  title: 'Software para Barbearias | Agenda, Fidelização e Clientes — Silentra',
  description:
    'Agenda online, lembretes por email e fidelização para barbearias em Portugal. A Silentra não cobra comissão por marcação. Pro por 9,90 €/mês até 5 barbeiros. Começa grátis.',
  alternates: {
    canonical: 'https://barbers.silentra.me/',
  },
  openGraph: {
    type: 'website',
    title: 'Software para Barbearias | Agenda e Fidelização — Silentra',
    description:
      'Agenda online, lembretes por email e fidelização para barbearias. A Silentra não cobra comissão por marcação. Pro por 9,90 €/mês até 5 barbeiros.',
    url: 'https://barbers.silentra.me/',
    siteName: 'Silentra for Barbers',
    locale: 'pt_PT',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Silentra for Barbers — agenda e fidelização para barbearias',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title:
      'Software de Gestão e Agendamento para Barbearias | Silentra for Barbers',
    description:
      'Agenda online, clientes e gestão da barbearia num só painel. Começa grátis.',
    images: ['/og-image.png'],
  },
};

async function HomeStructuredData() {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const graph = [
    {
      '@type': 'WebSite',
      '@id': 'https://barbers.silentra.me/#website',
      url: 'https://barbers.silentra.me/',
      name: 'Silentra for Barbers',
      alternateName: 'Silentra for Barbers',
      inLanguage: ['pt-PT', 'en'],
    },
    {
      '@type': 'Organization',
      '@id': 'https://barbers.silentra.me/#organization',
      url: 'https://barbers.silentra.me/',
      name: 'Silentra for Barbers',
      alternateName: 'Silentra for Barbers',
      logo: 'https://barbers.silentra.me/icon-round-1024.png',
    },
    {
      '@type': 'SoftwareApplication',
      '@id': 'https://barbers.silentra.me/#software',
      name: 'Silentra for Barbers',
      url: 'https://barbers.silentra.me/',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web browser',
      description:
        'Agenda online, lembretes por email, gestão de clientes e fidelização para barbearias. Marcações sem conta do cliente.',
      inLanguage: ['pt-PT', 'en'],
      provider: { '@id': 'https://barbers.silentra.me/#organization' },
      isAccessibleForFree: true,
    },
  ];

  return (
    <script
      type="application/ld+json"
      nonce={nonce}
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({
          '@context': 'https://schema.org',
          '@graph': graph,
        }).replace(/</g, '\\u003c'),
      }}
    />
  );
}

export default async function LandingPage() {
  const localeCookie = (await cookies()).get('locale')?.value;
  const locale: 'pt' | 'en' = localeCookie === 'en' ? 'en' : 'pt';
  const requestHeaders = await headers();
  const maintenanceBypass =
    requestHeaders.get('x-silentra-maintenance-bypass') === 'true';
  let maintenanceActive = false;
  let maintenanceNotice: Awaited<ReturnType<typeof getPlatformMaintenanceState>>['notice'] = null;
  if (!maintenanceBypass) {
    try {
      const maintenance = await getPlatformMaintenanceState();
      maintenanceActive = maintenance.active;
      maintenanceNotice = maintenance.notice;
    } catch {
      // Maintenance controls availability; an unexpected control-plane failure
      // must not take the public homepage offline.
      console.error('[PLATFORM_MAINTENANCE_HOMEPAGE_UNAVAILABLE]');
    }
  }
  if (maintenanceActive) {
    return <PlatformMaintenancePage notice={maintenanceNotice} locale={locale} />;
  }

  return (
    <div
      className="relative min-h-screen overflow-hidden text-[var(--text-primary)] antialiased"
      style={{
        backgroundColor: 'var(--bg-canvas)',
      }}
    >
      <HomeStructuredData />
      <SiteNavbar />
      <LocalizedHomepage locale={locale}>
        <LocalizedPricingSection locale={locale} />
      </LocalizedHomepage>
    </div>
  );
}
