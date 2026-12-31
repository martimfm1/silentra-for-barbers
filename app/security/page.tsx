import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import {
  Activity,
  ArrowUpRight,
  Database,
  KeyRound,
  LockKeyhole,
  Network,
  ShieldCheck,
} from 'lucide-react';
import { SiteNavbar } from '@/components/site-navbar';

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
    eyebrow: 'Segurança da plataforma',
    title: 'A segurança faz parte de cada camada.',
    intro:
      'A Silentra for Barbers foi construída com controlos de autenticação, autorização, separação de dados e validação no servidor. Esta página explica as medidas implementadas e os limites do que podemos garantir.',
    cards: [
      {
        icon: KeyRound,
        title: 'Autenticação e sessões',
        body:
          'A autenticação é gerida através do Supabase Auth. As operações protegidas verificam a identidade da sessão no servidor. Os mecanismos de sessão e as credenciais são tratados como informação sensível.',
      },
      {
        icon: Network,
        title: 'Separação por barbearia',
        body:
          'Os acessos são associados à barbearia e às permissões do utilizador. As consultas e alterações sensíveis são limitadas ao contexto autorizado; o isolamento na base de dados através de Row Level Security funciona como camada adicional.',
      },
      {
        icon: LockKeyhole,
        title: 'Validação e proteção de pedidos',
        body:
          'Os dados recebidos são validados no servidor, com limites ao tamanho e aos campos aceites. Os fluxos públicos e sensíveis têm também controlos de acesso e limites de pedidos. As operações de faturação e permissões não dependem apenas do que o navegador envia.',
      },
      {
        icon: Database,
        title: 'Proteção das chaves de acesso',
        body:
          'As chaves privilegiadas e segredos de integração são mantidos no ambiente de servidor e não devem ser expostos no código enviado ao navegador. A plataforma utiliza serviços especializados de alojamento, base de dados e armazenamento, conforme a funcionalidade.',
      },
      {
        icon: ShieldCheck,
        title: 'Proteções do navegador',
        body:
          'A aplicação configura cabeçalhos de segurança, incluindo políticas de conteúdo, proteção contra incorporação indevida de páginas privadas, controlo de tipos de conteúdo, política de referência e transporte seguro HTTPS.',
      },
      {
        icon: Activity,
        title: 'Monitorização e diagnóstico',
        body:
          'A plataforma utiliza ferramentas de observabilidade para identificar falhas e acompanhar a saúde técnica. A recolha de analytics e diagnóstico no navegador depende da autorização da categoria de estatísticas nas preferências de cookies; são aplicadas regras de minimização e filtragem.',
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
    note:
      'Esta página descreve controlos implementados no produto; não representa uma certificação ISO 27001, SOC 2, auditoria independente, teste de intrusão externo ou garantia de segurança absoluta. A arquitetura e os controlos podem evoluir.',
    linksTitle: 'Mais informação',
    privacy: 'Política de Privacidade',
    subprocessors: 'Lista de Subprocessadores',
    terms: 'Termos e Condições',
    help: 'Centro de Ajuda',
  },
  en: {
    eyebrow: 'Platform security',
    title: 'Security is part of every layer.',
    intro:
      'Silentra for Barbers is built with authentication, authorization, data separation, and server-side validation controls. This page explains the measures implemented and the limits of what we can guarantee.',
    cards: [
      {
        icon: KeyRound,
        title: 'Authentication and sessions',
        body:
          'Authentication is managed through Supabase Auth. Protected operations verify session identity on the server. Session mechanisms and credentials are treated as sensitive information.',
      },
      {
        icon: Network,
        title: 'Barbershop-level separation',
        body:
          'Access is tied to the barbershop and the user’s permissions. Sensitive reads and writes are restricted to the authorized context; database isolation through Row Level Security provides an additional layer.',
      },
      {
        icon: LockKeyhole,
        title: 'Request validation and protection',
        body:
          'Incoming data is checked on the server, with limits on its size and on the fields accepted. Public and sensitive flows also have access controls and request limits. Billing and permission decisions do not rely only on browser-supplied values.',
      },
      {
        icon: Database,
        title: 'Protection of access keys',
        body:
          'Privileged keys and integration secrets are kept in the server environment and must not be exposed in code sent to the browser. The platform uses specialist hosting, database, and storage services depending on the feature.',
      },
      {
        icon: ShieldCheck,
        title: 'Browser protections',
        body:
          'The application configures security headers, including content policies, protection against unauthorized framing of private pages, content-type controls, referrer policy, and secure HTTPS transport.',
      },
      {
        icon: Activity,
        title: 'Monitoring and diagnostics',
        body:
          'The platform uses observability tools to identify failures and monitor technical health. Browser analytics and diagnostic collection depend on authorization of the analytics category in cookie preferences; minimization and filtering rules are applied.',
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
    note:
      'This page describes controls implemented in the product; it is not an ISO 27001 or SOC 2 certification, independent audit, external penetration test, or guarantee of absolute security. Architecture and controls may evolve.',
    linksTitle: 'Further information',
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
    <main className="min-h-screen bg-[#09090b] text-zinc-100">
      <SiteNavbar />
      <section className="mx-auto max-w-6xl px-5 pb-20 pt-28 sm:px-8 sm:pt-36">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-emerald-300">{t.eyebrow}</p>
          <h1 className="mt-5 text-4xl font-semibold tracking-[-0.055em] sm:text-6xl">{t.title}</h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-zinc-400 sm:text-lg">{t.intro}</p>
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {t.cards.map(({ icon: Icon, title, body }) => (
            <article key={title} className="rounded-2xl border border-white/[0.09] bg-white/[0.025] p-6 sm:p-7">
              <div className="flex size-11 items-center justify-center rounded-xl border border-emerald-300/15 bg-emerald-300/[0.07] text-emerald-300">
                <Icon className="size-5" aria-hidden="true" />
              </div>
              <h2 className="mt-5 text-lg font-semibold tracking-tight">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-zinc-400">{body}</p>
            </article>
          ))}
        </div>

        <section className="mt-12 rounded-2xl border border-white/[0.09] bg-[#111112] p-7 sm:p-9">
          <h2 className="text-xl font-semibold">{t.operationsTitle}</h2>
          <ul className="mt-5 grid gap-4">
            {t.operations.map((item) => (
              <li key={item} className="flex gap-3 text-sm leading-6 text-zinc-300">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-emerald-300" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-4 grid gap-4 md:grid-cols-2">
          <article className="rounded-2xl border border-white/[0.09] bg-white/[0.025] p-7">
            <h2 className="text-lg font-semibold">{t.incidentTitle}</h2>
            <p className="mt-3 text-sm leading-6 text-zinc-400">{t.incident}</p>
          </article>
          <article className="rounded-2xl border border-emerald-300/15 bg-emerald-300/[0.035] p-7">
            <h2 className="text-lg font-semibold">{t.reportTitle}</h2>
            <p className="mt-3 text-sm leading-6 text-zinc-400">{t.report}</p>
            <a
              href={`mailto:support@silentra.me?subject=${encodeURIComponent(t.emailSubject)}`}
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-emerald-300 transition hover:text-emerald-200"
            >
              {t.reportLink}
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>
          </article>
        </section>

        <p className="mt-8 max-w-4xl text-xs leading-5 text-zinc-500">{t.note}</p>

        <div className="mt-8 border-t border-white/[0.08] pt-6">
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">{t.linksTitle}</h2>
          <nav className="mt-4 flex flex-wrap gap-x-5 gap-y-3 text-sm text-zinc-400" aria-label={t.linksTitle}>
            <Link href="/privacy" className="transition hover:text-white">{t.privacy}</Link>
            <Link href="/subprocessors" className="transition hover:text-white">{t.subprocessors}</Link>
            <Link href="/terms" className="transition hover:text-white">{t.terms}</Link>
            <Link href="/help" className="transition hover:text-white">{t.help}</Link>
          </nav>
        </div>
      </section>
    </main>
  );
}
