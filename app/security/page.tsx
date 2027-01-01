import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { SiteNavbar } from '@/components/site-navbar';
import { legalLink } from '@/components/legal/legal-styles';

export const metadata: Metadata = {
  title: 'Segurança | Silentra for Barbers',
  description:
    'Como a Silentra for Barbers protege contas, dados de barbearias, reservas e infraestrutura.',
  alternates: { canonical: 'https://barbers.silentra.me/security' },
  openGraph: {
    title: 'Segurança | Silentra for Barbers',
    description:
      'Princípios técnicos, controlo de acessos, isolamento de dados e reporte responsável de vulnerabilidades.',
    url: 'https://barbers.silentra.me/security',
    siteName: 'Silentra for Barbers',
    locale: 'pt_PT',
    type: 'website',
  },
};

const copy = {
  pt: {
    title: 'A segurança faz parte de cada camada.',
    intro:
      'A Silentra for Barbers foi construída com controlos de autenticação, autorização, separação de dados e validação no servidor. Esta página explica as medidas implementadas e os limites do que podemos garantir.',
    cards: [
      {
        title: 'Autenticação e sessões',
        body: 'A autenticação é gerida através do Supabase Auth. As operações protegidas verificam a identidade da sessão no servidor. Os mecanismos de sessão e as credenciais são tratados como informação sensível.',
      },
      {
        title: 'Separação por barbearia',
        body: 'Os acessos são associados à barbearia e às permissões do utilizador. As consultas e alterações sensíveis são limitadas ao contexto autorizado; o isolamento na base de dados através de Row Level Security funciona como camada adicional.',
      },
      {
        title: 'Validação e proteção de pedidos',
        body: 'Os dados recebidos são validados no servidor, com limites ao tamanho e aos campos aceites. Os fluxos públicos e sensíveis têm também controlos de acesso e limites de pedidos. As operações de faturação e permissões não dependem apenas do que o navegador envia.',
      },
      {
        title: 'Proteção das chaves de acesso',
        body: 'As chaves privilegiadas e segredos de integração são mantidos no ambiente de servidor e não devem ser expostos no código enviado ao navegador. A plataforma utiliza serviços especializados de alojamento, base de dados e armazenamento, conforme a funcionalidade.',
      },
      {
        title: 'Proteções do navegador',
        body: 'A aplicação configura cabeçalhos de segurança, incluindo políticas de conteúdo, proteção contra incorporação indevida de páginas privadas, controlo de tipos de conteúdo, política de referência e transporte seguro HTTPS.',
      },
      {
        title: 'Monitorização e diagnóstico',
        body: 'A plataforma utiliza ferramentas de observabilidade para identificar falhas e acompanhar a saúde técnica. A recolha de analytics e diagnóstico no navegador depende da autorização da categoria de estatísticas nas preferências de cookies; são aplicadas regras de minimização e filtragem.',
      },
    ],
    operationsTitle: 'Como protegemos as operações',
    operations: [
      'As permissões são verificadas no servidor. Esconder uma opção na interface não é considerado um controlo de segurança.',
      'Os identificadores enviados pelo cliente não são tratados como prova de autorização. A plataforma resolve o utilizador, a barbearia e as permissões aplicáveis antes de operações protegidas.',
      'Os segredos de serviços privilegiados, como credenciais de base de dados e chaves de pagamento, não devem ser colocados em variáveis públicas nem partilhados em tickets, mensagens ou capturas de ecrã.',
      'Os fluxos de autenticação e faturação utilizam validação de pedidos, verificações de origem e controlos específicos para reduzir pedidos falsificados, abuso e alterações não autorizadas.',
    ],
    incidentTitle: 'Incidentes e comunicação',
    incident:
      'Quando existe uma suspeita de incidente, o objetivo é limitar o impacto, preservar os elementos técnicos necessários, investigar a origem, corrigir a falha e avaliar as obrigações de comunicação previstas na lei. Quando tratamos dados por conta de uma barbearia, comunicamos ao responsável pelo tratamento sem demora injustificada. As notificações a autoridades e titulares são feitas quando e nos prazos exigidos pelo RGPD.',
    reportTitle: 'Reportar uma vulnerabilidade',
    report:
      'Envia uma descrição clara do problema, o impacto possível e passos mínimos para reproduzir o comportamento. Não acedas a dados de outras pessoas, não alteres nem elimines informação, não interrompas o serviço e não publiques detalhes exploráveis antes de existir oportunidade razoável para investigar e corrigir.',
    reportLink: 'Comunicar problema de segurança',
    emailSubject: 'Reporte de segurança — Silentra for Barbers',
    note: 'Esta página descreve controlos implementados no produto; não representa uma certificação ISO 27001, SOC 2, auditoria independente, teste de intrusão externo ou garantia de segurança absoluta. A arquitetura e os controlos podem evoluir.',
    linksTitle: 'Mais informação',
    legal: 'Centro legal',
    privacy: 'Política de Privacidade',
    subprocessors: 'Lista de Subprocessadores',
    terms: 'Termos e Condições',
    help: 'Centro de Ajuda',
  },
  en: {
    title: 'Security is part of every layer.',
    intro:
      'Silentra for Barbers is built with authentication, authorization, data separation, and server-side validation controls. This page explains the measures implemented and the limits of what we can guarantee.',
    cards: [
      {
        title: 'Authentication and sessions',
        body: 'Authentication is managed through Supabase Auth. Protected operations verify session identity on the server. Session mechanisms and credentials are treated as sensitive information.',
      },
      {
        title: 'Barbershop-level separation',
        body: 'Access is tied to the barbershop and the user’s permissions. Sensitive reads and writes are restricted to the authorized context; database isolation through Row Level Security provides an additional layer.',
      },
      {
        title: 'Request validation and protection',
        body: 'Incoming data is checked on the server, with limits on its size and on the fields accepted. Public and sensitive flows also have access controls and request limits. Billing and permission decisions do not rely only on browser-supplied values.',
      },
      {
        title: 'Protection of access keys',
        body: 'Privileged keys and integration secrets are kept in the server environment and must not be exposed in code sent to the browser. The platform uses specialist hosting, database, and storage services depending on the feature.',
      },
      {
        title: 'Browser protections',
        body: 'The application configures security headers, including content policies, protection against unauthorized framing of private pages, content-type controls, referrer policy, and secure HTTPS transport.',
      },
      {
        title: 'Monitoring and diagnostics',
        body: 'The platform uses observability tools to identify failures and monitor technical health. Browser analytics and diagnostic collection depend on authorization of the analytics category in cookie preferences; minimization and filtering rules are applied.',
      },
    ],
    operationsTitle: 'How operations are protected',
    operations: [
      'Permissions are checked on the server. Hiding an option in the interface is not treated as a security control.',
      'Identifiers sent by the client are not considered proof of authorization. The platform resolves the user, barbershop, and applicable permissions before protected operations.',
      'Secrets for privileged services, such as database credentials and payment keys, must not be placed in public variables or shared in tickets, messages, or screenshots.',
      'Authentication and billing flows use request validation, origin checks, and specific controls to reduce forged requests, abuse, and unauthorized changes.',
    ],
    incidentTitle: 'Incidents and communication',
    incident:
      'When an incident is suspected, the goal is to limit impact, preserve necessary technical evidence, investigate the cause, fix the issue, and assess legal communication duties. When we process data on behalf of a barbershop, we notify the controller without undue delay. Notices to authorities and individuals are made where and within the time limits required by the GDPR.',
    reportTitle: 'Report a vulnerability',
    report:
      'Send a clear description of the issue, its potential impact, and the minimum steps needed to reproduce it. Do not access other people’s data, change or delete information, disrupt the service, or publish exploitable details before there has been a reasonable opportunity to investigate and fix the issue.',
    reportLink: 'Report a security issue',
    emailSubject: 'Security report — Silentra for Barbers',
    note: 'This page describes controls implemented in the product; it is not an ISO 27001 or SOC 2 certification, independent audit, external penetration test, or guarantee of absolute security. Architecture and controls may evolve.',
    linksTitle: 'Further information',
    legal: 'Legal centre',
    privacy: 'Privacy Policy',
    subprocessors: 'Subprocessor List',
    terms: 'Terms and Conditions',
    help: 'Help Centre',
  },
} as const;

