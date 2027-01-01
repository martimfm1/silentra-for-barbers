'use client';

import Link from 'next/link';
import { FeaturePlanBadge } from '@/components/billing/FeaturePlanBadge';
import { Button } from '@/components/ui/button';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { useLanguage } from '@/context/LanguageContext';
import type { FeatureKey } from '@/lib/billing/plan-features';

type ToolLink = {
  href: string;
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
  feature?: FeatureKey;
  secondaryLinks?: {
    href: string;
    title: string;
    titleEn: string;
  }[];
};

const experienceSettings = [
  {
    title: 'Identidade e apresentação',
    titleEn: 'Identity and presentation',
    description: 'Nome, contactos, logótipo, capa e informação pública.',
    descriptionEn:
      'Name, contact details, logo, cover image and public information.',
  },
  {
    title: 'Regras de marcação',
    titleEn: 'Booking rules',
    description:
      'Marcações online, antecedência, confirmações e cancelamentos.',
    descriptionEn:
      'Online bookings, notice periods, confirmations and cancellations.',
  },
  {
    title: 'Horários e disponibilidade',
    titleEn: 'Hours and availability',
    description: 'Horário, pausas, dias de folga, localização e comodidades.',
    descriptionEn: 'Opening hours, breaks, days off, location and amenities.',
  },
] as const;

const customerTools: ToolLink[] = [
  {
    href: '/dashboard/qr-code',
    title: 'QR Code da barbearia',
    titleEn: 'Barbershop QR code',
    description:
      'Dá aos clientes uma entrada rápida para a tua página pública e para as marcações, em cartazes, cartões ou no espaço.',
    descriptionEn:
      'Give customers a quick route to your public page and bookings on posters, cards or around the shop.',
  },
  {
    href: '/dashboard/espera',
    title: 'Lista de espera',
    titleEn: 'Waitlist',
    description:
      'Permite que os clientes manifestem interesse quando não encontram um horário. Acompanha os pedidos e gere oportunidades de preencher vagas.',
    descriptionEn:
      'Let customers register interest when no suitable time is available. Track requests and fill newly opened slots.',
    feature: 'waitlist',
  },
  {
    href: '/dashboard/loyalty',
    title: 'Fidelização e recompensas',
    titleEn: 'Loyalty and rewards',
    description:
      'Cria um programa com pontos, vantagens e recompensas que dão aos clientes uma razão clara para regressarem.',
    descriptionEn:
      'Build a points and rewards programme that gives customers a clear reason to come back.',
    feature: 'loyalty',
    secondaryLinks: [
      {
        href: '/dashboard/loyalty/points',
        title: 'Regras de pontos',
        titleEn: 'Points rules',
      },
      {
        href: '/dashboard/loyalty/validate',
        title: 'Validar recompensa',
        titleEn: 'Redeem a reward',
      },
    ],
  },
];

const growthTools: ToolLink[] = [
  {
    href: '/dashboard/website',
    title: 'Site próprio',
    titleEn: 'Custom website',
    description:
      'Dá à barbearia uma presença online própria, com uma experiência alinhada com a identidade do espaço.',
    descriptionEn:
      'Give your barbershop its own online presence, aligned with the identity of your space.',
  },
  {
    href: '/dashboard/pos',
    title: 'Vendas e produtos',
    titleEn: 'Sales and products',
    description:
      'Regista vendas e gere produtos sem separar essa informação da operação diária.',
    descriptionEn:
      'Record sales and manage products without separating them from daily operations.',
    feature: 'pos',
  },
];

const textLink =
  'inline-flex min-h-11 items-center text-sm font-medium text-zinc-100 underline decoration-[#6F6F6F] underline-offset-4 transition-colors hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

function ToolCard({
  tool,
  english,
  hasFeature,
  upgradeLabel,
  openLabel,
}: {
  tool: ToolLink;
  english: boolean;
  hasFeature: (feature: FeatureKey) => boolean;
  upgradeLabel: string;
  openLabel: string;
}) {
  const locked = tool.feature ? !hasFeature(tool.feature) : false;

  return (
    <article className="grid gap-x-10 gap-y-3 py-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] lg:items-start">
      <h3 className="flex flex-wrap items-center gap-3 text-xl font-semibold tracking-[-0.03em] text-zinc-50">
        {english ? tool.titleEn : tool.title}
        {tool.feature ? <FeaturePlanBadge feature={tool.feature} /> : null}
      </h3>
      <div>
        <p className="max-w-[60ch] text-base leading-7 text-zinc-400">
          {english ? tool.descriptionEn : tool.description}
        </p>
        {tool.secondaryLinks && !locked ? (
          <p className="mt-2 flex flex-wrap gap-x-5">
            {tool.secondaryLinks.map((link) => (
              <Link key={link.href} href={link.href} className={textLink}>
                {english ? link.titleEn : link.title}
              </Link>
            ))}
          </p>
        ) : null}
      </div>
      <Button asChild variant="outline" className="w-full sm:w-fit">
        <Link href={locked ? '/dashboard/billing' : tool.href}>
          {locked ? upgradeLabel : openLabel}
        </Link>
      </Button>
    </article>
  );
}

