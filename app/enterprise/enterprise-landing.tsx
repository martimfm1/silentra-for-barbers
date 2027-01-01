'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  LightPanel,
  PublicHero,
  RuledSection,
  publicH2,
  publicMain,
  publicPrimary,
} from '@/components/marketing/public-ui';

const fieldLabel = 'grid gap-2 text-sm font-medium text-[#101010]';
const fieldInput =
  '!min-h-12 min-w-0 rounded-[var(--silentra-radius-control)] !border !border-[#8A8A8A] !bg-white px-4 py-3 text-base font-normal !text-[#101010] outline-none focus-visible:!border-[#101010] focus-visible:ring-1 focus-visible:ring-[#101010]';

type Locale = 'pt' | 'en';
type Service =
  | 'booking'
  | 'team'
  | 'multi_location'
  | 'websites'
  | 'integrations'
  | 'reports'
  | 'support'
  | 'migration'
  | 'other';

const serviceLabels: Record<Service, { pt: string; en: string }> = {
  booking: { pt: 'Agenda e marcações', en: 'Booking and scheduling' },
  team: { pt: 'Gestão de equipas', en: 'Team management' },
  multi_location: { pt: 'Várias localizações', en: 'Multiple locations' },
  websites: {
    pt: 'Websites e presença online',
    en: 'Websites and online presence',
  },
  integrations: { pt: 'Integrações', en: 'Integrations' },
  reports: { pt: 'Relatórios e métricas', en: 'Reports and analytics' },
  support: { pt: 'Suporte prioritário', en: 'Priority support' },
  migration: { pt: 'Migração de dados', en: 'Data migration' },
  other: { pt: 'Outras necessidades', en: 'Other needs' },
};
const services = Object.keys(serviceLabels) as Service[];

