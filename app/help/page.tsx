import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { ArrowUpRight, CalendarDays, CreditCard, LifeBuoy, Settings2, Users } from 'lucide-react';
import { SiteNavbar } from '@/components/site-navbar';

export const metadata: Metadata = {
  title: 'Centro de Ajuda | Silentra for Barbers',
  description: 'Encontra respostas e orientações para configurar e utilizar a Silentra for Barbers.',
  alternates: { canonical: 'https://barbers.silentra.me/help' },
};

const topics = [
  { icon: Settings2, title: 'Configuração inicial', description: 'Cria a tua barbearia, define os dados essenciais e prepara a página pública.', items: ['Criar a conta e configurar a barbearia', 'Adicionar serviços, duração e preços', 'Definir horários e disponibilidade'] },
  { icon: Users, title: 'Equipa e profissionais', description: 'Organiza os profissionais e as respetivas agendas.', items: ['Configurar o perfil profissional', 'Gerir disponibilidade individual', 'Perceber as permissões de cada plano'] },
  { icon: CalendarDays, title: 'Marcações', description: 'Acompanha o fluxo de reservas e mantém a agenda organizada.', items: ['Consultar e gerir marcações', 'Alterar ou cancelar uma reserva', 'Partilhar a página de marcações'] },
  { icon: CreditCard, title: 'Planos e pagamentos', description: 'Consulta informação sobre os planos e os processos de pagamento disponíveis.', items: ['Comparar Free, Pro e Enterprise', 'Consultar o estado do plano', 'Pedir ajuda com uma cobrança'] },
];

export default async function HelpPage() {
  const pt = (await cookies()).get('locale')?.value !== 'en';
  return (
    <main className="min-h-screen bg-[#0B0B0C] text-zinc-100">
      <SiteNavbar />
      <section className="mx-auto max-w-6xl px-5 pb-20 pt-28 sm:px-8 sm:pt-36">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-emerald-300">{pt ? 'Estamos aqui para ajudar' : 'Here to help'}</p>
          <h1 className="mt-5 text-4xl font-semibold tracking-[-0.055em] sm:text-6xl">{pt ? 'Centro de Ajuda' : 'Help Centre'}</h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-zinc-400 sm:text-lg">{pt ? 'Orientações claras para tirares o máximo partido da Silentra for Barbers — desde a configuração inicial à gestão diária.' : 'Clear guidance to help you get the most out of Silentra for Barbers — from initial setup to daily operations.'}</p>
        </div>
        <div className="mt-14 grid gap-4 sm:grid-cols-2">
          {topics.map((topic) => {
            const Icon = topic.icon;
            return <article key={topic.title} className="rounded-2xl border border-white/[0.09] bg-white/[0.025] p-6 sm:p-7">
              <div className="flex size-11 items-center justify-center rounded-xl border border-emerald-300/15 bg-emerald-300/[0.07] text-emerald-300"><Icon className="size-5" /></div>
              <h2 className="mt-5 text-xl font-semibold tracking-tight">{topic.title}</h2>
              <p className="mt-2 text-sm leading-6 text-zinc-400">{topic.description}</p>
              <ul className="mt-5 grid gap-3">{topic.items.map(item => <li key={item} className="flex gap-2 text-sm text-zinc-300"><span className="mt-2 size-1 shrink-0 rounded-full bg-emerald-300" />{item}</li>)}</ul>
            </article>;
          })}
        </div>
        <section className="mt-14 rounded-2xl border border-white/[0.09] bg-[#111112] p-7 sm:p-9">
          <div className="flex items-start gap-4">
            <LifeBuoy className="mt-1 size-6 shrink-0 text-emerald-300" />
            <div>
              <h2 className="text-xl font-semibold">{pt ? 'Não encontraste o que procuravas?' : 'Could not find what you need?'}</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">{pt ? 'A nossa equipa de suporte pode ajudar-te com dúvidas, problemas técnicos ou questões sobre a plataforma.' : 'Our support team can help with questions, technical issues or anything related to the platform.'}</p>
              <a href="mailto:support@silentra.me" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-emerald-300 hover:text-emerald-200">{pt ? 'Contactar suporte' : 'Contact support'}<ArrowUpRight className="size-4" /></a>
            </div>
          </div>
        </section>
        <p className="mt-8 text-sm text-zinc-500">{pt ? 'Também podes consultar' : 'You can also visit'} <Link className="text-zinc-300 underline decoration-white/20 underline-offset-4 hover:text-white" href="/security">{pt ? 'Segurança' : 'Security'}</Link> {pt ? 'para conheceres as nossas práticas de proteção da plataforma.' : 'to learn about our platform protection practices.'}</p>
      </section>
    </main>
  );
}
