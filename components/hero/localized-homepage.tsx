'use client';

import Link from 'next/link';
import { TrackedMarketingLink } from '@/components/marketing/tracked-marketing-link';
import { SavingsCalculator } from '@/components/marketing/savings-calculator';
import { useLanguage } from '@/context/LanguageContext';
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  ChevronRight,
  Gift,
  Mail,
  MapPin,
  MessageCircle,
  QrCode,
  Scissors,
  ShieldCheck,
  Sparkles,
  Store,
  UsersRound,
} from 'lucide-react';
import { motion } from 'motion/react';

const featureIcons = [
  CalendarDays,
  UsersRound,
  Gift,
  BarChart3,
  Mail,
  QrCode,
  ShieldCheck,
  Store,
];

export function LocalizedHomepage({
  locale: localeProp,
}: { locale?: 'pt' | 'en' } = {}) {
  const { locale: contextLocale } = useLanguage();
  const locale = localeProp ?? contextLocale;
  const pt = locale === 'pt';

  const copy = pt
    ? {
        eyebrow: 'Software de gestão feito para barbearias',
        heroTitle: 'A barbearia inteira. Num só lugar.',
        heroText:
          'Passa menos tempo a responder a mensagens e mais tempo a cortar. Dá aos clientes um link para marcarem sozinhos, organiza a agenda e cria motivos para voltarem — com lembretes por email e fidelização.',
        barberCta: 'Criar barbearia grátis',
        customerCta: 'Ver funcionalidades',
        freeNote: 'Plano Free com marcações ilimitadas',
        noCard: 'Sem cartão para começar',
        noAccount: 'Clientes reservam sem conta',
        demoTitle: 'Reservas online sem complicações',
        available: 'Reservas online',
        service: 'Serviço',
        time: 'Horário',
        summary: 'Resumo',
        book: 'Criar a minha página',
        shop: 'A tua barbearia',
        bookingFlow: 'O cliente escolhe. Tu recebes a marcação.',
        customerTitle: 'Menos mensagens. Mais tempo para cortar.',
        customerText:
          'Partilha o teu link ou QR code na bio, no balcão ou no WhatsApp. O cliente escolhe o serviço e o horário e faz a marcação sem criar conta. Tu deixas de interromper o trabalho para combinar cada hora.',
        explore: 'Criar a minha barbearia',
        customerItems: [
          'Link de reserva próprio',
          'Página pública com serviços e equipa',
          'Reservas sem criar conta',
          'Confirmações e lembretes por email',
          'Reagendamento e cancelamento',
          'Google / Apple Calendar',
          'Google / Apple Maps',
          'Fidelização, pontos e recompensas',
        ],
        barberTitle: 'Faz os clientes querer voltar.',
        barberText:
          'Acompanha o histórico, recompensa a frequência e automatiza os aniversários. Junta agenda, clientes e fidelização num só painel, sem depender de folhas soltas ou conversas perdidas.',
        start: 'Começar agora',
        barberItems: [
          'Agenda e marcações',
          'Serviços, duração e disponibilidade',
          'Clientes e histórico',
          'Equipa e permissões',
          'Página e link de reservas',
          'QR code para o balcão',
          'Pontos e recompensas',
          'Confirmações e lembretes por email',
          'Aniversários automáticos no Pro',
          'Histórico e estatísticas',
        ],
        allInOneEyebrow: 'Da marcação à próxima visita',
        allInOneTitle: 'Não percas o contacto depois do corte.',
        allInOneText:
          'Uma boa experiência não acaba quando o cliente sai da cadeira. Mantém o histórico organizado, acompanha a frequência e usa pontos, recompensas e aniversários para incentivar o regresso.',
        flow: [
          'Descobrir',
          'Reservar',
          'Confirmar',
          'Atender',
          'Fidelizar',
          'Voltar',
        ],
        modulesEyebrow: 'O essencial, sem complicar',
        modulesTitle: 'Feita à medida da rotina de uma barbearia.',
        modules: [
          [
            'Agenda',
            'Marcações, disponibilidade, conflitos, duração, pausas e bloqueios.',
          ],
          [
            'Clientes',
            'Histórico, contactos, notas e contexto para atender melhor.',
          ],
          [
            'Fidelização',
            'Pontos, recompensas e aniversários automáticos para incentivar novas visitas.',
          ],
          [
            'Lembretes',
            'Confirmações e lembretes por email para manter o cliente informado.',
          ],
          [
            'Equipa',
            'Organiza os barbeiros, serviços, horários e permissões da barbearia.',
          ],
          [
            'Visão do negócio',
            'Consulta o histórico de clientes e acompanha a atividade da barbearia.',
          ],
        ],
        securityTitle: 'O cliente não precisa de instalar nada.',
        securityText:
          'A reserva acontece através da página pública da tua barbearia. O cliente escolhe o serviço e o horário e pode marcar sem criar conta.',
        proTitle: 'Um preço fixo para equipas pequenas.',
        proText:
          'O Pro custa 9,90 €/mês para até 5 barbeiros. A Silentra não cobra comissão por marcação nem aumenta o preço por cada barbeiro dentro deste limite.',
        finalTitle: 'Tu tratas dos cortes. A Silentra trata da agenda.',
        finalText:
          'Começa grátis, publica o teu link de reservas e dá aos teus clientes uma forma simples de marcar — enquanto constróis uma relação que os faz voltar.',
        finalBarber: 'Criar barbearia',
        finalCustomer: 'Ver planos',
        whatsappLabel: 'Falar connosco no WhatsApp',
        whatsappText:
          'Tens dúvidas ou precisas de ajuda a configurar a tua barbearia? Estamos disponíveis por WhatsApp.',
      }
    : {
        eyebrow: 'Management software built for barbershops',
        heroTitle: 'Your whole barbershop. One place.',
        heroText:
          'Spend less time answering messages and more time cutting. Give customers a link to book on their own, organize your schedule and give them reasons to return — with email reminders and loyalty tools.',
        barberCta: 'Create a free barbershop',
        customerCta: 'See features',
        freeNote: 'Unlimited bookings on Free',
        noCard: 'No card required',
        noAccount: 'Customers book without an account',
        demoTitle: 'Online booking, made simple',
        available: 'Online booking',
        service: 'Service',
        time: 'Time',
        summary: 'Summary',
        book: 'Create my page',
        shop: 'Your barbershop',
        bookingFlow: 'Customers choose. You get the booking.',
        customerTitle: 'Fewer messages. More time for haircuts.',
        customerText:
          'Share your link or QR code in your bio, at the counter or on WhatsApp. Customers choose a service and time and book without creating an account. You stop interrupting your work to arrange every appointment.',
        explore: 'Create my barbershop',
        customerItems: [
          'Direct booking link',
          'Public page with services and team',
          'Book without an account',
          'Email confirmations and reminders',
          'Reschedule and cancel',
          'Google / Apple Calendar',
          'Google / Apple Maps',
          'Loyalty, points and rewards',
        ],
        barberTitle: 'Give customers a reason to return.',
        barberText:
          'Track customer history, reward repeat visits and automate birthdays. Bring your schedule, customers and loyalty tools together in one place, without scattered spreadsheets or lost conversations.',
        start: 'Get started',
        barberItems: [
          'Schedule and bookings',
          'Services, duration and availability',
          'Customers and history',
          'Team roles and permissions',
          'Booking page and direct link',
          'QR code for the counter',
          'Points and rewards',
          'Email confirmations and reminders',
          'Birthday automations on Pro',
          'Customer history and analytics',
        ],
        allInOneEyebrow: 'From booking to the next visit',
        allInOneTitle: 'Keep the relationship going after the haircut.',
        allInOneText:
          'A great experience does not end when the customer leaves the chair. Keep history organized, track visit frequency and use points, rewards and birthdays to encourage return visits.',
        flow: ['Discover', 'Book', 'Confirm', 'Serve', 'Reward', 'Return'],
        modulesEyebrow: 'The essentials, without the clutter',
        modulesTitle: 'Built around the everyday work of a barbershop.',
        modules: [
          [
            'Scheduling',
            'Bookings, availability, conflicts, duration, breaks and blocks.',
          ],
          [
            'Customers',
            'History, contacts, notes and context for better service.',
          ],
          [
            'Loyalty',
            'Points, rewards and automated birthdays to encourage repeat visits.',
          ],
          [
            'Reminders',
            'Email confirmations and reminders to keep customers informed.',
          ],
          [
            'Team',
            'Organize barbers, services, schedules and barbershop permissions.',
          ],
          [
            'Business overview',
            'Review customer history and keep track of barbershop activity.',
          ],
        ],
        securityTitle: 'Customers do not need to install anything.',
        securityText:
          'Bookings happen through your public barbershop page. Customers choose a service and time and can book without creating an account.',
        proTitle: 'One fixed price for small teams.',
        proText:
          'Pro costs €9.90/month for up to 5 barbers. Silentra does not charge a commission on bookings or increase the price per barber within this limit.',
        finalTitle: 'You focus on the cuts. Silentra handles the schedule.',
        finalText:
          'Start for free, publish your booking link and give customers an easy way to book — while building relationships that bring them back.',
        finalBarber: 'Create barbershop',
        finalCustomer: 'View plans',
        whatsappLabel: 'Talk to us on WhatsApp',
        whatsappText:
          'Have questions or need help setting up your barbershop? Contact us on WhatsApp.',
      };

  const services = pt
    ? [
        ['Corte + Barba', '45 min', '20 €'],
        ['Corte', '30 min', '15 €'],
        ['Barba', '20 min', '10 €'],
      ]
    : [
        ['Haircut + Beard', '45 min', '20 €'],
        ['Haircut', '30 min', '15 €'],
        ['Beard', '20 min', '10 €'],
      ];
  const slots = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30'];

  return (
    <main className="relative mt-24 min-w-0 overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <section className="mx-auto w-full max-w-7xl px-4 pb-20 pt-10 sm:px-6 sm:pb-24 lg:px-8 lg:pb-28 lg:pt-16">
        <div className="grid min-w-0 items-center gap-12 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] lg:gap-16">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--color-primary)_24%,transparent)] bg-[color-mix(in_srgb,var(--color-primary)_8%,transparent)] px-3.5 py-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--color-light)]">
              <Sparkles className="size-3.5 text-[var(--color-primary)]" />
              {copy.eyebrow}
            </div>
            <h1 className="mt-7 max-w-2xl text-[2.7rem] font-semibold leading-[0.99] tracking-[-0.065em] text-[var(--text-primary)] sm:text-6xl lg:text-[4.65rem]">
              {copy.heroTitle}
            </h1>
            <p className="mt-6 max-w-[34rem] text-[15px] leading-7 text-[var(--text-secondary)] sm:text-lg">
              {copy.heroText}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
              <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                {pt ? 'Pro · 9,90 €/mês' : 'Pro · €9.90/month'}
              </span>
              <span className="text-[var(--text-secondary)]">·</span>
              <span className="text-[var(--text-secondary)]">
                {pt ? 'Até 5 barbeiros' : 'Up to 5 barbers'}
              </span>
              <span className="text-[var(--text-secondary)]">·</span>
              <span className="text-[var(--color-light)]">
                {pt ? 'Sem comissão por marcação' : 'No booking commission'}
              </span>
            </div>
            <div className="mt-8 grid gap-3 sm:flex sm:flex-wrap">
              <TrackedMarketingLink
                href="/registo"
                ctaId="homepage_start_free_hero"
                ctaLocation="homepage_hero"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-5 text-sm font-semibold text-[var(--bg-canvas)] shadow-[0_8px_24px_color-mix(in_srgb,var(--color-primary)_18%,transparent)] transition-all duration-150 ease-out hover:-translate-y-0.5 hover:bg-[var(--color-light)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] motion-reduce:transform-none motion-reduce:transition-none"
              >
                {copy.barberCta}
                <ArrowRight className="size-4" />
              </TrackedMarketingLink>
              <a
                href="https://wa.me/351965671355?text=Ol%C3%A1%2C%20gostava%20de%20saber%20mais%20sobre%20a%20Silentra%20for%20Barbers."
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--color-accent)_38%,transparent)] bg-[color-mix(in_srgb,var(--color-accent)_10%,transparent)] px-5 text-sm font-semibold text-[var(--color-accent)] transition-colors duration-150 ease-out hover:bg-[color-mix(in_srgb,var(--color-accent)_16%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] motion-reduce:transition-none"
              >
                <MessageCircle className="size-4" />
                {pt ? 'Falar no WhatsApp' : 'Talk on WhatsApp'}
              </a>
              <Link
                href="#howitworks"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/10 bg-[color-mix(in_srgb,var(--bg-surface)_90%,transparent)] px-5 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-150 ease-out hover:border-white/20 hover:bg-[color-mix(in_srgb,var(--bg-surface)_96%,var(--text-primary)_4%)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] motion-reduce:transition-none"
              >
                {copy.customerCta}
                <ChevronRight className="size-4" />
              </Link>
            </div>
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[var(--text-primary)]0">
              {[copy.freeNote, copy.noCard, copy.noAccount].map((item) => (
                <span key={item} className="inline-flex items-center gap-2">
                  <Check className="size-3.5 text-[var(--color-primary)]" />
                  {item}
                </span>
              ))}
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="relative"
          >
            <div className="absolute -inset-10 rounded-full bg-[color-mix(in_srgb,var(--color-primary)_8%,transparent)] blur-3xl" aria-hidden="true" />
            <div className="silentra-gradient-panel relative overflow-hidden rounded-[1.75rem] border border-white/[0.10] bg-[var(--bg-surface)] p-2 shadow-[0_28px_90px_rgb(0_0_0_/_0.32)] sm:p-3">
              <div className="rounded-[1.3rem] border border-white/[0.08] bg-[var(--bg-canvas)]/80 p-4 sm:p-6 lg:p-7">
                <div className="flex items-start justify-between gap-4 border-b border-white/8 pb-5">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--text-primary)]0">
                      {copy.demoTitle}
                    </p>
                    <p className="mt-1 text-lg font-semibold text-[var(--text-primary)]">
                      {copy.shop}
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-primary)]0">
                      {copy.bookingFlow}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--color-primary)_20%,transparent)] bg-[color-mix(in_srgb,var(--color-primary)_7%,transparent)] px-2.5 py-1 text-[11px] text-[var(--color-light)]">
                    <Scissors className="size-3.5" />
                    {copy.available}
                  </span>
                </div>
                <div className="mt-5">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--text-primary)]0">
                      {copy.service}
                    </p>
                    <span className="text-[10px] text-[var(--text-secondary)]">
                      {pt ? 'Preço · duração' : 'Price · duration'}
                    </span>
                  </div>
                  <div className="mt-2 grid gap-2">
                    {services.map(([name, duration, price], index) => (
                      <div
                        key={name}
                        className={`flex min-h-14 items-center justify-between rounded-xl border px-3.5 ${index === 0 ? 'border-[color-mix(in_srgb,var(--color-primary)_28%,transparent)] bg-[color-mix(in_srgb,var(--color-primary)_8%,transparent)]' : 'border-white/8 bg-[color-mix(in_srgb,var(--bg-surface)_88%,transparent)]'}`}
                      >
                        <div>
                          <p className="text-sm font-medium text-[var(--text-primary)]">
                            {name}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--text-primary)]0">
                            {duration}
                          </p>
                        </div>
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {price}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--text-primary)]0">
                    {copy.time}
                  </p>
                  <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {slots.map((slot, index) => (
                      <div
                        key={slot}
                        className={`min-h-10 rounded-lg border py-3 text-center text-xs font-medium ${index === 2 ? 'border-[color-mix(in_srgb,var(--color-primary)_35%,transparent)] bg-[color-mix(in_srgb,var(--color-primary)_10%,transparent)] text-[var(--color-light)]' : 'border-white/8 bg-[color-mix(in_srgb,var(--bg-surface)_88%,transparent)] text-[var(--text-secondary)]'}`}
                      >
                        {slot}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-5 flex flex-col gap-3 border-t border-white/8 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs text-[var(--text-primary)]0">{copy.summary}</p>
                    <p className="mt-1 text-sm text-[var(--text-primary)]">
                      {services[0][0]} · 45 min · 10:00
                    </p>
                  </div>
                  <Link
                    href="/registo"
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-semibold text-[var(--bg-canvas)]"
                  >
                    {copy.book}
                    <ArrowRight className="size-4" />
                  </Link>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            {
              title: pt ? '0% de comissão' : '0% commission',
              text: pt
                ? 'A Silentra não cobra comissão por marcação.'
                : 'Silentra does not charge a commission on bookings.',
              icon: ShieldCheck,
            },
            {
              title: pt ? '9,90 € fixos' : '€9.90 fixed',
              text: pt
                ? 'Um preço mensal para até 5 barbeiros no Pro.'
                : 'One monthly price for up to 5 barbers on Pro.',
              icon: UsersRound,
            },
            {
              title: pt ? 'Fidelização incluída' : 'Loyalty included',
              text: pt
                ? 'Pontos, recompensas e aniversários automáticos no Pro.'
                : 'Points, rewards and birthday automations on Pro.',
              icon: Gift,
            },
          ].map(({ title, text, icon: Icon }) => (
            <article
              key={title}
              className="silentra-section-block flex h-full items-start gap-4 bg-[var(--bg-surface)] p-5 sm:p-6"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[color-mix(in_srgb,var(--color-primary)_20%,transparent)] bg-[color-mix(in_srgb,var(--color-primary)_8%,transparent)] text-[var(--color-light)]">
                <Icon className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--text-primary)]">{title}</p>
                <p className="mt-1 text-xs leading-5 text-[var(--text-primary)]0">{text}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section
        id="howitworks"
        className="scroll-mt-24 mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
      >
        <div className="grid overflow-hidden rounded-[1.5rem] border border-white/[0.08] bg-[color-mix(in_srgb,var(--bg-surface)_76%,transparent)] md:grid-cols-2">
          <div className="border-b border-white/[0.08] p-6 sm:p-8 lg:p-10 md:border-b-0 md:border-r">
            <div className="flex items-center gap-3">
              <Store className="size-5 text-[var(--color-primary)]" />
              <h2 className="text-xl font-semibold text-[var(--text-primary)]">
                {copy.customerTitle}
              </h2>
            </div>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--text-secondary)]">
              {copy.customerText}
            </p>
            <Link
              href="/registo"
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--text-secondary)]"
            >
              {copy.explore}
              <ArrowRight className="size-4" />
            </Link>
            <div className="mt-6 grid gap-x-5 gap-y-3 sm:grid-cols-2">
              {copy.customerItems.map((item) => (
                <div
                  key={item}
                  className="flex items-start gap-2 text-xs text-[var(--text-secondary)]"
                >
                  <Check className="mt-0.5 size-3.5 shrink-0 text-[var(--color-primary)]" />
                  {item}
                </div>
              ))}
            </div>
          </div>
          <div className="p-6 sm:p-8 lg:p-10">
            <div className="flex items-center gap-3">
              <BarChart3 className="size-5 text-[var(--color-primary)]" />
              <h2 className="text-xl font-semibold text-[var(--text-primary)]">
                {copy.barberTitle}
              </h2>
            </div>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--text-secondary)]">
              {copy.barberText}
            </p>
            <Link
              href="/registo"
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--text-secondary)]"
            >
              {copy.start}
              <ArrowRight className="size-4" />
            </Link>
            <div className="mt-6 grid gap-x-5 gap-y-3 sm:grid-cols-2">
              {copy.barberItems.map((item) => (
                <div
                  key={item}
                  className="flex items-start gap-2 text-xs text-[var(--text-secondary)]"
                >
                  <Check className="mt-0.5 size-3.5 shrink-0 text-[var(--color-primary)]" />
                  {item}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <SavingsCalculator />

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <div className="max-w-3xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--color-primary)]">
            {copy.allInOneEyebrow}
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-[var(--text-primary)] sm:text-5xl">
            {copy.allInOneTitle}
          </h2>
          <p className="mt-4 text-sm leading-6 text-[var(--text-secondary)] sm:text-base">
            {copy.allInOneText}
          </p>
        </div>
        <div className="mt-10 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {copy.flow.map((item, index) => (
            <motion.div
              key={item}
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ delay: index * 0.04 }}
              className="silentra-section-block rounded-2xl bg-[color-mix(in_srgb,var(--bg-surface)_82%,transparent)] p-4 sm:p-5"
            >
              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--text-secondary)]">
                0{index + 1}
              </span>
              <p className="mt-7 text-sm font-semibold text-[var(--text-primary)]">{item}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section>
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="max-w-3xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--color-primary)]">
              {copy.modulesEyebrow}
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-[var(--text-primary)] sm:text-5xl">
              {copy.modulesTitle}
            </h2>
          </div>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {copy.modules.map(([title, text], index) => {
              const Icon = featureIcons[index];
              return (
                <article
                  key={title}
                  className="silentra-section-block group rounded-2xl bg-[color-mix(in_srgb,var(--bg-surface)_82%,transparent)] p-5 transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-white/15 hover:bg-[color-mix(in_srgb,var(--bg-surface)_94%,var(--text-primary)_6%)] motion-reduce:transform-none motion-reduce:transition-none"
                >
                  <div className="flex size-10 items-center justify-center rounded-xl border border-white/8 bg-[color-mix(in_srgb,var(--bg-surface)_90%,transparent)] text-[var(--color-primary)]">
                    <Icon className="size-5" />
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-[var(--text-primary)]">
                    {title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[var(--text-primary)]0">{text}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <div className="grid items-stretch gap-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <article className="silentra-section-block h-full rounded-[1.5rem] bg-[color-mix(in_srgb,var(--bg-surface)_82%,transparent)] p-6 sm:p-8 lg:p-10">
            <div className="flex size-11 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--color-primary)_10%,transparent)] text-[var(--color-primary)]">
              <ShieldCheck className="size-5" />
            </div>
            <h2 className="mt-6 text-2xl font-semibold tracking-[-0.04em] text-[var(--text-primary)] sm:text-3xl">
              {copy.securityTitle}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
              {copy.securityText}
            </p>
          </article>
          <article className="silentra-section-block h-full rounded-[1.5rem] bg-[color-mix(in_srgb,var(--bg-surface)_82%,transparent)] p-6 sm:p-8 lg:p-10">
            <div className="flex size-11 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--color-primary)_10%,transparent)] text-[var(--color-primary)]">
              <Sparkles className="size-5" />
            </div>
            <h2 className="mt-6 text-2xl font-semibold tracking-[-0.04em] text-[var(--text-primary)] sm:text-3xl">
              {copy.proTitle}
            </h2>
            <p className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">
              {copy.proText}
            </p>
          </article>
        </div>
      </section>

      <section id="perguntas" className="scroll-mt-24">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--color-primary)]">
            {pt ? 'Perguntas frequentes' : 'Frequently asked questions'}
          </p>
          <h2 className="mt-3 max-w-3xl text-3xl font-semibold tracking-[-0.05em] text-[var(--text-primary)] sm:text-4xl">
            {pt
              ? 'Sem letras pequenas naquilo que importa.'
              : 'No guesswork about the essentials.'}
          </h2>
          <div className="silentra-section-block mt-8 overflow-hidden bg-[color-mix(in_srgb,var(--bg-surface)_76%,transparent)] px-5 sm:px-8">
            {[
              [
                pt
                  ? 'A Silentra cobra comissão por marcação?'
                  : 'Does Silentra charge a booking commission?',
                pt
                  ? 'Não. A Silentra não cobra comissão por cada marcação.'
                  : 'No. Silentra does not charge a commission on each booking.',
              ],
              [
                pt
                  ? 'O cliente precisa de criar conta para marcar?'
                  : 'Do customers need an account to book?',
                pt
                  ? 'Não. Pode escolher o serviço e o horário na página pública da barbearia e reservar sem criar conta.'
                  : 'No. Customers can choose a service and time on your public page and book without creating an account.',
              ],
              [
                pt
                  ? 'Os lembretes são enviados por WhatsApp ou SMS?'
                  : 'Are reminders sent by WhatsApp or SMS?',
                pt
                  ? 'Atualmente, as confirmações e os lembretes automáticos são enviados por email. Não anunciamos lembretes por WhatsApp ou SMS como funcionalidade disponível.'
                  : 'Currently, automatic confirmations and reminders are sent by email. We do not advertise WhatsApp or SMS reminders as an available feature.',
              ],
              [
                pt ? 'O que está incluído no Pro?' : 'What is included in Pro?',
                pt
                  ? 'O Pro inclui ferramentas de gestão de clientes, estatísticas, fidelização com pontos e recompensas e automações, incluindo aniversários. O preço apresentado é 9,90 €/mês para até 5 barbeiros.'
                  : 'Pro includes customer management, analytics, points and rewards loyalty, and automations including birthdays. The listed price is €9.90/month for up to 5 barbers.',
              ],
              [
                pt ? 'Posso começar sem pagar?' : 'Can I start for free?',
                pt
                  ? 'Sim. O plano Free inclui marcações ilimitadas e não exige cartão para começar.'
                  : 'Yes. The Free plan includes unlimited bookings and does not require a card to get started.',
              ],
            ].map(([question, answer]) => (
              <details
                key={question}
                className="group border-b border-white/[0.08] py-5 last:border-b-0"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-[var(--text-primary)] marker:hidden">
                  {question}
                  <ChevronRight className="size-4 shrink-0 text-[var(--text-primary)]0 transition-transform group-open:rotate-90" />
                </summary>
                <p className="mt-3 max-w-3xl pr-8 text-sm leading-6 text-[var(--text-secondary)]">
                  {answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <div className="silentra-gradient-panel flex flex-col gap-8 overflow-hidden rounded-[1.5rem] p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between lg:p-10">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--color-primary)]">
              Silentra
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-[var(--text-primary)] sm:text-4xl">
              {copy.finalTitle}
            </h2>
            <p className="mt-3 text-sm leading-6 text-[var(--text-secondary)] sm:text-base">
              {copy.finalText}
            </p>
          </div>
          <div className="grid gap-2 sm:flex sm:flex-wrap lg:max-w-[30rem] lg:justify-end">
            <Link
              href="/registo"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-5 text-sm font-semibold text-[var(--bg-canvas)] transition-colors duration-100 ease-out hover:bg-[var(--color-light)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] motion-reduce:transition-none"
            >
              {copy.finalBarber}
              <ArrowRight className="size-4" />
            </Link>
            <Link
              href="#planos"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/10 bg-[color-mix(in_srgb,var(--bg-surface)_90%,transparent)] px-5 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-100 ease-out hover:bg-[color-mix(in_srgb,var(--bg-surface)_96%,var(--text-primary)_4%)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] motion-reduce:transition-none"
            >
              {copy.finalCustomer}
              <MapPin className="size-4" />
            </Link>
            <a
              href="https://wa.me/351965671355?text=Ol%C3%A1%2C%20gostava%20de%20saber%20mais%20sobre%20a%20Silentra%20for%20Barbers."
              target="_blank"
              rel="noopener noreferrer"
              aria-label={copy.whatsappLabel}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--color-primary)_30%,transparent)] bg-[color-mix(in_srgb,var(--color-primary)_10%,transparent)] px-5 text-sm font-semibold text-[var(--color-light)] transition-colors duration-100 ease-out hover:bg-[color-mix(in_srgb,var(--color-primary)_16%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] motion-reduce:transition-none"
            >
              <MessageCircle className="size-4" />
              {copy.whatsappLabel}
            </a>
            <p className="text-xs leading-5 text-[var(--text-primary)]0 sm:basis-full lg:text-right">
              {copy.whatsappText}
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
