export type LegalSection = { title: string; paragraphs: string[] };

export type TermsDocument = {
  lastUpdated: string;
  intro: string;
  sections: LegalSection[];
};

export const TERMS_LAST_UPDATED = '1 de janeiro de 2027';
/** Stored with each new account. Change it whenever the Terms change. */
export const TERMS_VERSION = '2027-01-01';

export const termsAndConditions: Record<'pt' | 'en', TermsDocument> = {
  pt: {
    lastUpdated: TERMS_LAST_UPDATED,
    intro:
      'Estes Termos e Condições regulam a utilização da plataforma Silentra for Barbers por proprietários, profissionais e representantes autorizados de barbearias. A plataforma fornece ferramentas de gestão e tecnologia de reservas; não presta serviços de barbearia. Os clientes finais que utilizam páginas de reserva estão também sujeitos à Política de Reservas e celebram o contrato relativo ao serviço diretamente com a barbearia escolhida.',
    sections: [
      {
        title: '1. Âmbito e serviço',
        paragraphs: [
          'A Silentra for Barbers é uma plataforma de software como serviço (SaaS) que disponibiliza, conforme o plano e a configuração, gestão de agenda, profissionais, serviços, clientes, marcações, páginas públicas, marketplace, comunicações, ferramentas de fidelização, relatórios e funcionalidades adicionais.',
          'O acesso é disponibilizado através da Internet e depende da criação de uma conta, da aceitação destes Termos e do cumprimento das condições do plano aplicável.',
          'A plataforma fornece tecnologia. Não é uma barbearia, não emprega os profissionais das barbearias, não presta cortes ou outros serviços presenciais e não é parte do contrato celebrado entre o cliente final e a barbearia.',
        ],
      },
      {
        title: '2. Conta, elegibilidade e segurança',
        paragraphs: [
          'A conta destina-se a proprietários, profissionais ou representantes autorizados de negócios de barbearia que tenham capacidade legal para aceitar estes Termos. A pessoa que cria a conta declara ter poderes para vincular o negócio que representa, quando aplicável.',
          'Deves fornecer informação verdadeira, completa e atualizada, manter os dados da conta corretos e proteger as credenciais de acesso. Não partilhes palavras-passe, códigos de autenticação, chaves de acesso ou links privados de sincronização.',
          'És responsável pelas atividades realizadas através da tua conta e pelos acessos que concedes a membros da equipa, exceto quando a atividade resulte de uma falha imputável ao serviço ou de uma utilização não autorizada que tenhas comunicado sem demora.',
          'Deves comunicar imediatamente a perda de controlo da conta, suspeitas de acesso indevido ou vulnerabilidades que possam afetar os teus dados.',
        ],
      },
      {
        title: '3. Planos, funcionalidades e limites',
        paragraphs: [
          'A plataforma disponibiliza um plano gratuito (Free) e planos pagos. Os planos disponíveis em cada momento são os apresentados na página de planos. O plano Free permite utilizar as funcionalidades gratuitas e receber marcações sem introduzir um método de pagamento. O acesso a funcionalidades de equipa, limites de profissionais, localizações e módulos adicionais depende do plano contratado.',
          'Cada plano pago tem um número máximo de profissionais e de localizações, indicado na página de planos e antes da confirmação do pedido. O plano Pro suporta até cinco profissionais. O plano Enterprise destina-se a operações com várias localizações e é tratado através de proposta comercial.',
          'As funcionalidades, quotas, limites e preços aplicáveis são os apresentados na página de planos, no checkout ou na proposta aceite antes da contratação. Em caso de diferença, prevalecem as condições específicas confirmadas no momento da compra, sem prejuízo de direitos legais imperativos.',
          'A existência de um ecrã, opção ou código na interface não garante que uma funcionalidade esteja ativa na conta. A disponibilidade pode depender do plano, permissões, região, configuração, integração ou ativação técnica.',
        ],
      },
      {
        title: '4. Perfil público e informação da barbearia',
        paragraphs: [
          'A barbearia é responsável por manter corretos e atualizados o nome comercial, contactos, morada, horários, serviços, preços, profissionais, políticas de reserva e demais informações apresentadas ao público.',
          'A barbearia deve apresentar aos clientes, antes da reserva, a informação de identificação, contacto, características do serviço, preço total e condições que a legislação aplicável exija. A plataforma não substitui essa obrigação nem valida automaticamente a exatidão de todos os dados publicados.',
          'Não publiques dados pessoais de terceiros, fotografias, marcas, textos, testemunhos ou outros conteúdos sem os direitos, autorizações e fundamento legal necessários.',
          'A barbearia é responsável por remover ou corrigir informação desatualizada, indisponível, enganosa ou que viole direitos de terceiros.',
          'No diretório, a ordem por omissão não resulta de uma classificação das barbearias. O visitante pode ordenar por distância ou por avaliação; neste caso conta a média das avaliações publicadas e, em caso de empate, o número de avaliações. O plano contratado e os pagamentos à Silentra não alteram a posição.',
          'As avaliações são pedidas por convite, depois de um atendimento concluído. A barbearia pode responder a uma avaliação ou ocultá-la. As avaliações ocultadas não são apresentadas nem contam para a média, e essa possibilidade é indicada ao público junto das avaliações.',
        ],
      },
      {
        title: '5. Reservas e relação com clientes finais',
        paragraphs: [
          'As reservas são solicitadas através de páginas públicas, do diretório ou por utilizadores autorizados da barbearia. A plataforma pode confirmar automaticamente uma marcação quando essa opção estiver ativa; noutros casos, o pedido pode aguardar confirmação da barbearia. A mensagem apresentada no fim do fluxo indica o estado registado.',
          'A barbearia é responsável pela disponibilidade real, preços, duração dos serviços, escolha e atuação dos profissionais, atendimento, confirmação, alterações, cancelamentos, atrasos, faltas, reembolsos e cumprimento das condições apresentadas ao cliente.',
          'O contrato relativo ao corte ou a outro serviço é celebrado diretamente entre o cliente final e a barbearia identificada na página. A plataforma não recebe o preço do serviço de barbearia e não garante a execução ou qualidade desse serviço.',
          'Quando a barbearia disponibiliza pré-pagamento por MB WAY, o pagamento é efetuado diretamente para o número ou conta indicada pela própria barbearia. A plataforma não recebe, guarda nem movimenta esse valor. A validação do pagamento e qualquer devolução são da responsabilidade da barbearia.',
          'A lista de espera constitui apenas um pedido de contacto sobre uma possível vaga. Não cria uma reserva, não bloqueia um horário e não garante disponibilidade.',
          'As regras detalhadas de confirmação, cancelamento, pré-pagamento e dados necessários constam da Política de Reservas. Essas regras não afastam direitos imperativos dos consumidores.',
        ],
      },
      {
        title: '6. Planos pagos, faturação e pagamentos',
        paragraphs: [
          'O preço, moeda, periodicidade, impostos aplicáveis, desconto, método de pagamento, duração e condições de renovação são apresentados antes da confirmação do pedido ou subscrição.',
          'O modo de faturação manual é o modo predefinido da plataforma. Nesse fluxo, o utilizador envia um pedido de subscrição ou renovação e o acesso pago só é ativado depois da confirmação do recebimento e da validação do pedido. O envio de um pedido ou a apresentação de um comprovativo não significa, por si só, que o pagamento tenha sido aceite.',
          'A faturação por Stripe pode ser utilizada em subscrições existentes ou quando esse modo esteja expressamente ativado. Uma subscrição já associada a um método de pagamento mantém as condições de gestão aplicáveis a esse método, salvo alteração acordada ou permitida pelo fluxo apresentado.',
          'O plano Enterprise é tratado por proposta e processo comercial manual. A apresentação de um pedido de contacto não constitui aceitação de preço, proposta ou contrato.',
          'Os pagamentos manuais não implicam cobrança automática, salvo se as condições apresentadas e aceites indicarem expressamente o contrário. As subscrições Stripe podem renovar segundo o período e as condições apresentados no checkout.',
          'O cancelamento, a data de fim de acesso, alterações de plano e pedidos de reembolso seguem a informação apresentada na área de faturação e na Política de Faturação, sem prejuízo de direitos obrigatórios. A falta de pagamento pode limitar funcionalidades pagas depois de aviso adequado.',
          'A barbearia continua responsável por faturar os serviços que presta aos seus clientes e por cumprir as obrigações fiscais e contabilísticas relativas a esses serviços.',
        ],
      },
      {
        title: '7. Comunicações e marketing',
        paragraphs: [
          'A plataforma pode enviar comunicações transacionais e operacionais sobre conta, autenticação, reservas, alterações, cancelamentos, faturação, segurança e suporte.',
          'A barbearia é responsável por garantir que dispõe de base legal para contactar os seus clientes por email, SMS, notificações ou outros canais. Deve obter consentimento quando exigido, respeitar oposições, gerir pedidos de não contacto e cumprir as regras sobre comunicações comerciais não solicitadas.',
          'A aceitação dos Termos ou a realização de uma reserva não equivale a consentimento geral para marketing. Os contactos operacionais relacionados com uma reserva devem ser distinguidos de campanhas comerciais.',
          'Uma funcionalidade de comunicação pode ter limites de plano, quotas, disponibilidade técnica ou estar desativada. Não assumas que uma mensagem foi enviada ou entregue sem confirmação apresentada pela plataforma.',
        ],
      },
      {
        title: '8. Dados pessoais e DPA',
        paragraphs: [
          'A utilização da plataforma está sujeita à Política de Privacidade e à Política de Cookies. Os papéis de responsável pelo tratamento e subcontratante dependem da finalidade concreta de cada operação.',
          'A barbearia é normalmente responsável pelo tratamento dos dados dos seus clientes e profissionais. Antes de o serviço tratar esses dados por conta da barbearia, as partes devem estabelecer uma Adenda de Tratamento de Dados (DPA) e instruções documentadas que cubram confidencialidade, segurança, subprocessadores ulteriores e assistência aos titulares. A publicação de uma minuta de DPA não substitui a identificação das partes nem a aceitação do acordo.',
          'A barbearia deve informar os titulares sobre o tratamento, definir fundamentos jurídicos, limitar os dados ao necessário, manter a informação correta e responder a pedidos de direitos quando atuar como responsável pelo tratamento.',
          'Não introduzas informação sensível ou dados de terceiros sem autorização e fundamento legal. O acesso aos dados deve ser limitado aos membros da equipa que necessitem deles para as suas funções.',
        ],
      },
      {
        title: '9. Propriedade intelectual e conteúdos',
        paragraphs: [
          'O software, a arquitetura, a interface, a documentação, os componentes, os textos e os elementos visuais disponibilizados na plataforma estão protegidos por direitos de propriedade intelectual pertencentes aos respetivos titulares ou licenciadores.',
          'Estes Termos concedem uma licença limitada, não exclusiva, intransmissível e revogável para utilizar a plataforma durante o período de acesso autorizado. Não transferem a propriedade do software nem concedem direitos de exploração comercial fora das funcionalidades disponibilizadas.',
          'A barbearia mantém os direitos sobre os conteúdos e dados que fornece. Concede ao serviço apenas a autorização necessária para alojar, processar, apresentar, transmitir, proteger e manter esses conteúdos durante a prestação do serviço.',
          'Não podes copiar, revender, descompilar, tentar obter o código-fonte, remover avisos de propriedade, explorar componentes fora dos limites permitidos ou utilizar conteúdos de terceiros sem autorização.',
        ],
      },
      {
        title: '10. Utilização aceitável',
        paragraphs: [
          'É proibido aceder ou tentar aceder a contas, dados, sistemas ou infraestruturas sem autorização; contornar controlos de acesso; explorar vulnerabilidades; introduzir malware; interferir com a disponibilidade; falsificar identidades; praticar fraude; realizar scraping abusivo; enviar spam; ou utilizar a plataforma para atividades ilegais.',
          'Não podes utilizar a plataforma para recolher dados pessoais sem fundamento legal, assediar clientes, publicar conteúdos ilícitos, discriminar utilizadores ou contornar as quotas e restrições do plano.',
          'A utilização de integrações, APIs, automações e ferramentas de terceiros deve respeitar as respetivas condições, os limites técnicos e a legislação aplicável. A API pública v1 não deve ser utilizada enquanto estiver desativada.',
        ],
      },
      {
        title: '11. Disponibilidade, manutenção e alterações',
        paragraphs: [
          'A plataforma é disponibilizada como serviço online e pode sofrer interrupções temporárias devido a manutenção, atualizações, falhas de fornecedores, incidentes de segurança ou acontecimentos fora do controlo razoável do serviço.',
          'Não é assumido um nível de serviço (SLA) ou disponibilidade garantida, salvo se existir um acordo escrito específico aplicável à conta Enterprise.',
          'Podem ser introduzidas melhorias, correções, alterações de interface ou novas funcionalidades. Quando uma alteração material afetar uma funcionalidade paga, serão utilizados meios razoáveis para comunicar o impacto e preservar os direitos contratuais e legais aplicáveis.',
          'Funcionalidades beta, experimentais, descontinuadas ou dependentes de fornecedores podem ter condições ou limitações adicionais claramente apresentadas quando aplicável.',
        ],
      },
      {
        title: '12. Suspensão, encerramento e exportação',
        paragraphs: [
          'Podes deixar de utilizar a plataforma e solicitar o encerramento da conta através das opções disponibilizadas ou contactando support@silentra.me.',
          'O acesso pode ser limitado ou suspenso quando exista incumprimento destes Termos, risco de segurança, suspeita fundada de fraude, utilização abusiva, falta de pagamento ou obrigação legal. Sempre que razoável e compatível com a segurança, será dada oportunidade para corrigir o problema.',
          'Quando limitarmos ou suspendermos a conta de uma barbearia, indicamos os motivos por email, o mais tardar quando a medida produzir efeitos. O encerramento definitivo por nossa iniciativa é comunicado com os motivos e pelo menos 30 dias de antecedência, salvo obrigação legal, motivo imperativo previsto na lei ou incumprimento repetido destes Termos. A barbearia pode contestar a decisão através de support@silentra.me.',
          'O encerramento da conta não elimina automaticamente dados que tenham de ser conservados por obrigação legal, segurança, prevenção de fraude, faturação, defesa de direitos ou cópias de segurança. A eliminação e a retenção seguem a Política de Privacidade e a DPA aplicável.',
          'Antes de encerrar a conta, deves exportar os dados de que necessites através das funcionalidades disponibilizadas. A disponibilidade e o formato de exportação dependem dos módulos e do plano.',
        ],
      },
      {
        title: '13. Garantias e responsabilidade',
        paragraphs: [
          'A plataforma é disponibilizada com esforço razoável para manter a sua funcionalidade e segurança. Não é garantido que esteja sempre disponível, sem erros, compatível com qualquer dispositivo ou livre de interrupções causadas por terceiros.',
          'A barbearia deve manter cópias e registos próprios quando necessários à sua atividade, verificar informação crítica e dispor de procedimentos alternativos para gerir reservas durante uma interrupção.',
          'Na medida permitida pela lei, não é assumida responsabilidade por perdas indiretas, perda de lucros, perda de oportunidade ou interrupção de negócio que não sejam consequência direta de uma violação imputável ao serviço.',
          'Nada nestes Termos exclui ou limita responsabilidade que não possa ser excluída ou limitada por lei, incluindo responsabilidade por dolo, negligência grave quando legalmente aplicável, violação de direitos imperativos ou outras situações de responsabilidade obrigatória.',
        ],
      },
      {
        title: '14. Relação com consumidores e reclamações',
        paragraphs: [
          'A barbearia é o prestador do serviço presencial e deve cumprir as regras de informação pré-contratual, preços, faturação, segurança, higiene, reclamações e defesa do consumidor que lhe sejam aplicáveis.',
          'A barbearia deve apresentar informação clara sobre a sua identidade comercial, meios de contacto, características e preço do serviço, condições de cancelamento, pré-pagamento e quaisquer encargos antes de o cliente concluir a reserva.',
          'Questões sobre a qualidade do corte, atendimento, preço cobrado, cancelamento, atraso, falta ou devolução de um pré-pagamento devem ser dirigidas à barbearia. Questões técnicas sobre o funcionamento da plataforma podem ser enviadas para support@silentra.me.',
          'Estes Termos não retiram direitos aos consumidores que utilizem as páginas de reserva. A Política de Reservas aplica-se ao fluxo de marcação, sem prejuízo das normas imperativas de proteção do consumidor.',
        ],
      },
      {
        title: '15. Alterações aos Termos',
        paragraphs: [
          'Estes Termos podem ser atualizados para refletir alterações legais, técnicas, operacionais ou comerciais. A versão atual e a data de revisão são publicadas nesta página.',
          'As alterações são comunicadas às barbearias por email ou na plataforma com pelo menos 15 dias de antecedência, ou com um prazo maior quando a adaptação o exigir. Durante esse prazo, a barbearia pode terminar o contrato. O prazo não se aplica quando a alteração resulte de uma obrigação legal ou seja necessária para responder a um perigo imprevisto e iminente para a segurança do serviço ou dos utilizadores.',
          'Quando uma alteração afetar materialmente uma subscrição em vigor, será comunicada por meios adequados e, quando exigido, será solicitada nova aceitação. A continuação da utilização não substitui uma aceitação expressa quando esta seja legalmente necessária.',
        ],
      },
      {
        title: '16. Lei aplicável e contacto',
        paragraphs: [
          'Estes Termos regem-se pela lei portuguesa, sem prejuízo das normas imperativas de proteção do consumidor e das regras de competência internacional ou territorial que não possam ser afastadas por acordo.',
          'Os litígios serão submetidos aos tribunais competentes segundo as regras legais aplicáveis. Nada nesta cláusula limita o direito de um consumidor de recorrer aos mecanismos de resolução alternativa de litígios ou ao tribunal que a lei lhe atribua.',
          'Para questões sobre os Termos, conta, faturação ou funcionamento da plataforma, contacta support@silentra.me.',
        ],
      },
    ],
  },
  en: {
    lastUpdated: 'January 1, 2027',
    intro:
      'These Terms and Conditions govern the use of Silentra for Barbers by barbershop owners, professionals, and authorized representatives. The platform provides management tools and booking technology; it does not provide barbershop services. End customers using booking pages are also subject to the Booking Policy and enter into the contract for the service directly with the selected barbershop.',
    sections: [
      {
        title: '1. Scope and service',
        paragraphs: [
          'Silentra for Barbers is a software-as-a-service (SaaS) platform that provides, depending on plan and configuration, scheduling, professional, service, customer, booking, public-page, marketplace, communications, loyalty, reporting, and additional features.',
          'Access is provided over the Internet and depends on account creation, acceptance of these Terms, and compliance with the applicable plan conditions.',
          'The platform provides technology. It is not a barbershop, does not employ barbershop professionals, does not provide haircuts or other in-person services, and is not a party to the contract between an end customer and a barbershop.',
        ],
      },
      {
        title: '2. Account, eligibility, and security',
        paragraphs: [
          'Accounts are intended for barbershop owners, professionals, or authorized representatives who have legal capacity to accept these Terms. The person creating an account represents that they have authority to bind the business they represent, where applicable.',
          'You must provide true, complete, and up-to-date information, keep account details accurate, and protect access credentials. Do not share passwords, authentication codes, access keys, or private synchronization links.',
          'You are responsible for activities carried out through your account and for access granted to team members, except where an activity results from a failure attributable to the service or unauthorized use that you reported without delay.',
          'You must promptly report loss of account control, suspected unauthorized access, or vulnerabilities that may affect your data.',
        ],
      },
      {
        title: '3. Plans, features, and limits',
        paragraphs: [
          'The platform offers a free plan (Free) and paid plans. The plans available at any time are those shown on the plans page. The Free plan allows use of free features and receipt of bookings without entering a payment method. Access to team features, professional limits, locations, and additional modules depends on the subscribed plan.',
          'Each paid plan has a maximum number of professionals and locations, shown on the plans page and before the request is confirmed. The Pro plan supports up to five professionals. Enterprise is intended for multi-location operations and is handled through a commercial proposal.',
          'Applicable features, quotas, limits, and prices are those shown on the plans page, checkout, or accepted proposal before contracting. Where information differs, the specific conditions confirmed at purchase prevail, subject to mandatory legal rights.',
          'The presence of a screen, option, or code in the interface does not guarantee that a feature is active on an account. Availability may depend on plan, permissions, region, configuration, integration, or technical activation.',
        ],
      },
      {
        title: '4. Public profile and barbershop information',
        paragraphs: [
          'The barbershop is responsible for keeping its displayed business name, contact details, address, hours, services, prices, professionals, booking policies, and other public information accurate and up to date.',
          'Before a booking is completed, the barbershop must provide customers with the identity, contact, service characteristics, total price, and other information required by applicable law. The platform does not replace this obligation and does not automatically verify the accuracy of all published data.',
          'Do not publish personal data of third parties, photos, brands, text, testimonials, or other content unless you have the necessary rights, permissions, and lawful basis.',
          'The barbershop is responsible for removing or correcting outdated, unavailable, misleading, or infringing information.',
          'In the directory, the default order is not a ranking of barbershops. Visitors can sort by distance or by rating; in that case the average of published reviews counts and, in a tie, the number of reviews. The plan purchased and payments to Silentra do not change the position.',
          'Reviews are requested by invitation after a completed appointment. The barbershop can reply to a review or hide it. Hidden reviews are not shown and do not count towards the average, and the public is told about this possibility next to the reviews.',
        ],
      },
      {
        title: '5. Bookings and the end-customer relationship',
        paragraphs: [
          'Bookings are requested through public pages, the directory, or authorized barbershop users. The platform may automatically confirm a booking when that option is enabled; otherwise, the request may await confirmation by the barbershop. The message shown at the end of the flow indicates the recorded status.',
          'The barbershop is responsible for actual availability, prices, service duration, the selection and conduct of professionals, customer service, confirmation, changes, cancellations, delays, no-shows, refunds, and compliance with the conditions shown to the customer.',
          'The contract for a haircut or another service is made directly between the end customer and the barbershop identified on the page. The platform does not receive the price of the barbershop service and does not guarantee that service’s performance or quality.',
          'Where a barbershop enables MB WAY prepayment, payment is made directly to the number or account provided by the barbershop. The platform does not receive, hold, or move that amount. Payment validation and any refund are the barbershop’s responsibility.',
          'A waitlist request is only a request to be contacted about a possible opening. It does not create a booking, hold a time, or guarantee availability.',
          'Detailed rules on confirmation, cancellation, prepayment, and required booking data are set out in the Booking Policy. Those rules do not remove mandatory consumer rights.',
        ],
      },
      {
        title: '6. Paid plans, billing, and payments',
        paragraphs: [
          'The price, currency, billing interval, applicable taxes, discount, payment method, duration, and renewal terms are shown before a request or subscription is confirmed.',
          'Manual billing is the platform’s default mode. Under that flow, the user submits a subscription or renewal request and paid access is activated only after receipt of payment and validation of the request. Submitting a request or proof of payment does not, by itself, mean payment has been accepted.',
          'Stripe billing may be used for existing subscriptions or where that mode is expressly enabled. A subscription already associated with a payment method continues under the management conditions applicable to that method unless changed by agreement or through the presented flow.',
          'Enterprise is handled through a proposal and manual commercial process. A contact request does not constitute acceptance of a price, proposal, or contract.',
          'Manual payments do not involve automatic charges unless the displayed and accepted terms expressly say otherwise. Stripe subscriptions may renew according to the interval and conditions shown at checkout.',
          'Cancellation, access end date, plan changes, and refund requests are governed by the information shown in the billing area and the Billing Policy, without prejudice to mandatory rights. Non-payment may result in paid features being limited after appropriate notice.',
          'The barbershop remains responsible for invoicing services it provides to customers and for complying with tax and accounting obligations relating to those services.',
        ],
      },
      {
        title: '7. Communications and marketing',
        paragraphs: [
          'The platform may send transactional and operational communications about accounts, authentication, bookings, changes, cancellations, billing, security, and support.',
          'The barbershop is responsible for ensuring that it has a lawful basis to contact customers by email, SMS, notifications, or other channels. It must obtain consent where required, respect objections, manage do-not-contact requests, and comply with rules on unsolicited commercial communications.',
          'Accepting these Terms or making a booking does not amount to general marketing consent. Operational contact relating to a booking must be distinguished from commercial campaigns.',
          'A communications feature may be subject to plan limits, quotas, technical availability, or deactivation. Do not assume a message has been sent or delivered without confirmation from the platform.',
        ],
      },
      {
        title: '8. Personal data and DPA',
        paragraphs: [
          'Use of the platform is subject to the Privacy Policy and Cookie Policy. Controller and processor roles depend on the specific purpose of each operation.',
          'The barbershop is generally the controller of its customers’ and professionals’ personal data. Before the service processes that data on the barbershop’s behalf, the parties must establish a Data Processing Addendum (DPA) and documented instructions covering confidentiality, security, subprocessors, and assistance with data-subject requests. Publishing a DPA template does not replace identifying the parties or accepting the agreement.',
          'The barbershop must inform data subjects about processing, determine lawful bases, limit data to what is necessary, keep information accurate, and respond to data-subject requests when acting as controller.',
          'Do not enter sensitive information or third-party data without permission and a lawful basis. Access to data must be limited to team members who need it for their role.',
        ],
      },
      {
        title: '9. Intellectual property and content',
        paragraphs: [
          'The software, architecture, interface, documentation, components, text, and visual elements made available through the platform are protected by intellectual-property rights belonging to their respective owners or licensors.',
          'These Terms grant a limited, non-exclusive, non-transferable, and revocable licence to use the platform during the authorized access period. They do not transfer ownership of the software or grant commercial-exploitation rights outside the available features.',
          'The barbershop retains rights in the content and data it supplies. It grants the service only the permission needed to host, process, display, transmit, protect, and maintain that content while providing the service.',
          'You must not copy, resell, decompile, attempt to obtain source code, remove ownership notices, exploit components outside permitted limits, or use third-party content without authorization.',
        ],
      },
      {
        title: '10. Acceptable use',
        paragraphs: [
          'You must not access or attempt to access accounts, data, systems, or infrastructure without authorization; bypass access controls; exploit vulnerabilities; introduce malware; interfere with availability; falsify identities; commit fraud; conduct abusive scraping; send spam; or use the platform for unlawful activity.',
          'You must not use the platform to collect personal data without a lawful basis, harass customers, publish unlawful content, discriminate against users, or bypass plan quotas and restrictions.',
          'Use of integrations, APIs, automations, and third-party tools must comply with their terms, technical limits, and applicable law. The public API v1 must not be used while it is disabled.',
        ],
      },
      {
        title: '11. Availability, maintenance, and changes',
        paragraphs: [
          'The platform is provided as an online service and may experience temporary interruptions due to maintenance, updates, provider failures, security incidents, or events beyond the service’s reasonable control.',
          'No service-level agreement (SLA) or guaranteed availability is provided unless a specific written agreement applies to an Enterprise account.',
          'Improvements, fixes, interface changes, and new features may be introduced. Where a material change affects a paid feature, reasonable means will be used to communicate its impact and preserve applicable contractual and legal rights.',
          'Beta, experimental, discontinued, or provider-dependent features may have additional conditions or limitations clearly shown where applicable.',
        ],
      },
      {
        title: '12. Suspension, termination, and export',
        paragraphs: [
          'You may stop using the platform and request account closure through the available settings or by contacting support@silentra.me.',
          'Access may be limited or suspended in case of breach of these Terms, security risk, reasonably suspected fraud, abusive use, non-payment, or legal obligation. Where reasonable and consistent with security, an opportunity to correct the issue will be provided.',
          'When we limit or suspend a barbershop’s account, we give the reasons by email no later than when the measure takes effect. Permanent closure on our initiative is communicated with reasons and at least 30 days in advance, except where there is a legal obligation, an imperative reason provided for by law, or repeated breach of these Terms. The barbershop may contest the decision through support@silentra.me.',
          'Account closure does not automatically delete data that must be retained for legal obligations, security, fraud prevention, billing, defense of rights, or backups. Deletion and retention follow the Privacy Policy and applicable DPA.',
          'Before closing the account, you should export data you need using the available features. Export availability and format depend on modules and plan.',
        ],
      },
      {
        title: '13. Warranties and liability',
        paragraphs: [
          'The platform is provided using reasonable efforts to maintain functionality and security. It is not guaranteed to be continuously available, error-free, compatible with every device, or free from interruptions caused by third parties.',
          'The barbershop should maintain its own copies and records where required for its business, verify critical information, and have alternative procedures for managing bookings during an outage.',
          'To the extent permitted by law, no liability is assumed for indirect loss, lost profits, loss of opportunity, or business interruption that is not a direct consequence of a breach attributable to the service.',
          'Nothing in these Terms excludes or limits liability that cannot legally be excluded or limited, including liability for willful misconduct, gross negligence where legally applicable, infringement of mandatory rights, or other mandatory liability.',
        ],
      },
      {
        title: '14. Consumer relationship and complaints',
        paragraphs: [
          'The barbershop is the provider of the in-person service and must comply with applicable rules on pre-contractual information, prices, invoicing, safety, hygiene, complaints, and consumer protection.',
          'Before a customer completes a booking, the barbershop must provide clear information about its business identity, contact methods, service characteristics and price, cancellation conditions, prepayment, and any additional charges.',
          'Questions about haircut quality, service, price charged, cancellation, delay, no-show, or refund of a prepayment must be directed to the barbershop. Technical questions about the platform may be sent to support@silentra.me.',
          'These Terms do not remove the legal rights of consumers using booking pages. The Booking Policy applies to the booking flow, without prejudice to mandatory consumer-protection rules.',
        ],
      },
      {
        title: '15. Changes to these Terms',
        paragraphs: [
          'These Terms may be updated to reflect legal, technical, operational, or commercial changes. The current version and revision date are published on this page.',
          'Changes are communicated to barbershops by email or in the platform at least 15 days in advance, or longer where adaptation requires it. During that period the barbershop may terminate the contract. The period does not apply where the change results from a legal obligation or is needed to address an unforeseen and imminent danger to the security of the service or its users.',
          'Where a change materially affects an active subscription, it will be communicated through appropriate means and, where required, renewed acceptance will be requested. Continued use does not replace express acceptance where legally required.',
        ],
      },
      {
        title: '16. Governing law and contact',
        paragraphs: [
          'These Terms are governed by Portuguese law, without prejudice to mandatory consumer-protection provisions and international or territorial jurisdiction rules that cannot be displaced by agreement.',
          'Disputes will be submitted to the courts having jurisdiction under applicable legal rules. Nothing in this clause limits a consumer’s right to use alternative dispute-resolution mechanisms or the court assigned to them by law.',
          'For questions about these Terms, accounts, billing, or platform operation, contact support@silentra.me.',
        ],
      },
    ],
  },
};
