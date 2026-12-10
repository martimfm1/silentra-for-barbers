import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getPlatformAdminContext } from '@/lib/internal/platform-admin';
import MaintenanceAdmin from './maintenance-admin';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Silentra | Manutenção da plataforma',
  robots: { index: false, follow: false },
};

export default async function MaintenanceAdminPage() {
  const context = await getPlatformAdminContext();
  if (!context) {
    const { createClient } = await import('@/lib/supabase/server');
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect('/login?redirect=%2Fsilentra-admin%2Fmanutencao');
    notFound();
  }
  return <MaintenanceAdmin />;
}
