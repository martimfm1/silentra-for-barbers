import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { SiteNavbar } from '@/components/site-navbar';
import {
  LightPanel,
  PublicHero,
  RuledSection,
  publicMain,
  publicOutline,
} from '@/components/marketing/public-ui';
import { PwaInstallButton } from '@/components/pwa-install-button';

export const metadata: Metadata = {
  title: 'Instalar a aplicação Silentra for Barbers',
  description:
    'Adiciona a Silentra ao ecrã principal do teu iPhone ou Android e acede à dashboard da tua barbearia como uma aplicação.',
  alternates: {
    canonical: 'https://barbers.silentra.me/instalar',
  },
  robots: {
    index: false,
    follow: true,
  },
};

const features = [
  {
    title: { pt: 'Agenda e marcações', en: 'Appointments and calendar' },
    description: {
      pt: 'Consulta e gere as marcações sem teres de procurar o site no navegador.',
      en: 'Review and manage bookings without searching for the site in your browser.',
    },
  },
  {
    title: { pt: 'Clientes e equipa', en: 'Clients and team' },
    description: {
      pt: 'Acede aos contactos, serviços e equipa a partir do mesmo painel.',
      en: 'Access clients, services and your team from the same dashboard.',
    },
  },
  {
    title: { pt: 'Acesso rápido', en: 'Quick access' },
    description: {
      pt: 'Abre a Silentra através de um ícone no ecrã principal.',
      en: 'Open Silentra from an icon on your home screen.',
    },
  },
] as const;

export default async function InstallAppPage() {
  const cookieStore = await cookies();
  const english = cookieStore.get('locale')?.value === 'en';
  const locale = english ? 'en' : 'pt';

  return (
    <div className="min-h-screen overflow-x-clip bg-[#101010] text-[#F5F5F5] antialiased">
      <SiteNavbar />
      <main className={publicMain}>
        <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr] lg:items-center lg:gap-16">
          <PublicHero
            title={
              english
                ? 'Your barbershop. One tap away.'
                : 'A tua barbearia. Sempre à mão.'
            }
            intro={
              english
                ? 'Add Silentra to your home screen. Your agenda, clients, services and team stay in one place.'
                : 'Adiciona a Silentra ao ecrã principal. A agenda, os clientes, os serviços e a equipa continuam no mesmo lugar.'
            }
          >
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <PwaInstallButton locale={locale} />
              <Link href="/dashboard" className={publicOutline}>
                {english ? 'Open dashboard' : 'Abrir o painel'}
              </Link>
            </div>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-[var(--text-secondary)]">
              {english
                ? 'This is the web app, not a native iOS package. There is nothing to download from a store.'
                : 'Esta é a aplicação Web, não um pacote iOS nativo. Não há nada para descarregar numa loja.'}
            </p>
          </PublicHero>

          <figure className="mx-auto w-full max-w-sm">
            <LightPanel className="!p-6 sm:!p-8">
              <p className="text-base text-[#5C5C5C]">
                {english ? 'Today' : 'Hoje'}
              </p>
              <p className="mt-1 text-5xl font-semibold tracking-[-0.055em] tabular-nums">
                09:30
              </p>
              <p className="mt-1 text-lg font-semibold tracking-[-0.02em]">
                {english ? 'Haircut' : 'Corte de cabelo'}
              </p>
              <ul className="mt-6 divide-y divide-[#D4D4D4] border-t border-[#D4D4D4]">
                {[
                  ['11:00', english ? 'Beard trim' : 'Aparar barba'],
                  ['14:30', english ? 'Haircut + beard' : 'Corte e barba'],
                  ['16:00', english ? 'Haircut' : 'Corte de cabelo'],
                ].map(([time, service]) => (
                  <li key={time} className="flex gap-6 py-4 text-base">
                    <span className="font-semibold tabular-nums">{time}</span>
                    {service}
                  </li>
                ))}
              </ul>
            </LightPanel>
            <figcaption className="mt-4 text-sm leading-6 text-[var(--text-secondary)]">
              {english
                ? 'Illustrative preview. Your data loads after you sign in.'
                : 'Pré-visualização ilustrativa. Os teus dados aparecem depois de iniciares sessão.'}
            </figcaption>
          </figure>
        </div>

        <div className="mt-20 grid gap-x-10 lg:mt-32 lg:grid-cols-3">
          {features.map((feature) => (
            <article
              key={feature.title.pt}
              className="border-t border-[var(--border-subtle)] py-8"
            >
              <h2 className="text-xl font-semibold tracking-[-0.03em] sm:text-2xl">
                {english ? feature.title.en : feature.title.pt}
              </h2>
              <p className="mt-3 max-w-md text-base leading-relaxed text-[var(--text-secondary)]">
                {english ? feature.description.en : feature.description.pt}
              </p>
            </article>
          ))}
        </div>

        <RuledSection
          className="mt-8 lg:mt-12"
          title={
            english ? 'How to add it on iPhone' : 'Como instalar no iPhone'
          }
          intro={
            english
              ? 'If you do not see the option, open the page directly in Safari rather than an in-app browser.'
              : 'Se não encontrares a opção, abre o endereço diretamente no Safari e não dentro de outra aplicação.'
          }
        >
          <ol className="-my-5 divide-y divide-[var(--border-subtle)]">
            {(english
              ? [
                  'Open this page in Safari.',
                  'Tap Share.',
                  'Choose “Add to Home Screen” and confirm.',
                ]
              : [
                  'Abre esta página no Safari.',
                  'Toca em Partilhar.',
                  'Escolhe «Adicionar ao ecrã principal» e confirma.',
                ]
            ).map((step, index) => (
              <li
                key={step}
                className="flex gap-6 py-5 text-xl font-semibold leading-snug tracking-[-0.03em] sm:text-2xl"
              >
                <span
                  aria-hidden="true"
                  className="tabular-nums text-[var(--text-secondary)]"
                >
                  {index + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </RuledSection>
      </main>
    </div>
  );
}
