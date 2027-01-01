import { VERIFIED_ON, alternatives, silentra } from '@/data/alternatives';
import { guides } from '@/data/guides';
import type { OgCard } from '@/lib/seo/og/card';

/**
 * Every fixed page that search engines may index, in one place. The metadata,
 * the sitemap, the share images and the QA checks all read from here.
 *
 * `updated` is the day the visible content last changed. Change it only when
 * the content changes: a date that moves on every build tells crawlers nothing.
 */
export type SeoPage = {
  path: string;
  /** Full title, brand included. Up to 60 characters. */
  title: string;
  /** Up to 160 characters. */
  description: string;
  updated: string;
  type?: 'website' | 'article';
  og: OgCard;
};

const legalPage = (
  path: string,
  title: string,
  description: string,
  updated: string,
  headline: string,
  rows: string[],
): SeoPage => ({
  path,
  title: `${title} | Silentra`,
  description,
  updated,
  og: { headline, rows: rows.map((label) => ({ label })) },
});

const corePages: SeoPage[] = [
  {
    path: '/',
    title: 'Software para barbearias: agenda e marcações | Silentra',
    description:
      'Agenda e marcações online para barbearias em Portugal. O cliente marca sem conta e sem comissão. Grátis para 1 barbeiro, Pro a 9,90 €/mês até 5.',
    updated: '2026-12-31',
    og: {
      headline: 'Marcações online para a tua barbearia.',
      panelTitle: 'Exemplo de uma manhã',
      rows: [
        { label: 'Corte', value: '09:30' },
        { label: 'Corte e barba', value: '10:15' },
        { label: 'Livre para marcar', value: '11:00', marked: true },
        { label: 'Barba', value: '11:45' },
        { label: 'Corte', value: '12:15' },
      ],
    },
  },
  {
    path: '/software-gestao-barbearia',
    title: 'Software de gestão para barbearias | Silentra',
    description:
      'Agenda, clientes, equipa, lembretes por email e fidelização num só painel para a tua barbearia. Os clientes marcam sem conta. Começa grátis.',
    updated: '2026-12-30',
    og: {
      headline: 'Menos gestão. Mais tempo na cadeira.',
      rows: [
        { label: 'Agenda e marcações' },
        { label: 'Clientes e histórico' },
        { label: 'Equipa e horários' },
        { label: 'Lembretes por email' },
        { label: 'Pontos e recompensas' },
      ],
    },
  },
  {
    path: '/agenda-online-barbearia',
    title: 'Agenda online para barbearias | Silentra',
    description:
      'Organiza horários, serviços e equipa numa agenda online feita para barbearias. Recebe marcações pelo browser, a qualquer hora. Começa grátis.',
    updated: '2026-12-30',
    og: {
      headline: 'A agenda da barbearia, num só lugar.',
      panelTitle: 'Exemplo de um dia',
      rows: [
        { label: 'Corte', value: '14:00' },
        { label: 'Corte e barba', value: '14:45' },
        { label: 'Pausa', value: '15:30' },
        { label: 'Livre para marcar', value: '16:00', marked: true },
        { label: 'Corte', value: '16:45' },
      ],
    },
  },
  {
    path: '/marcacoes-online-barbearia',
    title: 'Marcações online para barbearias | Silentra',
    description:
      'Dá à tua barbearia um link de marcações: o cliente escolhe o serviço e a hora no browser, sem criar conta. Sem comissão por marcação.',
    updated: '2026-12-30',
    og: {
      headline: 'O cliente marca. Tu continuas a cortar.',
      panelTitle: 'Como o cliente marca',
      rows: [
        { label: 'Abre o teu link' },
        { label: 'Escolhe o serviço' },
        { label: 'Escolhe a hora' },
        { label: 'Confirma, sem criar conta', marked: true },
      ],
    },
  },
  {
    path: '/plans',
    title: 'Planos e preços para barbearias | Silentra',
    description:
      'Free a 0 € para 1 barbeiro, Pro a 9,90 €/mês até 5, Equipa a 19,90 €/mês até 10 e Enterprise sob consulta. Sem comissão por marcação em nenhum plano.',
    updated: '2026-12-31',
    og: {
      headline: 'Um preço por barbearia. Zero comissões.',
      rows: [
        { label: 'Free, 1 barbeiro', value: '0 €' },
        { label: 'Pro, até 5', value: '9,90 €/mês', marked: true },
        { label: 'Enterprise', value: 'Sob consulta' },
        { label: 'Comissão por marcação', value: '0%' },
      ],
    },
  },
  {
    path: '/enterprise',
    title: 'Software para redes de barbearias | Silentra Enterprise',
    description:
      'Várias localizações, comissões da equipa, stock, caixa e lista de espera para barbearias com mais de 5 barbeiros ou mais de um espaço.',
    updated: '2026-12-30',
    og: {
      headline: 'Várias barbearias. Uma só operação.',
      rows: [
        { label: 'Várias localizações' },
        { label: 'Comissões da equipa' },
        { label: 'Stock e caixa' },
        { label: 'Lista de espera' },
        { label: 'Landing page incluída' },
      ],
    },
  },
  {
    path: '/alternatives',
    title: 'Comparar software para barbearias | Silentra',
    description:
      'Booksy, Fresha, Treatwell, BUK e outras opções comparadas com a Silentra pelos mesmos critérios: preço por equipa, comissões, lembretes e gestão.',
    updated: VERIFIED_ON,
    og: {
      headline: 'Compara antes de escolher.',
      panelTitle: 'Os mesmos critérios para todos',
      rows: [
        { label: 'Preço por tamanho de equipa' },
        { label: 'Comissões' },
        { label: 'Lembretes' },
        { label: 'Gestão e caixa' },
        { label: 'Oferta para Portugal' },
      ],
    },
  },
  {
    path: '/guias',
    title: 'Guias para gerir a tua barbearia | Silentra',
    description:
      'Guias práticos para barbeiros em Portugal: reduzir faltas, escolher software, definir cancelamentos e receber marcações pelo Instagram e Google.',
    updated: '2027-01-01',
    og: {
      headline: 'Guias para gerir melhor a barbearia.',
      rows: guides.map((guide) => ({ label: guide.shortTitle })),
    },
  },
  {
    path: '/barbershops',
    title: 'Encontrar barbearias e marcar online | Silentra',
    description:
      'Encontra uma barbearia, consulta serviços, preços e horários e marca online em Portugal. Sem instalar nada e sem criar conta.',
    updated: '2026-12-31',
    og: {
      headline: 'Encontra a tua próxima barbearia.',
      rows: [
        { label: 'Vê serviços e preços' },
        { label: 'Escolhe a hora' },
        { label: 'Marca sem criar conta', marked: true },
      ],
    },
  },
  {
    path: '/help',
    title: 'Centro de ajuda para barbearias | Silentra',
    description:
      'Como configurar a barbearia, gerir a equipa, receber marcações, tratar de clientes e perceber os planos e pagamentos na Silentra.',
    updated: '2026-12-30',
    og: {
      headline: 'Ajuda para pôr tudo a funcionar.',
      rows: [
        { label: 'Configurar a barbearia' },
        { label: 'Equipa e permissões' },
        { label: 'Marcações' },
        { label: 'Planos e pagamentos' },
      ],
    },
  },
  {
    path: '/changelog',
    title: 'Novidades e atualizações | Silentra for Barbers',
    description:
      'Funcionalidades novas, melhorias e correções da Silentra for Barbers, publicadas à medida que chegam às barbearias.',
    updated: '2026-12-30',
    og: {
      headline: 'O que há de novo na Silentra.',
      rows: [
        { label: 'Funcionalidades' },
        { label: 'Melhorias' },
        { label: 'Correções' },
        { label: 'Segurança' },
      ],
    },
  },
  {
    path: '/security',
    title: 'Segurança e proteção de dados | Silentra',
    description:
      'Como a Silentra protege contas, dados das barbearias, marcações e infraestrutura, e como podes comunicar uma vulnerabilidade.',
    updated: '2026-12-31',
    og: {
      headline: 'Os dados da barbearia ficam na barbearia.',
      rows: [
        { label: 'Contas e sessões' },
        { label: 'Dados separados por barbearia' },
        { label: 'Validação dos pedidos' },
        { label: 'Monitorização' },
      ],
    },
  },
  legalPage(
    '/legal',
    'Centro legal',
    'Termos, políticas, privacidade, faturação e restante documentação legal da Silentra for Barbers.',
    '2026-12-31',
    'Centro legal',
    ['Termos', 'Privacidade e cookies', 'Reservas e faturação', 'Dados'],
  ),
  legalPage(
    '/terms',
    'Termos e condições',
    'Regras de utilização da plataforma, contas, planos, reservas, faturação, dados pessoais e responsabilidades.',
    '2026-12-30',
    'Termos e condições',
    ['Conta e utilização', 'Planos e faturação', 'Reservas'],
  ),
  legalPage(
    '/privacy',
    'Política de privacidade',
    'Que dados tratamos, para quê, com que fundamento, durante quanto tempo e como podes exercer os teus direitos.',
    '2026-12-31',
    'Política de privacidade',
    ['Que dados tratamos', 'Para quê', 'Os teus direitos'],
  ),
  legalPage(
    '/cookies',
    'Política de cookies',
    'Categorias de cookies, medição, consentimento e como mudar as tuas preferências na Silentra for Barbers.',
    '2026-12-31',
    'Política de cookies',
    ['Necessários', 'Analytics, se aceitares', 'Marketing, se aceitares'],
  ),
  legalPage(
    '/booking-terms',
    'Política de reservas',
    'Como funcionam a confirmação, o cancelamento, as faltas e o pré-pagamento MB WAY nas marcações feitas pela Silentra.',
    '2026-12-30',
    'Política de reservas',
    ['Confirmação', 'Cancelamentos e faltas', 'Pré-pagamento MB WAY'],
  ),
  legalPage(
    '/billing-policy',
    'Política de faturação',
    'Planos, pagamentos, renovações, cancelamentos, promoções e pedidos de reembolso da Silentra for Barbers.',
    '2026-12-30',
    'Política de faturação',
    ['Planos e pagamentos', 'Renovações', 'Reembolsos'],
  ),
  legalPage(
    '/acceptable-use',
    'Utilização aceitável',
    'Regras de acesso, segurança, privacidade e conteúdo para quem usa a plataforma Silentra for Barbers.',
    '2026-11-01',
    'Utilização aceitável',
    ['Acesso e segurança', 'Privacidade', 'Conteúdo'],
  ),
  legalPage(
    '/dpa',
    'Tratamento de dados (DPA)',
    'Adenda de tratamento de dados entre a barbearia, responsável pelo tratamento, e a Silentra, enquanto subcontratante.',
    '2026-12-30',
    'Adenda de tratamento de dados',
    ['Responsabilidades', 'Medidas de segurança', 'Subcontratantes'],
  ),
  legalPage(
    '/subprocessors',
    'Subprocessadores',
    'Fornecedores tecnológicos que podem tratar dados pessoais ao prestar serviços à Silentra for Barbers.',
    '2026-12-31',
    'Lista de subprocessadores',
    ['Fornecedores', 'Finalidade'],
  ),
];

