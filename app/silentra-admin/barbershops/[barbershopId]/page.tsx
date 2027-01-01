import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getPlatformAdminContext } from '@/lib/internal/platform-admin';
import SilentraAdminBarbershopWorkspace from '@/app/_silentra-admin/barbershop-workspace';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Silentra Admin | Gestão da barbearia',
  robots: { index: false, follow: false },
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function SilentraAdminBarbershopPage({
  params,
}: {
  params: Promise<{ barbershopId: string }>;
}) {
  const { barbershopId } = await params;
  if (!UUID_RE.test(barbershopId)) notFound();

  const context = await getPlatformAdminContext();
  if (!context) {
    const { createClient } = await import('@/lib/supabase/server');
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user)
      redirect(
        '/login?redirect=%2Fsilentra-admin%2Fbarbershops%2F' +
          encodeURIComponent(barbershopId),
      );
    notFound();
  }

  return <SilentraAdminBarbershopWorkspace barbershopId={barbershopId} />;
}