export function EnterpriseLanding({ locale }: { locale: Locale }) {
  const en = locale === 'en';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [whatsappFallbackUrl, setWhatsappFallbackUrl] = useState('');
  const [selectedServices, setSelectedServices] = useState<Service[]>([
    'booking',
    'team',
  ]);
  const [form, setForm] = useState({
    organizationName: '',
    contactName: '',
    email: '',
    phone: '',
    locations: '1',
    professionals: '5',
    needs: '',
    website: '',
  });

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setWhatsappFallbackUrl('');

    const whatsappText = [
      en ? '*Enterprise proposal request*' : '*Pedido de proposta Enterprise*',
      '',
      `*${en ? 'Company name' : 'Nome da empresa'}:* ${form.organizationName.trim()}`,
      `*${en ? 'Contact name' : 'Nome de contacto'}:* ${form.contactName.trim()}`,
      `*Email:* ${form.email.trim()}`,
      `*${en ? 'Phone' : 'Telefone'}:* ${form.phone.trim() || (en ? 'Not provided' : 'Não indicado')}`,
      `*${en ? 'How many locations?' : 'Quantas localizações?'}* ${form.locations}`,
      `*${en ? 'How many professionals?' : 'Quantos profissionais?'}* ${form.professionals}`,
      '',
      en ? '*What I am looking for:*' : '*O que procuro:*',
      selectedServices
        .map((service) => serviceLabels[service][en ? 'en' : 'pt'])
        .join(', '),
      '',
      en ? '*What I need:*' : '*O que preciso:*',
      form.needs.trim(),
      '',
      en
        ? 'I look forward to hearing from you. Thank you!'
        : 'Aguardo o vosso contacto. Obrigado!',
    ].join('\n');
    const whatsappUrl = `https://wa.me/351965671355?text=${encodeURIComponent(whatsappText)}`;

    // Reserve the tab synchronously in the submit gesture so popup blockers
    // do not prevent WhatsApp from opening after the server request completes.
    const whatsappTab = window.open('about:blank', '_blank');
    if (whatsappTab) whatsappTab.opener = null;

    try {
      const response = await fetch('/api/public/enterprise-quote-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          locations: Number(form.locations),
          professionals: Number(form.professionals),
          services: selectedServices,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error ||
            (en
              ? 'Unable to send the request.'
              : 'Não foi possível enviar o pedido.'),
        );

      if (whatsappTab && !whatsappTab.closed) {
        try {
          whatsappTab.location.href = whatsappUrl;
        } catch {
          setWhatsappFallbackUrl(whatsappUrl);
        }
      } else {
        setWhatsappFallbackUrl(whatsappUrl);
      }

      setForm({
        organizationName: '',
        contactName: '',
        email: '',
        phone: '',
        locations: '1',
        professionals: '5',
        needs: '',
        website: '',
      });
      setSelectedServices(['booking', 'team']);
    } catch (reason) {
      whatsappTab?.close();
      setError(
        reason instanceof Error
          ? reason.message
          : en
            ? 'Unexpected error.'
            : 'Ocorreu um erro inesperado.',
      );
    } finally {
      setBusy(false);
    }
  }

  const copy = en
    ? {
        title: 'One platform. Every location. Your way.',
        intro:
          'A commercial setup designed around your team size, locations and operational requirements — with a clear proposal before anything is activated.',
        starting: 'Starting price',
        perMonth: '/ month',
        custom: 'Custom final price',
        customBody:
          'Your final price is calculated from the published catalogue and tailored to the number of professionals, locations, selected services and agreed terms.',
        benefitsTitle: 'Built for growing operations',
        benefits: [
          [
            'Multi-location control',
            'Manage teams, schedules and operations across your organization.',
          ],
          [
            'Flexible team capacity',
            'Pricing adapts to the number of professionals and your actual structure.',
          ],
          [
            'A tailored commercial scope',
            'Choose websites, integrations, implementation and support where needed.',
          ],
          [
            'Clear billing terms',
            'Review components, discounts, billing interval and conditions in your proposal.',
          ],
        ],
        featuresTitle: 'What stays connected',
        features: [
          'Centralized scheduling and booking',
          'Professional and location management',
          'Customer management and reporting',
          'Organization-level websites and integrations',
          'Commercial terms and support aligned to your needs',
        ],
        formTitle: 'Request an Enterprise proposal',
        formIntro: 'Tell us about your company and what you need.',
        org: 'Organization name',
        contact: 'Contact person',
        email: 'Business email',
        phone: 'Phone (optional)',
        locations: 'Locations',
        professionals: 'Approx. professionals',
        needs: 'What do you need to solve?',
        services: 'Services you are interested in',
        send: 'Request proposal',
        sending: 'Sending…',
        required: 'Required fields',
        privacy:
          'Your information is used only to assess and respond to this commercial request.',
        unavailable: 'Starting price available on request',
        loading: 'Loading published catalogue…',
        faq: 'How does pricing work?',
        faqBody:
          'Every Enterprise proposal is prepared privately around the requested organization, team, locations, services and agreed conditions. No prices are displayed publicly.',
      }
    : {
        title: 'Uma plataforma. Todas as localizações. À tua medida.',
        intro:
          'Uma configuração comercial pensada para a dimensão da tua equipa, localizações e necessidades operacionais — com uma proposta clara antes de qualquer ativação.',
        starting: 'Preço inicial',
        perMonth: '/ mês',
        custom: 'Preço final personalizado',
        customBody:
          'O preço final é calculado a partir do catálogo publicado e ajustado ao número de profissionais, localizações, serviços selecionados e condições acordadas.',
        benefitsTitle: 'Preparado para operações em crescimento',
        benefits: [
          [
            'Controlo multi-localização',
            'Gere equipas, agendas e operações em toda a organização.',
          ],
          [
            'Capacidade flexível',
            'O preço adapta-se ao número de profissionais e à estrutura real.',
          ],
          [
            'Âmbito comercial à medida',
            'Escolhe websites, integrações, implementação e suporte conforme necessário.',
          ],
          [
            'Faturação transparente',
            'Consulta componentes, descontos, periodicidade e condições na proposta.',
          ],
        ],
        featuresTitle: 'O que fica ligado',
        features: [
          'Agenda e marcações centralizadas',
          'Gestão de profissionais e localizações',
          'Gestão de clientes e relatórios',
          'Websites e integrações ao nível da organização',
          'Condições comerciais e suporte ajustados às necessidades',
        ],
        formTitle: 'Pedir proposta Enterprise',
        formIntro: 'Conta-nos o que a tua empresa precisa.',
        org: 'Nome da organização',
        contact: 'Pessoa de contacto',
        email: 'Email profissional',
        phone: 'Telefone (opcional)',
        locations: 'Localizações',
        professionals: 'N.º aproximado de profissionais',
        needs: 'O que precisas de resolver?',
        services: 'Serviços que te interessam',
        send: 'Solicitar proposta',
        sending: 'A enviar…',
        required: 'Campos obrigatórios',
        privacy:
          'Os teus dados serão utilizados apenas para avaliar e responder a este pedido comercial.',
        unavailable: 'Preço inicial disponível mediante pedido',
        loading: 'A carregar catálogo publicado…',
        faq: 'Como funciona a proposta?',
        faqBody:
          'Cada proposta Enterprise é preparada de forma privada, tendo em conta a organização, equipa, localizações, serviços e condições acordadas. Não são apresentados preços publicamente.',
      };

  return (
    <main className={publicMain}>
      <PublicHero title={copy.title} intro={copy.intro}>
        <div className="mt-8">
          <Link href="#pedido" className={publicPrimary}>
            {copy.send}
          </Link>
        </div>
      </PublicHero>

      <section className="mt-20 lg:mt-32">
        <h2 className={publicH2 + ' max-w-2xl'}>{copy.benefitsTitle}</h2>
        <div className="mt-10 grid gap-x-12 sm:grid-cols-2 lg:mt-14">
          {copy.benefits.map(([title, body]) => (
            <article
              key={title}
              className="border-t border-[var(--border-subtle)] py-8"
            >
              <h3 className="text-xl font-semibold tracking-[-0.03em] sm:text-2xl">
                {title}
              </h3>
              <p className="mt-3 max-w-lg text-base leading-relaxed text-[var(--text-secondary)]">
                {body}
              </p>
            </article>
          ))}
        </div>
      </section>

      <RuledSection className="mt-8 lg:mt-12" title={copy.featuresTitle}>
        <ul className="-my-5 divide-y divide-[var(--border-subtle)]">
          {copy.features.map((feature) => (
            <li
              key={feature}
              className="py-5 text-xl font-semibold leading-snug tracking-[-0.03em] sm:text-2xl"
            >
              {feature}
            </li>
          ))}
        </ul>
      </RuledSection>

      <RuledSection title={copy.faq}>
        <p className="max-w-2xl text-lg leading-relaxed">{copy.faqBody}</p>
      </RuledSection>

      <div id="pedido" className="scroll-mt-28">
        <LightPanel className="grid gap-10 lg:grid-cols-[1fr_2fr] lg:gap-16">
          <div>
            <h2 className={publicH2}>{copy.formTitle}</h2>
            <p className="mt-4 text-lg leading-relaxed text-[#5C5C5C]">
              {copy.formIntro}
            </p>
            <a
              href="mailto:support@silentra.me"
              className="mt-4 inline-flex min-h-11 items-center text-base font-medium underline underline-offset-4"
            >
              support@silentra.me
            </a>
          </div>
          <form onSubmit={submit} className="relative space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={fieldLabel}>
                {copy.org}
                <input
                  required
                  minLength={2}
                  maxLength={160}
                  autoComplete="organization"
                  value={form.organizationName}
                  onChange={(e) => update('organizationName', e.target.value)}
                  className={fieldInput}
                />
              </label>
              <label className={fieldLabel}>
                {copy.contact}
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  autoComplete="name"
                  value={form.contactName}
                  onChange={(e) => update('contactName', e.target.value)}
                  className={fieldInput}
                />
              </label>
              <label className={fieldLabel}>
                {copy.email}
                <input
                  required
                  type="email"
                  maxLength={254}
                  autoComplete="email"
                  value={form.email}
                  onChange={(e) => update('email', e.target.value)}
                  className={fieldInput}
                />
              </label>
              <label className={fieldLabel}>
                {copy.phone}
                <input
                  type="tel"
                  maxLength={30}
                  autoComplete="tel"
                  value={form.phone}
                  onChange={(e) => update('phone', e.target.value)}
                  className={fieldInput}
                />
              </label>
              <label className={fieldLabel}>
                {copy.locations}
                <input
                  required
                  type="number"
                  min={1}
                  max={500}
                  step={1}
                  value={form.locations}
                  onChange={(e) => update('locations', e.target.value)}
                  className={fieldInput}
                />
              </label>
              <label className={fieldLabel}>
                {copy.professionals}
                <input
                  required
                  type="number"
                  min={1}
                  max={500}
                  step={1}
                  value={form.professionals}
                  onChange={(e) => update('professionals', e.target.value)}
                  className={fieldInput}
                />
              </label>
            </div>
            <fieldset>
              <legend className="mb-1 text-sm font-medium">
                {copy.services}
              </legend>
              <div className="grid gap-x-8 sm:grid-cols-2">
                {services.map((service) => (
                  <label
                    key={service}
                    className="flex min-h-12 items-center gap-3 border-b border-[#D4D4D4] text-base"
                  >
                    <input
                      type="checkbox"
                      checked={selectedServices.includes(service)}
                      onChange={(e) =>
                        setSelectedServices((current) =>
                          e.target.checked
                            ? [...current, service]
                            : current.filter((item) => item !== service),
                        )
                      }
                      className="size-5 shrink-0 accent-[#101010] scheme-light"
                    />
                    {serviceLabels[service][en ? 'en' : 'pt']}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className={fieldLabel}>
              {copy.needs}
              <textarea
                required
                minLength={10}
                maxLength={1500}
                rows={4}
                value={form.needs}
                onChange={(e) => update('needs', e.target.value)}
                className={fieldInput + ' resize-y'}
              />
            </label>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-[10000px] top-auto h-px w-px overflow-hidden"
            >
              <label>
                Website
                <input
                  tabIndex={-1}
                  autoComplete="off"
                  value={form.website}
                  onChange={(e) => update('website', e.target.value)}
                />
              </label>
            </div>
            {whatsappFallbackUrl && (
              <a
                href={whatsappFallbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-12 items-center justify-center rounded-[var(--silentra-radius-control)] border border-[#101010] px-4 text-center text-base font-semibold"
              >
                {en
                  ? 'Open WhatsApp and send request'
                  : 'Abrir WhatsApp e enviar pedido'}
              </a>
            )}
            {error && (
              <p role="alert" className="text-base text-[#B42318]">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy || selectedServices.length === 0}
              className="flex min-h-12 w-full items-center justify-center rounded-[var(--silentra-radius-control)] bg-[#101010] px-5 text-base font-semibold text-[#F5F5F5] outline-none transition-colors hover:bg-[#2A2A2A] focus-visible:ring-2 focus-visible:ring-[#101010] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F5F5] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? copy.sending : copy.send}
            </button>
            <p className="text-sm leading-6 text-[#5C5C5C]">
              {copy.privacy}{' '}
              <Link
                href="/privacy"
                className="text-[#101010] underline underline-offset-4"
              >
                {en ? 'Privacy policy' : 'Política de privacidade'}
              </Link>
            </p>
          </form>
        </LightPanel>
      </div>
    </main>
  );
}
