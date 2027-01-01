import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { PublicHero, publicLink } from '@/components/marketing/public-ui';
import LoyaltyStore from './loyalty-store';
import { getPublicProfileBySlug } from '@/lib/barbershops/public-profile';
import { getLoyaltyTenantBySlug } from '@/lib/loyalty/public-tenant';

interface LoyaltyPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: LoyaltyPageProps): Promise<Metadata> {
  const { slug } = await params;
  const profile = await getPublicProfileBySlug(slug);
  const tenant = await getLoyaltyTenantBySlug(slug);
  if (!profile || !tenant) return {};

  const title = `Fidelização ${profile.name} | Silentra`;
  const description = `Consulta os teus pontos, recompensas e benefícios da ${profile.name}.`;
  return {
    title,
    description,
    alternates: {
      canonical: `/barbershops/${encodeURIComponent(profile.slug)}/loyalty`,
    },
    robots: { index: false, follow: true },
  };
}

export default async function LoyaltyPage({ params }: LoyaltyPageProps) {
  const { slug } = await params;
  const profile = await getPublicProfileBySlug(slug);
  const tenant = await getLoyaltyTenantBySlug(slug);

  if (!profile || !profile.barbershop_id || !tenant) notFound();

  return (
    <main className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased">
      <div className="mx-auto w-full max-w-7xl px-4 pb-16 pt-5 sm:px-6 lg:px-8">
        <Link
          href={`/barbershops/${encodeURIComponent(profile.slug)}`}
          className={`${publicLink} inline-flex min-h-11 max-w-[55%] items-center`}
        >
          Voltar à barbearia
        </Link>
        <div className="mt-10 sm:mt-16">
          <PublicHero
            title="Fica perto da tua próxima recompensa."
            intro={`O programa de fidelização da ${profile.name}. Entras com o teu email e um código de confirmação, sem palavra-passe e sem criar mais uma conta.`}
          />
        </div>
        <div className="mt-12 sm:mt-16">
          <LoyaltyStore slug={profile.slug} shopName={profile.name} />
        </div>
      </div>
    </main>
  );
}
