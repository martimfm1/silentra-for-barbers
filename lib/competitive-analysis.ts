export type ResearchStatus = 'confirmed' | 'not-found' | 'not-available' | 'to-research';

export type Competitor = {
  slug: string;
  name: string;
  descriptor: string;
  website: string;
  researchStatus: ResearchStatus;
  summary: string;
  pricingNote: string;
  sources: { label: string; url: string }[];
};

export const competitors: Competitor[] = [
  {
    slug: 'booksy',
    name: 'Booksy',
    descriptor: 'Marcações, gestão e marketplace para profissionais de beleza.',
    website: 'https://biz.booksy.com/pt-pt',
    researchStatus: 'to-research',
    summary: 'A análise detalhada das funcionalidades, condições comerciais e experiência do Booksy está em preparação.',
    pricingNote: 'Preço, IVA, utilizadores adicionais e condições de teste por validar na fonte oficial antes da publicação.',
    sources: [
      { label: 'Booksy Biz — Portugal', url: 'https://biz.booksy.com/pt-pt' },
      { label: 'Funcionalidades', url: 'https://biz.booksy.com/pt-pt/funcionalidades' },
    ],
  },
  {
    slug: 'buk',
    name: 'BUK',
    descriptor: 'Agenda online e gestão de marcações para negócios de serviços.',
    website: 'https://buk.pt/',
    researchStatus: 'to-research',
    summary: 'A análise detalhada dos planos, integrações e funcionalidades do BUK está em preparação.',
    pricingNote: 'Planos, limites, campanhas e custos adicionais por validar na fonte oficial.',
    sources: [{ label: 'BUK — Portugal', url: 'https://buk.pt/' }],
  },
  {
    slug: 'fresha',
    name: 'Fresha',
    descriptor: 'Plataforma de reservas e gestão para beleza e bem-estar.',
    website: 'https://www.fresha.com/pt-PT',
    researchStatus: 'to-research',
    summary: 'A análise detalhada dos planos, pagamentos, marketplace e ferramentas de gestão da Fresha está em preparação.',
    pricingNote: 'Preços, taxas de aquisição, pagamentos e add-ons variam por mercado e serão confirmados na fonte oficial.',
    sources: [{ label: 'Fresha — Portugal', url: 'https://www.fresha.com/pt-PT' }],
  },
  {
    slug: 'appbarber',
    name: 'AppBarber',
    descriptor: 'Software de gestão e operação para barbearias.',
    website: 'https://www.appbarber.com.br/',
    researchStatus: 'to-research',
    summary: 'A análise detalhada dos módulos, planos e adequação ao mercado português do AppBarber está em preparação.',
    pricingNote: 'Preços e disponibilidade em Portugal por confirmar; não serão convertidos de outra moeda sem contexto.',
    sources: [{ label: 'AppBarber — website oficial', url: 'https://www.appbarber.com.br/' }],
  },
  {
    slug: 'treatwell',
    name: 'Treatwell',
    descriptor: 'Marketplace de reservas e software para salões e barbearias.',
    website: 'https://www.treatwell.pt/partners/',
    researchStatus: 'to-research',
    summary: 'A análise detalhada do Treatwell Connect, marketplace, comissões e condições comerciais está em preparação.',
    pricingNote: 'Mensalidades, comissões e condições dependem do mercado e do contrato; confirmar diretamente com a Treatwell.',
    sources: [
      { label: 'Treatwell Portugal', url: 'https://www.treatwell.pt/' },
      { label: 'Treatwell Connect — parceiros', url: 'https://www.treatwell.pt/partners/software-barbearias/' },
    ],
  },
];

export const comparisonCategories = [
  {
    title: 'Marcações e agenda',
    features: [
      { label: 'Marcações online 24/7', silentra: 'confirmed' as const },
      { label: 'Página pública de reservas', silentra: 'confirmed' as const },
      { label: 'Marcações sem conta do cliente', silentra: 'confirmed' as const },
      { label: 'Gestão de horários e disponibilidade', silentra: 'confirmed' as const },
      { label: 'Lista de espera', silentra: 'confirmed' as const },
    ],
  },
  {
    title: 'Clientes e fidelização',
    features: [
      { label: 'Gestão de clientes / CRM', silentra: 'confirmed' as const },
      { label: 'Programa de pontos e recompensas', silentra: 'confirmed' as const },
      { label: 'Aniversários e follow-ups automáticos', silentra: 'confirmed' as const },
      { label: 'Avaliações e reputação', silentra: 'to-research' as const },
    ],
  },
  {
    title: 'Comunicação e crescimento',
    features: [
      { label: 'Confirmações e lembretes por email', silentra: 'confirmed' as const },
      { label: 'Lembretes por SMS', silentra: 'not-available' as const },
      { label: 'Comunicação por WhatsApp', silentra: 'not-available' as const },
      { label: 'Campanhas de marketing', silentra: 'to-research' as const },
    ],
  },
  {
    title: 'Operação e gestão',
    features: [
      { label: 'Gestão de equipa', silentra: 'confirmed' as const },
      { label: 'Relatórios e estatísticas', silentra: 'confirmed' as const },
      { label: 'POS e pagamentos presenciais', silentra: 'to-research' as const },
      { label: 'Gestão de stock', silentra: 'to-research' as const },
      { label: 'Múltiplas localizações', silentra: 'to-research' as const },
    ],
  },
] as const;

export const statusLabels: Record<ResearchStatus, string> = {
  confirmed: 'Confirmado',
  'not-found': 'Não encontrado',
  'not-available': 'Não disponível',
  'to-research': 'Por investigar',
};
