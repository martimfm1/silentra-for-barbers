import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getPlatformAdminContext } from '@/lib/internal/platform-admin';
import SilentraAdminCommandCenter from '@/app/_silentra-admin/command-center';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Silentra | Centro de controlo',
  robots: { index: false, follow: false },
};

export default async function SilentraAdminPage() {
  const context = await getPlatformAdminContext();
  if (!context) {
    const { createClient } = await import('@/lib/supabase/server');
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login?redirect=%2Fsilentra-admin');
    notFound();
  }

  return <SilentraAdminCommandCenter adminEmail={context.user.email ?? null} />;
}
