/**
 * Comparações públicas da Silentra.
 *
 * Regras para manter esta página justa:
 * - cada afirmação sobre outra empresa vem de uma página oficial listada em `sources`;
 * - o que não encontrámos fica como `unknown`, nunca como `no`;
 * - todas as plataformas, incluindo a Silentra, respondem aos mesmos critérios;
 * - não convertemos moedas: mostramos o preço tal como foi publicado.
 */

export type FactStatus =
  'yes' | 'plan' | 'extra' | 'partial' | 'no' | 'unknown' | 'info';

export type Fact = { status: FactStatus; text: string };

export const statusLabels: Record<Exclude<FactStatus, 'info'>, string> = {
  yes: 'Sim',
  plan: 'Depende do plano',
  extra: 'Pago à parte',
  partial: 'Em parte',
  no: 'Não',
  unknown: 'Não confirmado',
};

export const criteriaGroups = [
  {
    title: 'Preço e condições',
    criteria: [
      { key: 'entry', label: 'Preço de entrada' },
      { key: 'team', label: 'Custo com equipa' },
      { key: 'freePlan', label: 'Plano gratuito' },
      { key: 'commission', label: 'Sem comissão por marcação' },
      { key: 'commitment', label: 'Cancelar quando quiseres' },
      { key: 'portugal', label: 'Preços e oferta para Portugal' },
    ],
  },
  {
    title: 'Marcações e novos clientes',
    criteria: [
      { key: 'booking', label: 'Marcações online' },
      { key: 'discovery', label: 'Ser descoberto por novos clientes' },
      { key: 'channels', label: 'Marcar pelo teu site, Google ou redes' },
      { key: 'waitlist', label: 'Lista de espera' },
      { key: 'prepayment', label: 'Pagamento antecipado' },
      { key: 'apps', label: 'App nas lojas (iOS e Android)' },
    ],
  },
  {
    title: 'Comunicação com clientes',
    criteria: [
      { key: 'email', label: 'Lembretes por email' },
      { key: 'messages', label: 'Lembretes por SMS ou WhatsApp' },
      { key: 'marketing', label: 'Campanhas e seguimentos' },
      { key: 'loyalty', label: 'Programa de fidelização' },
    ],
  },
  {
    title: 'Gestão da barbearia',
    criteria: [
      { key: 'crm', label: 'Fichas e histórico de clientes' },
      { key: 'commissions', label: 'Comissões da equipa' },
      { key: 'stock', label: 'Stock' },
      { key: 'pos', label: 'Caixa e ponto de venda' },
      { key: 'locations', label: 'Várias localizações' },
      { key: 'reports', label: 'Relatórios' },
      { key: 'import', label: 'Ajuda a trazer os teus dados' },
    ],
  },
] as const;

export type CriterionKey =
  (typeof criteriaGroups)[number]['criteria'][number]['key'];
export type Facts = Record<CriterionKey, Fact>;

/** Preço mensal publicado para uma equipa de determinado tamanho. */
export type PricePoint = { amount: string; tax?: string; plan: string };

export type PlatformKind = 'marketplace' | 'agenda' | 'manual';

export const kindLabels: Record<PlatformKind, string> = {
  marketplace: 'Agenda com marketplace',
  agenda: 'Agenda e gestão',
  manual: 'Mensagens e calendário',
};

export interface ComparisonSource {
  label: string;
  url: string;
}

export interface CompetitorComparison {
  slug: string;
  name: string;
  /** Artigo definido, para escrever frases naturais: «o Booksy», «a Fresha». */
  article: 'o' | 'a';
  kind: PlatformKind;
  tagline: string;
  /** A diferença essencial, numa ou duas frases. */
  summary: string;
  chooseSilentra: string[];
  chooseCompetitor: string[];
  facts: Facts;
  price: (barbers: number) => PricePoint;
  priceNote: string;
  faqs: { question: string; answer: string }[];
  seo: { title: string; description: string };
  website: string;
  lastVerified: string;
  sources: ComparisonSource[];
  relatedSlugs: string[];
}

const yes = (text: string): Fact => ({ status: 'yes', text });
const plan = (text: string): Fact => ({ status: 'plan', text });
const extra = (text: string): Fact => ({ status: 'extra', text });
const partial = (text: string): Fact => ({ status: 'partial', text });
const no = (text: string): Fact => ({ status: 'no', text });
const info = (text: string): Fact => ({ status: 'info', text });
const unknown = (
  text = 'Não encontrámos esta informação nas páginas consultadas.',
): Fact => ({ status: 'unknown', text });

const euros = (value: number) =>
  `${value.toFixed(2).replace(/\.00$/, '').replace('.', ',')} €`;
const dollars = (value: number) =>
  `${value.toFixed(2).replace(/\.00$/, '').replace('.', ',')} USD`;

export const TEAM_SIZES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export const VERIFIED_ON = '2026-12-31';

export const silentra = {
  name: 'Silentra',
  tagline: 'Agenda, página de marcações e gestão feitas só para barbearias.',
  facts: {
    entry: info('Free a 0 € para 1 barbeiro. Pro a 9,90 €/mês.'),
    team: info(
      'O Pro cobre até 5 barbeiros pelo mesmo preço. O Equipa vai até 10 por 19,90 €/mês. A partir de 11, Enterprise sob consulta.',
    ),
    freePlan: yes('1 barbeiro, com marcações, clientes e serviços ilimitados.'),
    commission: yes('0% em todos os planos.'),
    commitment: yes(
      'Podes cancelar. Manténs o plano até ao fim do período já pago.',
    ),
    portugal: yes('Preços em euros e plataforma em português de Portugal.'),
    booking: yes('Página própria, link e QR code. O cliente marca sem conta.'),
    discovery: partial(
      'Tem um diretório público de barbearias, sem a audiência de um grande marketplace.',
    ),
    channels: plan(
      'Link para o Google e redes em todos os planos. Widget para o teu site no Enterprise.',
    ),
    waitlist: plan('A partir do Pro, com recuperação automática de vagas.'),
    prepayment: plan('MB WAY com confirmação manual, no Pro e no Enterprise.'),
    apps: no('Funciona no browser e pode ser instalada no ecrã inicial.'),
    email: plan(
      'Lembretes a partir do Pro. Avisos e confirmações por email em todos os planos.',
    ),
    messages: no('Hoje, os lembretes são enviados apenas por email.'),
    marketing: plan('Automações de email a partir do Pro.'),
    loyalty: plan('Pontos e recompensas a partir do Pro.'),
    crm: yes('Histórico no Free. Segmentos e CRM avançado a partir do Pro.'),
    commissions: plan('A partir do Equipa.'),
    stock: plan('A partir do Equipa.'),
    pos: plan('A partir do Equipa.'),
    locations: plan('No Enterprise, sem limite de localizações.'),
    reports: plan('Receita básica no Free. Relatórios avançados no Pro.'),
    import: no('Não há importação automática a partir de outras plataformas.'),
  } satisfies Facts,
  price: (barbers: number): PricePoint =>
    barbers === 1
      ? { amount: '0 €', plan: 'Free' }
      : barbers <= 5
        ? { amount: '9,90 €', plan: 'Pro, até 5 barbeiros' }
        : { amount: 'Sob consulta', plan: 'Enterprise' },
  priceNote:
    'O Free inclui avisos e confirmações por email. Os lembretes automáticos antes da visita começam no Pro. Os impostos aplicáveis são indicados antes de confirmares a subscrição.',
};

