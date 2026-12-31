'use client';

import Link from 'next/link';
import { SiteNavbar } from '@/components/site-navbar';
import { legalFocus, legalLink } from '@/components/legal/legal-styles';
import { useLanguage } from '@/context/LanguageContext';
import { cn } from '@/lib/utils';

const groups = [
  {
    title: { pt: 'Usar a plataforma', en: 'Using the platform' },
    description: {
      pt: 'Regras gerais para contas, equipas e utilização do serviço.',
      en: 'General rules for accounts, teams, and use of the service.',
    },
    links: [
      {
        href: '/terms',
        title: { pt: 'Termos e Condições', en: 'Terms and Conditions' },
        description: {
          pt: 'O contrato de utilização da Silentra for Barbers.',
          en: 'The agreement for using Silentra for Barbers.',
        },
      },
      {
        href: '/acceptable-use',
        title: { pt: 'Utilização Aceitável', en: 'Acceptable Use' },
        description: {
          pt: 'Segurança, acessos, dados, conteúdos e comportamentos proibidos.',
          en: 'Security, access, data, content, and prohibited conduct.',
        },
      },
      {
        href: '/billing-policy',
        title: { pt: 'Política de Faturação', en: 'Billing Policy' },
        description: {
          pt: 'Planos, pagamentos, renovação, cancelamento e reembolsos.',
          en: 'Plans, payments, renewals, cancellations, and refunds.',
        },
      },
    ],
  },
  {
    title: { pt: 'Fazer uma reserva', en: 'Making a booking' },
    description: {
      pt: 'Informação para clientes que marcam um serviço numa barbearia.',
      en: 'Information for customers booking a service at a barbershop.',
    },
    links: [
      {
        href: '/booking-terms',
        title: { pt: 'Política de Reservas', en: 'Booking Policy' },
        description: {
          pt: 'Confirmação, cancelamentos, MB WAY e responsabilidades da barbearia.',
          en: 'Confirmation, cancellations, MB WAY, and barbershop responsibilities.',
        },
      },
    ],
  },
  {
    title: { pt: 'Dados e privacidade', en: 'Data and privacy' },
    description: {
      pt: 'Como são tratados dados pessoais e como podes gerir as tuas escolhas.',
      en: 'How personal data is processed and how you can manage your choices.',
    },
    links: [
      {
        href: '/privacy',
        title: { pt: 'Política de Privacidade', en: 'Privacy Policy' },
        description: {
          pt: 'Dados tratados, finalidades, direitos e conservação.',
          en: 'Data processed, purposes, rights, and retention.',
        },
      },
      {
        href: '/cookies',
        title: { pt: 'Política de Cookies', en: 'Cookie Policy' },
        description: {
          pt: 'Tecnologias necessárias, estatísticas, marketing e preferências.',
          en: 'Necessary technologies, analytics, marketing, and preferences.',
        },
      },
      {
        href: '/dpa',
        title: {
          pt: 'Adenda de Tratamento de Dados (DPA)',
          en: 'Data Processing Addendum (DPA)',
        },
        description: {
          pt: 'Condições de tratamento quando a Silentra atua por conta da barbearia.',
          en: 'Processing terms when Silentra acts on behalf of a barbershop.',
        },
      },
      {
        href: '/subprocessors',
        title: { pt: 'Lista de Subprocessadores', en: 'Subprocessor List' },
        description: {
          pt: 'Fornecedores tecnológicos e finalidades do respetivo acesso a dados.',
          en: 'Technology providers and why they may access data.',
        },
      },
      {
        href: '/security',
        title: { pt: 'Segurança', en: 'Security' },
        description: {
          pt: 'Como protegemos contas e dados, e como reportar uma falha.',
          en: 'How accounts and data are protected, and how to report a flaw.',
        },
      },
    ],
  },
];

// The questions people arrive with, answered by the exact clause.
const shortcuts = [
  {
    href: '/privacy#legal-section-10',
    pt: 'Ver, corrigir ou apagar os meus dados',
    en: 'See, correct or delete my data',
  },
  {
    href: '/cookies',
    pt: 'Mudar as minhas escolhas de cookies',
    en: 'Change my cookie choices',
  },
  {
    href: '/booking-terms#legal-section-3',
    pt: 'Cancelar ou alterar uma marcação',
    en: 'Cancel or change a booking',
  },
  {
    href: '/billing-policy#legal-section-3',
    pt: 'Cancelar o plano da minha barbearia',
    en: 'Cancel my barbershop plan',
  },
];

