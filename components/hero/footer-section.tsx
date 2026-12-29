import Link from 'next/link';
import { cookies } from 'next/headers';
import { Sparkles } from 'lucide-react';

export async function FooterSection({ locale }: { locale?: 'pt' | 'en' } = {}) {
  const cookieLocale = (await cookies()).get('locale')?.value;
  const activeLocale = locale ?? (cookieLocale === 'en' ? 'en' : 'pt');
  const pt = activeLocale === 'pt';

  return (
    <footer className="relative overflow-hidden border-t border-white/[0.07] px-4 py-12 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
      <div className="mx-auto max-w-7xl">
        <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-end lg:gap-10">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] uppercase tracking-[0.34em] text-zinc-300">
              <Sparkles className="size-3.5 text-emerald-300" />
              Silentra for barbers
            </div>
            <h2 className="mt-5 max-w-2xl text-3xl font-semibold tracking-tighter text-zinc-50 sm:text-4xl">
              {pt
                ? 'Um SaaS feito para transformar marcações em fluxo, e fluxo em receita.'
                : 'A SaaS that turns bookings into momentum, and momentum into revenue.'}
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-6 text-zinc-400 sm:text-base">
              {pt
                ? 'Agenda, confirmações, lembretes e gestão da barbearia num produto que simplifica o trabalho e deixa o cliente avançar sem fricção.'
                : 'Appointments, confirmations, reminders and barbershop management in one place, making every visit easier from start to finish.'}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="silentra-section-block rounded-2xl bg-white/[0.02] p-5 sm:p-6">
              <p className="text-xs uppercase tracking-[0.3em] text-zinc-500">
                {pt ? 'Produto' : 'Product'}
              </p>
              <div className="mt-4 grid gap-3 text-sm text-zinc-300">
                <Link
                  href="/software-gestao-barbearia"
                  className="transition-colors hover:text-zinc-50"
                >
                  {pt
                    ? 'Software de gestão para barbearias'
                    : 'Barbershop management software'}
                </Link>
                <Link
                  href="/agenda-online-barbearia"
                  className="transition-colors hover:text-zinc-50"
                >
                  {pt
                    ? 'Agenda online para barbearias'
                    : 'Online booking calendar'}
                </Link>
                <Link
                  href="/marcacoes-online-barbearia"
                  className="transition-colors hover:text-zinc-50"
                >
                  {pt
                    ? 'Marcações online para barbearias'
                    : 'Online booking system'}
                </Link>
                <Link
                  href="/barbershops"
                  className="transition-colors hover:text-zinc-50"
                >
                  {pt ? 'Encontrar barbearias' : 'Find barbershops'}
                </Link>
                <Link
                  href="/onboarding"
                  className="transition-colors hover:text-zinc-50"
                >
                  {pt ? 'Criar espaço' : 'Create a workspace'}
                </Link>
                <Link
                  href="/login"
                  className="transition-colors hover:text-zinc-50"
                >
                  {pt ? 'Entrar' : 'Sign in'}
                </Link>
              </div>
            </div>

            <div className="silentra-section-block rounded-2xl bg-white/[0.02] p-5 sm:p-6">
              <p className="text-xs uppercase tracking-[0.3em] text-zinc-500">
                {pt ? 'Contacto' : 'Contact'}
              </p>
              <div className="mt-4 grid gap-3 text-sm text-zinc-300">
                <a
                  href="mailto:support@silentra.me"
                  className="transition-colors hover:text-zinc-50"
                >
                  support@silentra.me
                </a>
                <a
                  href="https://instagram.com/silentra.barbers"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-zinc-50"
                >
                  Instagram
                </a>
                <a
                  href="https://tiktok.com/@silentra.dev"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-zinc-50"
                >
                  TikTok
                </a>
                <a
                  href="https://facebook.com/silentra.dev"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-zinc-50"
                >
                  Facebook
                </a>
                <a
                  href="https://discord.gg/PwHWWyrGxe"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-zinc-50"
                >
                  Discord
                </a>
              </div>
            </div>
          </div>
        </div>

        <div className="relative mt-8 flex flex-col gap-4 border-t border-white/[0.07] pt-6 text-sm text-zinc-500 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © 2026{' '}
            <a
              href="https://silentra.me/"
              aria-label="Site institucional da Silentra"
              className="transition-colors hover:text-zinc-300"
            >
              Silentra
            </a>
            {pt
              ? '. Feito para barbearias modernas.'
              : '. Built for modern barbershops.'}
          </p>
          <div className="flex flex-wrap gap-4">
            <Link
              href="/legal"
              className="transition-colors hover:text-zinc-300"
            >
              {pt ? 'Centro legal' : 'Legal centre'}
            </Link>
            <Link
              href="/terms"
              className="transition-colors hover:text-zinc-300"
            >
              {pt ? 'Termos' : 'Terms'}
            </Link>
            <Link
              href="/booking-terms"
              className="transition-colors hover:text-zinc-300"
            >
              {pt ? 'Reservas' : 'Bookings'}
            </Link>
            <Link
              href="/privacy"
              className="transition-colors hover:text-zinc-300"
            >
              {pt ? 'Privacidade' : 'Privacy'}
            </Link>
            <Link
              href="https://status.silentra.me"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-zinc-300"
            >
              {pt ? 'Estado da plataforma' : 'Platform status'}
            </Link>
            <Link
              href="/cookies"
              className="transition-colors hover:text-zinc-300"
            >
              {pt ? 'Cookies' : 'Cookies'}
            </Link>
            <Link
              href="/registo"
              className="transition-colors hover:text-zinc-300"
            >
              {pt ? 'Começar grátis' : 'Start free'}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
