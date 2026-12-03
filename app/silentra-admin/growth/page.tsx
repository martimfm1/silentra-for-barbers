import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getPlatformAdminContext } from '@/lib/internal/platform-admin';
import GrowthConsole from './growth-console';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Growth Intelligence | Silentra',
  robots: { index: false, follow: false },
};

export default async function SilentraGrowthPage() {
  const context = await getPlatformAdminContext();
  if (!context) notFound();
  return <GrowthConsole />;
}
