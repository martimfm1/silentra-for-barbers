import Image from 'next/image';
import Link from 'next/link';
import { FAQAccordion } from '@/components/alternatives/faq-accordion';
import { FairnessNote } from '@/components/alternatives/fairness-note';
import {
  PlatformFinder,
  type FinderPlatform,
} from '@/components/alternatives/platform-finder';
import { SiteNavbar } from '@/components/site-navbar';
import { Button } from '@/components/ui/button';
import {
  alternatives,
  formatVerifiedDate,
  generalAlternativeFaqs,
  needs,
  silentra,
  TEAM_SIZES,
  VERIFIED_ON,
  type Facts,
} from '@/data/alternatives';

const statusesFor = (facts: Facts) =>
  Object.fromEntries(needs.map(({ key }) => [key, facts[key].status]));

const platforms: FinderPlatform[] = [
  {
    id: 'silentra',
    name: silentra.name,
    tagline: silentra.tagline,
    href: '/plans',
    linkLabel: 'Ver os planos da Silentra',
    prices: TEAM_SIZES.map(silentra.price),
    statuses: statusesFor(silentra.facts),
  },
  ...alternatives.map((item) => ({
    id: item.slug,
    name: item.name,
    tagline: item.tagline,
    href: `/alternatives/${item.slug}`,
    linkLabel: `Comparar a Silentra com ${item.article} ${item.name}`,
    prices: TEAM_SIZES.map(item.price),
    statuses: statusesFor(item.facts),
  })),
];

const kinds = [
  {
    title: 'Agenda com marketplace',
    body: 'Trazem-te clientes que ainda não te conhecem. Em troca, apareces ao lado de outras barbearias e, nalguns casos, pagas pela primeira visita.',
    fit: 'Faz sentido se tens cadeiras vazias para encher.',
  },
  {
    title: 'Agenda e gestão',
    body: 'Organizam marcações, equipa e clientes a partir do teu próprio link. Trazer gente nova continua a depender de ti. É aqui que está a Silentra.',
    fit: 'Faz sentido se já tens clientes e queres menos trabalho à volta deles.',
  },
  {
    title: 'Mensagens e calendário',
    body: 'Não custa nada e é pessoal. Cada marcação passa por ti, mesmo quando estás a cortar.',
    fit: 'Faz sentido se trabalhas sozinho e tens poucas marcações por dia.',
  },
];

const container = 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8';

export function AlternativesHub() {
  return (
    <main className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <SiteNavbar />

      <header>
        <div className={`${container} pb-14 pt-32 sm:pb-20 sm:pt-40`}>
          <h1 className="max-w-4xl text-balance text-[clamp(2.5rem,6vw,4rem)] font-semibold leading-[1.02] tracking-[-0.05em]">
            Compara antes de mudares de agenda.
          </h1>
          <p className="mt-6 max-w-[60ch] text-pretty text-base leading-7 text-[var(--text-secondary)] sm:text-lg sm:leading-8">
            Dez opções para gerir marcações, com a Silentra avaliada pelos
            mesmos critérios. Lemos as fontes oficiais, dizemos onde cada uma é
            melhor e assinalamos o que não conseguimos confirmar.
          </p>
          <p className="mt-6 text-sm text-[var(--text-secondary)]">
            Verificado a {formatVerifiedDate(VERIFIED_ON)}
          </p>
        </div>
      </header>

      <section
        id="comparacoes"
        aria-labelledby="finder-heading"
        className="scroll-mt-24 border-t border-[var(--border-subtle)]"
      >
        <div className={`${container} py-14 sm:py-20`}>
          <h2
            id="finder-heading"
            className="mb-10 max-w-2xl text-balance text-[1.75rem] font-semibold leading-tight tracking-[-0.04em] sm:text-4xl"
          >
            Começa pela tua barbearia.
          </h2>
          <PlatformFinder platforms={platforms} needs={needs} />
        </div>
      </section>

      <section
        aria-labelledby="kinds-heading"
        className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      >
        <div className={`${container} py-14 sm:py-20`}>
          <h2
            id="kinds-heading"
            className="max-w-2xl text-balance text-[1.75rem] font-semibold leading-tight tracking-[-0.04em] sm:text-4xl"
          >
            São três formas diferentes de encher a agenda.
          </h2>
          <div className="mt-10 grid gap-10 md:grid-cols-3 md:gap-12">
            {kinds.map((kind) => (
              <div key={kind.title}>
                <h3 className="text-lg font-semibold tracking-[-0.02em]">
                  {kind.title}
                </h3>
                <p className="mt-3 text-pretty text-sm leading-7 text-[var(--text-secondary)]">
                  {kind.body}
                </p>
                <p className="mt-4 text-pretty text-sm leading-7">{kind.fit}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="hub-faq-heading">
        <div
          className={`${container} grid gap-8 py-14 sm:py-20 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-16`}
        >
          <h2
            id="hub-faq-heading"
            className="text-balance text-[1.75rem] font-semibold leading-tight tracking-[-0.04em]"
          >
            Como fizemos as comparações
          </h2>
          <div>
            <FAQAccordion items={generalAlternativeFaqs} />
            <div className="mt-8">
              <FairnessNote />
            </div>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="customer-heading"
        className="border-t border-[var(--border-subtle)]"
      >
        <div
          className={`${container} grid items-center gap-8 py-14 sm:py-20 md:grid-cols-2 md:gap-16`}
        >
          <Link
            href="/agendadovictor"
            aria-label="Abrir a página de marcações da AGENDA DO VICTOR"
            className="relative block aspect-[16/10] overflow-hidden rounded-2xl bg-[var(--bg-surface)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-primary)]"
          >
            <Image
              src="https://yzrdpwsfqsazxvwsjobf.supabase.co/storage/v1/object/public/banner/f9cf1bca-22ec-4782-87ca-c338d51fc30d/banner.webp"
              alt="Fotografia da barbearia AGENDA DO VICTOR"
              fill
              sizes="(max-width: 768px) 100vw, 50vw"
              unoptimized
              className="object-cover"
            />
          </Link>
          <div>
            <h2
              id="customer-heading"
              className="text-balance text-[1.75rem] font-semibold leading-tight tracking-[-0.04em] sm:text-4xl"
            >
              Vê como fica numa barbearia a sério.
            </h2>
            <p className="mt-5 max-w-[52ch] text-pretty text-base leading-7 text-[var(--text-secondary)]">
              A AGENDA DO VICTOR, em São João da Madeira, recebe marcações pela
              Silentra. Abre a página e experimenta como se fosses cliente.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/registo">Criar barbearia grátis</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/agendadovictor">Abrir a página do Victor</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
