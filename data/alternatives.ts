export type CompetitorCategory = 'marketplace' | 'agenda' | 'manual';
export type ComparisonValue = string | boolean;

export interface ComparisonSource {
  label: string;
  url: string;
}

export interface CompetitorComparison {
  slug: string;
  name: string;
  category: CompetitorCategory;
  tagline: string;
  heroHeadline: string;
  heroSubtitle: string;
  tldrVerdict: {
    chooseSilentra: string[];
    chooseCompetitor: string[];
  };
  painPoints: {
    title: string;
    competitor: string;
    silentra: string;
  }[];
  comparisonRows: {
    feature: string;
    silentra: ComparisonValue;
    competitor: ComparisonValue;
    note?: string;
  }[];
  migrationSteps: {
    step: string;
    title: string;
    description: string;
  }[];
  faqs: {
    question: string;
    answer: string;
  }[];
  seo: {
    title: string;
    description: string;
  };
  website: string;
  pricingSummary: string;
  marketNote: string;
  lastVerified: string;
  sources: ComparisonSource[];
  relatedSlugs: string[];
}

export const alternatives: CompetitorComparison[] = [
  {
    slug: 'booksy',
    name: 'Booksy',
    category: 'marketplace',
    tagline: 'Agenda, marketing e marketplace numa subscrição única.',
    heroHeadline: 'Silentra vs. Booksy: a tua marca não tem de viver dentro de um marketplace.',
    heroSubtitle: 'O Booksy junta agenda, marketing e descoberta de novos clientes. A Silentra aposta numa experiência de marca própria e numa relação direta entre a barbearia e quem marca.',
    tldrVerdict: {
      chooseSilentra: [
        'Queres uma página de reservas com a identidade da tua barbearia, sem depender de um marketplace para receber marcações.',
        'Procuras começar gratuitamente e evoluir para CRM avançado, campanhas de email e gestão empresarial conforme o plano.',
        'Preferes que o cliente marque no teu link, sem ter de procurar a barbearia dentro de uma app.',
      ],
      chooseCompetitor: [
        'Queres exposição no marketplace Booksy e valor real em ser descoberto por pessoas que ainda não conhecem a tua barbearia.',
        'Valorizas a app Booksy Biz, a app para clientes e o conjunto de marketing, lista de espera e relatórios incluídos.',
        'Tens uma equipa maior e consideras aceitável o custo adicional por cada membro.',
      ],
    },
    painPoints: [
      { title: 'Descoberta', competitor: 'O marketplace pode trazer procura nova, mas também coloca a tua barbearia no mesmo espaço de pesquisa que outros profissionais.', silentra: 'A marcação começa no link da tua barbearia. A Silentra não vende uma posição de marketplace nem te cobra por cada reserva.' },
      { title: 'Custo da equipa', competitor: 'Em Portugal, a subscrição publicada é 29,99 €/mês + IVA e cada membro adicional custa 8 €/mês + IVA.', silentra: 'O Free é limitado a um profissional; o Pro cobre até cinco por 9,90 €/mês. O Enterprise é feito à medida.' },
      { title: 'Experiência do cliente', competitor: 'Os clientes podem marcar no marketplace, no site ou pela app Booksy.', silentra: 'Os clientes abrem a página pública e marcam no navegador. Não precisam de instalar uma app para reservar.' },
      { title: 'Comunicação', competitor: 'O Booksy inclui ferramentas de marketing e quotas de SMS de marketing, além de confirmações e lembretes.', silentra: 'Email automático está disponível no Pro e Enterprise. A integração SMS está preparada, mas permanece desativada.' },
    ],
    comparisonRows: [
      { feature: 'Marcações online', silentra: true, competitor: true },
      { feature: 'Página de reservas com marca própria', silentra: 'Página pública da barbearia; website personalizado no Enterprise', competitor: 'Perfil e página de reservas Booksy, com marketplace' },
      { feature: 'Marketplace para descoberta', silentra: false, competitor: true, note: 'A Silentra é uma ferramenta de marcação e gestão, não um marketplace de aquisição.' },
      { feature: 'App móvel dedicada', silentra: 'PWA responsiva; sem app nativa dedicada confirmada', competitor: 'Booksy Biz e app Booksy para clientes' },
      { feature: 'CRM e gestão de clientes', silentra: 'CRM básico no Free; avançado no Pro e Enterprise', competitor: true },
      { feature: 'Lembretes automáticos', silentra: 'Email no Pro e Enterprise; SMS desativado', competitor: 'Email e SMS, segundo o preçário português' },
      { feature: 'Lista de espera automática', silentra: 'Enterprise', competitor: true },
      { feature: 'Comissão por marcação', silentra: '0%', competitor: '0%, segundo o preçário português' },
      { feature: 'Custo por membro adicional', silentra: 'Pro até 5 profissionais por 9,90 €/mês', competitor: '8 €/mês + IVA por membro adicional' },
    ],
    migrationSteps: [
      { step: '01', title: 'Pede uma cópia dos teus dados', description: 'Solicita ao Booksy a exportação dos dados que pretendes conservar. Confirma os campos disponíveis e mantém apenas os dados de clientes que tens legitimidade para tratar.' },
      { step: '02', title: 'Prepara a tua barbearia', description: 'Cria o espaço na Silentra, adiciona profissionais, serviços, preços, durações e horários. Confirma as disponibilidades antes de divulgar o novo endereço.' },
      { step: '03', title: 'Muda o ponto de entrada', description: 'Partilha o novo link no Instagram, Google, website e WhatsApp. Mantém o Booksy ativo durante a transição até teres a certeza de que os clientes habituais já usam o novo link.' },
    ],
    faqs: [
      { question: 'O Booksy cobra comissão por cada marcação?', answer: 'O preçário oficial do Booksy Portugal anuncia 0% de comissão por marcação. O custo publicado é 29,99 €/mês + IVA para o titular e 8 €/mês + IVA por membro adicional.' },
      { question: 'Vou perder clientes se sair do marketplace?', answer: 'Podes perder uma fonte de descoberta de pessoas que ainda não conhecem a tua barbearia. Antes de sair, divulga o link próprio junto dos clientes habituais e reforça a presença no Google e nas redes sociais.' },
      { question: 'A Silentra importa automaticamente os dados do Booksy?', answer: 'Não prometemos uma migração automática direta. Pede primeiro a exportação ao Booksy e confirma o formato e os campos disponíveis. Serviços, equipa e horários devem ser revistos manualmente antes da mudança.' },
      { question: 'Os clientes precisam de instalar uma app para marcar na Silentra?', answer: 'Não. A página pública de marcações funciona no navegador do telemóvel ou computador. A experiência também pode ser instalada como PWA, mas a instalação não é necessária para reservar.' },
    ],
    seo: {
      title: 'Silentra vs Booksy: preços, marketplace e marcações para barbearias',
      description: 'Compara Silentra e Booksy em Portugal: custos por profissional, marketplace, marcações online, lembretes e controlo da relação com os clientes.',
    },
    website: 'https://biz.booksy.com/pt-pt',
    pricingSummary: '29,99 €/mês + IVA para o titular; 8 €/mês + IVA por membro adicional. Teste de 7 dias.',
    marketNote: 'Preço e condições consultados no preçário português publicado pelo Booksy. O Booksy declara não cobrar comissão por marcação.',
    lastVerified: '2026-12-30',
    sources: [
      { label: 'Preçário oficial Booksy Portugal', url: 'https://biz.booksy.com/pt-pt/precario' },
      { label: 'Funcionalidades e aplicações Booksy', url: 'https://biz.booksy.com/pt-pt/funcionalidades' },
      { label: 'Marketplace Booksy', url: 'https://biz.booksy.com/pt-pt/funcionalidades/marketplace' },
    ],
    relatedSlugs: ['fresha', 'treatwell', 'whatsapp', 'calendly'],
  },
  {
    slug: 'fresha',
    name: 'Fresha',
    category: 'marketplace',
    tagline: 'Gestão de beleza, reservas e descoberta através de marketplace.',
    heroHeadline: 'Silentra vs. Fresha: percebe o custo total antes de mudares a agenda.',
    heroSubtitle: 'A Fresha combina uma suite forte para salões com marketplace, pagamentos e complementos. A comparação certa depende do país, dos meios de pagamento e dos extras de que precisas.',
    tldrVerdict: {
      chooseSilentra: [
        'Queres preços em euros para a operação portuguesa e uma plataforma pensada para barbearias.',
        'Preferes uma página de marcações própria e não precisas de marketplace para gerir reservas.',
        'Queres começar no Free e desbloquear CRM avançado, emails e outras ferramentas nos planos pagos.',
      ],
      chooseCompetitor: [
        'Queres uma solução madura para beleza e bem-estar com agenda, POS, inventário, marketing e apps móveis.',
        'A presença no marketplace Fresha é relevante para a aquisição de novos clientes.',
        'Precisas de uma suite ampla de funcionalidades e estás confortável em analisar complementos e custos de processamento.',
      ],
    },
    painPoints: [
      { title: 'Preço por equipa', competitor: 'A página em português apresenta valores em USD: 19,95 USD/mês no plano Independente e 14,95 USD por membro reservável/mês no Equipa.', silentra: 'Os planos Free e Pro têm limites explícitos por número de profissionais e são apresentados em euros no mercado português.' },
      { title: 'Marketplace', competitor: 'A tabela de preços apresenta uma taxa de aquisição de novo cliente em alguns mercados. A própria ajuda da Fresha indica que essa taxa não se aplica atualmente a empresas em Portugal.', silentra: 'A Silentra não tem marketplace nem taxa de aquisição. O link de marcação pertence à presença digital da barbearia.' },
      { title: 'Funcionalidades extra', competitor: 'A fidelização surge como complemento pago: US$ 14,95/mês no plano Independente ou US$ 59,95 por local/mês no Equipa. Outros add-ons também podem alterar o custo total.', silentra: 'As funcionalidades variam por plano; o que está incluído em cada nível deve ser consultado antes de escolher.' },
      { title: 'Pagamentos', competitor: 'A Fresha inclui ferramentas de pagamento, mas as taxas e a disponibilidade dependem do país e do método utilizado.', silentra: 'A Silentra não exige que uses um processador de pagamentos específico para aceitar uma marcação.' },
    ],
    comparisonRows: [
      { feature: 'Marcações online', silentra: true, competitor: true },
      { feature: 'Página de reservas própria', silentra: 'Página pública da barbearia', competitor: 'Link direto, perfil e presença no marketplace' },
      { feature: 'Marketplace', silentra: false, competitor: true },
      { feature: 'App móvel para equipa e clientes', silentra: 'PWA; sem app nativa dedicada confirmada', competitor: true },
      { feature: 'Agenda, CRM e gestão de equipa', silentra: true, competitor: true },
      { feature: 'POS e inventário', silentra: 'Enterprise', competitor: true },
      { feature: 'Lembretes automáticos', silentra: 'Email no Pro e Enterprise; SMS desativado', competitor: 'Email, app e opções de SMS/WhatsApp conforme país e plano' },
      { feature: 'Fidelização', silentra: 'Pro e Enterprise', competitor: 'Add-on: US$ 14,95/mês (Independente) ou US$ 59,95/local/mês (Equipa)' },
      { feature: 'Taxa marketplace em Portugal', silentra: 'Não aplicável; sem marketplace', competitor: 'A ajuda Fresha indica que a taxa de novo cliente não se aplica atualmente em Portugal' },
    ],
    migrationSteps: [
      { step: '01', title: 'Confirma o que consegues exportar', description: 'Consulta as opções de exportação da Fresha e pede apoio se precisares de uma cópia dos dados. Não assumas que todos os campos ou anexos passam de uma plataforma para outra.' },
      { step: '02', title: 'Reconstrói os serviços essenciais', description: 'Na Silentra, configura equipa, serviços, preços, durações e horários. Faz uma marcação de teste no telemóvel e confirma emails e disponibilidade.' },
      { step: '03', title: 'Atualiza os teus canais', description: 'Substitui o link da bio, website e perfil Google pelo novo link de reservas. Mantém o link antigo durante alguns dias para orientar quem ainda o utiliza.' },
    ],
    faqs: [
      { question: 'A Fresha cobra comissão por novos clientes em Portugal?', answer: 'A página de preços apresenta uma taxa de aquisição de novos clientes em determinados mercados. No entanto, a ajuda oficial da Fresha lista os países onde a taxa se aplica e Portugal não consta dessa lista na verificação de 30 de dezembro de 2026. Confirma sempre as condições atuais na tua conta.' },
      { question: 'A Fresha tem app para profissionais e clientes?', answer: 'Sim. A Fresha disponibiliza aplicações para profissionais e clientes, além de experiências de marcação através da web.' },
      { question: 'Os preços Fresha estão em euros?', answer: 'A página portuguesa consultada apresenta os valores em dólares norte-americanos. Não os convertemos para euros porque a conversão não representa necessariamente o preço final ou os impostos aplicáveis.' },
      { question: 'A fidelização está incluída?', answer: 'A tabela de preços apresenta a fidelização como um complemento pago. Consulta os valores e a disponibilidade do add-on antes de comparar apenas a mensalidade base.' },
    ],
    seo: {
      title: 'Silentra vs Fresha: preços, marketplace e software para barbearias',
      description: 'Compara Silentra e Fresha: custos por membro, marketplace, apps, pagamentos, lembretes e funcionalidades para gerir uma barbearia.',
    },
    website: 'https://www.fresha.com/pt-PT',
    pricingSummary: 'A página em português apresenta 19,95 USD/mês no plano Independente e 14,95 USD por membro/mês no Equipa.',
    marketNote: 'Os preços consultados estão em USD. A taxa de novo cliente do Marketplace é apresentada em alguns mercados, mas a ajuda oficial não inclui Portugal entre os países onde se aplica na data desta análise.',
    lastVerified: '2026-12-30',
    sources: [
      { label: 'Preços oficiais Fresha Portugal', url: 'https://www.fresha.com/pt-PT/pricing' },
      { label: 'Países abrangidos pela taxa de novo cliente', url: 'https://www.fresha.com/pt-PT/help-center/knowledge-base/billing-and-fees/101357-about-the-marketplace-new-client-fee' },
      { label: 'Aplicações Fresha', url: 'https://www.fresha.com/pt/download-app' },
    ],
    relatedSlugs: ['booksy', 'treatwell', 'planity', 'agendapro'],
  },
  {
    slug: 'planity',
    name: 'Planity',
    category: 'marketplace',
    tagline: 'Agenda, marketplace e ferramentas de gestão para salões e barbershops.',
    heroHeadline: 'Silentra vs. Planity: software de salão ou operação feita para Portugal?',
    heroSubtitle: 'A Planity é uma plataforma completa para profissionais de beleza e barbearias, com agenda, descoberta, caixa e gestão. O ponto a confirmar é a disponibilidade e o preço efetivo para um negócio português.',
    tldrVerdict: {
      chooseSilentra: [
        'A tua operação está em Portugal e precisas de uma solução com planos e suporte alinhados com este mercado.',
        'Queres um link próprio de marcações e uma experiência simples para clientes sem obrigar a instalar uma app.',
        'Procuras um plano gratuito de entrada e um caminho claro para Pro ou Enterprise.',
      ],
      chooseCompetitor: [
        'A tua barbearia opera num mercado servido pela Planity e queres a combinação de marketplace, agenda e caixa.',
        'Valorizas a assistência de implementação e formação que a Planity anuncia para novos estabelecimentos.',
        'Queres SMS incluídos por quota, gestão de stock e opções de pré-pagamento dentro da mesma solução.',
      ],
    },
    painPoints: [
      { title: 'Disponibilidade local', competitor: 'A informação pública consultada é sobretudo dirigida ao mercado francês. Não encontrámos um plano ou preço português confirmado.', silentra: 'A Silentra é construída para barbearias em Portugal, com interface e planos localizados.' },
      { title: 'Preço', competitor: 'A Planity apresenta subscrições fixas e sem comissão, mas encaminha o estabelecimento para um consultor para obter a proposta.', silentra: 'Os planos Silentra são apresentados publicamente. O Free permite começar sem mensalidade.' },
      { title: 'Implementação', competitor: 'A Planity anuncia apoio na recuperação e integração de dados de serviços e stock, além de formação.', silentra: 'A configuração é feita no painel: adicionas equipa, serviços e horários e podes testar a página de reservas antes de a divulgar.' },
    ],
    comparisonRows: [
      { feature: 'Agenda e marcações online', silentra: true, competitor: true },
      { feature: 'Marketplace de descoberta', silentra: false, competitor: true },
      { feature: 'Página pública de estabelecimento', silentra: true, competitor: true },
      { feature: 'Preço português publicado', silentra: 'Planos Free, Pro e Enterprise apresentados pela Silentra', competitor: 'Não encontrado na documentação pública consultada' },
      { feature: 'Comissão por marcação', silentra: '0%', competitor: 'A Planity anuncia ausência de comissão' },
      { feature: 'Lembretes SMS', silentra: 'Email no Pro e Enterprise; SMS desativado', competitor: '300 SMS de lembrete por mês no plano Agenda anunciado' },
      { feature: 'Caixa, stock e terminal', silentra: 'POS e stock no Enterprise', competitor: 'Disponíveis em ofertas e opções específicas' },
      { feature: 'Lista de espera', silentra: 'Enterprise', competitor: 'Anunciada para barbearias' },
      { feature: 'Apps nativas', silentra: 'PWA; sem app nativa dedicada confirmada', competitor: 'Não confirmado nesta análise' },
    ],
    migrationSteps: [
      { step: '01', title: 'Confirma a saída dos dados', description: 'Pede à Planity uma cópia exportável do ficheiro de clientes e dos serviços. A Planity anuncia apoio na integração de dados à entrada; isso não garante o mesmo formato numa saída.' },
      { step: '02', title: 'Configura a operação', description: 'Cria a equipa, os serviços, as durações, os preços e o horário na Silentra. Usa uma marcação de teste para confirmar que os tempos e intervalos correspondem à realidade da barbearia.' },
      { step: '03', title: 'Transfere a comunicação', description: 'Atualiza o link no Google, Instagram e website. Avisa os clientes habituais e mantém o canal antigo disponível enquanto decorre a transição.' },
    ],
    faqs: [
      { question: 'A Planity está disponível em Portugal?', answer: 'A informação pública consultada é maioritariamente dirigida ao mercado francês. Não encontrámos confirmação suficiente de preços, contratação ou suporte específico para Portugal. Confirma a disponibilidade diretamente com a Planity antes de decidir.' },
      { question: 'A Planity cobra comissão?', answer: 'A Planity anuncia subscrições sem comissão por marcação. O preço da subscrição depende da proposta comercial e não está totalmente publicado na página de preços consultada.' },
      { question: 'A Planity tem soluções para barbearias?', answer: 'Sim. A Planity tem uma página específica para barbershops, com agenda, página do estabelecimento, ferramentas de gestão, pagamentos, stock e marketing.' },
    ],
    seo: {
      title: 'Silentra vs Planity: comparação de software para barbearias',
      description: 'Compara Silentra e Planity em agenda, marketplace, preços, SMS, gestão de barbearias e disponibilidade para Portugal.',
    },
    website: 'https://info.planity.com/votre-metier/barbier',
    pricingSummary: 'Subscrição fixa e sem comissão; preço apresentado por contacto comercial, sem valor público confirmado.',
    marketNote: 'As páginas consultadas são orientadas para França. Disponibilidade, suporte e preço para Portugal não foram confirmados.',
    lastVerified: '2026-12-30',
    sources: [
      { label: 'Planity Pro para barbershops', url: 'https://info.planity.com/votre-metier/barbier' },
      { label: 'Planity Pro — preços e planos', url: 'https://info.planity.com/tarifs' },
      { label: 'Planity Pro — plataforma e condições', url: 'https://info.planity.com/' },
    ],
    relatedSlugs: ['treatwell', 'fresha', 'booksy', 'agendapro'],
  },
  {
    slug: 'treatwell',
    name: 'Treatwell',
    category: 'marketplace',
    tagline: 'Marketplace de beleza com agenda e software para gerir o salão.',
    heroHeadline: 'Silentra vs. Treatwell: sabe quando a comissão entra na conta.',
    heroSubtitle: 'A Treatwell pode ajudar a captar clientes através do marketplace. Em Portugal, o modelo combina mensalidade com comissão apenas na primeira marcação elegível de um cliente novo vindo desse marketplace.',
    tldrVerdict: {
      chooseSilentra: [
        'A maioria dos teus clientes já te conhece e chega pelo Google, Instagram, WhatsApp ou recomendação.',
        'Queres reforçar a marca da barbearia e evitar uma comissão de marketplace em novos clientes.',
        'Preferes gerir as reservas num link próprio, com planos de entrada sem mensalidade.',
      ],
      chooseCompetitor: [
        'Precisas de visibilidade no marketplace Treatwell e valorizas a aquisição de clientes que ainda não conhecem o espaço.',
        'Queres equipa ilimitada, stock, relatórios e SMS de lembrete no mesmo plano.',
        'Aceitas pagar uma comissão de aquisição quando a Treatwell te apresenta um cliente elegível pela primeira vez.',
      ],
    },
    painPoints: [
      { title: 'Aquisição de novos clientes', competitor: 'A Treatwell cobra 25% + IVA apenas na primeira marcação elegível de um novo cliente proveniente do marketplace.', silentra: 'A Silentra não tem marketplace nem comissão de aquisição. A barbearia partilha o próprio link.' },
      { title: 'Clientes habituais', competitor: 'As marcações recorrentes e as reservas pelos canais próprios são 0% de comissão segundo as condições portuguesas publicadas.', silentra: 'Não há comissão da plataforma sobre marcações, sejam clientes novos ou habituais.' },
      { title: 'Compromisso', competitor: 'O plano Starter mensal custa 29 €/mês + IVA. A oferta de adesão anual e o aviso de cancelamento têm condições próprias.', silentra: 'Podes começar no Free e só passar a um plano pago quando precisares das funcionalidades extra.' },
      { title: 'Pagamentos antecipados', competitor: 'Os pré-pagamentos online têm uma taxa de processamento de 2% + IVA.', silentra: 'A marcação não obriga a ativar pagamentos antecipados através da Silentra.' },
    ],
    comparisonRows: [
      { feature: 'Marcações online 24/7', silentra: true, competitor: true },
      { feature: 'Marketplace de aquisição', silentra: false, competitor: true },
      { feature: 'Página de reservas própria', silentra: true, competitor: true },
      { feature: 'Comissão primeira marcação de novo cliente do marketplace', silentra: '0%', competitor: '25% + IVA, uma vez por novo cliente elegível' },
      { feature: 'Comissão em clientes habituais e canais próprios', silentra: '0%', competitor: '0%, segundo as condições portuguesas' },
      { feature: 'Taxa de pré-pagamento online', silentra: 'Não exigida pela marcação Silentra', competitor: '2% + IVA' },
      { feature: 'Equipa e gestão de stock', silentra: 'Equipa até 5 no Pro; stock no Enterprise', competitor: 'Equipa ilimitada e stock no Starter' },
      { feature: 'Lembretes', silentra: 'Email no Pro e Enterprise; SMS desativado', competitor: 'Email e SMS de lembrete incluídos' },
      { feature: 'App móvel de gestão', silentra: 'PWA; sem app nativa dedicada confirmada', competitor: 'Treatwell Connect para profissionais' },
    ],
    migrationSteps: [
      { step: '01', title: 'Revê a tua base de clientes', description: 'Pede a exportação à Treatwell e confirma que os contactos e notas que pretendes conservar podem ser fornecidos. Separa os dados necessários dos que já não precisas.' },
      { step: '02', title: 'Replica agenda e serviços', description: 'Cria a equipa, serviços, preços, durações e horários na Silentra. Antes de mudar, confirma que os próximos dias não ficam com reservas duplicadas ou esquecidas.' },
      { step: '03', title: 'Dá um novo caminho aos clientes', description: 'Partilha o link Silentra nos canais próprios e atualiza os botões de marcação. Mantém a Treatwell durante o período necessário para cumprir as reservas já confirmadas.' },
    ],
    faqs: [
      { question: 'Qual é a comissão da Treatwell em Portugal?', answer: 'A página de preços portuguesa indica 25% + IVA na primeira marcação de um novo cliente que chega pelo marketplace. O cliente é considerado novo se não tiver feito uma marcação Treatwell no estabelecimento nos 365 dias anteriores.' },
      { question: 'A Treatwell cobra comissão aos meus clientes habituais?', answer: 'Não. As condições publicadas indicam 0% nas visitas seguintes e nas marcações feitas pelos canais próprios da barbearia, como website, link direto e redes sociais.' },
      { question: 'Quanto custa o plano Treatwell?', answer: 'O plano mensal publicado custa 29 €/mês + IVA. Existe também uma oferta de adesão de 159 € + IVA pelos primeiros 12 meses, seguida de 29 €/mês + IVA e sujeita a aviso de cancelamento de 60 dias.' },
      { question: 'Posso continuar a receber pagamentos antecipados?', answer: 'A Treatwell disponibiliza pré-pagamentos online, com taxa de processamento publicada de 2% + IVA. Na Silentra, a disponibilidade de pagamentos deve ser avaliada de acordo com o plano e a configuração da barbearia.' },
    ],
    seo: {
      title: 'Silentra vs Treatwell: comissões, preços e reservas em Portugal',
      description: 'Compara Silentra e Treatwell em Portugal: comissão de 25% em novos clientes, mensalidade, pré-pagamentos e funcionalidades de gestão.',
    },
    website: 'https://www.treatwell.pt/partners/',
    pricingSummary: '29 €/mês + IVA; 25% + IVA na primeira marcação de novo cliente elegível do marketplace; pré-pagamentos a 2% + IVA.',
    marketNote: 'Preços e condições consultados na página Treatwell Portugal em vigor a 21 de dezembro de 2026.',
    lastVerified: '2026-12-30',
    sources: [
      { label: 'Preços e comissões Treatwell Portugal', url: 'https://www.treatwell.pt/partners/precos/' },
      { label: 'Agenda de marcações Treatwell', url: 'https://www.treatwell.pt/partners/agenda-de-marcacoes/' },
      { label: 'Gestão de clientes Treatwell', url: 'https://www.treatwell.pt/partners/gestao-de-clientes/' },
    ],
    relatedSlugs: ['booksy', 'fresha', 'planity', 'whatsapp'],
  },
  {
    slug: 'agendapro',
    name: 'AgendaPro',
    category: 'agenda',
    tagline: 'Agenda, CRM, lembretes e operação para negócios de serviços.',
    heroHeadline: 'Silentra vs. AgendaPro: compara a gestão, não apenas a lista de funcionalidades.',
    heroSubtitle: 'A AgendaPro oferece uma suite ampla, com CRM, lembretes, campanhas, stock e comissões. A informação pública de preços consultada está em USD e orientada sobretudo para mercados da América Latina.',
    tldrVerdict: {
      chooseSilentra: [
        'A tua barbearia está em Portugal e queres preços, planos e comunicação pensados para este mercado.',
        'Queres uma ferramenta centrada em barbearias, com página pública de reservas e operação simples no telemóvel.',
        'Preferes começar sem mensalidade e acrescentar ferramentas à medida que a equipa cresce.',
      ],
      chooseCompetitor: [
        'Operas num país em que a AgendaPro tem oferta comercial e suporte local.',
        'Precisas de CRM, marketing, inventário, comissões de profissionais e integrações mais avançadas.',
        'Tens interesse nos lembretes por WhatsApp e nas funcionalidades adicionais da plataforma.',
      ],
    },
    painPoints: [
      { title: 'Mercado e moeda', competitor: 'Os preços públicos consultados estão em USD e a página de planos está orientada para mercados latino-americanos.', silentra: 'Os planos Silentra são apresentados em euros e desenhados para a operação de barbearias em Portugal.' },
      { title: 'Extras e mensagens', competitor: 'Os lembretes WhatsApp têm quotas e packs próprios; os planos mais completos acrescentam inventário, comissões e API.', silentra: 'Os lembretes email estão incluídos nos planos Pro e Enterprise. A integração SMS está preparada, mas não está ativa.' },
      { title: 'Complexidade', competitor: 'A amplitude de CRM, marketing, caixa, stock e integrações pode fazer sentido para operações com várias necessidades.', silentra: 'A experiência é organizada em torno das tarefas de uma barbearia: agenda, clientes, serviços e equipa.' },
    ],
    comparisonRows: [
      { feature: 'Agenda e reservas online', silentra: true, competitor: true },
      { feature: 'Página de reservas', silentra: true, competitor: true },
      { feature: 'CRM / gestão de clientes', silentra: 'Básico no Free; avançado no Pro e Enterprise', competitor: true },
      { feature: 'Lembretes automáticos', silentra: 'Email no Pro e Enterprise; SMS desativado', competitor: 'Email e WhatsApp com quotas conforme plano' },
      { feature: 'Marketing por email', silentra: 'Pro e Enterprise', competitor: true },
      { feature: 'Inventário e comissões de equipa', silentra: 'Enterprise', competitor: 'Planos Essential e superiores' },
      { feature: 'API', silentra: 'Integrações Enterprise específicas; API pública genérica não confirmada', competitor: 'Plano Pro' },
      { feature: 'Preço público em Portugal', silentra: 'Planos em EUR', competitor: 'Não encontrado; preços internacionais em USD' },
      { feature: 'App nativa', silentra: 'PWA; sem app nativa dedicada confirmada', competitor: 'Não confirmado nesta análise' },
    ],
    migrationSteps: [
      { step: '01', title: 'Pede a exportação dos registos', description: 'Confirma com a AgendaPro que dados de clientes, serviços e histórico podem ser exportados e em que formato. Não contes com uma importação direta até confirmares compatibilidade.' },
      { step: '02', title: 'Configura o essencial primeiro', description: 'Adiciona os serviços ativos, tempos de execução, preços, profissionais e horários. Só depois de validares a agenda vale a pena migrar dados históricos.' },
      { step: '03', title: 'Atualiza a presença digital', description: 'Troca o link de reservas na bio, no Google e no website. Envia uma mensagem curta aos clientes habituais com o novo link e a data de transição.' },
    ],
    faqs: [
      { question: 'A AgendaPro está disponível em Portugal?', answer: 'A página de preços consultada está apresentada em USD e é sobretudo orientada para mercados da América Latina. Não encontrámos confirmação suficiente de uma oferta comercial localizada para Portugal.' },
      { question: 'A AgendaPro envia lembretes por WhatsApp?', answer: 'Sim, apresenta um produto adicional para lembretes por WhatsApp, com quotas mensais incluídas consoante o plano e packs pagos para aumentar o volume.' },
      { question: 'A AgendaPro tem API?', answer: 'A página de planos indica acesso à API no plano Pro. Confirma documentação, limites e disponibilidade para a tua região diretamente com a AgendaPro.' },
    ],
    seo: {
      title: 'Silentra vs AgendaPro: agenda, CRM e preços para barbearias',
      description: 'Compara Silentra e AgendaPro em marcações, CRM, WhatsApp, inventário, comissões de equipa e disponibilidade de preços para Portugal.',
    },
    website: 'https://agendapro.com/en/planes',
    pricingSummary: 'Preços publicados em USD: Individual desde 19; Essential 29; Premium 59; Pro 199 por mês. Não é uma oferta portuguesa confirmada.',
    marketNote: 'A página pública apresenta preços em USD e identifica o foco em negócios da América Latina. Não confirma uma tabela ou condições comerciais específicas para Portugal.',
    lastVerified: '2026-12-30',
    sources: [
      { label: 'Planos e preços AgendaPro', url: 'https://agendapro.com/en/planes' },
      { label: 'Website oficial AgendaPro', url: 'https://agendapro.com/' },
    ],
    relatedSlugs: ['calendly', 'whatsapp', 'fresha', 'square-appointments'],
  },
  {
    slug: 'square-appointments',
    name: 'Square Appointments',
    category: 'agenda',
    tagline: 'Agendamento integrado com pagamentos e ponto de venda Square.',
    heroHeadline: 'Silentra vs. Square Appointments: uma boa agenda depende também do país onde trabalhas.',
    heroSubtitle: 'A Square liga agenda, lembretes, pagamentos e POS. Mas a disponibilidade de processamento de pagamentos depende do país: Portugal não consta da lista oficial de mercados Square com processamento suportado.',
    tldrVerdict: {
      chooseSilentra: [
        'A tua barbearia está em Portugal e precisas de uma solução comercialmente alinhada com este mercado.',
        'Queres gerir reservas e clientes sem depender de uma conta de pagamentos Square.',
        'Preferes começar com uma página pública de marcações e uma versão PWA para telemóvel.',
      ],
      chooseCompetitor: [
        'A tua empresa está num país suportado pela Square e já usas ou queres usar o ecossistema Square.',
        'Precisas de POS integrado, hardware, pagamentos, inventário e gestão de recursos.',
        'Queres sincronização com Google Calendar, lembretes por email/SMS e gestão de várias localizações.',
      ],
    },
    painPoints: [
      { title: 'Disponibilidade em Portugal', competitor: 'A Square lista países onde suporta processamento de pagamentos; Portugal não aparece nessa lista.', silentra: 'A Silentra está direcionada para barbearias portuguesas e não depende da disponibilidade geográfica da Square.' },
      { title: 'Ecossistema', competitor: 'A grande vantagem é concentrar agenda, pagamentos, hardware e POS no mesmo fornecedor.', silentra: 'A Silentra foca a operação da barbearia; não exige a adoção de hardware ou conta Square.' },
      { title: 'Preço local', competitor: 'A página irlandesa apresenta Free, Plus e Premium em euros, mas esses preços não devem ser tratados como uma oferta portuguesa.', silentra: 'Os planos Silentra são apresentados diretamente no mercado português.' },
    ],
    comparisonRows: [
      { feature: 'Página de reservas online', silentra: true, competitor: true },
      { feature: 'Agenda e gestão de equipa', silentra: true, competitor: true },
      { feature: 'Lembretes automáticos', silentra: 'Email no Pro e Enterprise; SMS desativado', competitor: 'Email e SMS, segundo a disponibilidade regional e plano' },
      { feature: 'Google Calendar', silentra: 'Não confirmado como sincronização nativa bidirecional', competitor: 'Sincronização de importação/exportação nos planos Plus e Premium' },
      { feature: 'POS e hardware integrado', silentra: 'POS no Enterprise; hardware externo não presumido', competitor: true },
      { feature: 'Lista de espera', silentra: 'Enterprise', competitor: 'Plus e Premium, segundo a oferta irlandesa' },
      { feature: 'Processamento de pagamentos Square em Portugal', silentra: 'Não depende do Square', competitor: 'Não suportado pela lista oficial de países Square consultada' },
      { feature: 'Preço publicado em Portugal', silentra: 'Planos em EUR', competitor: 'Não encontrado; preços irlandeses não equivalem a uma oferta portuguesa' },
    ],
    migrationSteps: [
      { step: '01', title: 'Confirma a exportação e os pagamentos', description: 'Antes de encerrar a Square, exporta os registos de clientes e reservas disponíveis e confirma como vais processar pagamentos em Portugal sem depender de funcionalidades regionais indisponíveis.' },
      { step: '02', title: 'Configura agenda e equipa', description: 'Recria serviços, durações, profissionais e horários na Silentra. Testa uma reserva por cada tipo de serviço para garantir que os intervalos estão certos.' },
      { step: '03', title: 'Transfere os links de reserva', description: 'Atualiza website, Google, Instagram e WhatsApp. Mantém os registos de pagamentos e documentos financeiros da Square pelo período legal aplicável.' },
    ],
    faqs: [
      { question: 'Posso usar Square Appointments numa barbearia em Portugal?', answer: 'A Square indica que o processamento de pagamentos está disponível apenas em países selecionados, e Portugal não consta da lista oficial consultada. Alguns recursos podem funcionar fora desses países apenas com pagamentos externos ou em numerário, mas isso não equivale a uma oferta portuguesa completa.' },
      { question: 'Quanto custa o Square Appointments?', answer: 'A Square publica preços diferentes por mercado. A página irlandesa apresenta Free, Plus a 19 €/mês + IVA e Premium a 49 €/mês + IVA por localização; estes valores não devem ser assumidos como preços válidos para Portugal.' },
      { question: 'A Square tem lembretes por SMS?', answer: 'Sim, a documentação do Square Appointments descreve lembretes automáticos por texto e email. As opções e os pagamentos dependem do país e do plano.' },
    ],
    seo: {
      title: 'Silentra vs Square Appointments: disponibilidade e funcionalidades',
      description: 'Compara Silentra e Square Appointments em Portugal: agenda, POS, pagamentos, lembretes e disponibilidade regional da Square.',
    },
    website: 'https://squareup.com/appointments',
    pricingSummary: 'Irlanda: Free, Plus 19 €/mês + IVA e Premium 49 €/mês + IVA por localização. Não é uma tabela portuguesa.',
    marketNote: 'A Square indica que o processamento de pagamentos está disponível apenas em países selecionados. Portugal não consta da lista oficial consultada.',
    lastVerified: '2026-12-30',
    sources: [
      { label: 'Países com processamento Square', url: 'https://developer.squareup.com/docs/international-development' },
      { label: 'Preços Square Appointments — Irlanda', url: 'https://squareup.com/ie/en/appointments/pricing' },
      { label: 'Funcionalidades Square Appointments', url: 'https://squareup.com/gb/en/appointments/features' },
      { label: 'Sincronização de calendário com Google Calendar (Plus e Premium)', url: 'https://squareup.com/help/us/en/article/5387-sync-your-personal-calendar-with-square-appointments' },
    ],
    relatedSlugs: ['agendapro', 'calendly', 'whatsapp', 'booksy'],
  },
  {
    slug: 'calendly',
    name: 'Calendly',
    category: 'agenda',
    tagline: 'Agendamento simples de disponibilidade — não é software de barbearia.',
    heroHeadline: 'Silentra vs. Calendly: marcar uma hora não é gerir uma barbearia.',
    heroSubtitle: 'O Calendly resolve muito bem a marcação de reuniões e disponibilidade. A Silentra foi desenhada para serviços, profissionais, clientes e operação diária de uma barbearia.',
    tldrVerdict: {
      chooseSilentra: [
        'Precisas de catálogo de serviços, tempos de corte, equipa e gestão de clientes num fluxo de marcação.',
        'Queres uma página pública pensada para clientes de uma barbearia, não um convite para uma reunião.',
        'Precisas de evoluir para CRM, fidelização, relatórios e ferramentas operacionais por plano.',
      ],
      chooseCompetitor: [
        'Só precisas que alguém escolha um horário contigo e o Calendly já encaixa no teu processo.',
        'Tens um negócio individual de consultoria ou serviços simples, sem necessidade de POS, inventário ou gestão de profissionais.',
        'Já usas Calendly e calendário digital e queres manter o teu fluxo atual sem mudar de plataforma.',
      ],
    },
    painPoints: [
      { title: 'Serviços', competitor: 'O Calendly organiza tipos de evento e disponibilidade, não um catálogo operacional de cortes, barba, extras e duração combinada.', silentra: 'Os serviços da barbearia são configurados com duração e preço para alimentar o fluxo de marcação.' },
      { title: 'Equipa', competitor: 'As funções de equipa e round-robin existem em planos específicos, mas não substituem a gestão de uma equipa de barbearia.', silentra: 'A gestão de profissionais e permissões está integrada nos planos de barbearia.' },
      { title: 'Operação diária', competitor: 'Não é um POS, CRM de salão ou ferramenta de stock para barbearias.', silentra: 'A plataforma cresce de agenda e clientes até POS, stock e gestão empresarial no Enterprise.' },
    ],
    comparisonRows: [
      { feature: 'Agendamento online', silentra: true, competitor: true },
      { feature: 'Catálogo de serviços de barbearia', silentra: true, competitor: 'Tipos de evento; sem catálogo de serviços de salão' },
      { feature: 'Duração e preço por serviço', silentra: true, competitor: 'Duração por tipo de evento; preço não é um catálogo de serviços de barbearia' },
      { feature: 'Gestão de profissionais de barbearia', silentra: true, competitor: 'Agendamento de equipa em planos Teams' },
      { feature: 'CRM e histórico de clientes', silentra: 'Gestão de clientes; CRM avançado no Pro e Enterprise', competitor: 'Não é CRM de salão' },
      { feature: 'POS, stock e comissões', silentra: 'Enterprise', competitor: false },
      { feature: 'Lembretes automáticos', silentra: 'Email no Pro e Enterprise; SMS desativado', competitor: 'Automações e lembretes nos planos pagos' },
      { feature: 'Preço gratuito', silentra: 'Free para começar', competitor: 'Free com um tipo de evento e uma ligação de calendário' },
      { feature: 'Plano pago de referência', silentra: 'Pro 9,90 €/mês até 5 profissionais', competitor: 'Standard desde 10 USD por utilizador/mês, segundo a página consultada' },
    ],
    migrationSteps: [
      { step: '01', title: 'Lista os teus serviços reais', description: 'Identifica os tipos de evento que usas no Calendly e transforma-os num catálogo de serviços com preço e duração próprios.' },
      { step: '02', title: 'Adiciona a equipa e os horários', description: 'Configura cada profissional e os horários de trabalho na Silentra. Confirma que as durações evitam sobreposições e deixam espaço para pausas.' },
      { step: '03', title: 'Substitui os links', description: 'Atualiza o website, Instagram e mensagens automáticas com a página de reservas. Mantém os links antigos ativos enquanto existirem marcações futuras.' },
    ],
    faqs: [
      { question: 'O Calendly pode ser usado para marcar cortes?', answer: 'Pode ser adaptado para recolher marcações simples, mas é uma ferramenta genérica de agendamento. Não oferece por si só o modelo operacional específico de uma barbearia, como catálogo de serviços, POS e gestão de stock.' },
      { question: 'O Calendly tem plano gratuito?', answer: 'Sim. A página de preços consultada apresenta um plano Free com um tipo de evento, uma ligação de calendário e agendamento individual.' },
      { question: 'Porque escolher uma plataforma de barbearia em vez do Calendly?', answer: 'Porque uma barbearia precisa de mais do que escolher um horário: serviços, profissionais, duração, clientes, recorrência e operação. Se só precisas de um calendário de reuniões, o Calendly pode ser suficiente.' },
    ],
    seo: {
      title: 'Silentra vs Calendly: software de marcações para barbearias',
      description: 'Calendly ou Silentra para uma barbearia? Compara catálogo de serviços, equipa, CRM, lembretes, POS e planos.',
    },
    website: 'https://calendly.com/',
    pricingSummary: 'Free; Standard desde 10 USD por utilizador/mês na página internacional consultada.',
    marketNote: 'Os preços de referência estão em USD. O Calendly é uma ferramenta genérica de agendamento, não um software especializado em barbearias.',
    lastVerified: '2026-12-30',
    sources: [
      { label: 'Preços oficiais Calendly', url: 'https://calendly.com/pricing/' },
      { label: 'Funcionalidades de agendamento Calendly', url: 'https://calendly.com/features' },
    ],
    relatedSlugs: ['whatsapp', 'agendapro', 'square-appointments', 'booksy'],
  },
  {
    slug: 'whatsapp',
    name: 'WhatsApp + Google Calendar',
    category: 'manual',
    tagline: 'A forma familiar de começar — até as mensagens se acumularem.',
    heroHeadline: 'Silentra vs. WhatsApp + Google Calendar: o teu tempo não devia ser a agenda.',
    heroSubtitle: 'WhatsApp e Google Calendar são ferramentas úteis e familiares. Juntas, podem organizar marcações simples, mas continuam a depender de alguém para transformar conversas em horários e manter tudo atualizado.',
    tldrVerdict: {
      chooseSilentra: [
        'Recebes pedidos enquanto estás a cortar e não queres interromper o serviço para confirmar horários.',
        'Queres que o cliente escolha serviço, profissional e horário disponível numa página pública.',
        'Precisas de um histórico organizado de clientes, marcações e operação da barbearia.',
      ],
      chooseCompetitor: [
        'Tens poucas marcações e gostas de confirmar cada pedido numa conversa pessoal.',
        'Não precisas de uma página de marcações pública nem de gerir vários profissionais ou serviços.',
        'Queres manter custos de software no mínimo e aceitas o trabalho manual de registo e confirmação.',
      ],
    },
    painPoints: [
      { title: 'Mensagens durante o corte', competitor: 'Tens de ler, perguntar o serviço, confirmar disponibilidade e responder — às vezes com a máquina na mão.', silentra: 'O cliente consulta os horários e envia a marcação sem esperar por uma resposta tua.' },
      { title: 'Marcações duplicadas', competitor: 'Alguém tem de passar cada conversa para o calendário e confirmar que o horário continua livre.', silentra: 'A disponibilidade é apresentada no fluxo de reservas e as marcações ficam centralizadas.' },
      { title: 'Histórico de clientes', competitor: 'As conversas e os eventos ficam separados. Encontrar a última visita ou perceber a frequência pode exigir pesquisa manual.', silentra: 'A gestão de clientes e o histórico de marcações ficam no mesmo espaço de trabalho.' },
      { title: 'Crescer a equipa', competitor: 'Partilhar calendários, responsabilidades e disponibilidade pode tornar-se confuso à medida que entram profissionais.', silentra: 'A equipa e as permissões são geridas na plataforma, com limites consoante o plano.' },
    ],
    comparisonRows: [
      { feature: 'Cliente escolhe horário online', silentra: true, competitor: 'Google Calendar oferece páginas de marcação em contas elegíveis; o WhatsApp isolado não gere disponibilidade' },
      { feature: 'Catálogo de serviços e preços', silentra: true, competitor: 'Catálogo WhatsApp para apresentar serviços; sem fluxo de marcação nativo com durações e disponibilidade' },
      { feature: 'Bloqueio automático de horários ocupados', silentra: true, competitor: 'Google Calendar bloqueia eventos; a conversa WhatsApp tem de ser registada manualmente' },
      { feature: 'Gestão centralizada de clientes e marcações', silentra: true, competitor: 'Chats, etiquetas e calendário separados' },
      { feature: 'Confirmações e lembretes automáticos', silentra: 'Email no Pro e Enterprise; SMS desativado', competitor: 'Mensagens de saudação/ausência no WhatsApp; lembretes de marcação dependem de processo manual ou configuração adicional' },
      { feature: 'Gestão de vários profissionais', silentra: true, competitor: 'Vários calendários podem ser partilhados; coordenação manual' },
      { feature: 'Página pública de reservas da barbearia', silentra: true, competitor: 'Google Calendar pode criar página de marcação em contas elegíveis' },
      { feature: 'Custo por marcação', silentra: '0% de comissão por marcação', competitor: 'Sem comissão por marcação; custos de ferramentas e tempo manual' },
    ],
    migrationSteps: [
      { step: '01', title: 'Define o que passa a ser reserva', description: 'Lista serviços, duração, preço, profissionais e pausas. Não precisas de migrar todas as conversas antigas para começar a receber marcações organizadas.' },
      { step: '02', title: 'Configura a página pública', description: 'Cria a barbearia na Silentra, adiciona serviços e horários e faz uma marcação de teste. Continua a usar o WhatsApp para falar com clientes — agora com um link para marcar.' },
      { step: '03', title: 'Substitui a pergunta pelo link', description: 'Guarda uma resposta rápida no WhatsApp Business a convidar o cliente a marcar online. Mantém o Google Calendar para compromissos pessoais, se fizer sentido, sem duplicar reservas.' },
    ],
    faqs: [
      { question: 'Tenho de deixar de usar WhatsApp?', answer: 'Não. Podes continuar a usar o WhatsApp para dúvidas, confirmações humanas e contacto com clientes. A diferença é que deixas de depender da conversa para descobrir e registar cada horário: envias o link de marcação.' },
      { question: 'O WhatsApp Business tem marcações automáticas?', answer: 'A app WhatsApp Business inclui perfil, mensagens de saudação e ausência, respostas rápidas, etiquetas e catálogo. Não substitui, por si só, uma agenda de barbearia com disponibilidade por profissional e serviço.' },
      { question: 'O Google Calendar cria uma página de reservas?', answer: 'Sim, o Google Calendar disponibiliza agendas de marcação para contas elegíveis. Algumas funcionalidades dependem de uma subscrição Google Workspace ou Google One, e a criação é feita num navegador de computador.' },
      { question: 'Posso manter o Google Calendar?', answer: 'Sim, podes continuar a usá-lo para compromissos pessoais. Evita, contudo, manter duas agendas de reservas independentes sem sincronização confirmada, porque isso pode criar horários duplicados.' },
    ],
    seo: {
      title: 'Silentra vs WhatsApp + Google Calendar: agenda para barbearias',
      description: 'Ainda marcas cortes pelo WhatsApp? Compara o processo manual com uma página de reservas, agenda de equipa e gestão de clientes na Silentra.',
    },
    website: 'https://www.whatsapp.com/business/',
    pricingSummary: 'WhatsApp Business App e Google Calendar têm opções gratuitas; algumas funções de agenda dependem de planos Google elegíveis.',
    marketNote: 'Esta comparação descreve um fluxo manual comum, não um produto único. Funcionalidades e elegibilidade dependem da conta WhatsApp e Google utilizada.',
    lastVerified: '2026-12-30',
    sources: [
      { label: 'Funcionalidades oficiais WhatsApp Business', url: 'https://whatsappbusiness.com/products/business-app-features/' },
      { label: 'Ferramentas WhatsApp Business para pequenas empresas', url: 'https://whatsappbusiness.com/resources/resource-library/small-business-use-whatsapp-business-app/' },
      { label: 'Criar uma agenda de marcações no Google Calendar', url: 'https://support.google.com/calendar/answer/10729749' },
    ],
    relatedSlugs: ['calendly', 'booksy', 'fresha', 'agendapro'],
  },

  {
    slug: 'buk',
    name: 'BUK',
    category: 'agenda',
    tagline: 'Agenda online portuguesa com planos e extras definidos por equipa e mensagens.',
    heroHeadline: 'Silentra vs. BUK: uma agenda portuguesa também pode ser simples.',
    heroSubtitle: 'O BUK oferece uma entrada gratuita e planos pagos com opções de SMS, fidelização, faturação e API. A diferença está no conjunto de funcionalidades de que a tua barbearia precisa — e no custo à medida que a equipa cresce.',
    tldrVerdict: {
      chooseSilentra: [
        'Queres uma experiência desenhada em torno das rotinas de barbearia e uma página de reservas com a tua marca.',
        'Preferes começar no Free e ter um Pro com preço simples até cinco profissionais.',
        'Queres avaliar CRM avançado, campanhas, fidelização e operação Enterprise numa plataforma única.',
      ],
      chooseCompetitor: [
        'Queres uma solução portuguesa com vários escalões de preço e um plano gratuito com agenda e página de marcações.',
        'Precisarás de Google Reserve, Google Reviews, faturação certificada ou API e esses recursos justificam o plano Pro+.',
        'Queres escolher separadamente entre versões com e sem SMS.',
      ],
    },
    painPoints: [
      { title: 'Planos e SMS', competitor: 'O preço varia entre Free, Pro e Pro+ e também entre versões com ou sem SMS. O custo por colaborador aumenta a mensalidade.', silentra: 'O Free é simples para começar; o Pro cobre até cinco profissionais por 9,90 €/mês. SMS permanece desativado na Silentra.' },
      { title: 'Lista de espera', competitor: 'A resposta oficial de apoio consultada indica que o BUK não tem uma lista de espera automática.', silentra: 'A lista de espera e recuperação automática de vagas está disponível no Enterprise.' },
      { title: 'Ferramentas avançadas', competitor: 'O Pro+ acrescenta recursos como Google Reserve, Google Reviews, fidelização, faturação certificada, integração no website e API.', silentra: 'CRM avançado, campanhas de email e fidelização estão no Pro; POS, stock e recursos empresariais estão no Enterprise.' },
    ],
    comparisonRows: [
      { feature: 'Marcações online e agenda', silentra: true, competitor: true },
      { feature: 'Página pública de reservas', silentra: true, competitor: true },
      { feature: 'Aplicações móveis para clientes e profissionais', silentra: 'PWA; sem app nativa dedicada confirmada', competitor: 'Apps nativas para clientes e profissionais' },
      { feature: 'Gestão de clientes / CRM', silentra: 'Básico no Free; avançado no Pro e Enterprise', competitor: true },
      { feature: 'Lembretes por email e SMS', silentra: 'Email no Pro e Enterprise; SMS desativado', competitor: 'Email no Free; SMS nos planos com SMS' },
      { feature: 'Lista de espera automática', silentra: 'Enterprise', competitor: 'Não disponível, segundo a resposta oficial consultada' },
      { feature: 'Fidelização', silentra: 'Pro e Enterprise', competitor: 'Pro+' },
      { feature: 'API', silentra: 'Integrações Enterprise específicas; API pública genérica não confirmada', competitor: 'Pro+' },
      { feature: 'Preço de entrada publicado em Portugal', silentra: 'Free; Pro 9,90 €/mês', competitor: 'Free; Pro desde 13,99 €/mês + IVA sem SMS' },
    ],
    migrationSteps: [
      { step: '01', title: 'Pede a exportação dos registos', description: 'Solicita ao BUK a cópia dos clientes e dos dados que pretendes conservar. Confirma formato, campos e se as notas podem ser exportadas.' },
      { step: '02', title: 'Reconstrói os serviços e horários', description: 'Adiciona os profissionais, serviços, preços, durações e disponibilidades na Silentra. Faz marcações de teste antes de trocares os links.' },
      { step: '03', title: 'Muda o link de reservas', description: 'Atualiza Instagram, Google, website e mensagens rápidas no WhatsApp. Mantém o BUK ativo enquanto existirem reservas futuras a cumprir.' },
    ],
    faqs: [
      { question: 'O BUK tem plano gratuito?', answer: 'Sim. A oferta consultada inclui um plano Grátis com um colaborador, agenda e página de marcações, além de uma quota de 100 emails por mês e sem SMS.' },
      { question: 'Quanto custa o BUK Pro?', answer: 'Para um colaborador, o preço mensal publicado é 13,99 €/mês + IVA sem SMS e 19,99 €/mês com SMS. Existem preços diferentes para o Pro+ e para faturação anual.' },
      { question: 'O BUK tem lista de espera automática?', answer: 'A resposta oficial do centro de ajuda consultado diz que o BUK não tem uma lista de espera. A Silentra disponibiliza lista de espera e recuperação automática no Enterprise.' },
      { question: 'O BUK inclui API?', answer: 'A tabela pública consultada indica acesso à API no plano Pro+. Confirma sempre limites, documentação e eventuais condições comerciais diretamente com o BUK.' },
    ],
    seo: {
      title: 'Silentra vs BUK: preços, agenda e funcionalidades para barbearias',
      description: 'Compara Silentra e BUK em Portugal: planos Free e Pro, SMS, lista de espera, fidelização, API e gestão de clientes.',
    },
    website: 'https://buk.pt/',
    pricingSummary: 'Free; Pro desde 13,99 €/mês + IVA para um colaborador, sem SMS.',
    marketNote: 'Preços oficiais em Portugal. Os valores variam consoante plano, SMS, periodicidade e número de colaboradores.',
    lastVerified: '2026-12-30',
    sources: [
      { label: 'Preços e planos BUK Portugal', url: 'https://ajuda.buk.pt/article/1109-qual-e-o-preco-dos-diferentes-planos-do-buk-pt-e-o-que-cada-um-oferece' },
      { label: 'Lista de espera — resposta oficial BUK', url: 'https://ajuda.buk.pt/article/1211-o-buk-tem-lista-de-espera' },
      { label: 'Website oficial BUK', url: 'https://buk.pt/' },
    ],
    relatedSlugs: ['booksy', 'treatwell', 'fresha', 'whatsapp'],
  },
  {
    slug: 'appbarber',
    name: 'AppBarber',
    category: 'agenda',
    tagline: 'Software operacional criado especificamente para barbearias, com foco no mercado brasileiro.',
    heroHeadline: 'Silentra vs. AppBarber: software de barbearia, em mercados diferentes.',
    heroSubtitle: 'O AppBarber foi criado para a operação de barbearias e apresenta agenda, clientes, stock e ferramentas de gestão. Os preços e a oferta pública consultados são brasileiros; não os vamos transformar numa proposta portuguesa por conversão cambial.',
    tldrVerdict: {
      chooseSilentra: [
        'A tua barbearia opera em Portugal e precisas de uma oferta localizada, com preços e planos apresentados em euros.',
        'Queres começar gratuitamente e evoluir para Pro ou Enterprise conforme o tamanho do negócio.',
        'Preferes uma experiência web responsiva que os clientes conseguem abrir diretamente pelo link.',
      ],
      chooseCompetitor: [
        'A tua operação está no Brasil e o AppBarber tem suporte e condições comerciais adequadas à tua região.',
        'Queres um produto feito especificamente para barbearias e valorizas as funcionalidades operacionais anunciadas.',
        'O teste de 30 dias e os escalões por número de profissionais encaixam no teu processo de avaliação.',
      ],
    },
    painPoints: [
      { title: 'Mercado e moeda', competitor: 'Os preços públicos consultados são em reais e a oferta não confirma condições específicas para Portugal.', silentra: 'A Silentra é orientada ao mercado português, com interface PT-PT e preços apresentados em euros.' },
      { title: 'Escalões por equipa', competitor: 'O preço mensal aumenta conforme o número de profissionais e existem descontos para pagamento semestral ou anual.', silentra: 'O Pro cobre até cinco profissionais por 9,90 €/mês; operações maiores podem avaliar o Enterprise.' },
      { title: 'Ferramentas de operação', competitor: 'O AppBarber anuncia agenda, clientes, stock, caixa, lista de espera e recursos de marketing.', silentra: 'A Silentra também cobre agenda e clientes; POS, stock, comissões e funções empresariais estão no Enterprise.' },
    ],
    comparisonRows: [
      { feature: 'Agenda e marcações online', silentra: true, competitor: true },
      { feature: 'Página pública de reservas', silentra: true, competitor: true },
      { feature: 'Gestão de clientes', silentra: 'Básico no Free; avançado no Pro e Enterprise', competitor: true },
      { feature: 'Lista de espera', silentra: 'Enterprise', competitor: true },
      { feature: 'Lembretes automáticos', silentra: 'Email no Pro e Enterprise; SMS desativado', competitor: 'Funcionalidade anunciada; canais e limites dependem da configuração' },
      { feature: 'Stock e caixa / POS', silentra: 'Enterprise', competitor: true },
      { feature: 'Aplicação móvel dedicada', silentra: 'PWA; sem app nativa dedicada confirmada', competitor: 'Não confirmado nesta análise' },
      { feature: 'Preço em Portugal', silentra: 'Planos em EUR publicados', competitor: 'Não confirmado' },
      { feature: 'Preço de referência', silentra: 'Free; Pro 9,90 €/mês até 5 profissionais', competitor: 'Anual: R$ 55,90/mês equivalentes (R$ 670,80/ano) para um profissional; referência mensal R$ 79,90' },
    ],
    migrationSteps: [
      { step: '01', title: 'Confirma o formato de saída', description: 'Pede ao AppBarber uma cópia dos clientes, serviços e registos que pretendes guardar. Como o produto e o fluxo de dados podem variar por mercado, confirma exportação e formato com o suporte.' },
      { step: '02', title: 'Configura a tua barbearia na Silentra', description: 'Adiciona profissionais, serviços, preços, durações e horários. Revê os próximos agendamentos para evitar reservas perdidas ou duplicadas.' },
      { step: '03', title: 'Comunica o novo endereço', description: 'Atualiza os links de marcação no website, Google, Instagram e WhatsApp. Mantém a plataforma antiga até concluir as reservas já confirmadas.' },
    ],
    faqs: [
      { question: 'O AppBarber está disponível em Portugal?', answer: 'A informação pública consultada e os preços encontrados são brasileiros. Não encontrámos confirmação suficiente de preço, suporte ou comercialização específica para Portugal.' },
      { question: 'Quanto custa o AppBarber?', answer: 'A página brasileira apresenta uma oferta anual com 30% de desconto: R$ 55,90 por mês equivalente para um profissional, num total de R$ 670,80 por ano. O valor mensal de referência apresentado é R$ 79,90. Não é um preço português e a promoção pode mudar.' },
      { question: 'O AppBarber tem lista de espera?', answer: 'Sim. O centro de ajuda oficial do AppBarber documenta uma funcionalidade de Lista de Espera.' },
      { question: 'Consigo comparar os preços diretamente em euros?', answer: 'Não de forma rigorosa. Uma conversão de reais para euros não inclui impostos, condições locais, disponibilidade comercial nem eventuais diferenças de produto.' },
    ],
    seo: {
      title: 'Silentra vs AppBarber: software de barbearia e preços',
      description: 'Compara Silentra e AppBarber em agenda, lista de espera, stock, caixa e preços. Nota: os valores AppBarber consultados são do Brasil.',
    },
    website: 'https://appbarber.com.br/',
    pricingSummary: 'Brasil: R$ 55,90/mês equivalentes no plano anual para 1 profissional (R$ 670,80/ano); referência mensal R$ 79,90. Portugal não confirmado.',
    marketNote: 'A tabela de preços consultada é brasileira. Não convertemos valores para euros nem presumimos disponibilidade comercial em Portugal.',
    lastVerified: '2026-12-30',
    sources: [
      { label: 'Website AppBarber — módulos para profissionais e clientes', url: 'https://www.appbarber.com.br/index.html' },
      { label: 'Lista de espera — ajuda oficial AppBarber', url: 'https://appbarber-appbeleza.zendesk.com/hc/pt-br/articles/360001576351-Como-funciona-a-Lista-de-Espera' },
      { label: 'AppBarber: Cliente — Google Play', url: 'https://play.google.com/store/apps/details?id=br.com.starapp.appbarbercli' },
      { label: 'Planos e preços — centro de ajuda AppBarber', url: 'https://appbarber-appbeleza.zendesk.com/hc/pt-br/articles/360001701331-Planos-e-Pre%C3%A7os-do-Sistema' },
    ],
    relatedSlugs: ['booksy', 'fresha', 'agendapro', 'whatsapp'],
  },
];

