import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getPlatformAdminContext } from '@/lib/internal/platform-admin';
import PlatformAdminConsole from '@/app/_silentra-admin/platform-admin-console';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Silentra | Ferramentas administrativas',
  robots: { index: false, follow: false },
};

export default async function SilentraAdminLegacyConsolePage() {
  const context = await getPlatformAdminContext();
  if (!context) {
    const { createClient } = await import('@/lib/supabase/server');
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect('/login?redirect=%2Fsilentra-admin%2Fconsole');
    notFound();
  }

  return <PlatformAdminConsole />;
}
