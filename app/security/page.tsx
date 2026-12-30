import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { ArrowUpRight, Database, Eye, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react';
import { SiteNavbar } from '@/components/site-navbar';

export const metadata: Metadata = {
  title: 'Segurança | Silentra for Barbers',
  description: 'Conhece as práticas e princípios de segurança aplicados à Silentra for Barbers.',
  alternates: { canonical: 'https://barbers.silentra.me/security' },
};

const principles = [
  { icon: LockKeyhole, title: 'Proteção dos dados', description: 'A plataforma utiliza ligações HTTPS para proteger os dados em trânsito entre o teu dispositivo e os nossos serviços.' },
  { icon: KeyRound, title: 'Controlo de acesso', description: 'O acesso às áreas da plataforma depende da autenticação e das permissões associadas à conta.' },
  { icon: Database, title: 'Infraestrutura e fornecedores', description: 'A plataforma recorre a fornecedores tecnológicos especializados para alojamento e serviços de infraestrutura. Cada fornecedor é utilizado de acordo com a função que desempenha.' },
  { icon: Eye, title: 'Privacidade e transparência', description: 'Procuramos limitar o acesso aos dados ao que é necessário para disponibilizar e manter as funcionalidades da plataforma.' },
];

export default async function SecurityPage() {
  const pt = (await cookies()).get('locale')?.value !== 'en';
  return (
    <main className="min-h-screen bg-[#0B0B0C] text-zinc-100">
      <SiteNavbar />
      <section className="mx-auto max-w-6xl px-5 pb-20 pt-28 sm:px-8 sm:pt-36">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-emerald-300">{pt ? 'Confiança e proteção' : 'Trust and protection'}</p>
          <h1 className="mt-5 text-4xl font-semibold tracking-[-0.055em] sm:text-6xl">{pt ? 'Segurança, desde a base.' : 'Security, by design.'}</h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-zinc-400 sm:text-lg">{pt ? 'A segurança é uma preocupação contínua na forma como desenvolvemos e mantemos a Silentra for Barbers. Aqui explicamos os princípios que orientam esse trabalho, sem expor informação técnica sensível.' : 'Security is an ongoing consideration in how we build and maintain Silentra for Barbers. This page outlines the principles behind that work without exposing sensitive technical information.'}</p>
        </div>
        <div className="mt-14 grid gap-4 sm:grid-cols-2">
          {principles.map(({ icon: Icon, title, description }) => <article key={title} className="rounded-2xl border border-white/[0.09] bg-white/[0.025] p-6 sm:p-7">
            <div className="flex size-11 items-center justify-center rounded-xl border border-emerald-300/15 bg-emerald-300/[0.07] text-emerald-300"><Icon className="size-5" /></div>
            <h2 className="mt-5 text-xl font-semibold tracking-tight">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-zinc-400">{description}</p>
          </article>)}
        </div>
        <section className="mt-12 rounded-2xl border border-white/[0.09] bg-[#111112] p-7 sm:p-9">
          <div className="flex items-start gap-4">
            <ShieldCheck className="mt-1 size-6 shrink-0 text-emerald-300" />
            <div>
              <h2 className="text-xl font-semibold">{pt ? 'Como reportar um problema' : 'How to report an issue'}</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">{pt ? 'Se identificares uma possível vulnerabilidade ou comportamento suspeito, contacta-nos por email. Inclui uma descrição clara do problema e os passos necessários para o reproduzir. Não incluas palavras-passe, tokens ou outros segredos.' : 'If you identify a potential vulnerability or suspicious behaviour, contact us by email. Include a clear description and reproduction steps. Do not include passwords, tokens or other secrets.'}</p>
              <a href="mailto:support@silentra.me?subject=Reporte%20de%20seguranca" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-emerald-300 hover:text-emerald-200">{pt ? 'Reportar problema de segurança' : 'Report a security issue'}<ArrowUpRight className="size-4" /></a>
            </div>
          </div>
        </section>
        <p className="mt-8 max-w-3xl text-xs leading-5 text-zinc-500">{pt ? 'Esta página descreve princípios gerais e não constitui uma certificação, auditoria independente ou garantia absoluta de segurança. As medidas podem evoluir à medida que a plataforma é atualizada.' : 'This page describes general principles and is not a certification, independent audit or absolute security guarantee. Measures may evolve as the platform is updated.'}</p>
        <p className="mt-5 text-sm text-zinc-500">{pt ? 'Precisas de ajuda a utilizar a plataforma?' : 'Need help using the platform?'} <Link className="text-zinc-300 underline decoration-white/20 underline-offset-4 hover:text-white" href="/help">{pt ? 'Visita o Centro de Ajuda' : 'Visit the Help Centre'}</Link>.</p>
      </section>
    </main>
  );
}