export default async function SecurityPage() {
  const locale = (await cookies()).get('locale')?.value === 'en' ? 'en' : 'pt';
  const t = copy[locale];

  return (
    <main className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased">
      <SiteNavbar />
      <div className="mx-auto w-full max-w-7xl px-4 pb-20 pt-32 sm:px-6 sm:pt-40 lg:px-8 lg:pb-32">
        <header className="max-w-5xl">
          <h1 className="text-balance text-[clamp(2.5rem,10.5vw,5.25rem)] font-semibold leading-[1.02] tracking-[-0.055em]">
            {t.title}
          </h1>
          <p className="mt-6 max-w-3xl text-pretty text-lg leading-relaxed text-[var(--text-secondary)] sm:text-xl">
            {t.intro}
          </p>
        </header>

        <dl className="mt-14 lg:mt-24">
          {t.cards.map(({ title, body }) => (
            <div
              key={title}
              className="grid gap-3 border-t border-[var(--border-subtle)] py-8 lg:grid-cols-[1fr_2fr] lg:gap-16 lg:py-10"
            >
              <dt className="text-balance text-2xl font-semibold leading-tight tracking-[-0.035em] lg:text-[1.75rem]">
                {title}
              </dt>
              <dd className="max-w-[46rem] text-base leading-[1.75] text-[#C9C9C9] sm:text-[1.0625rem]">
                {body}
              </dd>
            </div>
          ))}
        </dl>

        <div className="grid gap-6 border-t border-[var(--border-subtle)] py-10 lg:grid-cols-[1fr_2fr] lg:gap-16 lg:py-16">
          <h2 className="text-balance text-[2rem] font-semibold leading-[1.08] tracking-[-0.05em] lg:text-[2.75rem]">
            {t.operationsTitle}
          </h2>
          <ul className="max-w-[46rem] space-y-5 text-base leading-[1.75] text-[#C9C9C9] sm:text-[1.0625rem]">
            {t.operations.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="grid gap-6 border-t border-[var(--border-subtle)] py-10 lg:grid-cols-[1fr_2fr] lg:gap-16 lg:py-16">
          <h2 className="text-balance text-[2rem] font-semibold leading-[1.08] tracking-[-0.05em] lg:text-[2.75rem]">
            {t.incidentTitle}
          </h2>
          <p className="max-w-[46rem] text-base leading-[1.75] text-[#C9C9C9] sm:text-[1.0625rem]">
            {t.incident}
          </p>
        </div>

        <div className="grid gap-6 rounded-3xl bg-[#F5F5F5] p-6 text-[#101010] sm:p-8 lg:grid-cols-[1fr_2fr] lg:gap-16 lg:p-10">
          <h2 className="text-balance text-[2rem] font-semibold leading-[1.08] tracking-[-0.05em] lg:text-[2.75rem]">
            {t.reportTitle}
          </h2>
          <div className="max-w-[46rem]">
            <p className="text-base leading-[1.75] text-[#4A4A4A] sm:text-[1.0625rem]">
              {t.report}
            </p>
            <a
              href={`mailto:support@silentra.me?subject=${encodeURIComponent(t.emailSubject)}`}
              className="mt-6 inline-flex min-h-12 items-center rounded-[var(--silentra-radius-control)] bg-[#101010] px-5 text-base font-semibold text-[#F5F5F5] outline-none transition-colors hover:bg-[#333333] focus-visible:ring-2 focus-visible:ring-[#101010] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F5F5]"
            >
              {t.reportLink}
            </a>
          </div>
        </div>

        <div className="mt-10 grid gap-6 lg:mt-16 lg:grid-cols-[1fr_2fr] lg:gap-16">
          <p className="max-w-[46rem] text-base leading-relaxed text-[var(--text-secondary)] lg:col-start-2">
            {t.note}
          </p>
          <nav
            className="flex flex-wrap gap-x-6 gap-y-1 lg:col-start-2"
            aria-label={t.linksTitle}
          >
            {(
              [
                ['/legal', t.legal],
                ['/privacy', t.privacy],
                ['/subprocessors', t.subprocessors],
                ['/terms', t.terms],
                ['/help', t.help],
              ] as const
            ).map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className={'inline-flex min-h-11 items-center ' + legalLink}
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </main>
  );
}
