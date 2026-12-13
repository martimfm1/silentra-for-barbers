-- Publish a reviewed summary of product changes delivered between 2026-11-29 and 2026-12-13.
-- Internal implementation details and unfinished work are intentionally excluded.
begin;

insert into public.platform_changelog_entries (
  slug, title_pt, title_en, excerpt_pt, excerpt_en, content_pt, content_en,
  category, status, featured, published_at
) values
(
  'enterprise-team-permissions-and-location-access',
  'Gestão de equipas e permissões Enterprise',
  'Enterprise team and permission management',
  'As organizações Enterprise podem gerir equipas, funções e acessos de forma mais granular, incluindo por localização.',
  'Enterprise organizations can manage teams, roles and access more precisely, including by location.',
  'A gestão Enterprise passa a incluir convites por email, funções de equipa configuráveis e permissões individuais. Os proprietários podem gerir os acessos da organização, enquanto administradores e restantes membros trabalham dentro das localizações e permissões que lhes foram atribuídas. A gestão de membros inclui também ações de remoção com registo de auditoria.\n\nOs acessos são avaliados de acordo com a organização, a localização e as responsabilidades de cada membro, para que as equipas tenham apenas o âmbito operacional necessário.',
  'Enterprise team management now includes email invitations, configurable team roles and individual permission overrides. Owners can manage organization access, while administrators and other members work within their assigned locations and permissions. Member management also includes removal actions with an audit record.\n\nAccess is evaluated against the organization, location and each member’s responsibilities, so teams only receive the operational scope they need.',
  'feature', 'published', false, now()
),
(
  'enterprise-guided-multi-location-onboarding',
  'Configuração guiada de organizações e localizações',
  'Guided organization and location setup',
  'Criar uma organização Enterprise e configurar várias localizações passa a ser um processo mais guiado e recuperável.',
  'Setting up an Enterprise organization and configuring multiple locations is now a more guided and resumable process.',
  'O onboarding Enterprise passa a orientar a configuração dos dados da organização e das suas localizações. É possível guardar o progresso automaticamente, retomar rascunhos e reutilizar modelos de configuração para acelerar a criação de novas unidades.\n\nA configuração inclui dados empresariais, contactos, horários e validações necessárias antes de concluir cada localização. O processo respeita o plano contratado e as permissões de quem está a configurar a organização.',
  'Enterprise onboarding now guides users through organization details and location setup. Progress is saved automatically, drafts can be resumed and configuration templates can be reused to speed up the creation of additional locations.\n\nSetup includes business details, contacts, opening hours and the required validations before a location can be completed. The flow respects the organization plan and the permissions of the person configuring it.',
  'feature', 'published', false, now()
),
(
  'smart-multi-location-waitlist',
  'Lista de espera inteligente para várias localizações',
  'Smart waitlist for multiple locations',
  'A lista de espera evolui para considerar localizações, preferências de horário e disponibilidade da equipa.',
  'The waitlist now accounts for locations, time preferences and team availability.',
  'A lista de espera inteligente passa a suportar pedidos associados a uma localização específica e a respetivo fuso horário. Os clientes podem indicar janelas de disponibilidade mais flexíveis e aceitar opções com qualquer profissional elegível, quando essa preferência é permitida.\n\nAs ofertas e ligações de marcação mantêm o contexto da localização. A equipa pode acompanhar entradas e métricas por unidade. A ativação das capacidades multi-localização é controlada por rollout e validações de qualidade.',
  'The smart waitlist now supports requests tied to a specific location and its time zone. Customers can provide more flexible availability windows and accept eligible professionals when that preference is enabled.\n\nOffers and booking links retain the selected location context. Teams can review entries and metrics by location. Multi-location capabilities are subject to controlled rollout and quality checks.',
  'feature', 'published', false, now()
),
(
  'enterprise-pos-multi-location-workspace',
  'POS e relatórios para operações multi-localização',
  'POS and reporting for multi-location operations',
  'O POS Enterprise ganha uma experiência de trabalho e relatórios preparados para organizações com várias unidades.',
  'Enterprise POS gains a workspace and reporting experience designed for organizations with multiple locations.',
  'O espaço de trabalho do POS passa a permitir acompanhar a operação de várias localizações, com informação e filtros associados às unidades autorizadas. Os relatórios apresentam comparações e indicadores por localização, ajudando a perceber a atividade de cada unidade sem perder a visão global da organização.\n\nA experiência também foi melhorada em dispositivos móveis, com cartões de transação adaptados a ecrãs mais pequenos e informação de venda mais clara.',
  'The POS workspace now supports operations across multiple locations, with information and filters scoped to authorized locations. Reports provide location-level comparisons and indicators, helping teams understand each unit while retaining an organization-wide view.\n\nThe experience has also been improved on mobile, with transaction cards adapted to smaller screens and clearer sale details.',
  'feature', 'published', false, now()
),
(
  'enterprise-inventory-and-stock-transfers',
  'Gestão de stock entre localizações',
  'Inventory management across locations',
  'A gestão de inventário Enterprise passa a ligar o stock, as transferências e as operações de venda entre localizações.',
  'Enterprise inventory now connects stock, transfers and sales operations across locations.',
  'As organizações Enterprise podem gerir inventário por localização, incluindo produtos, variantes, fornecedores, compras e reservas de stock. As transferências entre unidades passam a ter um fluxo próprio, com registo consistente dos movimentos.\n\nO POS utiliza o catálogo e o stock da localização selecionada, ajudando a evitar vendas com artigos de outra unidade ou sem stock disponível quando o controlo está ativo.',
  'Enterprise organizations can manage inventory by location, including products, variants, suppliers, purchases and stock reservations. Transfers between units have a dedicated workflow with consistent movement records.\n\nPOS uses the catalog and stock belonging to the selected location, helping prevent sales against another unit’s inventory or unavailable stock when tracking is enabled.',
  'feature', 'published', false, now()
),
(
  'enterprise-pos-commissions',
  'Comissões ligadas às vendas do POS',
  'Commissions connected to POS sales',
  'As comissões passam a acompanhar as vendas e os profissionais responsáveis, com regras e acertos auditáveis.',
  'Commissions now follow POS sales and assigned professionals, with auditable rules and adjustments.',
  'O módulo Enterprise de comissões passa a utilizar os dados das vendas do POS para atribuir valores aos profissionais responsáveis por cada linha de venda. As organizações podem configurar regras por âmbito, acompanhar períodos de liquidação e registar ajustes.\n\nA gestão inclui histórico financeiro e exportação de relatórios, com filtros por localização e profissional. As permissões determinam quem pode consultar, configurar, aprovar ou liquidar comissões.',
  'The Enterprise commissions module now uses POS sales data to attribute amounts to the professionals responsible for each sale line. Organizations can configure scoped rules, review settlement periods and record adjustments.\n\nManagement includes financial history and report exports, with filters by location and professional. Permissions determine who can view, configure, approve or settle commissions.',
  'feature', 'published', false, now()
),
(
  'pwa-brand-identity-by-plan',
  'Identidade da aplicação PWA por plano',
  'PWA app identity by plan',
  'A aplicação instalável passa a apresentar identidades visuais diferentes de acordo com o plano da barbearia.',
  'The installable app can now present different visual identities depending on the barbershop plan.',
  'A experiência PWA passa a suportar a seleção da identidade da aplicação de acordo com o plano. No plano Free, a identidade disponível é Silentra for Barbers. Nos planos Pro e Enterprise, passa também a estar disponível a identidade Silentra.\n\nA seleção atualiza o manifesto e os ícones utilizados na instalação. Os recursos gráficos aceitam imagens WebP, incluindo os ícones utilizados em dispositivos Apple.',
  'The PWA now supports app identity selection based on the barbershop plan. On the Free plan, the available identity is Silentra for Barbers. Pro and Enterprise plans can also use the Silentra identity.\n\nThe selection updates the manifest and installation icons. Brand assets support WebP images, including icons used on Apple devices.',
  'improvement', 'published', false, now()
),
(
  'enterprise-location-dashboard-and-client-insights',
  'Dashboard e histórico de clientes por localização',
  'Dashboard and client history by location',
  'A dashboard Enterprise apresenta indicadores e histórico de clientes dentro do âmbito das localizações autorizadas.',
  'The Enterprise dashboard presents metrics and client history within each member’s authorized locations.',
  'A dashboard global passa a apresentar indicadores de atividade, serviços, equipa e tendências por localização. Os filtros e comparações respeitam as unidades selecionadas e o âmbito de acesso de cada membro.\n\nO histórico e os indicadores de clientes também passam a respeitar as localizações atribuídas, permitindo consultar a atividade autorizada sem expor informação de outras unidades.',
  'The global dashboard now presents activity, services, team and trend indicators by location. Filters and comparisons respect the selected units and each member’s access scope.\n\nClient history and metrics are also restricted to assigned locations, allowing teams to review authorized activity without exposing information from other units.',
  'improvement', 'published', false, now()
),
(
  'customer-account-security-and-booking-preferences',
  'Segurança da conta e preferências de marcação',
  'Account security and booking preferences',
  'A área de cliente recebe melhorias de segurança e ferramentas para tornar futuras marcações mais simples.',
  'The customer area receives security improvements and tools that make future bookings easier.',
  'O portal de clientes passou a utilizar a autenticação da plataforma, com opções de segurança da conta e suporte a autenticação multifator quando aplicável. Foram também melhoradas as preferências de marcação e a possibilidade de repetir uma reserva anterior.\n\nEstas alterações tornam a gestão da conta mais consistente e reduzem os passos necessários para voltar a marcar.',
  'The customer portal now uses the platform authentication system, with account security options and multi-factor authentication support where applicable. Booking preferences and the ability to repeat a previous booking have also been improved.\n\nThese changes make account management more consistent and reduce the steps needed to book again.',
  'improvement', 'published', false, now()
),
(
  'agenda-scheduling-and-walk-in-improvements',
  'Melhorias na agenda, horários e atendimento sem marcação',
  'Agenda, scheduling and walk-in improvements',
  'A agenda ganha controlos mais flexíveis para gerir disponibilidade, exceções e tempos de espera.',
  'The calendar gains more flexible controls for availability, exceptions and waiting times.',
  'Foram adicionados controlos de disponibilidade por localização e ajustes de intervalos entre marcações por profissional. A agenda permite gerir bloqueios excecionais e confirmar conflitos de forma mais clara.\n\nO atendimento sem marcação apresenta estimativas de espera mais fiáveis e permite ajustes manuais. Os cartões da agenda em dispositivos móveis também identificam a localização da marcação.',
  'Availability controls by location and per-professional booking buffer overrides have been added. The calendar supports exceptional blocks and clearer booking-conflict confirmation.\n\nWalk-in visits now show more reliable waiting-time estimates and allow manual adjustments. Mobile calendar cards also identify the appointment location.',
  'improvement', 'published', false, now()
),
(
  'maintenance-and-subscription-notices',
  'Avisos de manutenção e renovação de subscrição',
  'Maintenance and subscription notices',
  'Os avisos da plataforma ajudam a antecipar períodos de manutenção e o fim de um plano pago.',
  'Platform notices help users prepare for maintenance windows and the end of a paid plan.',
  'A plataforma passa a apresentar avisos de manutenção programada com período definido e horários interpretados no fuso de Portugal continental. A comunicação pode ser preparada e gerida pela equipa responsável.\n\nFoi também adicionado um aviso no último dia de uma subscrição Pro ou Enterprise quando o plano está programado para terminar, com acesso direto à área de faturação.',
  'The platform now displays scheduled maintenance notices with defined time windows interpreted in the Portugal mainland time zone. Notices can be prepared and managed by the responsible team.\n\nA notice is also shown on the final day of a Pro or Enterprise subscription when the plan is scheduled to end, with a direct link to billing.',
  'improvement', 'published', false, now()
),
(
  'mobile-navigation-and-loading-experience',
  'Navegação mobile e carregamentos mais fluidos',
  'Mobile navigation and smoother loading',
  'A experiência em telemóvel recebe uma navegação flutuante dinâmica e estados de carregamento mais claros.',
  'The mobile experience receives dynamic floating navigation and clearer loading states.',
  'A navegação da dashboard em dispositivos móveis foi renovada com uma barra flutuante dinâmica, transições mais suaves e ações compactas mais bem alinhadas. Os fluxos de autenticação também passaram a adaptar-se melhor à altura disponível do ecrã.\n\nForam substituídos indicadores genéricos de carregamento por skeletons contextuais em várias áreas da dashboard, para tornar mais claro o conteúdo que está a ser carregado.',
  'Mobile dashboard navigation has been refreshed with a dynamic floating bar, smoother transitions and better-aligned compact actions. Authentication flows also adapt more reliably to the available screen height.\n\nGeneric loading indicators have been replaced with contextual skeletons in several dashboard areas, making the content being loaded easier to understand.',
  'improvement', 'published', false, now()
),
(
  'privacy-aware-business-data-export',
  'Exportação de dados da barbearia',
  'Barbershop data export',
  'Os proprietários passam a dispor de um fluxo de exportação de dados com controlos de acesso e privacidade.',
  'Owners now have a data export workflow with access and privacy controls.',
  'Foi adicionada uma opção para exportar os dados da barbearia através de um fluxo controlado e adequado aos pedidos de acesso e portabilidade. A exportação é protegida por permissões e considera os limites de acesso da organização.',
  'A controlled workflow is now available to export barbershop data for access and portability requests. Exports are protected by permissions and respect the organization’s access boundaries.',
  'improvement', 'published', false, now()
)
on conflict (slug) do nothing;


