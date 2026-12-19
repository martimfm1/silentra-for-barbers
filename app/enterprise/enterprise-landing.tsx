'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';

type Locale = 'pt' | 'en';
type Pricing = { available: boolean; currency?: string; fromMonthlyCents?: number };
type Service = 'booking' | 'team' | 'multi_location' | 'websites' | 'integrations' | 'reports' | 'support' | 'migration' | 'other';

const serviceLabels: Record<Service, { pt: string; en: string }> = {
  booking: { pt: 'Agenda e marcações', en: 'Booking and scheduling' },
  team: { pt: 'Gestão de equipas', en: 'Team management' },
  multi_location: { pt: 'Várias localizações', en: 'Multiple locations' },
  websites: { pt: 'Websites e presença online', en: 'Websites and online presence' },
  integrations: { pt: 'Integrações', en: 'Integrations' },
  reports: { pt: 'Relatórios e métricas', en: 'Reports and analytics' },
  support: { pt: 'Suporte prioritário', en: 'Priority support' },
  migration: { pt: 'Migração de dados', en: 'Data migration' },
  other: { pt: 'Outras necessidades', en: 'Other needs' },
};
const services = Object.keys(serviceLabels) as Service[];

export function EnterpriseLanding({ locale }: { locale: Locale }) {
  const en = locale === 'en';
  const [pricing, setPricing] = useState<Pricing>({ available: false });
  const [loadingPrice, setLoadingPrice] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [selectedServices, setSelectedServices] = useState<Service[]>(['booking', 'team']);
  const [form, setForm] = useState({
    organizationName: '', contactName: '', email: '', phone: '',
    locations: '1', professionals: '5', needs: '', website: '',
  });

  useEffect(() => {
    let active = true;
    fetch('/api/public/enterprise-pricing', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : { available: false })
      .then((data: Pricing) => { if (active) setPricing(data); })
      .catch(() => { if (active) setPricing({ available: false }); })
      .finally(() => { if (active) setLoadingPrice(false); });
    return () => { active = false; };
  }, []);

  const currency = useMemo(() => new Intl.NumberFormat(en ? 'en-IE' : 'pt-PT', {
    style: 'currency', currency: pricing.currency ?? 'EUR', maximumFractionDigits: 2,
  }), [en, pricing.currency]);

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage(''); setError('');
    try {
      const response = await fetch('/api/public/enterprise-quote-requests', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          locations: Number(form.locations),
          professionals: Number(form.professionals),
          services: selectedServices,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || (en ? 'Unable to send the request.' : 'Não foi possível enviar o pedido.'));
      setMessage(en ? 'Request received. Our team will contact you shortly.' : 'Pedido recebido. A equipa Silentra irá entrar em contacto.');
      setForm({ organizationName: '', contactName: '', email: '', phone: '', locations: '1', professionals: '5', needs: '', website: '' });
      setSelectedServices(['booking', 'team']);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : (en ? 'Unexpected error.' : 'Ocorreu um erro inesperado.'));
    } finally { setBusy(false); }
  }

  const copy = en ? {
    eyebrow: 'ENTERPRISE · BUILT AROUND YOUR OPERATION',
    title: 'One platform. Every location. Your way.',
    intro: 'A commercial setup designed around your team size, locations and operational requirements — with a clear proposal before anything is activated.',
    starting: 'Starting price', perMonth: '/ month', custom: 'Custom final price',
    customBody: 'Your final price is calculated from the published catalogue and tailored to the number of professionals, locations, selected services and agreed terms.',
    benefitsTitle: 'Built for growing operations',
    benefits: [
      ['Multi-location control', 'Manage teams, schedules and operations across your organization.'],
      ['Flexible team capacity', 'Pricing adapts to the number of professionals and your actual structure.'],
      ['A tailored commercial scope', 'Choose websites, integrations, implementation and support where needed.'],
      ['Clear billing terms', 'Review components, discounts, billing interval and conditions in your proposal.'],
    ],
    featuresTitle: 'A connected operating layer',
    features: ['Centralized scheduling and booking', 'Professional and location management', 'Customer management and reporting', 'Organization-level websites and integrations', 'Commercial terms and support aligned to your needs'],
    formTitle: 'Request an Enterprise proposal',
    formIntro: 'Tell us about your operation. This request does not create an account, organization, subscription or contract.',
    org: 'Organization name', contact: 'Contact person', email: 'Business email', phone: 'Phone (optional)',
    locations: 'Locations', professionals: 'Approx. professionals', needs: 'What do you need to solve?',
    services: 'Services you are interested in', send: 'Request proposal', sending: 'Sending…',
    required: 'Required fields', privacy: 'Your information is used only to assess and respond to this commercial request.',
    unavailable: 'Starting price available on request', loading: 'Loading published catalogue…',
    faq: 'How does pricing work?', faqBody: 'The starting price is calculated from the current published Enterprise catalogue for one location and one professional. The final offer is recalculated for your requested configuration and confirmed in a private proposal.',
  } : {
    eyebrow: 'ENTERPRISE · ADAPTADO À TUA OPERAÇÃO',
    title: 'Uma plataforma. Todas as localizações. À tua medida.',
    intro: 'Uma configuração comercial pensada para a dimensão da tua equipa, localizações e necessidades operacionais — com uma proposta clara antes de qualquer ativação.',
    starting: 'Preço inicial', perMonth: '/ mês', custom: 'Preço final personalizado',
    customBody: 'O preço final é calculado a partir do catálogo publicado e ajustado ao número de profissionais, localizações, serviços selecionados e condições acordadas.',
    benefitsTitle: 'Preparado para operações em crescimento',
    benefits: [
      ['Controlo multi-localização', 'Gere equipas, agendas e operações em toda a organização.'],
      ['Capacidade flexível', 'O preço adapta-se ao número de profissionais e à estrutura real.'],
      ['Âmbito comercial à medida', 'Escolhe websites, integrações, implementação e suporte conforme necessário.'],
      ['Faturação transparente', 'Consulta componentes, descontos, periodicidade e condições na proposta.'],
    ],
    featuresTitle: 'Uma camada operacional ligada',
    features: ['Agenda e marcações centralizadas', 'Gestão de profissionais e localizações', 'Gestão de clientes e relatórios', 'Websites e integrações ao nível da organização', 'Condições comerciais e suporte ajustados às necessidades'],
    formTitle: 'Pedir proposta Enterprise',
    formIntro: 'Conta-nos como funciona a tua operação. Este pedido não cria uma conta, organização, subscrição ou contrato.',
    org: 'Nome da organização', contact: 'Pessoa de contacto', email: 'Email profissional', phone: 'Telefone (opcional)',
    locations: 'Localizações', professionals: 'N.º aproximado de profissionais', needs: 'O que precisas de resolver?',
    services: 'Serviços que te interessam', send: 'Solicitar proposta', sending: 'A enviar…',
    required: 'Campos obrigatórios', privacy: 'Os teus dados serão utilizados apenas para avaliar e responder a este pedido comercial.',
    unavailable: 'Preço inicial disponível mediante pedido', loading: 'A carregar catálogo publicado…',
    faq: 'Como funciona o preço?', faqBody: 'O preço inicial é calculado a partir do catálogo Enterprise atualmente publicado, considerando uma localização e um profissional. A oferta final é recalculada para a configuração pedida e confirmada numa proposta privada.',
  };

  return (
    <main className="mx-auto w-full max-w-7xl px-4 pb-20 pt-24 sm:px-6 sm:pt-28 lg:px-8">
      <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-[radial-gradient(circle_at_82%_10%,rgba(16,185,129,0.16),transparent_35%),linear-gradient(145deg,rgba(24,24,27,0.96),rgba(9,15,13,0.92))] p-6 shadow-2xl sm:p-10 lg:p-14">
        <div className="max-w-3xl">
          <span className="inline-flex rounded-full border border-emerald-300/20 bg-emerald-300/[0.07] px-3 py-1.5 text-[10px] font-semibold tracking-[0.2em] text-emerald-200">{copy.eyebrow}</span>
          <h1 className="mt-6 text-4xl font-semibold leading-[1.03] tracking-[-0.055em] sm:text-6xl">{copy.title}</h1>
          <p className="mt-5 max-w-2xl text-sm leading-7 text-zinc-400 sm:text-base">{copy.intro}</p>
          <div className="mt-8 grid max-w-2xl gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-emerald-300/20 bg-emerald-300/[0.06] p-5">
              <p className="text-xs text-zinc-400">{copy.starting}</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-white tabular-nums">
                {loadingPrice ? <span className="inline-block h-9 w-28 animate-pulse rounded-lg bg-white/10" /> :
                  pricing.available && typeof pricing.fromMonthlyCents === 'number' ? currency.format(pricing.fromMonthlyCents / 100) : copy.unavailable}
              </p>
              {pricing.available && <p className="mt-1 text-xs text-zinc-500">{copy.perMonth} · {en ? '1 location · 1 professional' : '1 localização · 1 profissional'}</p>}
              {loadingPrice && <p className="mt-1 text-xs text-zinc-600">{copy.loading}</p>}
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/20 p-5">
              <p className="text-xs text-zinc-400">{copy.custom}</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-white">{en ? 'Configured for you' : 'Configurado para ti'}</p>
              <p className="mt-2 text-xs leading-5 text-zinc-500">{copy.customBody}</p>
            </div>
          </div>
          <Link href="#pedido" className="mt-8 inline-flex min-h-12 items-center justify-center rounded-xl bg-emerald-400 px-5 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950">{copy.send}</Link>
        </div>
      </section>

      <section className="mt-14 grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.2em] text-emerald-300">{en ? 'WHY ENTERPRISE' : 'PORQUÊ ENTERPRISE'}</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight">{copy.benefitsTitle}</h2>
          <div className="mt-6 space-y-3">
            {copy.benefits.map(([title, body]) => <article key={title} className="rounded-2xl border border-white/10 bg-white/[0.025] p-4"><h3 className="text-sm font-semibold text-zinc-100">{title}</h3><p className="mt-1 text-xs leading-5 text-zinc-500">{body}</p></article>)}
          </div>
        </div>
        <div className="rounded-3xl border border-white/10 bg-zinc-900/50 p-6 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight">{copy.featuresTitle}</h2>
          <ul className="mt-6 space-y-4">{copy.features.map((feature) => <li key={feature} className="flex items-start gap-3 text-sm text-zinc-300"><span aria-hidden="true" className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-300/10 text-emerald-300">✓</span>{feature}</li>)}</ul>
          <div className="mt-8 border-t border-white/10 pt-5"><h3 className="text-sm font-semibold">{copy.faq}</h3><p className="mt-2 text-xs leading-6 text-zinc-500">{copy.faqBody}</p></div>
        </div>
      </section>

      <section id="pedido" className="mt-16 scroll-mt-24">
        <div className="mx-auto max-w-3xl">
          <p className="text-[10px] font-semibold tracking-[0.2em] text-emerald-300">{en ? 'LET’S TALK' : 'VAMOS CONVERSAR'}</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{copy.formTitle}</h2>
          <p className="mt-3 text-sm leading-6 text-zinc-500">{copy.formIntro}</p>
          <form onSubmit={submit} className="relative mt-7 space-y-5 rounded-3xl border border-white/10 bg-zinc-900/60 p-5 sm:p-8">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2 text-xs text-zinc-400">{copy.org}<input required minLength={2} maxLength={160} autoComplete="organization" value={form.organizationName} onChange={(e) => update('organizationName', e.target.value)} className="min-w-0 rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white outline-none focus:border-emerald-300/50" /></label>
              <label className="grid gap-2 text-xs text-zinc-400">{copy.contact}<input required minLength={2} maxLength={120} autoComplete="name" value={form.contactName} onChange={(e) => update('contactName', e.target.value)} className="min-w-0 rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white outline-none focus:border-emerald-300/50" /></label>
              <label className="grid gap-2 text-xs text-zinc-400">{copy.email}<input required type="email" maxLength={254} autoComplete="email" value={form.email} onChange={(e) => update('email', e.target.value)} className="min-w-0 rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white outline-none focus:border-emerald-300/50" /></label>
              <label className="grid gap-2 text-xs text-zinc-400">{copy.phone}<input type="tel" maxLength={30} autoComplete="tel" value={form.phone} onChange={(e) => update('phone', e.target.value)} className="min-w-0 rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white outline-none focus:border-emerald-300/50" /></label>
              <label className="grid gap-2 text-xs text-zinc-400">{copy.locations}<input required type="number" min={1} max={500} step={1} value={form.locations} onChange={(e) => update('locations', e.target.value)} className="min-w-0 rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white outline-none focus:border-emerald-300/50" /></label>
              <label className="grid gap-2 text-xs text-zinc-400">{copy.professionals}<input required type="number" min={1} max={500} step={1} value={form.professionals} onChange={(e) => update('professionals', e.target.value)} className="min-w-0 rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white outline-none focus:border-emerald-300/50" /></label>
            </div>
            <fieldset><legend className="mb-3 text-xs text-zinc-400">{copy.services}</legend><div className="grid gap-2 sm:grid-cols-2">{services.map((service) => <label key={service} className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-black/20 px-3 py-2.5 text-xs text-zinc-300"><input type="checkbox" checked={selectedServices.includes(service)} onChange={(e) => setSelectedServices((current) => e.target.checked ? [...current, service] : current.filter((item) => item !== service))} className="size-4 accent-emerald-400" />{serviceLabels[service][en ? 'en' : 'pt']}</label>)}</div></fieldset>
            <label className="grid gap-2 text-xs text-zinc-400">{copy.needs}<textarea required minLength={10} maxLength={1500} rows={4} value={form.needs} onChange={(e) => update('needs', e.target.value)} className="min-w-0 resize-y rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white outline-none focus:border-emerald-300/50" /></label>
            <div aria-hidden="true" className="pointer-events-none absolute -left-[10000px] top-auto h-px w-px overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => update('website', e.target.value)} /></label></div>
            <p className="text-[11px] leading-5 text-zinc-600">{copy.privacy}</p>
            {message && <p role="status" aria-live="polite" className="rounded-xl border border-emerald-300/20 bg-emerald-300/[0.06] p-3 text-sm text-emerald-200">{message}</p>}
            {error && <p role="alert" className="rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-3 text-sm text-rose-200">{error}</p>}
            <button type="submit" disabled={busy || selectedServices.length === 0} className="flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-400 px-5 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50">{busy ? copy.sending : copy.send}</button>
            <p className="text-center text-[10px] text-zinc-600">{copy.required} · <Link href="/privacy" className="underline underline-offset-2 hover:text-zinc-300">{en ? 'Privacy policy' : 'Política de privacidade'}</Link></p>
          </form>
        </div>
      </section>
    </main>
  );
}
