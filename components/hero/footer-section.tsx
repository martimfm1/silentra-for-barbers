import Link from 'next/link';
import { cookies } from 'next/headers';
import { BarberIcon } from '@/components/BarberIcon';
import { TrackedMarketingLink } from '@/components/marketing/tracked-marketing-link';
import { TrustpilotReviewCollector } from '@/components/marketing/trustpilot-review-collector';
import { Button } from '@/components/ui/button';

type FooterLink = {
  label: string;
  href: string;
  external?: boolean;
};

const linkClass =
  'inline-flex min-h-11 items-center rounded-md text-sm leading-5 text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] focus-visible:text-[var(--text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] lg:min-h-9';

export async function FooterSection() {
  const cookieLocale = (await cookies()).get('locale')?.value;
  const pt = cookieLocale !== 'en';
  const year = new Date().getFullYear();

  const groups: { title: string; links: FooterLink[] }[] = [
    {
      title: pt ? 'Produto' : 'Product',
      links: [
        { label: pt ? 'Funcionalidades' : 'Features', href: '/software-gestao-barbearia' },
        { label: pt ? 'Agenda online' : 'Online calendar', href: '/agenda-online-barbearia' },
        { label: pt ? 'Marcações online' : 'Online bookings', href: '/marcacoes-online-barbearia' },
        { label: pt ? 'Planos e preços' : 'Plans and pricing', href: '/plans' },
        { label: 'Enterprise', href: '/enterprise' },
        { label: pt ? 'Novidades' : 'Changelog', href: '/changelog' },
      ],
    },
    {
      title: pt ? 'Comparar' : 'Compare',
      links: [
        { label: pt ? 'Todas as plataformas' : 'All platforms', href: '/alternatives' },
        { label: 'AppBarber', href: '/alternatives/appbarber' },
        { label: 'Booksy', href: '/alternatives/booksy' },
        { label: 'BUK', href: '/alternatives/buk' },
        { label: 'Fresha', href: '/alternatives/fresha' },
        { label: 'Treatwell', href: '/alternatives/treatwell' },
      ],
    },
    {
      title: pt ? 'Acesso' : 'Access',
      links: [
        { label: pt ? 'Criar barbearia' : 'Create a barbershop', href: '/registo' },
        { label: pt ? 'Entrar na plataforma' : 'Sign in', href: '/login' },
        { label: pt ? 'Instalar aplicação' : 'Install the app', href: '/instalar' },
        { label: pt ? 'Encontrar barbearias' : 'Find a barbershop', href: '/barbershops' },
      ],
    },
    {
      title: pt ? 'Ajuda' : 'Help',
      links: [
        { label: pt ? 'Centro de ajuda' : 'Help centre', href: '/help' },
        { label: pt ? 'Guias para barbearias' : 'Guides (Portuguese)', href: '/guias' },
        { label: pt ? 'Contactar suporte' : 'Contact support', href: 'mailto:support@silentra.me', external: true },
        { label: pt ? 'Estado da plataforma' : 'Platform status', href: 'https://status.silentra.me', external: true },
        { label: pt ? 'Segurança' : 'Security', href: '/security' },
        { label: 'Instagram', href: 'https://instagram.com/silentra.barbers', external: true },
        { label: 'Discord', href: 'https://discord.gg/PwHWWyrGxe', external: true },
      ],
    },
    {
      title: 'Legal',
      links: [
        { label: pt ? 'Centro legal' : 'Legal centre', href: '/legal' },
        { label: pt ? 'Termos e condições' : 'Terms and conditions', href: '/terms' },
        { label: pt ? 'Privacidade' : 'Privacy', href: '/privacy' },
        { label: 'Cookies', href: '/cookies' },
        { label: pt ? 'Reservas' : 'Bookings', href: '/booking-terms' },
        { label: pt ? 'Faturação' : 'Billing', href: '/billing-policy' },
        { label: pt ? 'Utilização aceitável' : 'Acceptable use', href: '/acceptable-use' },
        { label: pt ? 'Tratamento de dados' : 'Data processing', href: '/dpa' },
        { label: pt ? 'Subprocessadores' : 'Subprocessors', href: '/subprocessors' },
      ],
    },
  ];

  return (
    <footer
      aria-label={pt ? 'Rodapé do site' : 'Website footer'}
      className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-8 py-16 sm:py-24 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
          <h2 className="max-w-[14ch] text-balance text-[clamp(2.25rem,5.5vw,4.5rem)] font-semibold leading-[1] tracking-[-0.05em]">
            {pt
              ? 'O próximo cliente pode marcar sozinho.'
              : 'Your next customer can book on their own.'}
          </h2>
          <div className="shrink-0 lg:pb-2">
            <Button asChild size="lg" className="w-full px-6 sm:w-auto">
              <TrackedMarketingLink
                href="/registo"
                ctaId="site_start_free_footer"
                ctaLocation="site_footer"
              >
                {pt ? 'Criar barbearia grátis' : 'Create a free barbershop'}
              </TrackedMarketingLink>
            </Button>
            <p className="mt-4 text-sm text-[var(--text-secondary)]">
              {pt
                ? 'Grátis para 1 barbeiro. Sem cartão.'
                : 'Free for 1 barber. No card needed.'}
            </p>
          </div>
        </div>

        <nav
          aria-label={pt ? 'Navegação do rodapé' : 'Footer navigation'}
          className="grid grid-cols-2 gap-x-6 gap-y-10 border-t border-[var(--border-subtle)] py-12 sm:grid-cols-3 lg:grid-cols-5 lg:gap-8"
        >
          {groups.map((group) => (
            <section key={group.title} className="min-w-0">
              <h3 className="text-sm font-semibold">{group.title}</h3>
              <ul className="mt-2">
                {group.links.map((item) => (
                  <li key={item.href}>
                    {item.external ? (
                      <a
                        href={item.href}
                        target={item.href.startsWith('mailto:') ? undefined : '_blank'}
                        rel={item.href.startsWith('mailto:') ? undefined : 'noopener noreferrer'}
                        className={linkClass}
                      >
                        {item.label}
                      </a>
                    ) : (
                      <Link prefetch={false} href={item.href} className={linkClass}>
                        {item.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>

        <div className="flex flex-col gap-8 border-t border-[var(--border-subtle)] py-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <BarberIcon className="size-10 shrink-0" />
            <div>
              <p className="font-heading text-lg font-semibold leading-6 tracking-tight">
                Silentra
              </p>
              <p className="text-[11px] tracking-[0.14em] text-[var(--text-secondary)]">
                BUILT FOR THE CRAFT.
              </p>
            </div>
          </div>
          <TrustpilotReviewCollector />
        </div>

        <div className="flex flex-col gap-3 pb-10 text-[13px] leading-6 text-[var(--text-secondary)] lg:flex-row lg:items-baseline lg:justify-between lg:gap-12">
          <p className="shrink-0">
            © {year}{' '}
            <a
              href="https://www.silentra.me/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-[var(--border-strong)] underline-offset-4 transition-colors hover:text-[var(--text-primary)]"
            >
              Silentra
            </a>
          </p>
          <p className="max-w-[110ch] text-pretty lg:text-right">
            {pt
              ? 'A Silentra fornece tecnologia de gestão e marcações. Cada barbearia mantém a responsabilidade pelos serviços que presta.'
              : 'Silentra provides booking and management technology. Each barbershop remains responsible for the services it provides.'}
          </p>
        </div>
      </div>
    </footer>
  );
}
