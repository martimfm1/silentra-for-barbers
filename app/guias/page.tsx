import Link from 'next/link';
import { JsonLd } from '@/components/seo/json-ld';
import {
  PublicHero,
  publicLink,
  publicMain,
} from '@/components/marketing/public-ui';
import { SiteNavbar } from '@/components/site-navbar';
import { guides } from '@/data/guides';
import { breadcrumbs } from '@/lib/seo/json-ld';
import { pageMetadata } from '@/lib/seo/metadata';
import { absoluteUrl } from '@/lib/seo/site';

export const metadata = pageMetadata('/guias');

export default function GuidesPage() {
  return (
    <div
      lang="pt-PT"
      className="min-h-screen overflow-x-clip bg-[var(--bg-canvas)] antialiased"
    >
      <JsonLd
        graph={[
          {
            '@type': 'ItemList',
            name: 'Guias para gerir a barbearia',
            itemListElement: guides.map((guide, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              name: guide.title,
              url: absoluteUrl(`/guias/${guide.slug}`),
            })),
          },
          breadcrumbs([{ name: 'Guias', path: '/guias' }]),
        ]}
      />
      <SiteNavbar />
      <main>
        <div className={publicMain}>
          <PublicHero
            title="Guias para gerir melhor a barbearia."
            intro="Respostas práticas às dúvidas que aparecem entre um corte e o seguinte. Servem-te mesmo que não uses a Silentra."
          />
          <ul className="mt-14 border-t border-[var(--border-subtle)] lg:mt-20">
            {guides.map((guide) => (
              <li
                key={guide.slug}
                className="border-b border-[var(--border-subtle)]"
              >
                <Link
                  href={`/guias/${guide.slug}`}
                  className="group grid gap-3 py-8 outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] lg:grid-cols-[3fr_2fr] lg:items-baseline lg:gap-16 lg:py-10"
                >
                  <h2 className="text-balance text-2xl font-semibold leading-tight tracking-[-0.04em] underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-[var(--color-primary)] sm:text-3xl">
                    {guide.title}
                  </h2>
                  <p className="max-w-xl text-pretty text-base leading-relaxed text-[var(--text-secondary)]">
                    {guide.summary}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-12 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
            Estás a escolher uma ferramenta? Vê a{' '}
            <Link href="/alternatives" className={publicLink}>
              comparação entre plataformas
            </Link>{' '}
            ou os{' '}
            <Link href="/plans" className={publicLink}>
              planos da Silentra
            </Link>
            .
          </p>
        </div>
      </main>
    </div>
  );
}
