import Link from 'next/link';
import { cookies } from 'next/headers';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import { TrustpilotReviewCollector } from '@/components/marketing/trustpilot-review-collector';

type FooterLink = {
  label: string;
  href: string;
  external?: boolean;
};

export async function FooterSection() {
  const cookieLocale = (await cookies()).get('locale')?.value;
  const pt = cookieLocale !== 'en';
  const year = new Date().getFullYear();

  const groups: { title: string; links: FooterLink[] }[] = [
    {
      title: pt ? 'Produto' : 'Product',
      links: [
        { label: pt ? 'Software de gestão' : 'Management software', href: '/software-gestao-barbearia' },
        { label: pt ? 'Agenda online' : 'Online calendar', href: '/agenda-online-barbearia' },
        { label: pt ? 'Marcações online' : 'Online bookings', href: '/marcacoes-online-barbearia' },
        { label: pt ? 'Planos e preços' : 'Plans and pricing', href: '/plans' },
        { label: pt ? 'Comparar plataformas' : 'Compare platforms', href: '/alternativas' },
        { label: 'Enterprise', href: '/enterprise' },
      ],
    },
    {
      title: pt ? 'Para barbearias' : 'For barbershops',
      links: [
        { label: pt ? 'Criar conta grátis' : 'Create a free account', href: '/registo' },
        { label: pt ? 'Entrar na plataforma' : 'Sign in', href: '/login' },
        { label: pt ? 'Instalar aplicação' : 'Install the app', href: '/instalar' },
        { label: pt ? 'Encontrar barbearias' : 'Find a barbershop', href: '/barbershops' },
      ],
    },
    {
      title: pt ? 'Comparar' : 'Compare',
      links: [
        { label: 'Booksy', href: '/alternativas/booksy' },
        { label: 'BUK', href: '/alternativas/buk' },
        { label: 'Fresha', href: '/alternativas/fresha' },
        { label: 'AppBarber', href: '/alternativas/appbarber' },
        { label: 'Treatwell', href: '/alternativas/treatwell' },
      ],
    },
    {
      title: pt ? 'Recursos e suporte' : 'Resources and support',
      links: [
        { label: pt ? 'Novidades da plataforma' : 'Product updates', href: '/changelog' },
        { label: pt ? 'Centro de Ajuda' : 'Help Centre', href: '/help' },
        { label: pt ? 'Segurança' : 'Security', href: '/security' },
        { label: pt ? 'Estado da plataforma' : 'Platform status', href: 'https://status.silentra.me', external: true },
        { label: pt ? 'Contactar suporte' : 'Contact support', href: 'mailto:support@silentra.me', external: true },
        { label: 'Instagram', href: 'https://instagram.com/silentra.barbers', external: true },
        { label: 'Discord', href: 'https://discord.gg/PwHWWyrGxe', external: true },
      ],
    },
    {
      title: pt ? 'Legal' : 'Legal',
      links: [
        { label: pt ? 'Centro legal' : 'Legal centre', href: '/legal' },
        { label: pt ? 'Termos e condições' : 'Terms and conditions', href: '/terms' },
        { label: pt ? 'Política de reservas' : 'Booking policy', href: '/booking-terms' },
        { label: pt ? 'Política de faturação' : 'Billing policy', href: '/billing-policy' },
      ],
    },
    {
      title: pt ? 'Privacidade e dados' : 'Privacy and data',
      links: [
        { label: pt ? 'Política de privacidade' : 'Privacy policy', href: '/privacy' },
        { label: pt ? 'Política de cookies' : 'Cookie policy', href: '/cookies' },
        { label: pt ? 'Utilização aceitável' : 'Acceptable use', href: '/acceptable-use' },
        { label: 'DPA — ' + (pt ? 'Tratamento de dados' : 'Data processing'), href: '/dpa' },
        { label: pt ? 'Subprocessadores' : 'Subprocessors', href: '/subprocessors' },
      ],
    },
  ];

  return (
    <footer
      aria-label={pt ? 'Rodapé do site' : 'Website footer'}
      className="relative overflow-hidden border-t border-white/[0.08] bg-[#0B0B0C] px-4 py-10 sm:px-6 sm:py-12 lg:px-8 lg:py-14"
    >
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-8 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 sm:p-7 lg:grid-cols-[1fr_auto] lg:items-center lg:gap-12 lg:p-8">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.28em] text-zinc-300">
              <Sparkles className="size-3.5 text-emerald-300" aria-hidden="true" />
              Silentra for Barbers
            </div>
            <h2 className="mt-4 text-2xl font-semibold tracking-[-0.045em] text-zinc-50 sm:text-3xl">
              {pt
                ? 'Mais controlo sobre a barbearia. Menos trabalho à volta das marcações.'
                : 'More control over your barbershop. Less work around bookings.'}
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-400">
              {pt
                ? 'Agenda, clientes, equipa e fidelização numa plataforma criada para simplificar a operação diária.'
                : 'Calendar, customers, team and loyalty in one platform built to simplify daily operations.'}
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row lg:min-w-[15rem] lg:flex-col">
            <Link
              href="/registo"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-300 px-5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#141415]"
            >
              {pt ? 'Começar grátis' : 'Start for free'}
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/plans"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/10 px-5 text-sm font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200"
            >
              {pt ? 'Explorar planos' : 'Explore plans'}
            </Link>
          </div>
        </div>

        <nav
          aria-label={pt ? 'Navegação do rodapé' : 'Footer navigation'}
          className="mt-10 grid grid-cols-2 gap-x-6 gap-y-9 sm:grid-cols-3 lg:grid-cols-6 lg:gap-8"
        >
          {groups.map((group) => (
            <section key={group.title} className="min-w-0">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-200">
                {group.title}
              </h3>
              <ul className="mt-4 grid gap-3">
                {group.links.map((item) => (
                  <li key={item.href}>
                    {item.external ? (
                      <a
                        href={item.href}
                        target={item.href.startsWith('mailto:') ? undefined : '_blank'}
                        rel={item.href.startsWith('mailto:') ? undefined : 'noopener noreferrer'}
                        className="text-[13px] leading-5 text-zinc-500 transition-colors hover:text-zinc-100 focus-visible:text-zinc-100 focus-visible:outline-none"
                      >
                        {item.label}
                      </a>
                    ) : (
                      <Link
                        href={item.href}
                        className="text-[13px] leading-5 text-zinc-500 transition-colors hover:text-zinc-100 focus-visible:text-zinc-100 focus-visible:outline-none"
                      >
                        {item.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>

        <div className="mt-10 flex flex-col items-center gap-3 border-t border-white/[0.08] py-7 text-center">
          <p className="text-xs font-medium text-zinc-400">
            {pt ? 'A tua experiência ajuda-nos a melhorar.' : 'Your experience helps us improve.'}
          </p>
          <TrustpilotReviewCollector />
        </div>

        <div className="mt-10 flex flex-col gap-4 border-t border-white/[0.08] pt-6 text-xs text-zinc-600 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year}{' '}
            <a
              href="https://www.silentra.me/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-400 transition-colors hover:text-zinc-200"
            >
              Silentra
            </a>
            {pt ? ' — Feito para barbearias modernas.' : ' — Built for modern barbershops.'}
          </p>
          <p className="max-w-2xl leading-5 sm:text-right">
            {pt
              ? 'A Silentra fornece tecnologia de gestão e marcações. Cada barbearia mantém a responsabilidade pelos serviços que presta.'
              : 'Silentra provides booking and management technology. Each barbershop remains responsible for the services it provides.'}
          </p>
        </div>
      </div>
    </footer>
  );
}