export const alternativesBySlug = Object.fromEntries(
  alternatives.map((alternative) => [alternative.slug, alternative]),
) as Record<string, CompetitorComparison>;

export const generalAlternativeFaqs = [
  {
    question: 'Tenho de deixar de usar WhatsApp para receber marcações?',
    answer: 'Não. Continua a poder falar com os clientes no WhatsApp. A página de reservas serve para o cliente escolher o serviço e o horário sem ter de esperar que alguém confirme manualmente cada disponibilidade.',
  },
  {
    question: 'Os clientes precisam de instalar uma aplicação?',
    answer: 'Não. A página pública de marcações abre no navegador do telemóvel ou computador. A experiência pode ser instalada como PWA, mas a instalação não é necessária para marcar.',
  },
  {
    question: 'Posso usar o meu próprio domínio?',
    answer: 'A Silentra disponibiliza uma página pública e link de marcação. Um website personalizado e domínio próprio são tratados como uma solução Enterprise, mediante configuração.',
  },
  {
    question: 'A Silentra envia lembretes por SMS ou WhatsApp?',
    answer: 'Os lembretes automáticos por email estão disponíveis nos planos Pro e Enterprise. A integração SMS está tecnicamente preparada, mas encontra-se desativada; não anunciamos lembretes por WhatsApp como funcionalidade ativa.',
  },
  {
    question: 'Consigo importar todos os clientes da plataforma antiga?',
    answer: 'Não assumas que existe uma migração automática de um clique. Pede uma exportação ao fornecedor atual, confirma o formato e os direitos de utilização dos dados e valida connosco a compatibilidade antes de planeares a mudança.',
  },
] as const;

