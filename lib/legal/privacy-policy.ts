export type PrivacySection = {
  title: string;
  paragraphs: string[];
};

export type PrivacyDocument = {
  lastUpdated: string;
  intro: string;
  sections: PrivacySection[];
};

export const PRIVACY_LAST_UPDATED = '1 de janeiro de 2027';

export const privacyPolicy: Record<'pt' | 'en', PrivacyDocument> = {
  pt: {
    lastUpdated: PRIVACY_LAST_UPDATED,
    intro:
      'Esta Política de Privacidade descreve o tratamento de dados pessoais associado à Silentra for Barbers: a plataforma de gestão para barbearias, as páginas públicas, o diretório, as reservas, as comunicações, a faturação e as ferramentas de análise. Explica também quando a barbearia, e não a plataforma, decide sobre os dados dos seus clientes.',
    sections: [
      {
        title: '1. Papéis e responsabilidades',
        paragraphs: [
          'Os papéis dependem da finalidade concreta do tratamento. Para a criação e gestão de contas da plataforma, faturação dos planos, segurança, prevenção de abuso, suporte e gestão das preferências de privacidade, o operador do serviço determina as finalidades e os meios do tratamento.',
          'Quando uma barbearia utiliza a plataforma para gerir os seus clientes, profissionais, agenda, reservas, lista de espera, fidelização ou comunicações, é normalmente a barbearia que decide por que motivo e como utiliza esses dados. Nesse contexto, a barbearia atua como responsável pelo tratamento e o serviço tecnológico atua como subcontratante, tratando os dados de acordo com instruções documentadas e com uma Adenda de Tratamento de Dados (DPA) celebrada entre as partes.',
          'Uma barbearia pode também ser responsável autónoma por tratamentos que realiza fora da plataforma. O facto de a plataforma disponibilizar uma funcionalidade não transfere para o operador do serviço as decisões comerciais ou legais da barbearia.',
          'Para pedidos relativos a uma reserva ou ao perfil de cliente de uma barbearia, contacta primeiro a barbearia indicada na página ou na confirmação. Para questões relativas à conta da plataforma, segurança, faturação do plano ou tecnologias próprias de análise, contacta support@silentra.me.',
        ],
      },
      {
        title: '2. Dados pessoais que podem ser tratados',
        paragraphs: [
          'Conta e autenticação: nome, endereço de email, número de telefone, identificador de utilizador, função, associação a uma barbearia, estado da conta e dados técnicos necessários para autenticar e proteger a sessão. As credenciais de autenticação são geridas pelo serviço de autenticação; não solicitamos que envies palavras-passe por email.',
          'Dados da barbearia: nome comercial apresentado, contactos, morada, horários, dias de encerramento, serviços, preços, profissionais, disponibilidade, configurações, conteúdos publicados e informação necessária à gestão da subscrição.',
          'Reservas e clientes: nome, número de telefone, email quando fornecido, serviço ou conjunto de serviços, quantidades, profissional, data, hora, estado da marcação e notas introduzidas para organizar o atendimento. O número de telefone pode ser utilizado para localizar um registo de cliente já existente na barbearia e preencher dados previamente guardados, quando aplicável.',
          'Lista de espera: contacto, serviço pretendido, profissional opcional, data pretendida e registo da escolha que permite à barbearia contactar-te sobre uma vaga. Um pedido de lista de espera não é uma reserva, não bloqueia um horário e não garante disponibilidade.',
          'Dados adicionais opcionais: data de nascimento, localização do dispositivo quando autorizada, fotografias ou outros elementos que a barbearia escolha guardar no perfil do cliente. Não introduzas dados de saúde, documentos de identificação ou outras categorias especiais de dados em notas livres, salvo quando exista uma necessidade legítima, uma base legal adequada e a funcionalidade seja apropriada.',
          'Fotografias de referência, avaliações e fidelização: fotografias de cortes que envies como inspiração ou que a barbearia guarde no teu perfil, a avaliação e o comentário que decidas publicar e o saldo e movimentos do cartão de fidelização, quando a barbearia usa essas funcionalidades.',
          'Suporte e contactos comerciais: mensagens trocadas com o suporte e dados que envies ao pedir informações ou uma proposta. Quando autorizas marketing, também a origem da visita, incluindo campanha, site de proveniência e página de entrada, que pode ser associada a um identificador do navegador.',
          'Notificações e calendário: se ativares notificações, podem ser tratados o endpoint de subscrição, chaves técnicas e plataforma do dispositivo. Se ativares a sincronização iCalendar, é criado um endereço privado com um token revogável que permite consultar, em modo de leitura, as marcações abrangidas pelo feed.',
          'Faturação: plano, período, estado da subscrição, identificadores de pedido, histórico de pagamentos, dados de faturação fornecidos no checkout e comprovativos. O pagamento manual não exige que a plataforma guarde os dados completos de um cartão bancário. Quando uma subscrição existente ou um fluxo expressamente ativado utiliza Stripe, o processador trata os dados de pagamento necessários.',
          'Dados técnicos e de segurança: endereço IP e informação técnica disponível no pedido, navegador, dispositivo, identificadores de sessão, data e hora, rota, resultado do pedido, registos de auditoria e sinais necessários para detetar abuso, diagnosticar falhas e proteger contas e infraestrutura.',
        ],
      },
      {
        title: '3. Finalidades e fundamentos jurídicos',
        paragraphs: [
          'Criar e manter contas, autenticar utilizadores, disponibilizar funcionalidades contratadas, gerir planos e prestar suporte: execução do contrato ou diligências pré-contratuais solicitadas pelo utilizador, nos termos do artigo 6.º, n.º 1, alínea b), do RGPD.',
          'Gerir reservas, clientes, profissionais, agenda, lista de espera e comunicações operacionais da barbearia: em regra, execução do serviço pedido pelo cliente ou do contrato celebrado com a barbearia. A barbearia deve determinar e documentar o fundamento jurídico aplicável ao seu próprio tratamento.',
          'Cumprir obrigações contabilísticas, fiscais, legais ou ordens válidas de autoridades: cumprimento de uma obrigação jurídica, nos termos do artigo 6.º, n.º 1, alínea c), do RGPD.',
          'Proteger contas e infraestrutura, prevenir fraude, limitar pedidos abusivos, manter registos de segurança, investigar falhas e defender direitos: interesses legítimos do operador do serviço ou de terceiros, após ponderação dos direitos e liberdades dos titulares, nos termos do artigo 6.º, n.º 1, alínea f), do RGPD.',
          'Estatísticas de utilização, análise de produto, gravações de sessão, diagnóstico de erros e ferramentas de medição opcionais: consentimento para a categoria de estatísticas, quando solicitado no painel de cookies. Podes recusar ou retirar essa escolha sem perder as funções essenciais.',
          'Pixel de marketing, etiquetas de marketing, widget Trustpilot e registo da origem da visita: consentimento para a categoria de marketing, quando solicitado no painel de cookies. A autorização de marketing não é condição para criar uma conta ou efetuar uma reserva.',
          'Lista de espera: a escolha específica apresentada no formulário permite à barbearia selecionada contactar-te apenas sobre uma vaga compatível com o pedido. Não equivale a consentimento para newsletters, campanhas ou marketing.',
        ],
      },
      {
        title: '4. Reservas, pesquisa e localização',
        paragraphs: [
          'Uma reserva pública pode ser criada sem uma conta de cliente. Os dados necessários são transmitidos à barbearia escolhida para que esta possa confirmar ou gerir a marcação, prestar o serviço e contactar o cliente sobre assuntos relacionados com essa reserva.',
          'A introdução do número de telefone pode permitir identificar um registo anterior de cliente na base de dados da barbearia. Os dados encontrados destinam-se a facilitar o preenchimento do formulário e a evitar registos duplicados; a informação continua associada à barbearia correspondente.',
          'Se autorizares a localização do dispositivo, a plataforma pode utilizar a posição aproximada ou precisa disponibilizada pelo sistema operativo para ordenar resultados por distância ou apresentar informação num mapa. A localização não é necessária para navegar no diretório e podes continuar sem a partilhar.',
          'Os dados de uma reserva podem ser convertidos num registo de cliente da barbearia por utilizadores que tenham as permissões adequadas. A barbearia controla a utilização posterior desse registo.',
          'Os perfis públicos das barbearias, as respetivas páginas e as avaliações publicadas podem ser vistos por qualquer pessoa e podem aparecer em motores de pesquisa. Pedimos aos sistemas que recolhem conteúdos para treinar modelos de inteligência artificial que não utilizem essas páginas, mas o cumprimento desse pedido depende de cada operador.',
          'O convite para avaliar é enviado por email depois de um atendimento concluído e permite uma única avaliação. A avaliação é publicada com o nome do cliente, a classificação e o comentário escrito. A barbearia pode responder-lhe ou ocultá-la. Para corrigir ou eliminar uma avaliação tua, contacta a barbearia ou support@silentra.me.',
        ],
      },
      {
        title: '5. Comunicações, notificações e sincronização',
        paragraphs: [
          'Enviamos ou permitimos o envio de mensagens operacionais relacionadas com a conta, autenticação, reservas, alterações, cancelamentos, lembretes, faturação, segurança e pedidos de suporte. Estas mensagens não são, por si só, marketing.',
          'As notificações push dependem da autorização do utilizador no dispositivo e podem ser desativadas nas definições do navegador ou sistema operativo. O endpoint e as chaves técnicas são utilizados para encaminhar as notificações para o dispositivo subscrito, através do serviço de entrega do fabricante do navegador ou do sistema operativo, como a Google, a Apple, a Mozilla ou a Microsoft.',
          'A sincronização iCalendar utiliza um endereço privado baseado num token. Qualquer pessoa que obtenha esse endereço pode consultar os eventos incluídos no feed. Não publiques nem reencaminhes o endereço. Podes revogar ou renovar o token nas opções da funcionalidade.',
          'As mensagens promocionais enviadas por uma barbearia são da responsabilidade dessa barbearia. Esta deve possuir um fundamento jurídico válido para cada canal, obter consentimento quando exigido, respeitar oposições e cancelamentos de subscrição e identificar claramente a natureza comercial da mensagem.',
        ],
      },
      {
        title: '6. Analytics, diagnóstico e gravações de sessão',
        paragraphs: [
          'Quando autorizas estatísticas, podem ser ativados Vercel Analytics e Vercel Speed Insights para medir utilização e desempenho, PostHog para análise de produto e Sentry para diagnóstico de erros e desempenho. Estas ferramentas podem tratar páginas consultadas, eventos de interação, métricas técnicas, identificadores de sessão e informação de erro.',
          'O PostHog pode recolher interações com elementos da interface e gravações de sessão numa amostra configurada até 20% das sessões. O código aplica máscara ao texto apresentado e aos campos de entrada e exclui áreas identificadas como privadas. O Sentry pode recolher gravações numa amostra normal de 10% das sessões e em sessões com erro, com texto e campos de entrada mascarados e conteúdos multimédia bloqueados.',
          'As configurações de máscara e filtragem reduzem a recolha de dados pessoais, mas não devem ser interpretadas como garantia de anonimização absoluta de toda a informação técnica ou contextual. Não introduzas informação sensível em campos ou áreas que não se destinam a recebê-la.',
          'O Google Tag Manager pode executar etiquetas de diferentes finalidades e só é carregado quando estão autorizadas as categorias de estatísticas e marketing. O pixel Whop depende da autorização de marketing. As etiquetas que possam ser configuradas posteriormente no Google Tag Manager devem respeitar as escolhas registadas e ser revistas antes de publicação.',
          'Se não autorizares estatísticas, estas ferramentas opcionais de análise e diagnóstico não devem ser inicializadas no navegador. Podes alterar a escolha a qualquer momento na Política de Cookies. A retirada do consentimento não afeta o tratamento efetuado licitamente antes dessa retirada.',
        ],
      },
      {
        title: '7. Fornecedores e destinatários',
        paragraphs: [
          'Para alojar e operar a plataforma, podem ser utilizados Vercel (alojamento, infraestrutura e, quando autorizado, analytics e métricas de desempenho) e Supabase (base de dados, autenticação e armazenamento). AWS S3 pode ser utilizado para armazenamento de ficheiros quando essa configuração esteja ativa.',
          'A Cloudflare gere o domínio e aloja uma versão de teste da plataforma, que utiliza a mesma base de dados. A plataforma está a ser preparada para passar da Vercel para a Cloudflare; quando isso acontecer, a Cloudflare passa a receber os dados técnicos de pedidos e registos operacionais que hoje são tratados pela Vercel.',
          'Resend é utilizado para o envio de email transacional e operacional. Mapbox pode ser utilizado para pesquisa ou geocodificação de moradas e CARTO para apresentação de mapas do diretório. A disponibilidade concreta destas funções depende da página e da configuração utilizada.',
          'Stripe pode tratar pagamentos de subscrições existentes ou fluxos de pagamento expressamente ativados. O modo de faturação manual é o modo predefinido da plataforma; nesse fluxo, os dados do pedido e de faturação são tratados para validação do pagamento e gestão da subscrição.',
          'hCaptcha é utilizado nos formulários de acesso, registo e recuperação de conta e em algumas confirmações sensíveis, para impedir abuso automatizado, com base no interesse legítimo de proteger as contas e a plataforma. Pode tratar o endereço IP, dados técnicos do dispositivo e a interação com o desafio.',
          'Trustpilot pode receber o endereço IP e dados técnicos do navegador quando o widget de avaliações é carregado, o que só acontece com autorização de marketing, ou quando abres a ligação para avaliar a Silentra.',
          'PostHog e Sentry podem receber dados de utilização, diagnóstico e desempenho apenas nos termos da categoria de consentimento de estatísticas. Google Tag Manager e Whop podem intervir quando a categoria de marketing e as restantes condições de consentimento aplicáveis estejam autorizadas.',
          'Os fornecedores recebem apenas os dados necessários à função que prestam, de acordo com as configurações e os contratos aplicáveis. Alguns fornecedores podem atuar como responsáveis autónomos para operações próprias, como prevenção de fraude ou cumprimento de obrigações legais.',
          'Os dados de reservas e de clientes são disponibilizados à barbearia a que dizem respeito e aos utilizadores dessa barbearia com permissões adequadas. Não vendemos dados pessoais.',
        ],
      },
      {
        title: '8. Transferências internacionais',
        paragraphs: [
          'Alguns fornecedores tecnológicos podem tratar dados em países fora do Espaço Económico Europeu. A localização do tratamento depende do serviço, da região e das definições efetivamente ativas em cada conta de fornecedor.',
          'Na configuração atual, a base de dados, a autenticação e os ficheiros estão alojados na Irlanda (Supabase), as funções da plataforma são executadas em Dublin (Vercel), o email é enviado a partir da Irlanda (Resend) e a análise de produto é enviada para a região europeia do PostHog. Estes fornecedores pertencem a grupos com sede fora do Espaço Económico Europeu e podem ter acesso pontual a partir de outros países, por exemplo para suporte.',
          'Quando uma transferência internacional está sujeita ao RGPD, deve ser utilizada uma base de transferência válida, como uma decisão de adequação ou garantias adequadas previstas nos artigos 46.º e seguintes do RGPD, acompanhadas das medidas adicionais que sejam necessárias.',
          'Podes solicitar informação adicional sobre os fornecedores utilizados numa funcionalidade concreta através de support@silentra.me.',
        ],
      },
      {
        title: '9. Conservação e eliminação',
        paragraphs: [
          'Os dados de conta e subscrição são conservados enquanto a conta estiver ativa e durante o tempo adicional necessário para gerir o encerramento, cumprir obrigações legais, resolver reclamações, prevenir fraude e demonstrar operações realizadas.',
          'Os dados de reservas e clientes são conservados segundo as instruções da barbearia responsável pelo tratamento e as necessidades da operação. A barbearia deve definir períodos adequados e eliminar ou anonimizar dados quando deixarem de ser necessários.',
          'Quando o proprietário elimina a barbearia, são eliminados da plataforma as marcações, as notas, os ficheiros e os registos de clientes criados por essa barbearia. Um cliente que tenha conta própria na Silentra, ou registos noutra barbearia, mantém esses dados e pode pedir a sua eliminação separadamente.',
          'Os registos de faturação e documentos contabilísticos podem ser conservados durante os prazos exigidos pela legislação fiscal e contabilística aplicável. Não é utilizado um prazo único para todas as categorias de dados.',
          'O cookie de preferências «silentra_cookie_consent» tem uma duração configurada de 180 dias. Os mecanismos de autenticação, notificações, tokens de sincronização e gravações técnicas têm ciclos próprios, determinados pela sessão, funcionalidade ou fornecedor.',
          'Após um pedido de eliminação ou encerramento de conta, os dados são eliminados ou anonimizados quando possível e quando não exista fundamento legal ou operacional válido para a sua conservação. Cópias de segurança podem permanecer durante o respetivo ciclo de rotação e não são utilizadas como arquivo de consulta corrente.',
        ],
      },
      {
        title: '10. Direitos dos titulares',
        paragraphs: [
          'Nos termos do RGPD, podes solicitar acesso aos teus dados, retificação, apagamento, limitação do tratamento, portabilidade, oposição ao tratamento baseado em interesses legítimos e retirada do consentimento quando o tratamento se baseie nele. Estes direitos estão sujeitos às condições e exceções previstas na lei.',
          'Quando os dados dizem respeito a uma reserva ou a um perfil de cliente gerido por uma barbearia, a barbearia é normalmente a responsável pelo tratamento. Nesse caso, deves dirigir o pedido à barbearia; o serviço pode encaminhar o pedido e prestar assistência nos termos do acordo de tratamento celebrado entre as partes.',
          'Para pedidos de exercício de direitos relativos a dados tratados na gestão da conta, faturação, segurança ou analytics do serviço, envia o pedido para support@silentra.me. Podemos pedir informação adicional estritamente necessária para confirmar a identidade do requerente.',
          'O prazo normal de resposta é de um mês a contar da receção do pedido. Em caso de complexidade ou de pluralidade de pedidos, pode ser prorrogado até dois meses adicionais, com comunicação dos motivos dentro do primeiro mês.',
          'Podes apresentar reclamação à Comissão Nacional de Proteção de Dados (CNPD), sem prejuízo de poderes contactar a autoridade de controlo competente no teu local de residência, trabalho ou onde ocorreu a alegada infração.',
        ],
      },
      {
        title: '11. Segurança e incidentes',
        paragraphs: [
          'São aplicadas medidas técnicas e organizativas proporcionais ao risco, incluindo autenticação, autorização no servidor, separação de dados por barbearia, políticas de acesso à base de dados, validação de pedidos, limitação de tráfego e proteção de segredos técnicos.',
          'Nenhum serviço ligado à Internet pode garantir segurança absoluta. Protege as tuas credenciais, utiliza dispositivos atualizados, termina sessões em dispositivos partilhados e comunica imediatamente qualquer acesso suspeito.',
          'Quando seja identificada uma violação de dados pessoais, o incidente é avaliado e tratado de acordo com o RGPD. Se o serviço atuar como subcontratante, a informação é comunicada ao responsável pelo tratamento sem demora injustificada. Quando atuar como responsável, a notificação à autoridade de controlo e aos titulares é efetuada nos casos e prazos legalmente exigidos.',
        ],
      },
      {
        title: '12. Menores e categorias especiais de dados',
        paragraphs: [
          'As contas profissionais destinam-se a pessoas com capacidade legal para contratar e a representantes autorizados de barbearias. A plataforma não foi concebida para que menores criem contas profissionais.',
          'Uma barbearia pode receber reservas relativas a menores. Cabe-lhe assegurar que possui fundamento legal para tratar os respetivos dados e, quando necessário, que obteve autorização de quem exerce as responsabilidades parentais.',
          'A plataforma não foi concebida para armazenar dados de saúde, biométricos, opiniões políticas, religião ou outras categorias especiais de dados em notas de reserva ou perfis comuns. Evita introduzir esse tipo de informação.',
        ],
      },
      {
        title: '13. Decisões automatizadas',
        paragraphs: [
          'A plataforma pode executar operações automáticas baseadas em regras configuradas pela barbearia, como confirmar uma reserva quando a confirmação automática está ativa, atualizar o estado de uma marcação, enviar um lembrete ou contar utilizações de funcionalidades.',
          'Estas operações destinam-se à gestão operacional do serviço e não constituem, por si só, decisões exclusivamente automatizadas que produzam efeitos jurídicos ou efeitos significativamente semelhantes sobre uma pessoa. Se uma funcionalidade futura tiver esse efeito, serão disponibilizadas as informações e garantias legalmente exigidas antes da sua utilização.',
        ],
      },
      {
        title: '14. Alterações e contacto',
        paragraphs: [
          'Esta política pode ser atualizada para refletir alterações legais, técnicas, operacionais ou nas funcionalidades disponíveis. A data da última revisão é indicada no início do documento. Alterações relevantes serão comunicadas por meios adequados.',
          'Para questões sobre privacidade, exercício de direitos ou segurança da informação, contacta support@silentra.me. Para dados tratados por conta de uma barbearia, contacta também a barbearia responsável.',
          'A presente política deve ser lida em conjunto com os Termos e Condições, a Política de Cookies, a Política de Reservas, a DPA e a Lista de Subprocessadores.',
        ],
      },
    ],
  },
  en: {
    lastUpdated: 'January 1, 2027',
    intro:
      'This Privacy Policy describes the processing of personal data associated with Silentra for Barbers: the barbershop management platform, public pages, directory, bookings, communications, billing, and analytics tools. It also explains when a barbershop, rather than the platform, determines how its customers’ data is used.',
    sections: [
      {
        title: '1. Roles and responsibilities',
        paragraphs: [
          'Roles depend on the specific purpose of processing. For platform account creation and administration, plan billing, security, abuse prevention, support, and privacy preferences, the service operator determines the purposes and means of processing.',
          'When a barbershop uses the platform to manage its customers, professionals, schedule, bookings, waitlist, loyalty features, or communications, the barbershop generally decides why and how that data is used. In that context, the barbershop acts as controller and the technology service acts as processor, handling data under documented instructions and the applicable Data Processing Addendum (DPA).',
          'A barbershop may also be an independent controller for processing it carries out outside the platform. Making a feature available does not transfer the barbershop’s commercial or legal decisions to the service operator.',
          'For requests concerning a booking or a barbershop customer profile, first contact the barbershop identified on the page or confirmation. For platform account, security, plan billing, or the service’s own analytics technologies, contact support@silentra.me.',
        ],
      },
      {
        title: '2. Personal data that may be processed',
        paragraphs: [
          'Account and authentication: name, email address, phone number, user identifier, role, barbershop association, account status, and technical data required to authenticate and protect the session. Authentication credentials are managed by the authentication service; we do not ask you to email passwords.',
          'Barbershop data: displayed business name, contact details, address, opening hours, closed days, services, prices, professionals, availability, settings, published content, and information required to manage a subscription.',
          'Bookings and customers: name, phone number, email when provided, service or set of services, quantities, professional, date, time, booking status, and notes entered to organise the appointment. A phone number may be used to find an existing customer record at the relevant barbershop and pre-fill previously stored details where applicable.',
          'Waitlist: contact details, requested service, optional professional, preferred date, and a record of the choice allowing the barbershop to contact you about an opening. A waitlist request is not a booking, does not hold a time, and does not guarantee availability.',
          'Optional additional data: date of birth, device location when authorized, photos, or other information the barbershop chooses to store in a customer profile. Do not enter health data, identity documents, or other special-category data in free-text notes unless there is a legitimate need, an appropriate lawful basis, and a suitable feature.',
          'Reference photos, reviews, and loyalty: haircut photos you send as inspiration or the barbershop stores in your profile, the rating and comment you choose to publish, and your loyalty-card balance and activity, where the barbershop uses those features.',
          'Support and sales enquiries: messages exchanged with support and details you send when requesting information or a proposal. When you authorize marketing, also where your visit came from, including campaign, referring site, and landing page, which may be linked to a browser identifier.',
          'Notifications and calendar: if you enable notifications, the subscription endpoint, technical keys, and device platform may be processed. If you enable iCalendar synchronization, a private address with a revocable token is created to provide read-only access to the bookings covered by the feed.',
          'Billing: plan, billing interval, subscription status, request identifiers, payment history, billing details supplied during checkout, and receipts. Manual payment does not require the platform to store full bank-card details. Where an existing subscription or an expressly enabled payment flow uses Stripe, the processor handles the necessary payment data.',
          'Technical and security data: IP address and technical information available in the request, browser, device, session identifiers, date and time, route, request outcome, audit records, and signals needed to detect abuse, diagnose failures, and protect accounts and infrastructure.',
        ],
      },
      {
        title: '3. Purposes and legal bases',
        paragraphs: [
          'Creating and maintaining accounts, authenticating users, providing contracted features, managing plans, and providing support: performance of a contract or steps requested before entering into a contract, under Article 6(1)(b) GDPR.',
          'Managing bookings, customers, professionals, schedules, waitlists, and operational barbershop communications: generally performance of the service requested by the customer or of the contract with the barbershop. The barbershop must determine and document the lawful basis for its own processing.',
          'Complying with accounting, tax, legal obligations, or valid authority requests: compliance with a legal obligation under Article 6(1)(c) GDPR.',
          'Protecting accounts and infrastructure, preventing fraud, limiting abusive requests, maintaining security logs, investigating failures, and defending rights: legitimate interests of the service operator or third parties, after balancing data-subject rights and freedoms, under Article 6(1)(f) GDPR.',
          'Usage statistics, product analytics, session recordings, error diagnostics, and optional measurement tools: consent to the analytics category when requested in the cookie panel. You may refuse or withdraw this choice without losing essential features.',
          'Marketing pixels, marketing tags, the Trustpilot widget, and the visit-origin record: consent to the marketing category when requested in the cookie panel. Marketing permission is not a condition for creating an account or making a booking.',
          'Waitlist: the specific choice shown in the form allows the selected barbershop to contact you only about an opening matching the request. It is not consent to newsletters, campaigns, or marketing.',
        ],
      },
      {
        title: '4. Bookings, search, and location',
        paragraphs: [
          'A public booking may be created without a customer account. Required data is provided to the selected barbershop so it can confirm or manage the booking, provide the service, and contact the customer about that booking.',
          'Entering a phone number may allow an existing customer record to be identified in the barbershop’s database. Matching records are used to make form completion easier and avoid duplicate records; information remains associated with the relevant barbershop.',
          'If you authorize device location, the platform may use the approximate or precise location made available by the operating system to sort results by distance or display map information. Location is not required to browse the directory and you may continue without sharing it.',
          'Booking data may be converted into a barbershop customer record by users with the appropriate permissions. The barbershop controls the subsequent use of that record.',
          'Public barbershop profiles, their pages, and published reviews can be seen by anyone and may appear in search engines. We ask systems that collect content to train artificial intelligence models not to use those pages, but compliance with that request depends on each operator.',
          'An invitation to review is sent by email after a completed appointment and allows a single review. The review is published with the customer’s name, the rating, and the written comment. The barbershop can reply to it or hide it. To correct or delete a review of yours, contact the barbershop or support@silentra.me.',
        ],
      },
      {
        title: '5. Communications, notifications, and synchronization',
        paragraphs: [
          'We send or enable operational messages relating to accounts, authentication, bookings, changes, cancellations, reminders, billing, security, and support requests. These messages are not, by themselves, marketing.',
          'Push notifications depend on permission granted in the device and may be disabled in browser or operating-system settings. The endpoint and technical keys are used to route notifications to the subscribed device through the delivery service of the browser or operating-system maker, such as Google, Apple, Mozilla, or Microsoft.',
          'iCalendar synchronization uses a private address based on a token. Anyone who obtains that address can view the events included in the feed. Do not publish or forward the address. You can revoke or rotate the token in the feature settings.',
          'Promotional messages sent by a barbershop are that barbershop’s responsibility. It must have a valid lawful basis for each channel, obtain consent where required, respect objections and unsubscribe requests, and clearly identify the commercial nature of the message.',
        ],
      },
      {
        title: '6. Analytics, diagnostics, and session recordings',
        paragraphs: [
          'When you authorize analytics, Vercel Analytics and Vercel Speed Insights may be enabled to measure usage and performance, PostHog for product analytics, and Sentry for error and performance diagnostics. These tools may process viewed pages, interaction events, technical metrics, session identifiers, and error information.',
          'PostHog may collect interactions with interface elements and session recordings in a configured sample of up to 20% of sessions. The code masks displayed text and input fields and excludes areas marked as private. Sentry may collect recordings in a normal 10% sample of sessions and in error sessions, with text and input fields masked and media content blocked.',
          'Masking and filtering settings reduce personal-data collection but should not be interpreted as a guarantee that all technical or contextual information is fully anonymized. Do not enter sensitive information into fields or areas not designed to receive it.',
          'Google Tag Manager can execute tags for different purposes and is loaded only when analytics and marketing categories are both authorized. The Whop pixel depends on marketing permission. Tags that may later be configured in Google Tag Manager must respect recorded choices and be reviewed before publication.',
          'If you do not authorize analytics, these optional analytics and diagnostic tools should not be initialized in the browser. You can change your choice at any time in the Cookie Policy. Withdrawal does not affect processing lawfully carried out before withdrawal.',
        ],
      },
      {
        title: '7. Providers and recipients',
        paragraphs: [
          'To host and operate the platform, Vercel may be used for hosting, infrastructure and, when authorized, analytics and performance measurements; Supabase for database, authentication, and storage; and AWS S3 for file storage when that configuration is enabled.',
          'Cloudflare manages the domain and hosts a test version of the platform, which uses the same database. The platform is being prepared to move from Vercel to Cloudflare; when that happens, Cloudflare will receive the technical request data and operational logs that Vercel processes today.',
          'Resend is used to send transactional and operational email. Mapbox may be used for address search or geocoding and CARTO for displaying directory maps. The actual availability of these features depends on the page and configuration used.',
          'Stripe may process existing subscription payments or expressly enabled payment flows. Manual billing is the platform’s default mode; in that flow, request and billing data is processed to verify payment and manage the subscription.',
          'hCaptcha is used on the sign-in, registration, and account-recovery forms and in some sensitive confirmations to prevent automated abuse, based on the legitimate interest of protecting accounts and the platform. It may process the IP address, technical device data, and interaction with the challenge.',
          'Trustpilot may receive the IP address and technical browser data when the review widget loads, which happens only with marketing authorization, or when you open the link to review Silentra.',
          'PostHog and Sentry may receive usage, diagnostics, and performance data only under the analytics-consent category. Google Tag Manager and Whop may be involved when the marketing category and other applicable consent conditions are authorized.',
          'Providers receive only the data needed for their function, according to active configurations and applicable agreements. Some providers may act as independent controllers for their own operations, such as fraud prevention or legal compliance.',
          'Booking and customer data is made available to the relevant barbershop and its users with appropriate permissions. We do not sell personal data.',
        ],
      },
      {
        title: '8. International transfers',
        paragraphs: [
          'Some technology providers may process data in countries outside the European Economic Area. Processing location depends on the service, region, and settings actually enabled in each provider account.',
          'In the current configuration, the database, authentication, and files are hosted in Ireland (Supabase), platform functions run in Dublin (Vercel), email is sent from Ireland (Resend), and product analytics are sent to PostHog’s European region. These providers belong to groups based outside the European Economic Area and may have occasional access from other countries, for example for support.',
          'Where an international transfer is subject to the GDPR, a valid transfer mechanism must be used, such as an adequacy decision or appropriate safeguards under Articles 46 et seq. GDPR, together with additional measures where necessary.',
          'You may request further information about the providers used for a particular feature through support@silentra.me.',
        ],
      },
      {
        title: '9. Retention and deletion',
        paragraphs: [
          'Account and subscription data is retained while the account is active and for any additional period needed to manage closure, meet legal obligations, resolve complaints, prevent fraud, and demonstrate completed transactions.',
          'Booking and customer data is retained according to the instructions of the barbershop acting as controller and its operational needs. The barbershop must set appropriate periods and delete or anonymize data when it is no longer needed.',
          'When the owner deletes the barbershop, its bookings, notes, files, and the customer records it created are deleted from the platform. A customer who has their own Silentra account, or records at another barbershop, keeps that data and can request its deletion separately.',
          'Billing records and accounting documents may be retained for periods required by applicable tax and accounting law. A single retention period is not used for every data category.',
          'The «silentra_cookie_consent» preference cookie has a configured lifetime of 180 days. Authentication mechanisms, notifications, synchronization tokens, and technical recordings have their own lifecycles, determined by the session, feature, or provider.',
          'After a deletion or account-closure request, data is deleted or anonymized where possible and where there is no valid legal or operational reason to retain it. Backups may remain during their rotation cycle and are not used as a current-access archive.',
        ],
      },
      {
        title: '10. Data-subject rights',
        paragraphs: [
          'Under the GDPR, you may request access, rectification, erasure, restriction of processing, portability, object to processing based on legitimate interests, and withdraw consent where processing is based on consent. These rights are subject to the conditions and exceptions provided by law.',
          'Where data relates to a booking or a customer profile managed by a barbershop, the barbershop is generally the controller. In that case, address the request to the barbershop; the service may forward the request and provide assistance under the data-processing agreement concluded between the parties.',
          'For data processed in connection with platform account management, billing, security, or service analytics, send your request to support@silentra.me. We may ask for additional information strictly necessary to verify the requester’s identity.',
          'The normal response period is one month from receipt. For complex requests or multiple requests, it may be extended by up to two additional months, with reasons communicated within the first month.',
          'You may lodge a complaint with the Portuguese Data Protection Authority (CNPD), without prejudice to contacting the competent supervisory authority at your place of residence, work, or where the alleged infringement occurred.',
        ],
      },
      {
        title: '11. Security and incidents',
        paragraphs: [
          'Technical and organizational measures proportionate to risk are applied, including authentication, server-side authorization, barbershop-level data separation, database access policies, request validation, traffic limiting, and protection of technical secrets.',
          'No Internet-connected service can guarantee absolute security. Protect your credentials, use updated devices, sign out of shared devices, and promptly report suspected unauthorized access.',
          'When a personal-data breach is identified, it is assessed and handled under the GDPR. If the service acts as processor, information is provided to the controller without undue delay. Where it acts as controller, notifications to the supervisory authority and data subjects are made in the circumstances and time limits required by law.',
        ],
      },
      {
        title: '12. Children and special-category data',
        paragraphs: [
          'Professional accounts are intended for people with legal capacity to contract and authorized barbershop representatives. The platform is not designed for minors to create professional accounts.',
          'A barbershop may receive bookings concerning minors. It is responsible for ensuring that it has a lawful basis for processing their data and, where necessary, authorization from a person holding parental responsibility.',
          'The platform is not designed to store health data, biometric data, political opinions, religion, or other special-category data in ordinary booking notes or profiles. Avoid entering this type of information.',
        ],
      },
      {
        title: '13. Automated decisions',
        paragraphs: [
          'The platform may perform automated operations based on rules configured by the barbershop, such as confirming a booking when automatic confirmation is enabled, updating booking status, sending a reminder, or counting use of features.',
          'These operations support service administration and do not, by themselves, constitute solely automated decisions producing legal or similarly significant effects on a person. If a future feature has such an effect, the legally required information and safeguards will be provided before it is used.',
        ],
      },
      {
        title: '14. Changes and contact',
        paragraphs: [
          'This policy may be updated to reflect legal, technical, operational, or feature changes. The last revision date appears at the beginning of the document. Material changes will be communicated through appropriate means.',
          'For privacy, data-subject rights, or information-security questions, contact support@silentra.me. For data processed on behalf of a barbershop, also contact the responsible barbershop.',
          'This policy should be read together with the Terms and Conditions, Cookie Policy, Booking Policy, DPA, and Subprocessor List.',
        ],
      },
    ],
  },
};