export const alternatives: CompetitorComparison[] = [
  {
    slug: 'agendapro',
    name: 'AgendaPro',
    article: 'a',
    kind: 'agenda',
    tagline: 'Agenda, CRM e gestão, com forte presença na América Latina.',
    summary:
      'A AgendaPro junta muitas ferramentas de gestão e lembretes por WhatsApp, com preços em dólares. A Silentra é mais focada em barbearias e tem preços em euros para Portugal.',
    chooseSilentra: [
      'Trabalhas em Portugal e queres preços em euros.',
      'Queres começar com um plano gratuito, sem prazo de teste.',
      'Preferes uma ferramenta pensada só para barbearias.',
    ],
    chooseCompetitor: [
      'Queres lembretes por WhatsApp e app para iOS e Android.',
      'Precisas de stock e comissões da equipa num plano com preço publicado.',
      'Precisas de API ou de ferramentas de inteligência artificial.',
    ],
    facts: {
      entry: info('Individual a 9 USD/mês, para 1 profissional.'),
      team: info(
        'Básico a 29 USD/mês com 2 profissionais, mais 5 USD por cada adicional.',
      ),
      freePlan: no('Teste de 14 dias, sem cartão.'),
      commission: unknown(),
      commitment: unknown(),
      portugal: unknown(
        'Preços em dólares. Portugal não aparece na lista de países do site; Espanha aparece.',
      ),
      booking: yes('Incluídas em todos os planos.'),
      discovery: yes(
        'Marketplace em todos os planos. Não confirmámos a sua presença em Portugal.',
      ),
      channels: unknown(),
      waitlist: unknown(),
      prepayment: partial(
        'Pagamentos online, com cobertura que varia por país.',
      ),
      apps: yes('Para a equipa e para os clientes.'),
      email: yes('Ilimitados em todos os planos.'),
      messages: yes(
        'WhatsApp em todos os planos. O complemento de mensagens começa em 7 USD/mês.',
      ),
      marketing: yes('De 500 a 5.000 emails por mês, conforme o plano.'),
      loyalty: partial(
        'Cartões-presente, pacotes e subscrições. Não vimos um programa de pontos.',
      ),
      crm: yes('Em todos os planos.'),
      commissions: plan('A partir do plano Básico.'),
      stock: plan('A partir do plano Básico.'),
      pos: partial('Caixa incluída. O terminal depende do país.'),
      locations: plan('Com um plano à medida.'),
      reports: unknown(),
      import: unknown(),
    },
    price: (barbers) =>
      barbers === 1
        ? { amount: '9 USD', plan: 'Individual' }
        : { amount: dollars(29 + (barbers - 2) * 5), plan: 'Básico' },
    priceNote:
      'Preço mensal em dólares, tal como publicado. O pagamento anual oferece 2 meses.',
    faqs: [
      {
        question: 'A AgendaPro está disponível em Portugal?',
        answer:
          'Não conseguimos confirmar. O site indica presença em mais de 20 países e Portugal não aparece na lista de países que se podem escolher. Fala com a AgendaPro antes de decidires.',
      },
      {
        question: 'A AgendaPro envia lembretes por WhatsApp?',
        answer:
          'Sim. A tabela de planos inclui lembretes a partir do teu número de WhatsApp Business e um complemento pago de mensagens. A Silentra envia lembretes apenas por email.',
      },
      {
        question: 'Qual fica mais barata para uma equipa de 3?',
        answer:
          'Com os preços publicados, o Básico da AgendaPro fica em 34 USD por mês e o Pro da Silentra em 9,90 €. Os planos não são iguais: o Básico inclui stock e comissões da equipa, que na Silentra começam no Equipa, a 19,90 € por mês.',
      },
    ],
    seo: {
      title: 'Silentra ou AgendaPro? Comparação para barbearias',
      description:
        'Silentra e AgendaPro lado a lado: preços por tamanho de equipa, lembretes, WhatsApp, stock, comissões e disponibilidade em Portugal.',
    },
    website: 'https://agendapro.com/',
    lastVerified: VERIFIED_ON,
    sources: [
      {
        label: 'Planos e preços da AgendaPro',
        url: 'https://agendapro.com/en/planes',
      },
      { label: 'Site oficial da AgendaPro', url: 'https://agendapro.com/' },
    ],
    relatedSlugs: ['fresha', 'buk', 'square-appointments'],
  },
  {
    slug: 'appbarber',
    name: 'AppBarber',
    article: 'o',
    kind: 'agenda',
    tagline: 'Software brasileiro feito para barbearias, com apps próprias.',
    summary:
      'O AppBarber também nasceu para barbearias e traz caixa, stock e lista de espera em todos os escalões. Os preços publicados são para o Brasil. A Silentra é feita para Portugal e tem plano gratuito.',
    chooseSilentra: [
      'Trabalhas em Portugal e queres preços em euros.',
      'Queres começar com um plano gratuito.',
      'Preferes que o cliente marque no browser, sem instalar nada.',
    ],
    chooseCompetitor: [
      'A tua barbearia está no Brasil.',
      'Queres caixa, stock, fidelização e lista de espera sem mudar de escalão.',
      'Queres apps nas lojas para a equipa e para os clientes.',
    ],
    facts: {
      entry: info(
        'R$ 79,90/mês para 1 profissional. R$ 55,90/mês no plano anual.',
      ),
      team: info('R$ 109,90/mês de 2 a 5 profissionais e R$ 164,50 de 6 a 15.'),
      freePlan: no('A tabela oficial não inclui um plano gratuito.'),
      commission: unknown(),
      commitment: unknown(
        'Há pagamento mensal, semestral e anual. As condições de cancelamento não estão indicadas.',
      ),
      portugal: unknown(
        'Preços em reais. Não encontrámos uma oferta para Portugal.',
      ),
      booking: yes('Pela app e pela web.'),
      discovery: unknown(),
      channels: unknown(),
      waitlist: yes('O cliente é avisado quando alguém cancela.'),
      prepayment: yes('Pagamento online na app do cliente.'),
      apps: yes('Uma app para profissionais e outra para clientes.'),
      email: unknown('Os canais dos lembretes não estão indicados.'),
      messages: unknown('Os canais dos lembretes não estão indicados.'),
      marketing: partial('Mensagens automáticas para o cliente voltar.'),
      loyalty: yes('Programa de fidelidade.'),
      crm: yes('Histórico do cliente e gestão de pacotes.'),
      commissions: unknown(),
      stock: yes('Incluído.'),
      pos: yes('Caixa e gestão financeira.'),
      locations: unknown(),
      reports: partial(
        'Área financeira. Outros relatórios não estão detalhados.',
      ),
      import: unknown(),
    },
    price: (barbers) =>
      barbers === 1
        ? { amount: 'R$ 79,90', plan: '1 profissional' }
        : barbers <= 5
          ? { amount: 'R$ 109,90', plan: '2 a 5 profissionais' }
          : { amount: 'R$ 164,50', plan: '6 a 15 profissionais' },
    priceNote:
      'Preço mensal para o Brasil, na tabela oficial de janeiro de 2026. Os planos semestral e anual têm desconto.',
    faqs: [
      {
        question: 'O AppBarber está disponível em Portugal?',
        answer:
          'Não conseguimos confirmar. Os preços oficiais estão em reais e não encontrámos condições para Portugal. Confirma diretamente com a empresa.',
      },
      {
        question: 'As funções mudam conforme o plano?',
        answer:
          'No AppBarber, não: a tabela oficial diz que a única diferença é o número de profissionais. Na Silentra, sim: a lista de espera começa no Pro, e a caixa e o stock começam no Equipa.',
      },
      {
        question: 'Porque não convertem os preços para euros?',
        answer:
          'Porque a conversão não seria um preço real para Portugal. O câmbio muda e faltariam impostos e condições locais.',
      },
    ],
    seo: {
      title: 'Silentra ou AppBarber? Comparação para barbearias',
      description:
        'Silentra e AppBarber lado a lado: preços por número de barbeiros, apps, caixa, stock, lista de espera e oferta para Portugal.',
    },
    website: 'https://appbarber.com.br/',
    lastVerified: VERIFIED_ON,
    sources: [
      {
        label: 'Planos e preços, centro de ajuda do AppBarber',
        url: 'https://appbarber-appbeleza.zendesk.com/hc/pt-br/articles/360001701331-Planos-e-Pre%C3%A7os-do-Sistema',
      },
      {
        label: 'Lista de espera, centro de ajuda do AppBarber',
        url: 'https://appbarber-appbeleza.zendesk.com/hc/pt-br/articles/360001576351-Como-funciona-a-Lista-de-Espera',
      },
      {
        label: 'App para profissionais, App Store',
        url: 'https://apps.apple.com/app/id1602535418',
      },
      {
        label: 'App para clientes, App Store',
        url: 'https://apps.apple.com/app/id6450795073',
      },
      {
        label: 'App para clientes, Google Play',
        url: 'https://play.google.com/store/apps/details?id=br.com.starapp.appbarbercli',
      },
    ],
    relatedSlugs: ['booksy', 'buk', 'agendapro'],
  },
  {
    slug: 'booksy',
    name: 'Booksy',
    article: 'o',
    kind: 'marketplace',
    tagline: 'Agenda completa com marketplace e apps para barbeiro e cliente.',
    summary:
      'O Booksy inclui tudo num só preço e põe-te à frente de quem procura um barbeiro novo. A Silentra custa menos por mês até 5 barbeiros e assenta no teu próprio link.',
    chooseSilentra: [
      'A maioria dos teus clientes já te conhece e só precisa de um link para marcar.',
      'Tens até 5 barbeiros e queres um preço que não sobe com cada pessoa.',
      'Queres começar com um plano gratuito.',
    ],
    chooseCompetitor: [
      'Queres aparecer num marketplace a quem ainda não te conhece.',
      'Queres lembretes ilimitados, lista de espera e stock no mesmo preço.',
      'Queres apps nas lojas para ti e para os teus clientes.',
    ],
    facts: {
      entry: info('29,99 €/mês + IVA, com todas as funções incluídas.'),
      team: info('Mais 8 €/mês + IVA por cada membro adicional.'),
      freePlan: no('Teste de 7 dias, sem cartão.'),
      commission: yes(
        '0% nas marcações dos teus clientes e no marketplace padrão.',
      ),
      commitment: yes('Subscrição mensal, cancelas quando quiseres.'),
      portugal: yes('Site e preços para Portugal, em euros.'),
      booking: yes('Marcações ilimitadas.'),
      discovery: yes('Presença no marketplace incluída na subscrição.'),
      channels: yes('Widget para o site, Google, Instagram e Facebook.'),
      waitlist: yes('Automática, com aviso quando abre uma vaga.'),
      prepayment: unknown(),
      apps: yes('Booksy Biz para profissionais e app gratuita para clientes.'),
      email: yes('Confirmações e lembretes incluídos.'),
      messages: yes('Lembretes automáticos ilimitados.'),
      marketing: yes('Campanhas de email e 500 SMS de marketing por mês.'),
      loyalty: yes('Cartões de fidelização digitais.'),
      crm: yes('Gestão de clientes incluída.'),
      commissions: yes(
        'Relatórios de desempenho com comissões por profissional.',
      ),
      stock: yes('Produtos de venda e de uso interno, com alertas.'),
      pos: unknown(
        'A página portuguesa não detalha caixa nem terminal de pagamento.',
      ),
      locations: unknown(),
      reports: yes('Relatórios e estatísticas detalhados.'),
      import: yes('Clientes por Excel ou CSV e agenda do Google ou da Apple.'),
    },
    price: (barbers) => ({
      amount: euros(29.99 + (barbers - 1) * 8),
      tax: '+ IVA',
      plan: 'Plano único',
    }),
    priceNote: 'Inclui todas as funções publicadas na página portuguesa.',
    faqs: [
      {
        question: 'O Booksy cobra comissão por marcação?',
        answer:
          'Não nas marcações dos teus clientes, nem nas que chegam pelo anúncio padrão no marketplace. Existe ainda o Boost, um serviço opcional: em Espanha e no Reino Unido cobra 30% da primeira visita de cada cliente novo. A página de preços portuguesa não o menciona, por isso confirma com o Booksy.',
      },
      {
        question: 'Perco clientes se sair do marketplace?',
        answer:
          'Podes perder uma fonte de clientes novos. Vê quantos te chegam pelo Booksy antes de decidires. Se forem muitos, esse valor pode compensar a diferença de preço.',
      },
      {
        question: 'Consigo passar os meus dados do Booksy para a Silentra?',
        answer:
          'A Silentra não tem importação automática. Pede a exportação ao Booksy e configura os serviços, a equipa e os horários antes de mudares.',
      },
    ],
    seo: {
      title: 'Silentra ou Booksy? Preços e funções para barbearias',
      description:
        'Silentra e Booksy lado a lado em Portugal: preço por número de barbeiros, marketplace, lembretes por SMS, lista de espera e apps.',
    },
    website: 'https://biz.booksy.com/pt-pt',
    lastVerified: VERIFIED_ON,
    sources: [
      {
        label: 'Preçário do Booksy em Portugal',
        url: 'https://biz.booksy.com/pt-pt/precario',
      },
      {
        label: 'Funcionalidades do Booksy',
        url: 'https://biz.booksy.com/pt-pt/funcionalidades',
      },
      {
        label: 'Marketplace do Booksy',
        url: 'https://biz.booksy.com/pt-pt/funcionalidades/marketplace',
      },
      {
        label: 'Boost em Espanha',
        url: 'https://biz.booksy.com/es-es/funcionalidades/boost',
      },
      {
        label: 'Boost no Reino Unido',
        url: 'https://biz.booksy.com/en-gb/boost',
      },
    ],
    relatedSlugs: ['fresha', 'treatwell', 'buk'],
  },
  {
    slug: 'buk',
    name: 'BUK',
    article: 'o',
    kind: 'agenda',
    tagline: 'Agenda online portuguesa para negócios com marcação.',
    summary:
      'São as duas opções mais próximas: feitas em Portugal, com plano gratuito e a funcionar no browser. O BUK leva vantagem nos SMS, nos pagamentos online e na faturação. A Silentra é só para barbearias e o Pro cobre até 5 barbeiros pelo mesmo preço.',
    chooseSilentra: [
      'Queres uma plataforma pensada só para barbearias.',
      'Tens entre 2 e 5 barbeiros e queres um preço único.',
      'Queres fidelização e automações de email sem subir ao plano mais caro.',
    ],
    chooseCompetitor: [
      'Queres lembretes por SMS.',
      'Queres receber pagamentos online por MB WAY, Multibanco ou cartão.',
      'Precisas de faturação certificada, Google Reserve ou API.',
    ],
    facts: {
      entry: info(
        'Grátis para 1 colaborador. Pro desde 13,99 €/mês + IVA, sem SMS.',
      ),
      team: info(
        'Por colaborador extra, 3,50 €/mês + IVA sem SMS ou 5 € com SMS.',
      ),
      freePlan: yes('1 colaborador, com 100 lembretes por email por mês.'),
      commission: info(
        'Não encontrámos comissão sobre marcações. Os pagamentos online têm 1,9% + 0,50 € por pagamento.',
      ),
      commitment: yes('Mudas de plano ou cancelas quando quiseres.'),
      portugal: yes('Empresa portuguesa, com preços em euros.'),
      booking: yes('Página de marcações em todos os planos.'),
      discovery: unknown(
        'Não encontrámos um marketplace nas páginas consultadas.',
      ),
      channels: plan('Google Reserve e integração no site no Pro+.'),
      waitlist: partial(
        'Não é automática. Podes criar uma lista manual e avisar por SMS.',
      ),
      prepayment: yes('MB WAY, Multibanco, cartão, Google Pay e Apple Pay.'),
      apps: no('Funciona no browser e pode ser adicionada ao ecrã principal.'),
      email: yes('100 por mês no Grátis, ilimitados no Pro.'),
      messages: plan('SMS ilimitados nas versões com SMS do Pro e do Pro+.'),
      marketing: yes('Em todos os planos, com campanhas pagas à parte.'),
      loyalty: plan('No Pro+.'),
      crm: yes('Fichas de cliente.'),
      commissions: plan('Gestão de vendas e comissões a partir do Pro.'),
      stock: unknown(),
      pos: partial('Gestão de vendas no Pro. Faturação certificada no Pro+.'),
      locations: yes('Sem custo por localização.'),
      reports: plan('A partir do Pro.'),
      import: unknown(),
    },
    price: (barbers) =>
      barbers === 1
        ? { amount: '0 €', plan: 'Grátis' }
        : {
            amount: euros(13.99 + (barbers - 1) * 3.5),
            tax: '+ IVA',
            plan: 'Pro sem SMS',
          },
    priceNote:
      'Com SMS, o Pro custa 19,99 €/mês + IVA e mais 5 € por colaborador extra. O pagamento anual tem desconto.',
    faqs: [
      {
        question: 'O BUK e a Silentra têm ambos plano gratuito?',
        answer:
          'Sim, os dois para uma pessoa. O do BUK inclui 100 lembretes por email por mês. O da Silentra inclui avisos e confirmações por email, mas os lembretes antes da visita começam no Pro.',
      },
      {
        question: 'Qual fica mais barato para 3 barbeiros?',
        answer:
          'Com os preços mensais publicados, o Pro do BUK fica em 20,99 € + IVA sem SMS, ou 29,99 € + IVA com SMS. O Pro da Silentra custa 9,90 €, com lembretes apenas por email.',
      },
      {
        question: 'O BUK tem lista de espera?',
        answer:
          'A ajuda oficial diz que não há lista de espera automática e sugere uma lista manual com campanhas de SMS. Na Silentra, a lista de espera automática existe a partir do Pro.',
      },
    ],
    seo: {
      title: 'Silentra ou BUK? Preços e funções para barbearias',
      description:
        'Silentra e BUK lado a lado: planos gratuitos, preço por colaborador, SMS, pagamentos online, faturação e fidelização para barbearias em Portugal.',
    },
    website: 'https://buk.pt/',
    lastVerified: VERIFIED_ON,
    sources: [
      {
        label: 'Preços e planos do BUK',
        url: 'https://ajuda.buk.pt/article/1109-qual-e-o-preco-dos-diferentes-planos-do-buk-pt-e-o-que-cada-um-oferece',
      },
      {
        label: 'Lista de espera no BUK',
        url: 'https://ajuda.buk.pt/article/1211-o-buk-tem-lista-de-espera',
      },
      {
        label: 'Pagamentos online no BUK',
        url: 'https://ajuda.buk.pt/article/1148-como-funcionam-os-pagamentos-online',
      },
      { label: 'Perguntas frequentes do BUK', url: 'https://buk.pt/faqs' },
      { label: 'Site oficial do BUK', url: 'https://buk.pt/' },
    ],
    relatedSlugs: ['booksy', 'treatwell', 'whatsapp'],
  },
  {
    slug: 'calendly',
    name: 'Calendly',
    article: 'o',
    kind: 'agenda',
    tagline: 'Agendamento simples para reuniões e serviços individuais.',
    summary:
      'O Calendly é excelente a marcar reuniões e liga-se bem ao teu calendário. A Silentra parte do dia de uma barbearia: serviços com preço e duração, equipa e clientes que voltam.',
    chooseSilentra: [
      'Queres uma página com serviços, preços e barbeiros.',
      'Queres histórico de clientes e fidelização.',
      'Tens equipa e não queres pagar por utilizador.',
    ],
    chooseCompetitor: [
      'Trabalhas sozinho e só precisas que escolham uma hora.',
      'Já usas o Google ou o Outlook e queres tudo sincronizado.',
      'Queres cobrar ao marcar, por Stripe ou PayPal.',
    ],
    facts: {
      entry: info('Free a 0 USD. Standard a 10 USD por utilizador/mês.'),
      team: info(
        'Pago por utilizador. O plano Teams custa 16 USD por utilizador/mês.',
      ),
      freePlan: yes('1 tipo de evento e 1 calendário ligado.'),
      commission: unknown(),
      commitment: unknown(),
      portugal: partial('Usa-se pela web em qualquer país. Preços em dólares.'),
      booking: yes('Página de marcação personalizável.'),
      discovery: unknown(
        'Não encontrámos um marketplace nas páginas consultadas.',
      ),
      channels: yes('Partilhas o link onde quiseres. Mais de 100 integrações.'),
      waitlist: unknown(),
      prepayment: plan('Stripe e PayPal a partir do Standard.'),
      apps: yes('App para iOS e Android.'),
      email: plan('Lembretes automáticos a partir do Standard.'),
      messages: unknown(),
      marketing: plan('Seguimentos automáticos a partir do Standard.'),
      loyalty: unknown(),
      crm: unknown(
        'Liga-se a CRM como o Salesforce. Não vimos fichas de cliente próprias.',
      ),
      commissions: unknown(),
      stock: unknown(),
      pos: unknown(),
      locations: unknown(),
      reports: plan('Análise de marcações da equipa no Teams.'),
      import: unknown(),
    },
    price: (barbers) =>
      barbers === 1
        ? { amount: '0 USD', plan: 'Free, 1 tipo de evento' }
        : { amount: dollars(barbers * 10), plan: 'Standard, por utilizador' },
    priceNote:
      'Preço de referência em dólares. O valor varia entre pagamento mensal e anual.',
    faqs: [
      {
        question: 'Dá para marcar cortes com o Calendly?',
        answer:
          'Sim, se tiveres poucos serviços e trabalhares sozinho. No plano gratuito tens um tipo de evento, o que na prática equivale a um serviço.',
      },
      {
        question: 'O Calendly tem lembretes?',
        answer:
          'Sim, a partir do Standard. Na Silentra, os lembretes por email começam no Pro. Os avisos e as confirmações por email estão em todos os planos.',
      },
      {
        question: 'Porque há tantos pontos por confirmar?',
        answer:
          'O Calendly não é feito para barbearias, por isso as suas páginas não falam de stock, caixa ou comissões. Preferimos dizer que não encontrámos a dizer que não existe.',
      },
    ],
    seo: {
      title: 'Silentra ou Calendly? Comparação para barbearias',
      description:
        'Silentra e Calendly lado a lado: serviços, equipa, lembretes, pagamentos e preço por utilizador. Vê qual encaixa na tua barbearia.',
    },
    website: 'https://calendly.com/',
    lastVerified: VERIFIED_ON,
    sources: [
      { label: 'Preços do Calendly', url: 'https://calendly.com/pricing/' },
      {
        label: 'Funcionalidades do Calendly',
        url: 'https://calendly.com/features',
      },
    ],
    relatedSlugs: ['whatsapp', 'square-appointments', 'buk'],
  },
  {
    slug: 'fresha',
    name: 'Fresha',
    article: 'a',
    kind: 'marketplace',
    tagline: 'Gestão completa para beleza, com marketplace internacional.',
    summary:
      'A Fresha tem um leque muito largo de ferramentas e um marketplace internacional, com preço por membro e complementos pagos. A Silentra é mais simples, em euros e com preço único até 5 barbeiros.',
    chooseSilentra: [
      'Queres preços em euros e saber à partida quanto pagas.',
      'Queres fidelização incluída no plano, sem complemento.',
      'Tens até 5 barbeiros e não precisas de marketplace.',
    ],
    chooseCompetitor: [
      'Queres marketplace, caixa, stock e lista de espera na mesma plataforma.',
      'Queres lembretes por SMS ou WhatsApp.',
      'Queres apps nas lojas para a equipa e para os clientes.',
    ],
    facts: {
      entry: info('Independente a 19,95 USD/mês, para 1 pessoa.'),
      team: info('Equipa a 14,95 USD/mês por cada membro.'),
      freePlan: no('Teste de 7 dias, sem cartão.'),
      commission: yes(
        'A taxa de novo cliente do marketplace não se aplica em Portugal.',
      ),
      commitment: yes('Mensal, sem compromisso mínimo.'),
      portugal: partial('Site em português, mas preços em dólares.'),
      booking: yes('Link direto sem custo.'),
      discovery: yes('Marketplace internacional.'),
      channels: yes('Instagram e Facebook. Site próprio por 15,95 USD/mês.'),
      waitlist: yes('Preenche espaços livres na agenda.'),
      prepayment: unknown(
        'Tem pagamentos online. Não confirmámos a disponibilidade em Portugal.',
      ),
      apps: yes('Para profissionais e para clientes.'),
      email: yes('Automáticos e ilimitados.'),
      messages: yes(
        '100 mensagens por membro por mês. Depois, pagas por mensagem.',
      ),
      marketing: yes('50 emails por membro por mês. Depois, pagas por envio.'),
      loyalty: extra('14,95 USD/mês, ou 59,95 USD por local no plano Equipa.'),
      crm: yes('Gestão de clientes.'),
      commissions: plan('No plano Equipa.'),
      stock: yes('Com alertas de stock baixo.'),
      pos: yes('Ponto de venda próprio.'),
      locations: yes('Agenda, relatórios e stock de vários locais.'),
      reports: yes(
        'Relatórios incluídos. Insights avançados são um complemento.',
      ),
      import: unknown(),
    },
    price: (barbers) =>
      barbers === 1
        ? { amount: '19,95 USD', plan: 'Independente' }
        : { amount: dollars(barbers * 14.95), plan: 'Equipa, por membro' },
    priceNote:
      'Preço mensal em dólares, sem impostos locais e sem complementos.',
    faqs: [
      {
        question: 'A Fresha cobra comissão por clientes novos em Portugal?',
        answer:
          'Neste momento, não. A ajuda oficial lista os países onde a taxa se aplica e diz que não é cobrada em mais nenhum. Portugal não está na lista. Nesses mercados, a taxa é de 20% na primeira marcação.',
      },
      {
        question: 'Porque aparecem os preços em dólares?',
        answer:
          'Porque é assim que a página em português os mostra. Não convertemos, para não apresentar um valor que podes não encontrar na fatura.',
      },
      {
        question: 'O que é pago à parte na Fresha?',
        answer:
          'Entre outros, fidelização, pedidos de avaliação no Google, insights avançados e site próprio. As mensagens acima da quota mensal também são pagas.',
      },
    ],
    seo: {
      title: 'Silentra ou Fresha? Preços e funções para barbearias',
      description:
        'Silentra e Fresha lado a lado: preço por membro, taxa de marketplace em Portugal, complementos, lembretes e apps para barbearias.',
    },
    website: 'https://www.fresha.com/pt-PT',
    lastVerified: VERIFIED_ON,
    sources: [
      {
        label: 'Preços da Fresha',
        url: 'https://www.fresha.com/pt-PT/pricing',
      },
      {
        label: 'Taxa de novo cliente e países abrangidos',
        url: 'https://www.fresha.com/pt-PT/help-center/knowledge-base/billing-and-fees/101357-about-the-marketplace-new-client-fee',
      },
      {
        label: 'Agenda e gestão na Fresha',
        url: 'https://www.fresha.com/for-business/features/scheduling',
      },
      {
        label: 'Fresha para barbearias',
        url: 'https://www.fresha.com/for-business/barber/best-barbershop-software',
      },
      {
        label: 'Apps da Fresha',
        url: 'https://www.fresha.com/pt/download-app',
      },
    ],
    relatedSlugs: ['booksy', 'treatwell', 'agendapro'],
  },
  {
    slug: 'planity',
    name: 'Planity',
    article: 'a',
    kind: 'marketplace',
    tagline:
      'Marketplace e gestão para salões e barbearias, nascida em França.',
    summary:
      'A Planity junta marketplace, caixa e acompanhamento na instalação, sobretudo em França, Bélgica e Alemanha. A Silentra é feita para Portugal e tem os preços do Free e do Pro publicados.',
    chooseSilentra: [
      'A tua barbearia está em Portugal.',
      'Queres ver o preço antes de falar com alguém.',
      'Queres começar sozinho, com um plano gratuito.',
    ],
    chooseCompetitor: [
      'A tua barbearia está em França, na Bélgica ou na Alemanha.',
      'Queres ser encontrado num marketplace com grande audiência local.',
      'Queres formação e ajuda na configuração inicial.',
    ],
    facts: {
      entry: info('Sob consulta. Os planos não têm preço publicado.'),
      team: info('Não indicado.'),
      freePlan: unknown(),
      commission: yes('Sem comissão nem custos de instalação.'),
      commitment: yes('Subscrição sem período mínimo.'),
      portugal: unknown(
        'As páginas falam de França, Bélgica e Alemanha. Não encontrámos oferta para Portugal.',
      ),
      booking: yes('Página personalizada na Planity.'),
      discovery: yes('15 milhões de utilizadores, segundo a Planity.'),
      channels: yes('Botão para as redes sociais. Site à medida como opção.'),
      waitlist: yes('Avisa o cliente quando abre uma vaga.'),
      prepayment: yes('Sinal ou pagamento total antecipado.'),
      apps: yes('Para profissionais e para clientes.'),
      email: unknown(),
      messages: yes('300 SMS de lembrete por mês.'),
      marketing: yes('Campanhas de SMS.'),
      loyalty: yes('Programas à medida.'),
      crm: yes('Base de clientes, que continua a ser tua.'),
      commissions: unknown(),
      stock: plan('Nos planos com caixa.'),
      pos: plan('Nos planos com caixa, com terminal como opção.'),
      locations: unknown(),
      reports: yes('Painéis de acompanhamento.'),
      import: partial(
        'Recolhem serviços, preços e stock. A lista de clientes não está detalhada.',
      ),
    },
    price: () => ({ amount: 'Sob consulta', plan: 'Sem preço publicado' }),
    priceNote:
      'A Planity apresenta o preço depois de falares com um consultor.',
    faqs: [
      {
        question: 'A Planity está disponível em Portugal?',
        answer:
          'Não conseguimos confirmar. As páginas oficiais falam de França, Bélgica e Alemanha. Se te interessa, pergunta diretamente à Planity.',
      },
      {
        question: 'Quanto custa a Planity?',
        answer:
          'O preço não está publicado. A empresa indica subscrição fixa, sem comissão por marcação e sem período mínimo.',
      },
      {
        question: 'A Planity serve para barbearias?',
        answer:
          'Sim. Tem uma página dedicada a barbearias, com agenda, caixa, stock e lista de espera.',
      },
    ],
    seo: {
      title: 'Silentra ou Planity? Comparação para barbearias',
      description:
        'Silentra e Planity lado a lado: disponibilidade em Portugal, preços, marketplace, SMS, caixa e apoio na instalação.',
    },
    website: 'https://info.planity.com/',
    lastVerified: VERIFIED_ON,
    sources: [
      {
        label: 'Planity para barbearias',
        url: 'https://info.planity.com/votre-metier/barbier',
      },
      { label: 'Planos da Planity', url: 'https://info.planity.com/tarifs' },
      {
        label: 'Site oficial da Planity Pro',
        url: 'https://info.planity.com/',
      },
      {
        label: 'App Planity Pro, App Store',
        url: 'https://apps.apple.com/fr/app/id1192719904',
      },
      {
        label: 'App Planity para clientes, App Store',
        url: 'https://apps.apple.com/FR/app/id1434056190',
      },
    ],
    relatedSlugs: ['treatwell', 'fresha', 'booksy'],
  },
  {
    slug: 'square-appointments',
    name: 'Square Appointments',
    article: 'o',
    kind: 'agenda',
    tagline: 'Agenda ligada aos pagamentos e terminais da Square.',
    summary:
      'A força do Square é juntar agenda, caixa e terminal de pagamento. Portugal não está entre os países onde a Square processa pagamentos, e isso pesa mais do que qualquer outra função.',
    chooseSilentra: [
      'A tua barbearia está em Portugal.',
      'Não queres depender de um fornecedor de pagamentos para ter agenda.',
      'Queres uma plataforma pensada só para barbearias.',
    ],
    chooseCompetitor: [
      'Trabalhas num país suportado, como Espanha, França ou Irlanda.',
      'Queres terminal, caixa e agenda do mesmo fornecedor.',
      'Queres um preço por local, e não por barbeiro.',
    ],
    facts: {
      entry: info(
        'Na Irlanda: Free a 0 €, Plus a 19 € e Premium a 49 €/mês + IVA.',
      ),
      team: info('Preço por localização. Vários barbeiros a partir do Plus.'),
      freePlan: partial('Sim, nos países suportados.'),
      commission: info(
        'As taxas são sobre pagamentos. Na Irlanda, 1,75% + IVA em loja.',
      ),
      commitment: unknown(),
      portugal: no(
        'Portugal não está na lista de países com pagamentos Square.',
      ),
      booking: yes('Site de marcações em todos os planos.'),
      discovery: unknown(
        'Não encontrámos um marketplace nas páginas consultadas.',
      ),
      channels: yes('Botão para o site, Instagram e Google.'),
      waitlist: yes('Anunciada no Reino Unido, sem indicação do plano.'),
      prepayment: yes('Em todos os planos, nos países suportados.'),
      apps: yes('iOS e Android em todos os planos.'),
      email: yes('Em todos os planos.'),
      messages: yes('SMS em todos os planos.'),
      marketing: unknown(),
      loyalty: unknown(),
      crm: unknown(),
      commissions: plan('No Premium.'),
      stock: yes('Com alertas de stock baixo.'),
      pos: yes('Com terminais próprios.'),
      locations: plan('A partir do Plus.'),
      reports: plan('Relatórios de equipa no Premium.'),
      import: yes('Serviço de importação, mediante contacto comercial.'),
    },
    price: () => ({
      amount: 'Sem preço para Portugal',
      plan: 'País não suportado',
    }),
    priceNote:
      'Os preços da Irlanda são por localização e não valem como oferta para Portugal.',
    faqs: [
      {
        question: 'Posso usar o Square Appointments em Portugal?',
        answer:
          'Não com pagamentos Square. A documentação oficial diz que, fora dos países suportados, só é possível registar pagamentos externos e em dinheiro.',
      },
      {
        question: 'Em que países funciona o Square?',
        answer:
          'Austrália, Canadá, Espanha, Estados Unidos, França, Irlanda, Japão e Reino Unido, segundo a documentação oficial.',
      },
      {
        question: 'O plano gratuito serve para uma equipa?',
        answer:
          'Na Irlanda, as marcações para vários barbeiros começam no Plus. Na Silentra, o Free é para 1 barbeiro e o Pro vai até 5.',
      },
    ],
    seo: {
      title: 'Silentra ou Square Appointments? Comparação para Portugal',
      description:
        'Silentra e Square Appointments lado a lado: disponibilidade em Portugal, pagamentos, caixa, lembretes e preços para barbearias.',
    },
    website: 'https://squareup.com/ie/en/appointments',
    lastVerified: VERIFIED_ON,
    sources: [
      {
        label: 'Países suportados pela Square',
        url: 'https://developer.squareup.com/docs/international-development',
      },
      {
        label: 'Preços do Square Appointments na Irlanda',
        url: 'https://squareup.com/ie/en/appointments/pricing',
      },
      {
        label: 'Funcionalidades no Reino Unido',
        url: 'https://squareup.com/gb/en/appointments/features',
      },
    ],
    relatedSlugs: ['agendapro', 'calendly', 'fresha'],
  },
  {
    slug: 'treatwell',
    name: 'Treatwell',
    article: 'a',
    kind: 'marketplace',
    tagline:
      'Marketplace de beleza com agenda para equipas de qualquer tamanho.',
    summary:
      'A Treatwell traz clientes novos e cobra 25% + IVA apenas na primeira marcação de cada um. O plano tem equipa ilimitada. A Silentra não cobra comissão nem tem essa montra.',
    chooseSilentra: [
      'Os teus clientes já chegam pelo Instagram, pelo Google ou por recomendação.',
      'Tens até 5 barbeiros e queres uma mensalidade mais baixa.',
      'Queres começar com um plano gratuito.',
    ],
    chooseCompetitor: [
      'Precisas de clientes novos e aceitas pagar por cada um que chega.',
      'Tens uma equipa grande: o preço não muda com o número de pessoas.',
      'Queres SMS, lista de espera e stock no mesmo plano.',
    ],
    facts: {
      entry: info('29 €/mês + IVA, ou 159 € + IVA pelos primeiros 12 meses.'),
      team: info('Equipa ilimitada pelo mesmo preço.'),
      freePlan: no('Anuncia um teste gratuito, sem indicar a duração.'),
      commission: partial(
        '0% nos teus canais e em quem volta. 25% + IVA na primeira marcação de cada cliente novo do marketplace.',
      ),
      commitment: partial(
        'A oferta de 12 meses é paga à cabeça. Depois, cancelas com 60 dias de aviso.',
      ),
      portugal: yes('Site e preços para Portugal, em euros.'),
      booking: yes('A qualquer hora, incluindo pelo teu link.'),
      discovery: yes(
        '10.000 clientes a marcar todos os meses em Portugal, segundo a Treatwell.',
      ),
      channels: yes('Google, redes sociais e site de parceiro.'),
      waitlist: yes('O cliente inscreve-se para o dia que quer.'),
      prepayment: yes('Com taxa de processamento de 2% + IVA.'),
      apps: yes('Treatwell Connect para profissionais e app para clientes.'),
      email: yes('Ilimitados.'),
      messages: yes('SMS de lembrete gratuitos.'),
      marketing: yes('Promoções, pacotes e campanhas.'),
      loyalty: unknown(
        'Não vimos um programa de pontos. Há pacotes e promoções.',
      ),
      crm: yes('Fichas, notas e taxa de retenção.'),
      commissions: unknown(),
      stock: yes('Com venda de produtos.'),
      pos: unknown('As páginas consultadas não detalham uma caixa.'),
      locations: unknown(),
      reports: yes('Vendas por membro da equipa.'),
      import: yes('A equipa deles importa os teus dados, em qualquer formato.'),
    },
    price: () => ({
      amount: '29 €',
      tax: '+ IVA',
      plan: 'Starter, equipa ilimitada',
    }),
    priceNote:
      'Não inclui a comissão de 25% + IVA na primeira marcação de clientes novos do marketplace.',
    faqs: [
      {
        question: 'Quando é que a Treatwell cobra comissão?',
        answer:
          'Só na primeira marcação de um cliente novo que chega pelo marketplace: 25% + IVA. Quando esse cliente volta, ou quando alguém marca pelos teus canais, são 0%.',
      },
      {
        question: 'O que conta como cliente novo?',
        answer:
          'Alguém que não tenha feito uma marcação na tua barbearia pela Treatwell nos últimos 365 dias.',
      },
      {
        question: 'Qual compensa para uma equipa grande?',
        answer:
          'A Treatwell mantém 29 € + IVA por mês com qualquer número de pessoas. O Pro da Silentra vai até 5 barbeiros e o Equipa até 10, por 19,90 € por mês. Acima disso, pede uma proposta Enterprise e compara os dois valores.',
      },
    ],
    seo: {
      title: 'Silentra ou Treatwell? Comissões e preços em Portugal',
      description:
        'Silentra e Treatwell lado a lado: mensalidade, comissão de 25% em clientes novos, equipa ilimitada, SMS e marketplace em Portugal.',
    },
    website: 'https://www.treatwell.pt/partners/',
    lastVerified: VERIFIED_ON,
    sources: [
      {
        label: 'Preços e comissões da Treatwell em Portugal',
        url: 'https://www.treatwell.pt/partners/precos/',
      },
      {
        label: 'Agenda da Treatwell',
        url: 'https://www.treatwell.pt/partners/agenda-de-marcacoes/',
      },
      {
        label: 'Gestão de clientes na Treatwell',
        url: 'https://www.treatwell.pt/partners/gestao-de-clientes/',
      },
    ],
    relatedSlugs: ['booksy', 'fresha', 'planity'],
  },
  {
    slug: 'whatsapp',
    name: 'WhatsApp + Google Calendar',
    article: 'o',
    kind: 'manual',
    tagline: 'As apps que já tens no telemóvel, organizadas à mão.',
    summary:
      'É gratuito, pessoal e toda a gente sabe usar. Funciona bem com poucas marcações. A Silentra compensa quando responder a mensagens começa a interromper os cortes.',
    chooseSilentra: [
      'Respondes a pedidos de marcação a meio de um corte.',
      'Queres que o cliente veja as horas livres sem perguntar.',
      'Tens mais do que um barbeiro a gerir horários.',
    ],
    chooseCompetitor: [
      'Tens poucas marcações e gostas de tratar de cada uma à conversa.',
      'Trabalhas sozinho e já tens o hábito de apontar tudo no calendário.',
      'Não queres aprender uma ferramenta nova agora.',
    ],
    facts: {
      entry: info('Gratuito, com uma página de marcação no Google Calendar.'),
      team: info(
        'Convidar colegas para a página do Google exige Workspace Business Standard ou superior.',
      ),
      freePlan: yes(
        'A app WhatsApp Business e o Google Calendar são gratuitos.',
      ),
      commission: info('Não há plataforma de marcações pelo meio.'),
      commitment: info('Não há contrato nas versões gratuitas.'),
      portugal: yes('Ambos funcionam em Portugal e em português.'),
      booking: partial(
        'O Google Calendar cria uma página de marcação. No WhatsApp, combinas à mão.',
      ),
      discovery: partial('Anúncios que abrem conversa. Não há diretório.'),
      channels: yes('Partilhas o link do WhatsApp ou da página do Google.'),
      waitlist: unknown(),
      prepayment: plan(
        'Por Stripe, com Google Workspace Individual ou superior.',
      ),
      apps: yes('Ambos têm app para iOS e Android.'),
      email: partial(
        'Até 5 lembretes na página do Google. Confirma se a tua conta os inclui.',
      ),
      messages: partial(
        'Escreves tu. Saudação e ausência podem ser automáticas.',
      ),
      marketing: partial('Listas de difusão, para contas e países elegíveis.'),
      loyalty: unknown(),
      crm: partial('Etiquetas e conversas. O histórico de cortes é manual.'),
      commissions: unknown(),
      stock: unknown(),
      pos: unknown(),
      locations: unknown(),
      reports: partial('Estatísticas de mensagens.'),
      import: unknown(),
    },
    price: () => ({ amount: '0 €', plan: 'Versões gratuitas' }),
    priceNote:
      'Algumas funções do Google Calendar exigem Google One ou Google Workspace.',
    faqs: [
      {
        question: 'Tenho de deixar o WhatsApp para usar a Silentra?',
        answer:
          'Não. Continuas a falar com os clientes no WhatsApp e envias o link de marcação quando te pedem hora.',
      },
      {
        question: 'O Google Calendar chega para uma barbearia?',
        answer:
          'Pode chegar, se trabalhas sozinho. Uma conta pessoal permite criar uma página de marcação. Para criares várias precisas de Google One ou Google Workspace.',
      },
      {
        question: 'O WhatsApp Business marca cortes sozinho?',
        answer:
          'As páginas oficiais que consultámos falam de catálogo, respostas rápidas, etiquetas e mensagens automáticas. Não descrevem uma agenda de marcações.',
      },
    ],
    seo: {
      title: 'Silentra ou WhatsApp? Marcações para barbearias',
      description:
        'Marcar pelo WhatsApp e Google Calendar ou ter uma página de marcações? Vê o que cada opção resolve, o que custa e quando compensa mudar.',
    },
    website: 'https://whatsappbusiness.com/products/business-app-features/',
    lastVerified: VERIFIED_ON,
    sources: [
      {
        label: 'Funcionalidades do WhatsApp Business',
        url: 'https://whatsappbusiness.com/products/business-app-features/',
      },
      {
        label: 'WhatsApp Business para pequenas empresas',
        url: 'https://whatsappbusiness.com/resources/resource-library/small-business-use-whatsapp-business-app/',
      },
      {
        label: 'Páginas de marcação no Google Calendar',
        url: 'https://support.google.com/calendar/answer/10729749',
      },
      {
        label: 'O que inclui cada conta Google',
        url: 'https://support.google.com/calendar/answer/16287038',
      },
    ],
    relatedSlugs: ['calendly', 'buk', 'booksy'],
  },
];

