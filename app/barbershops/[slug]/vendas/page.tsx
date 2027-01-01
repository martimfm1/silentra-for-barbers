import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  LightPanel,
  PublicHero,
  publicDark,
  publicH2,
  publicLink,
  publicPrimary,
} from '@/components/marketing/public-ui';
import { absoluteUrl } from '@/lib/seo/site';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  getPublicProfileBySlug,
  isValidPublicProfileSlug,
} from '@/lib/barbershops/public-profile';

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function getData(slug: string) {
  if (!isValidPublicProfileSlug(slug)) return null;
  const profile = await getPublicProfileBySlug(slug);
  if (!profile) return null;

  const db = createAdminClient();
  const { data: services } = await db
    .from('services')
    .select('id,name,price,duration,popular')
    .eq('barbershop_id', profile.barbershop_id ?? profile.id)
    .eq('is_active', true)
    .order('popular', { ascending: false })
    .order('name', { ascending: true });

  return { profile, services: services ?? [] };
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await getData(slug);
  if (!data) return {};
  const title = `Serviços e preços | ${data.profile.name}`;
  const description = `Consulta os serviços, preços e horários da ${data.profile.name}. Escolhe o serviço e marca o teu horário online.`;
  return {
    title,
    description,
    alternates: {
      // Same services as the profile, which is the page to show in search.
      canonical: absoluteUrl(`/barbershops/${encodeURIComponent(slug)}`),
    },
  };
}

const money = (value: number) =>
  new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(
    Number(value) || 0,
  );

export default async function PublicSalesPage({ params }: PageProps) {
  const { slug } = await params;
  const data = await getData(slug);
  if (!data) notFound();

  const { profile, services } = data;
  return (
    <main className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased">
      <div className="mx-auto w-full max-w-7xl px-4 pb-20 pt-5 sm:px-6 lg:px-8 lg:pb-32">
        <Link
          href={`/barbershops/${slug}`}
          className={`${publicLink} inline-flex min-h-11 items-center`}
        >
          Voltar à barbearia
        </Link>
        <div className="mt-10 sm:mt-16">
          <PublicHero
            title="Escolhe o teu próximo serviço."
            intro={`Serviços e preços da ${profile.name}${profile.city ? `, ${profile.city}` : ''}. Escolhe o que queres e marca a hora online.`}
          >
            <Link
              href={`/barbershops/${slug}`}
              className={`${publicPrimary} mt-8`}
            >
              Escolher horário
            </Link>
          </PublicHero>
        </div>

        <LightPanel className="mt-14 sm:mt-20">
          <div className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:gap-16">
            <h2 className={publicH2}>Serviços disponíveis</h2>
            {services.length === 0 ? (
              <p className="text-base text-[#5C5C5C]">
                Ainda não existem serviços publicados.
              </p>
            ) : (
              <ul className="-my-5 divide-y divide-[#D4D4D4]">
                {services.map((service) => (
                  <li
                    key={service.id}
                    className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-3 py-5 sm:grid-cols-[1fr_auto_auto]"
                  >
                    <div className="min-w-0">
                      <h3 className="text-xl font-semibold tracking-[-0.03em]">
                        {service.name}
                      </h3>
                      <p className="mt-0.5 text-base text-[#5C5C5C]">
                        {Number(service.duration) || 0} min
                        {service.popular ? ', mais procurado' : ''}
                      </p>
                    </div>
                    <p className="text-2xl font-semibold tabular-nums tracking-[-0.04em]">
                      {money(Number(service.price))}
                    </p>
                    <Link
                      href={`/barbershops/${slug}`}
                      aria-label={`Marcar ${service.name}`}
                      className={`${publicDark} col-span-2 sm:col-span-1`}
                    >
                      Marcar
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </LightPanel>
      </div>
    </main>
  );
}