/** Short enough for the card; the page explains what is not published. */
function cardPrice({ amount, tax }: { amount: string; tax?: string }) {
  if (!/\d/.test(amount)) return 'Não publicado';
  return [amount, tax].filter(Boolean).join(' ');
}

const comparisonPages: SeoPage[] = alternatives.map((competitor) => ({
  path: `/alternatives/${competitor.slug}`,
  title: competitor.seo.title,
  description: competitor.seo.description,
  updated: competitor.lastVerified,
  type: 'article',
  og: {
    headline: `Silentra ou ${competitor.name}?`,
    panelTitle: 'Preço por mês, 3 barbeiros',
    // Alphabetical, like the tables on the page: nobody is pinned first.
    rows: [
      ...[silentra, competitor]
        .map(({ name, price }) => ({ label: name, value: cardPrice(price(3)) }))
        .sort((a, b) => a.label.localeCompare(b.label, 'pt')),
      {
        label: `Verificado em ${competitor.lastVerified.split('-').reverse().join('/')}`,
      },
    ],
  },
}));

const guidePages: SeoPage[] = guides.map((guide) => ({
  path: `/guias/${guide.slug}`,
  title: guide.seo.title,
  description: guide.seo.description,
  updated: guide.updated,
  type: 'article',
  og: {
    headline: guide.title,
    rows: guide.ogRows.map((label) => ({ label })),
  },
}));

export const seoPages: readonly SeoPage[] = [
  ...corePages,
  ...comparisonPages,
  ...guidePages,
];

const pagesByPath = new Map(seoPages.map((page) => [page.path, page]));

export function getSeoPage(path: string): SeoPage {
  const page = pagesByPath.get(path);
  if (!page) throw new Error(`SEO page not registered: ${path}`);
  return page;
}

export function findSeoPage(path: string): SeoPage | undefined {
  return pagesByPath.get(path);
}