export const alternativesBySlug = Object.fromEntries(
  alternatives.map((alternative) => [alternative.slug, alternative]),
) as Record<string, CompetitorComparison>;

/** Critérios que se podem escolher no comparador da página geral. */
export const needs: { key: CriterionKey; label: string }[] = [
  { key: 'freePlan', label: 'Plano gratuito' },
  { key: 'portugal', label: 'Oferta para Portugal' },
  { key: 'discovery', label: 'Clientes novos' },
  { key: 'messages', label: 'SMS ou WhatsApp' },
  { key: 'waitlist', label: 'Lista de espera' },
  { key: 'loyalty', label: 'Fidelização' },
  { key: 'prepayment', label: 'Pagamento antecipado' },
  { key: 'pos', label: 'Caixa' },
  { key: 'stock', label: 'Stock' },
  { key: 'locations', label: 'Várias localizações' },
  { key: 'apps', label: 'App nas lojas' },
];

export const generalAlternativeFaqs = [
  {
    question: 'Quem fez esta comparação?',
    answer:
      'Fomos nós, a Silentra. Por isso usamos os mesmos critérios para todos, mostramos onde os outros são mais fortes e deixamos as fontes em cada página.',
  },
  {
    question: 'Os preços estão atualizados?',
    answer:
      'Cada página mostra a data da última verificação. Os preços podem mudar a qualquer momento, por isso confirma sempre no site da empresa antes de decidires.',
  },
  {
    question: 'O que quer dizer «Não confirmado»?',
    answer:
      'Quer dizer que não encontrámos essa informação nas páginas oficiais que lemos. A função pode existir. Pergunta à empresa.',
  },
  {
    question: 'Posso trazer os meus clientes de outra plataforma?',
    answer:
      'A Silentra ainda não tem importação automática. Pede a exportação ao teu fornecedor atual e fala connosco antes de planeares a mudança.',
  },
] as const;

export function formatVerifiedDate(value: string): string {
  return new Intl.DateTimeFormat('pt-PT', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
}