export default function ToolsGrowthPage() {
  const { hasFeature, loading } = useFeatureAccess();
  const { locale } = useLanguage();
  const english = locale === 'en';

  const copy = english
    ? {
        eyebrow: 'Customer experience · Business growth',
        title: 'Make every customer visit feel effortless.',
        description:
          'Shape the experience from the first impression to the next visit. Set up the details customers see, make booking easier and give people reasons to return.',
        customize: 'Personalise the customer journey',
        customizeDescription:
          'You control how your barbershop looks, how customers book and what happens around each visit.',
        settingsAction: 'Customise experience',
        customerEyebrow: 'The customer journey',
        customerTitle: 'A better experience, at every step',
        customerDescription:
          'Start with the moments that matter most to customers. Each tool opens a focused workflow.',
        growthEyebrow: 'Grow your business',
        growthTitle: 'Build a stronger business around great service',
        growthDescription:
          'Once the customer experience is in place, improve your online presence and manage additional sales.',
        open: 'Open tool',
        upgrade: 'View plans',
        bookingPage: 'Booking calendar',
        reports: 'Business reports',
        returnToDashboard: 'Back to dashboard',
        settingsLabel: 'Experience settings',
        settingsHint: 'Three areas you can shape in one place',
        customerCount: '3 tools',
        growthCount: '2 tools',
        preview: 'Customer-facing details',
        previewItems: [
          'Public identity and images',
          'Opening hours and availability',
          'Booking rules and cancellation window',
          'Points, rewards and return visits',
        ],
      }
    : {
        eyebrow: 'Experiência do cliente · Crescimento do negócio',
        title: 'Torna cada visita simples para o cliente.',
        description:
          'Constrói a experiência desde o primeiro contacto até à próxima visita. Personaliza o que os clientes veem, facilita as marcações e dá-lhes motivos para regressarem.',
        customize: 'Personaliza a jornada do cliente',
        customizeDescription:
          'És tu que defines a apresentação da barbearia, a forma como os clientes marcam e o que acontece antes e depois de cada visita.',
        settingsAction: 'Personalizar experiência',
        customerEyebrow: 'A jornada do cliente',
        customerTitle: 'Uma experiência melhor, em cada etapa',
        customerDescription:
          'Começa pelos momentos que mais importam aos clientes. Cada ferramenta abre uma área de trabalho específica.',
        growthEyebrow: 'Faz crescer o negócio',
        growthTitle: 'Constrói um negócio mais forte à volta de um bom serviço',
        growthDescription:
          'Depois de melhorares a experiência do cliente, reforça a presença online e gere as vendas adicionais.',
        open: 'Abrir ferramenta',
        upgrade: 'Ver planos',
        bookingPage: 'Agenda de marcações',
        reports: 'Relatórios do negócio',
        returnToDashboard: 'Voltar à dashboard',
        settingsLabel: 'Definições da experiência',
        settingsHint: 'Três áreas que podes personalizar num só lugar',
        customerCount: '3 ferramentas',
        growthCount: '2 ferramentas',
        preview: 'O que o cliente vê',
        previewItems: [
          'Identidade pública e imagens',
          'Horários e disponibilidade',
          'Regras e prazo de cancelamento',
          'Pontos, recompensas e regresso',
        ],
      };

  if (loading) {
    return (
      <div aria-busy="true">
        <div className="space-y-5">
          <div className="h-64 animate-pulse rounded-3xl bg-[#191919]" />
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="h-52 animate-pulse rounded-2xl bg-[#191919]" />
            <div className="h-52 animate-pulse rounded-2xl bg-[#191919]" />
            <div className="h-52 animate-pulse rounded-2xl bg-[#191919]" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-14">
      <header className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="silentra-page-title">{copy.title}</h1>
          <p className="silentra-page-description">{copy.description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="/dashboard/agenda">{copy.bookingPage}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard/analytics">{copy.reports}</Link>
          </Button>
        </div>
      </header>

      <section aria-labelledby="customer-tools-heading">
        <h2
          id="customer-tools-heading"
          className="text-2xl font-semibold tracking-[-0.03em] text-zinc-50"
        >
          {copy.customerTitle}
        </h2>
        <p className="mt-2 text-base text-zinc-400">
          {copy.customerDescription}
        </p>
        <div className="mt-6 divide-y divide-white/10 border-y border-white/10">
          {customerTools.map((tool) => (
            <ToolCard
              key={tool.href}
              tool={tool}
              english={english}
              hasFeature={hasFeature}
              upgradeLabel={copy.upgrade}
              openLabel={copy.open}
            />
          ))}
        </div>
      </section>

      <section
        aria-labelledby="experience-settings-heading"
        className="grid gap-8 rounded-3xl bg-[#F5F5F5] p-6 text-[#101010] sm:p-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]"
      >
        <div>
          <h2
            id="experience-settings-heading"
            className="text-2xl font-semibold tracking-[-0.03em] text-[#101010] sm:text-3xl"
          >
            {copy.customize}
          </h2>
          <p className="mt-3 max-w-[48ch] text-base leading-7 text-[#5C5C5C]">
            {copy.customizeDescription}
          </p>
          <Button asChild className="mt-6">
            <Link href="/dashboard/settings">{copy.settingsAction}</Link>
          </Button>
        </div>
        <dl className="divide-y divide-[#D4D4D4] border-t border-[#D4D4D4]">
          {experienceSettings.map((item) => (
            <div key={item.title} className="py-4">
              <dt className="text-base font-medium text-[#101010]">
                {english ? item.titleEn : item.title}
              </dt>
              <dd className="mt-1 text-sm leading-6 text-[#5C5C5C]">
                {english ? item.descriptionEn : item.description}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="growth-tools-heading">
        <h2
          id="growth-tools-heading"
          className="text-2xl font-semibold tracking-[-0.03em] text-zinc-50"
        >
          {copy.growthTitle}
        </h2>
        <p className="mt-2 text-base text-zinc-400">{copy.growthDescription}</p>
        <div className="mt-6 divide-y divide-white/10 border-y border-white/10">
          {growthTools.map((tool) => (
            <ToolCard
              key={tool.href}
              tool={tool}
              english={english}
              hasFeature={hasFeature}
              upgradeLabel={copy.upgrade}
              openLabel={copy.open}
            />
          ))}
        </div>
      </section>

      <section aria-labelledby="experience-playbook-heading">
        <h2
          id="experience-playbook-heading"
          className="text-2xl font-semibold tracking-[-0.03em] text-zinc-50"
        >
          {english
            ? 'Small details that make customers come back'
            : 'Pequenos detalhes que fazem os clientes regressar'}
        </h2>
        <div className="mt-6 grid gap-x-10 gap-y-8 sm:grid-cols-2 xl:grid-cols-4">
          {(english
            ? [
                {
                  title: 'Make booking self-service',
                  description:
                    'Put your booking link and QR code where customers already find you. Keep the path short and do not require an account.',
                  action: 'Set up QR code',
                  href: '/dashboard/qr-code',
                },
                {
                  title: 'Set clear booking rules',
                  description:
                    'Choose how far ahead customers can book and how late they can cancel. Show expectations before a problem happens.',
                  action: 'Review booking settings',
                  href: '/dashboard/settings',
                },
                {
                  title: 'Recover cancelled slots',
                  description:
                    'Use the waitlist to keep track of customers interested in an earlier opening instead of handling every request in DMs.',
                  action: 'Manage waitlist',
                  href: hasFeature('waitlist')
                    ? '/dashboard/espera'
                    : '/dashboard/billing',
                },
                {
                  title: 'Keep customers informed',
                  description:
                    'Set up automatic reminders so clients receive timely booking updates.',
                  action: 'Open automations',
                  href: '/dashboard/automations',
                },
              ]
            : [
                {
                  title: 'Facilita a marcação autónoma',
                  description:
                    'Coloca o link de marcação e o QR Code onde os clientes já te encontram. Mantém o percurso curto e sem obrigar a criar conta.',
                  action: 'Configurar QR Code',
                  href: '/dashboard/qr-code',
                },
                {
                  title: 'Define regras claras',
                  description:
                    'Escolhe a antecedência mínima e o limite para cancelar. Explica as expectativas antes de surgir um problema.',
                  action: 'Rever regras de marcação',
                  href: '/dashboard/settings',
                },
                {
                  title: 'Recupera horários cancelados',
                  description:
                    'Usa a lista de espera para acompanhar quem quer uma vaga mais cedo, sem gerir todos os pedidos por mensagens.',
                  action: 'Gerir lista de espera',
                  href: hasFeature('waitlist')
                    ? '/dashboard/espera'
                    : '/dashboard/billing',
                },
                {
                  title: 'Mantém os clientes informados',
                  description:
                    'Configura lembretes automáticos para manter os clientes informados sobre as marcações.',
                  action: 'Abrir automações',
                  href: '/dashboard/automations',
                },
              ]
          ).map((item) => (
            <article key={item.title} className="border-t border-white/15 pt-4">
              <h3 className="text-base font-medium text-zinc-50">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-zinc-400">
                {item.description}
              </p>
              <Link href={item.href} className={`${textLink} mt-1`}>
                {item.action}
              </Link>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