export function LegalCentrePage() {
  const { locale } = useLanguage();
  const active = locale === 'en' ? 'en' : 'pt';
  const pt = active === 'pt';

  return (
    <main className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased">
      <SiteNavbar />
      <div className="mx-auto w-full max-w-7xl px-4 pb-20 pt-32 sm:px-6 sm:pt-40 lg:px-8 lg:pb-32">
        <header className="max-w-4xl">
          <h1 className="text-balance text-[clamp(2.75rem,12vw,6rem)] font-semibold leading-[1.02] tracking-[-0.055em]">
            {pt ? 'Centro legal' : 'Legal centre'}
          </h1>
          <p className="mt-6 max-w-2xl text-pretty text-lg leading-relaxed text-[var(--text-secondary)] sm:text-xl">
            {pt
              ? 'Os termos, as políticas e o que fazemos com os dados. Escolhe o documento que corresponde à tua utilização.'
              : 'The terms, the policies and what we do with data. Choose the document relevant to how you use the service.'}
          </p>
        </header>

        <div className="mt-12 grid gap-6 rounded-3xl bg-[#F5F5F5] p-6 text-[#101010] sm:p-8 lg:mt-16 lg:grid-cols-[1fr_2fr] lg:gap-16 lg:p-10">
          <h2 className="text-2xl font-semibold leading-tight tracking-[-0.04em] lg:text-[2rem]">
            {pt ? 'O que queres fazer?' : 'What do you want to do?'}
          </h2>
          <ul>
            {shortcuts.map((shortcut) => (
              <li
                key={shortcut.href}
                className="border-t border-[#101010]/15 last:-mb-4 lg:first:border-t-0 lg:first:-mt-3"
              >
                <Link
                  href={shortcut.href}
                  className="flex min-h-16 items-center rounded-lg py-3 text-lg font-semibold leading-snug tracking-[-0.02em] underline decoration-transparent underline-offset-4 outline-none transition-colors hover:decoration-[#101010] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#101010] lg:text-2xl lg:tracking-[-0.035em]"
                >
                  {shortcut[active]}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-20 lg:mt-32">
          {groups.map((group) => (
            <div
              key={group.title.pt}
              className="grid gap-6 border-t border-[var(--border-subtle)] py-10 lg:grid-cols-[1fr_2fr] lg:gap-16 lg:py-16"
            >
              <div>
                <h2 className="text-balance text-[2rem] font-semibold leading-[1.08] tracking-[-0.05em] lg:text-[2.75rem]">
                  {group.title[active]}
                </h2>
                <p className="mt-3 max-w-sm text-base leading-relaxed text-[var(--text-secondary)]">
                  {group.description[active]}
                </p>
              </div>
              <ul className="grid gap-x-12 gap-y-2 sm:grid-cols-2">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className={cn('group block rounded-lg py-4', legalFocus)}
                    >
                      <span className="block text-xl font-semibold leading-snug tracking-[-0.03em] underline decoration-[#6F6F6F] decoration-1 underline-offset-[6px] transition-colors group-hover:decoration-[var(--color-primary)]">
                        {link.title[active]}
                      </span>
                      <span className="mt-2 block text-base leading-relaxed text-[var(--text-secondary)]">
                        {link.description[active]}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="grid gap-3 border-t border-[var(--border-subtle)] pt-10 lg:grid-cols-[1fr_2fr] lg:gap-16 lg:pt-16">
          <h2 className="text-[2rem] font-semibold leading-[1.08] tracking-[-0.05em] lg:text-[2.75rem]">
            {pt ? 'Precisas de ajuda?' : 'Need help?'}
          </h2>
          <div>
            <p className="text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
              {pt
                ? 'Para dúvidas legais ou pedidos de privacidade, escreve-nos.'
                : 'For legal questions or privacy requests, contact us.'}
            </p>
            <a
              href="mailto:support@silentra.me"
              className={cn(
                'mt-2 inline-flex min-h-11 items-center text-lg',
                legalLink,
              )}
            >
              support@silentra.me
            </a>
          </div>
        </div>
      </div>
    </main>
  );
}