export const quickDecisionRows = [
  {
    feature: 'Marca própria',
    silentra: 'Página pública da barbearia; website personalizado no Enterprise',
    marketplace: 'Perfil e página dentro do fornecedor; opções próprias variam',
    manual: 'Perfil WhatsApp e link partilhado; sem site de reservas completo',
  },
  {
    feature: 'Comissão por marcação',
    silentra: '0% de comissão da Silentra',
    marketplace: 'Depende do fornecedor, país e origem do cliente',
    manual: 'Sem comissão de plataforma; existe trabalho manual',
  },
  {
    feature: 'Velocidade no telemóvel',
    silentra: 'Cliente escolhe e marca pelo link',
    marketplace: 'App ou navegador, consoante o fornecedor',
    manual: 'Alternar entre conversa, disponibilidade e calendário',
  },
  {
    feature: 'Base de clientes',
    silentra: 'CRM e histórico dentro da plataforma',
    marketplace: 'Ferramentas próprias; exportação depende do fornecedor',
    manual: 'Conversas e contactos separados dos eventos',
  },
  {
    feature: 'Precisa de instalar app?',
    silentra: 'Não; reservas no navegador',
    marketplace: 'Normalmente não é obrigatório; apps podem acrescentar funções',
    manual: 'WhatsApp e acesso ao calendário são necessários para operar o fluxo',
  },
] as const;
