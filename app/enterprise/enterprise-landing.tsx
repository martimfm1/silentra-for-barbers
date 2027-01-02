'use client';

import { useState, type CSSProperties, type FormEvent } from 'react';
import Link from 'next/link';
import { Reveal } from '@/components/motion/reveal';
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
  const [sent, setSent] = useState(false);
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
    setSent(false);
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

      setSent(true);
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
        title: 'One platform for every location.',
        intro:
          'For barbershops with more than 5 barbers or more than one location. Tell us how you work, get a proposal with a custom price and only then decide.',
        benefitsTitle: 'Everything in Pro, plus what a bigger team needs.',
        benefits: [
          [
            'Several locations',
            'Each shop keeps its own page, calendar, team and services. You switch between them without signing out.',
          ],
          [
            'No limit on barbers',
            'Every barber has their own hours, breaks, days off and bookings.',
          ],
          [
            'One view of the whole business',
            'See bookings and revenue for all locations together, and compare them.',
          ],
          [
            'Permissions by role and location',
            'Reception sees the calendar, the manager sees the shop, the owner sees everything.',
          ],
          [
            'Waitlist',
            'When someone cancels, the slot is offered to whoever is waiting.',
          ],
          [
            'Till and products',
            'Record sales at the counter and keep stock up to date with each one.',
          ],
          [
            'Commissions',
            'Set what each barber earns and see the totals when it is time to pay.',
          ],
          [
            'Website',
            'A landing page on a Silentra address is included. You can add a website of your own.',
          ],
        ],
        stepsTitle: 'From request to start',
        steps: [
          [
            'You send the request',
            'Number of locations, number of barbers and what you need to solve. The form below takes a couple of minutes.',
          ],
          [
            'You get a proposal by email',
            'With each component, the discounts, the billing interval and the terms written out.',
          ],
          [
            'You answer online',
            'Accept, ask for changes or decline, in the same link. Nothing is activated or charged before you accept.',
          ],
        ],
        formIntro:
          'When you send it, WhatsApp opens with the request already written, in case you prefer to talk there.',
        sent: 'Request received. We will get back to you by email.',
        formTitle: 'Request an Enterprise proposal',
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
        privacy:
          'Your information is used only to assess and respond to this commercial request.',
      }
    : {
        title: 'Uma plataforma para todas as localizações.',
        intro:
          'Para barbearias com mais de 5 barbeiros ou mais de uma localização. Contas-nos como trabalhas, recebes uma proposta com preço personalizado e só depois decides.',
        benefitsTitle:
          'Tudo o que há no Pro, mais o que uma equipa grande precisa.',
        benefits: [
          [
            'Várias localizações',
            'Cada barbearia tem a sua página, agenda, equipa e serviços. Mudas de uma para outra sem sair da conta.',
          ],
          [
            'Barbeiros sem limite',
            'Cada um com o seu horário, pausas, folgas e marcações.',
          ],
          [
            'Uma vista de todo o negócio',
            'Vês as marcações e a receita de todas as localizações juntas e podes compará-las.',
          ],
          [
            'Permissões por função e localização',
            'A receção vê a agenda, o gerente vê a sua barbearia e o dono vê tudo.',
          ],
          [
            'Lista de espera',
            'Quando alguém cancela, a vaga é oferecida a quem está à espera.',
          ],
          [
            'Caixa e produtos',
            'Registas as vendas ao balcão e o stock fica atualizado com cada uma.',
          ],
          [
            'Comissões',
            'Defines quanto ganha cada barbeiro e vês os totais na altura de pagar.',
          ],
          [
            'Site',
            'Uma landing page num endereço Silentra está incluída. Podes juntar um site só teu.',
          ],
        ],
        stepsTitle: 'Do pedido ao arranque',
        steps: [
          [
            'Envias o pedido',
            'Número de localizações, número de barbeiros e o que precisas de resolver. O formulário abaixo demora poucos minutos.',
          ],
          [
            'Recebes a proposta por email',
            'Com cada componente, os descontos, a periodicidade e as condições por escrito.',
          ],
          [
            'Respondes online',
            'Aceitas, pedes alterações ou recusas, no mesmo link. Nada é ativado nem cobrado antes de aceitares.',
          ],
        ],
        formIntro:
          'Ao enviares, abre-se o WhatsApp com o pedido já escrito, caso prefiras falar por lá.',
        sent: 'Pedido recebido. Respondemos-te por email.',
        formTitle: 'Pedir proposta Enterprise',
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
        privacy:
          'Os teus dados serão utilizados apenas para avaliar e responder a este pedido comercial.',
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

      <RuledSection className="mt-8 lg:mt-12" title={copy.stepsTitle}>
        <Reveal>
          <ol className="-my-5 divide-y divide-[var(--border-subtle)]">
            {copy.steps.map(([title, body], index) => (
              <li
                key={title}
                data-rise=""
                style={{ '--i': index } as CSSProperties}
                className="grid grid-cols-[2rem_1fr] py-5"
              >
                <span className="text-xl font-semibold tabular-nums leading-snug text-[var(--text-secondary)]">
                  {index + 1}
                </span>
                <div>
                  <p className="text-xl font-semibold leading-snug tracking-[-0.03em]">
                    {title}
                  </p>
                  <p className="mt-2 max-w-[60ch] text-pretty text-base leading-relaxed text-[var(--text-secondary)]">
                    {body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </Reveal>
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
            {sent && (
              <p role="status" className="text-base font-semibold">
                {copy.sent}
              </p>
            )}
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