-- Additional updates shipped during the same period.
insert into public.platform_changelog_entries (
  slug, title_pt, title_en, excerpt_pt, excerpt_en, content_pt, content_en,
  category, status, featured, published_at
) values
(
  'realtime-agenda-availability-and-notifications',
  'Agenda, disponibilidade e notificações em tempo real',
  'Real-time calendar, availability and notifications',
  'A agenda e o centro de notificações sincronizam alterações sem obrigar a atualizar a página.',
  'The calendar and notification center synchronize changes without requiring a page refresh.',
  'A agenda passa a refletir em tempo real as alterações relevantes às marcações, incluindo novas reservas, cancelamentos, reagendamentos e conclusões. A disponibilidade pública também é atualizada quando os horários mudam, mantendo a confirmação final protegida por validação no servidor.\n\nO centro de notificações e os respetivos contadores são sincronizados entre sessões autorizadas. Se a ligação for interrompida, a aplicação volta a sincronizar com o servidor e mantém os fluxos essenciais disponíveis.',
  'The calendar now reflects relevant appointment changes in real time, including new bookings, cancellations, rescheduling and completions. Public availability is also refreshed when schedules change, while final booking confirmation remains protected by server-side validation.\n\nThe notification center and its counters synchronize across authorized sessions. If the connection is interrupted, the app resynchronizes with the server and keeps essential workflows available.',
  'improvement', 'published', false, now()
),
(
  'consent-based-customer-follow-ups',
  'Comunicações de acompanhamento com controlo de consentimento',
  'Consent-based customer follow-ups',
  'As comunicações automáticas de acompanhamento respeitam melhor as preferências e o consentimento dos clientes.',
  'Automated follow-ups now better respect customer preferences and consent.',
  'As automações de acompanhamento de marcações e de clientes inativos passaram a verificar o consentimento promocional ativo para a barbearia e o canal utilizado. Os emails incluem uma ligação de cancelamento de subscrição e os envios de inatividade têm limites para evitar contactos repetidos em excesso.',
  'Appointment and inactive-customer follow-up automations now check active promotional consent for the barbershop and the channel being used. Emails include an unsubscribe link, and inactivity follow-ups are limited to avoid excessive repeated contact.',
  'improvement', 'published', false, now()
)
on conflict (slug) do nothing;


insert into public.platform_changelog_entries (
  slug, title_pt, title_en, excerpt_pt, excerpt_en, content_pt, content_en,
  category, status, featured, published_at
) values (
  'appearance-settings-and-barbershop-directory',
  'Aparência e diretório de barbearias renovados',
  'Refreshed appearance settings and barbershop directory',
  'As definições de aparência e a descoberta de barbearias recebem uma experiência mais clara em desktop e telemóvel.',
  'Appearance settings and barbershop discovery receive a clearer experience on desktop and mobile.',
  'As definições de aparência receberam uma atualização visual para tornar a personalização mais simples de explorar. O diretório público de barbearias também foi melhorado em desktop e mobile, com uma navegação mais clara e uma experiência de descoberta mais consistente.',
  'Appearance settings received a visual refresh to make customization easier to explore. The public barbershop directory has also been improved on desktop and mobile, with clearer navigation and a more consistent discovery experience.',
  'improvement', 'published', false, now()
)
on conflict (slug) do nothing;

commit;
