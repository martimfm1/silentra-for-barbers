import { JsonLd } from '@/components/seo/json-ld';
import { siteGraph } from '@/lib/seo/json-ld';
import { pageMetadata } from '@/lib/seo/metadata';
import { cookies, headers } from 'next/headers';
import { SiteNavbar } from '@/components/site-navbar';
import { LocalizedHomepage } from '@/components/hero/localized-homepage';
import { LocalizedPricingSection } from '@/components/hero/localized-pricing-section';
import { PlatformMaintenancePage } from '@/components/platform-maintenance-page';
import { getPlatformMaintenanceState } from '@/lib/internal/platform-maintenance';

export const metadata = pageMetadata('/');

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
      <JsonLd graph={siteGraph()} />
      <SiteNavbar />
      <LocalizedHomepage locale={locale}>
        <LocalizedPricingSection locale={locale} />
      </LocalizedHomepage>
    </div>
  );
}
