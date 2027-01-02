/**
 * Practical guides for barbershop owners (PT-PT). Rules for new ones:
 * answer a question barbers really ask, say it in the first paragraph, and
 * never invent statistics, results or product features. Plan names next to a
 * feature must match `lib/billing/plan-features.ts`.
 */
export type GuideBlock =
  | { kind: 'text'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'steps'; items: { title: string; text: string }[] }
  | { kind: 'template'; text: string }
  | { kind: 'missed-calculator' }
  | { kind: 'price-table' };

export type Guide = {
  slug: string;
  title: string;
  /** For lists, navigation and breadcrumbs. */
  shortTitle: string;
  summary: string;
  /** The answer to the question, readable on its own. */
  answer: string;
  sections: { id: string; title: string; blocks: GuideBlock[] }[];
  faqs: (readonly [string, string])[];
  sources?: { label: string; url: string }[];
  links: { label: string; href: string }[];
  ogRows: string[];
  seo: { title: string; description: string };
  published: string;
  updated: string;
};

export const guides: readonly Guide[] = [
  {
    slug: 'reduzir-faltas-barbearia',
    title: 'Como reduzir as faltas na barbearia',
    shortTitle: 'Reduzir as faltas',
    summary:
      'O que fazer antes, durante e depois de uma falta, por ordem de esforço.',
    answer:
      'Começa por confirmar cada marcação por escrito e enviar um lembrete. Depois dá ao cliente uma forma fácil de desmarcar a tempo, com um prazo claro. Só se as faltas continuarem é que vale a pena pedir pagamento antecipado, e primeiro aos clientes novos.',
    sections: [
      {
        id: 'quanto-custa',
        title: 'Quanto te custam as faltas',
        blocks: [
          {
            kind: 'text',
            text: 'Antes de mudares regras, faz a conta com os teus números. Usa as faltas de uma semana normal e o preço do serviço que mais vendes.',
          },
          { kind: 'missed-calculator' },
        ],
      },
      {
        id: 'antes',
        title: 'Evita a falta antes de acontecer',
        blocks: [
          {
            kind: 'text',
            text: 'Muita gente falta porque se esqueceu, ou porque desmarcar dava mais trabalho do que não aparecer. São as duas coisas mais fáceis de resolver.',
          },
          {
            kind: 'steps',
            items: [
              {
                title: 'Confirma por escrito',
                text: 'O cliente deve receber o serviço, o dia, a hora e a morada logo que marca. Uma hora combinada de boca é fácil de baralhar.',
              },
              {
                title: 'Envia um lembrete',
                text: 'Envia-o com tempo para o cliente ainda desmarcar e tu ainda ocupares a hora. Um lembrete uma hora antes evita esquecimentos, mas já não te devolve a vaga.',
              },
              {
                title: 'Facilita o cancelamento',
                text: 'Um cancelamento com um dia de antecedência vale mais do que uma falta. Se o cliente conseguir desmarcar sozinho, sem ter de ligar, avisa mais cedo.',
              },
              {
                title: 'Define um prazo',
                text: 'Diz até quando se pode cancelar ou remarcar e mostra essa regra antes de o cliente confirmar.',
              },
            ],
          },
        ],
      },
      {
        id: 'pagamento-antecipado',
        title: 'Quando pedir pagamento antecipado',
        blocks: [
          {
            kind: 'text',
            text: 'O pagamento antecipado dá mais garantia de presença, mas acrescenta um passo a quem quer marcar. Aplica-o onde o risco é maior e deixa o resto como está.',
          },
          {
            kind: 'list',
            items: [
              'Clientes novos, que ainda não conheces.',
              'Serviços longos, em que uma falta te tira meia manhã.',
              'Um sinal, em vez do valor total, se o objetivo é só garantir a presença.',
            ],
          },
          {
            kind: 'text',
            text: 'Escreve o que acontece ao valor se o cliente cancelar dentro e fora do prazo. Quem paga precisa de saber isto antes, não depois.',
          },
        ],
      },
      {
        id: 'depois',
        title: 'O que fazer quando alguém falta',
        blocks: [
          {
            kind: 'list',
            items: [
              'Regista a falta na ficha do cliente. À terceira já tens um padrão, e não só uma impressão.',
              'Fala com a pessoa antes de a bloqueares. Uma falta pode ter uma boa razão.',
              'Tem uma lista de quem quer vir mais cedo, para ocupares a hora que ficou livre.',
              'Passa a pedir sinal a quem falta mais do que uma vez.',
            ],
          },
        ],
      },
      {
        id: 'na-silentra',
        title: 'Como se faz na Silentra',
        blocks: [
          {
            kind: 'list',
            items: [
              'Confirmação da marcação por email e prazo de cancelamento definido por ti.',
              'Lembretes automáticos por email, a partir do plano Pro.',
              'Pré-pagamento por MB WAY, a partir do Pro, para todos os clientes ou só para os novos. O dinheiro vai diretamente para ti e és tu quem confirma que o recebeu.',
              'Lista de espera com recuperação automática de vagas, a partir do Pro.',
            ],
          },
          {
            kind: 'text',
            text: 'A Silentra não envia lembretes por SMS nem por WhatsApp. Se esse canal é decisivo para ti, compara com as outras opções antes de escolheres.',
          },
        ],
      },
    ],
    faqs: [
      [
        'Devo cobrar ao cliente que faltou?',
        'Só se a regra estava escrita e visível antes de ele marcar. Mesmo assim, começa pelo sinal nas próximas marcações: é mais simples do que cobrar depois.',
      ],
      [
        'Com quanta antecedência devo enviar o lembrete?',
        'Antes de terminar o teu prazo de cancelamento. Se aceitas cancelamentos até 24 horas antes, o lembrete deve chegar antes disso.',
      ],
      [
        'O pagamento antecipado afasta clientes?',
        'Pode afastar alguns, porque acrescenta um passo. Por isso faz sentido começar só por clientes novos ou serviços longos e ver o que acontece.',
      ],
    ],
    links: [
      {
        label: 'Escrever a política de cancelamento',
        href: '/guias/politica-cancelamento-barbearia',
      },
      { label: 'Ver o que inclui cada plano', href: '/plans' },
      { label: 'Comparar com outras plataformas', href: '/alternatives' },
    ],
    ogRows: [
      'Confirma por escrito',
      'Envia um lembrete',
      'Facilita o cancelamento',
      'Define um prazo',
      'Pede sinal a quem falta',
    ],
    seo: {
      title: 'Como reduzir as faltas na barbearia | Silentra',
      description:
        'Confirmações, lembretes, prazo de cancelamento e sinal: o que fazer por ordem para teres menos faltas. Inclui uma calculadora do que te custam.',
    },
    published: '2027-01-01',
    updated: '2027-01-01',
  },
  {
    slug: 'quanto-custa-software-barbearia',
    title: 'Quanto custa um software para barbearias?',
    shortTitle: 'Quanto custa um software',
    summary:
      'Os preços da Silentra e de dez outras opções, para 1, 3 e 5 barbeiros.',
    answer:
      'Há opções gratuitas para quem trabalha sozinho e planos pagos que cobram por barbearia ou por cada barbeiro. Para uma equipa, a forma de cobrar pesa mais do que o preço de entrada: compara sempre com o número de barbeiros que tens, e soma comissões, mensagens e IVA.',
    sections: [
      {
        id: 'precos',
        title: 'Preços por tamanho de equipa',
        blocks: [
          {
            kind: 'text',
            text: 'Estes são os preços mensais publicados por cada empresa. Não convertemos moedas, porque a conversão não seria um preço real para Portugal. Os planos não incluem todos o mesmo.',
          },
          { kind: 'price-table' },
        ],
      },
      {
        id: 'formas-de-cobrar',
        title: 'As quatro formas de cobrar',
        blocks: [
          {
            kind: 'steps',
            items: [
              {
                title: 'Por barbearia',
                text: 'Um preço fixo até um número de barbeiros. É fácil de prever e compensa quando a equipa cresce.',
              },
              {
                title: 'Por barbeiro',
                text: 'Pagas por cada pessoa na agenda. Compensa se trabalhas sozinho e pesa mais a cada contratação.',
              },
              {
                title: 'Por comissão',
                text: 'A plataforma fica com uma parte de algumas marcações, normalmente de clientes novos que te trouxe. Lê em que casos se aplica.',
              },
              {
                title: 'Por extras',
                text: 'SMS, pagamentos, marketing ou relatórios cobrados à parte. Um plano barato pode ficar caro aqui.',
              },
            ],
          },
        ],
      },
      {
        id: 'perguntas',
        title: 'O que perguntar antes de assinar',
        blocks: [
          {
            kind: 'list',
            items: [
              'Quanto pago com a equipa que tenho hoje? E com mais dois barbeiros?',
              'O preço já inclui IVA?',
              'Há comissão sobre clientes novos? E sobre clientes que já eram meus?',
              'Os lembretes estão incluídos? Por que canal?',
              'Posso cancelar quando quiser ou fico preso a um ano?',
              'Se sair, consigo levar os dados dos meus clientes?',
            ],
          },
        ],
      },
      {
        id: 'quando-compensa',
        title: 'Quando compensa pagar',
        blocks: [
          {
            kind: 'text',
            text: 'Divide o preço mensal pelo que ganhas com um corte. Se o software te poupa esse número de faltas ou de horas ao telefone por mês, paga-se. Se tens poucas marcações e gostas de as tratar à conversa, um calendário gratuito pode chegar por agora.',
          },
          {
            kind: 'text',
            text: 'Na Silentra, o Free custa 0 € para 1 barbeiro, com avisos e confirmações por email. Os lembretes automáticos começam no Pro. O Pro custa 9,90 € por mês para até 5 barbeiros e o Equipa 19,90 € para até 10. A partir de 11, o Enterprise é sob consulta. Não há comissão por marcação em nenhum plano.',
          },
        ],
      },
    ],
    faqs: [
      [
        'Existe software gratuito para barbearias?',
        'Sim. A Silentra tem um plano gratuito para 1 barbeiro, com marcações ilimitadas. O Google Calendar também permite criar uma página de marcação numa conta pessoal. Confirma sempre o que fica de fora, como lembretes automáticos ou mais do que um barbeiro.',
      ],
      [
        'Porque é que alguns preços estão em dólares ou reais?',
        'Porque é assim que essas empresas os publicam. Não encontrámos um preço próprio para Portugal nessas opções.',
      ],
      [
        'Os preços da tabela estão atualizados?',
        'A data da última verificação está junto à tabela. Os preços podem mudar a qualquer momento, por isso confirma no site de cada empresa antes de decidires.',
      ],
    ],
    links: [
      { label: 'Comparar todas as opções em detalhe', href: '/alternatives' },
      { label: 'Ver os planos da Silentra', href: '/plans' },
      {
        label: 'Passar da agenda de papel para online',
        href: '/guias/passar-agenda-papel-para-online',
      },
    ],
    ogRows: [
      'Preço por barbearia ou por barbeiro',
      'Comissões sobre marcações',
      'Mensagens e extras',
      'IVA incluído ou não',
    ],
    seo: {
      title: 'Quanto custa um software para barbearias? | Silentra',
      description:
        'Preços da Silentra e de dez outras opções para 1, 3 e 5 barbeiros, as formas de cobrar e o que perguntar antes de assinar. Com fontes e data.',
    },
    published: '2027-01-01',
    updated: '2027-01-01',
  },
  {
    slug: 'passar-agenda-papel-para-online',
    title: 'Como passar da agenda de papel para uma agenda online',
    shortTitle: 'Passar do papel para online',
    summary:
      'Um plano de duas semanas para mudar sem perder marcações nem clientes.',
    answer:
      'Não mudes tudo num dia. Prepara os serviços e os horários, copia as marcações futuras e usa as duas agendas em paralelo durante uma ou duas semanas. Depois escolhe uma data, fecha a agenda de papel e passa a responder a todos os pedidos com o link.',
    sections: [
      {
        id: 'preparar',
        title: 'Prepara antes de mudar',
        blocks: [
          {
            kind: 'list',
            items: [
              'Lista os serviços com o preço e a duração real. Cronometra dois ou três cortes em vez de adivinhares.',
              'Escreve o horário de cada barbeiro, com pausas e folgas.',
              'Decide o tempo mínimo entre o pedido e a marcação, para ninguém marcar para daqui a dez minutos.',
              'Decide até quando se pode cancelar.',
            ],
          },
        ],
      },
      {
        id: 'plano',
        title: 'O plano, passo a passo',
        blocks: [
          {
            kind: 'steps',
            items: [
              {
                title: 'Copia as marcações futuras',
                text: 'Começa pelas próximas duas semanas. As marcações antigas podem ficar no papel: não precisas delas para trabalhar amanhã.',
              },
              {
                title: 'Faz uma marcação de teste',
                text: 'Abre o link no teu telemóvel e marca como se fosses um cliente. Confirma que as horas, os preços e a duração estão certos.',
              },
              {
                title: 'Mostra a alguns clientes de confiança',
                text: 'Pede a cinco clientes habituais que marquem pelo link e te digam onde hesitaram.',
              },
              {
                title: 'Usa as duas agendas em paralelo',
                text: 'Durante este período, tudo o que entra no papel entra também na agenda online no mesmo momento. É o passo mais chato e o que evita marcações em duplicado.',
              },
              {
                title: 'Escolhe o dia da mudança',
                text: 'Uma segunda-feira calma é melhor do que um sábado. A partir daí, só conta a agenda online.',
              },
            ],
          },
        ],
      },
      {
        id: 'clientes',
        title: 'O que dizer aos clientes',
        blocks: [
          {
            kind: 'text',
            text: 'Não precisas de um anúncio. Basta responderes ao próximo pedido com uma frase curta e o link.',
          },
          {
            kind: 'template',
            text: 'Olá! Já podes ver as horas livres e marcar aqui: [o teu link]. Não precisas de criar conta. Se preferires, diz-me a hora e eu marco por ti.',
          },
          {
            kind: 'text',
            text: 'Haverá sempre quem prefira ligar. Marca por essa pessoa na agenda online, para continuares a ter tudo no mesmo sítio.',
          },
        ],
      },
      {
        id: 'na-silentra',
        title: 'Como se faz na Silentra',
        blocks: [
          {
            kind: 'list',
            items: [
              'Crias os serviços, a equipa e os horários, e recebes uma página de marcações com link e QR code.',
              'O cliente marca no browser, sem conta e sem instalar nada.',
              'O plano Free chega para testar com 1 barbeiro, sem cartão.',
            ],
          },
          {
            kind: 'text',
            text: 'A Silentra ainda não importa clientes nem marcações de outras ferramentas. As fichas vão sendo criadas à medida que os clientes marcam.',
          },
        ],
      },
    ],
    faqs: [
      [
        'Quanto tempo demora a mudança?',
        'Configurar serviços e horários faz-se numa tarde. O período com as duas agendas depende do teu ritmo: uma a duas semanas costuma dar para apanhar os erros.',
      ],
      [
        'E os clientes que não usam a internet?',
        'Continuam a ligar ou a passar na barbearia, e és tu quem marca por eles na agenda online. O link é para quem prefere não ligar.',
      ],
      [
        'Posso perder marcações durante a mudança?',
        'O risco está em ter marcações em dois sítios. Enquanto usares as duas agendas, regista tudo nas duas no mesmo momento, e fecha o papel numa data certa.',
      ],
    ],
    links: [
      {
        label: 'Pôr o link no Instagram e no Google',
        href: '/guias/link-marcacoes-instagram-google',
      },
      {
        label: 'Conhecer a agenda online da Silentra',
        href: '/agenda-online-barbearia',
      },
      {
        label: 'Ver quanto custa um software',
        href: '/guias/quanto-custa-software-barbearia',
      },
    ],
    ogRows: [
      'Prepara serviços e horários',
      'Copia as próximas marcações',
      'Testa com clientes habituais',
      'Usa as duas em paralelo',
      'Fecha a agenda de papel',
    ],
    seo: {
      title: 'Da agenda de papel para a agenda online | Silentra',
      description:
        'Plano passo a passo para mudares a agenda da barbearia para online sem perder marcações: preparar, testar, avisar clientes e fechar o papel.',
    },
    published: '2027-01-01',
    updated: '2027-01-01',
  },
  {
    slug: 'politica-cancelamento-barbearia',
    title: 'Política de cancelamento para barbearias, com modelo',
    shortTitle: 'Política de cancelamento',
    summary: 'O que decidir, como escrever e um texto pronto a adaptar.',
    answer:
      'Uma boa política de cancelamento cabe em quatro frases: até quando se pode cancelar, como se cancela, o que acontece a quem falta e o que acontece ao valor já pago. Mostra-a antes de o cliente confirmar a marcação e aplica-a da mesma forma a todos.',
    sections: [
      {
        id: 'decidir',
        title: 'As quatro decisões',
        blocks: [
          {
            kind: 'steps',
            items: [
              {
                title: 'O prazo',
                text: 'Pensa em quanto tempo precisas para ocupar a hora outra vez. Se as tuas vagas se enchem no próprio dia, poucas horas chegam. Se não, pede 24.',
              },
              {
                title: 'O canal',
                text: 'Escolhe um só: o link da marcação, por exemplo. Cancelamentos espalhados por mensagens e chamadas perdem-se.',
              },
              {
                title: 'A falta',
                text: 'Decide o que muda depois da primeira e depois da segunda. Pedir sinal na próxima marcação é mais fácil de aplicar do que uma multa.',
              },
              {
                title: 'O valor pago',
                text: 'Se pedes sinal, diz se é devolvido, descontado ou transferido para outra data, dentro e fora do prazo.',
              },
            ],
          },
        ],
      },
      {
        id: 'modelo',
        title: 'Modelo para copiar e adaptar',
        blocks: [
          {
            kind: 'template',
            text: 'Podes cancelar ou remarcar até [24] horas antes, no link que recebeste com a marcação.\n\nSe não puderes vir, avisa assim que souberes: há quem esteja à espera dessa hora.\n\nDepois de [duas] faltas sem aviso, pedimos um sinal de [valor] € para voltares a marcar.\n\nSe pagaste sinal e cancelares dentro do prazo, devolvemos o valor. Fora do prazo, [fica a contar para a próxima marcação / não é devolvido].\n\nSe te atrasares mais de [10] minutos, pode não haver tempo para o serviço completo.',
          },
          {
            kind: 'text',
            text: 'Troca o que está entre parênteses retos e apaga o que não usas. É um ponto de partida, não é aconselhamento jurídico. Se vais reter dinheiro de clientes, confirma as condições com um profissional.',
          },
        ],
      },
      {
        id: 'mostrar',
        title: 'Onde a mostrar',
        blocks: [
          {
            kind: 'list',
            items: [
              'Na página de marcação, antes de o cliente confirmar.',
              'Na confirmação que ele recebe.',
              'Num destaque do Instagram, com as mesmas palavras.',
              'Na barbearia, junto ao espelho ou ao balcão.',
            ],
          },
        ],
      },
      {
        id: 'na-silentra',
        title: 'Como se faz na Silentra',
        blocks: [
          {
            kind: 'text',
            text: 'Nas definições escolhes com quantas horas de antecedência o cliente pode cancelar ou remarcar, de 0 a 720. Depois desse prazo, tem de falar contigo. O sinal por MB WAY está disponível a partir do plano Pro e é pago diretamente a ti.',
          },
        ],
      },
    ],
    faqs: [
      [
        'Qual é o prazo de cancelamento mais usado?',
        'Não temos dados fiáveis sobre o setor para te dar um número. Um dia de antecedência é um bom ponto de partida, e podes encurtá-lo se ocupas bem as vagas de última hora.',
      ],
      [
        'Posso ficar com o sinal de quem falta?',
        'Essa condição tem de ser clara e aceite antes do pagamento. Como envolve os direitos do consumidor, confirma a tua regra com um profissional.',
      ],
      [
        'Devo abrir exceções?',
        'Sim, com bom senso. O que convém é que a exceção seja tua decisão, e não a norma.',
      ],
    ],
    links: [
      {
        label: 'Reduzir as faltas, passo a passo',
        href: '/guias/reduzir-faltas-barbearia',
      },
      {
        label: 'Ler a política de reservas da Silentra',
        href: '/booking-terms',
      },
      { label: 'Ver o que inclui cada plano', href: '/plans' },
    ],
    ogRows: [
      'Até quando se pode cancelar',
      'Como se cancela',
      'O que acontece a quem falta',
      'O que acontece ao sinal',
    ],
    seo: {
      title: 'Política de cancelamento para barbearias | Silentra',
      description:
        'Modelo de política de cancelamento para copiar e adaptar à tua barbearia: prazo, faltas, sinal e atrasos. Em português e em linguagem simples.',
    },
    published: '2027-01-01',
    updated: '2027-01-01',
  },
  {
    slug: 'link-marcacoes-instagram-google',
    title: 'Pôr o link de marcações no Instagram e no Google',
    shortTitle: 'Link no Instagram e Google',
    summary:
      'Onde pôr o link para quem já te procura conseguir marcar sem te ligar.',
    answer:
      'No Instagram, abre Editar perfil, escolhe Links e adiciona o endereço da tua página de marcações. No Google, abre o teu Perfil da Empresa, escolhe Reservas e adiciona o mesmo link. São os dois sítios onde o cliente já está quando decide marcar.',
    sections: [
      {
        id: 'instagram',
        title: 'No Instagram',
        blocks: [
          {
            kind: 'steps',
            items: [
              {
                title: 'Abre o teu perfil',
                text: 'Toca em Editar perfil e depois em Links.',
              },
              {
                title: 'Adiciona um link externo',
                text: 'Cola o endereço da página de marcações e dá-lhe um título claro, como «Marcar corte».',
              },
              {
                title: 'Diz o que fazer',
                text: 'Termina a biografia com uma frase curta, como «Marca no link». Se tiveres vários links, põe este em primeiro.',
              },
            ],
          },
          {
            kind: 'text',
            text: 'Usa também o autocolante de link nas stories quando mostrares uma vaga para hoje. Leva a pessoa direta à marcação, sem passar pelas mensagens.',
          },
        ],
      },
      {
        id: 'google',
        title: 'No Google',
        blocks: [
          {
            kind: 'text',
            text: 'O Perfil da Empresa é o que aparece na Pesquisa e no Maps quando alguém procura a tua barbearia. É gratuito, mas tens de ser tu a pedir a gestão dele.',
          },
          {
            kind: 'steps',
            items: [
              {
                title: 'Abre o teu Perfil da Empresa',
                text: 'Na Pesquisa Google, com a conta que gere a barbearia, procura o nome dela.',
              },
              {
                title: 'Escolhe Reservas',
                text: 'No Google Maps, a opção está dentro de Editar perfil.',
              },
              {
                title: 'Adiciona o link',
                text: 'Seleciona Adicionar link, cola o endereço da página de marcações e guarda.',
              },
              {
                title: 'Define o link preferido',
                text: 'Se houver mais do que um link, marca o teu como preferido para ficar no topo.',
              },
            ],
          },
          {
            kind: 'text',
            text: 'Podem aparecer no perfil links de outras plataformas de marcação. O Google permite escondê-los na mesma área de Reservas.',
          },
        ],
      },
      {
        id: 'outros',
        title: 'Outros sítios que resultam',
        blocks: [
          {
            kind: 'list',
            items: [
              'Na resposta a quem te pede hora por mensagem.',
              'Num QR code ao balcão, para o cliente marcar a próxima visita antes de sair.',
              'Na mensagem de ausência do WhatsApp Business, para quem escreve fora de horas.',
              'No teu site, se tiveres um.',
            ],
          },
        ],
      },
      {
        id: 'confirmar',
        title: 'Confirma que funciona',
        blocks: [
          {
            kind: 'text',
            text: 'Abre o link num telemóvel que não seja o teu e marca até ao fim. Conta os toques até à confirmação. Se a primeira coisa que aparece não for o teu nome e os teus serviços, estás a perder pessoas aí.',
          },
          {
            kind: 'text',
            text: 'Na Silentra, todos os planos incluem uma página de marcações com link e QR code, e o cliente não precisa de criar conta.',
          },
        ],
      },
    ],
    faqs: [
      [
        'Preciso de um site para receber marcações?',
        'Não. Uma página de marcações com o teu nome, serviços, preços e horas livres chega para pôr no Instagram e no Google.',
      ],
      [
        'O link do Google é gratuito?',
        'Sim. Criar e gerir o Perfil da Empresa não tem custo.',
      ],
      [
        'Quanto tempo demora o link a aparecer no Google?',
        'Pode não ser imediato. Se não aparecer passados alguns dias, abre outra vez a área de Reservas e confirma que ficou guardado.',
      ],
    ],
    sources: [
      {
        label: 'Gerir os links da empresa, Ajuda do Google',
        url: 'https://support.google.com/business/answer/6218037',
      },
    ],
    links: [
      {
        label: 'Ver como funcionam as marcações online',
        href: '/marcacoes-online-barbearia',
      },
      {
        label: 'Passar da agenda de papel para online',
        href: '/guias/passar-agenda-papel-para-online',
      },
      { label: 'Ver os planos da Silentra', href: '/plans' },
    ],
    ogRows: [
      'Instagram: Editar perfil, Links',
      'Google: Perfil da Empresa, Reservas',
      'Balcão: QR code',
      'Mensagens: envia o link',
    ],
    seo: {
      title: 'Link de marcações no Instagram e Google | Silentra',
      description:
        'Passo a passo para pores o link de marcações da barbearia no perfil do Instagram e no Perfil da Empresa do Google, e onde mais o partilhar.',
    },
    published: '2027-01-01',
    updated: '2027-01-01',
  },
];

export const guidesBySlug = Object.fromEntries(
  guides.map((guide) => [guide.slug, guide]),
) as Record<string, Guide>;
