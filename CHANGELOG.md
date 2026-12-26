## Unreleased — 2026-12-25

### Experiência visual e navegação da plataforma

- Uniformizadas as superfícies da dashboard, definições, CRM, POS, portal de clientes e páginas públicas com a paleta charcoal e emerald da Silentra.
- Normalizada a unidade de espaçamento do Tailwind para 4 px/pt, alinhada com os tokens `--space-*`, e reforçada a auditoria automática de espaçamentos, raios, sombras e alvos interativos do onboarding.
- O onboarding inicial passa a partilhar o canvas charcoal e superfícies sólidas, sem blur decorativo ou sombras de grande dimensão, com contraste secundário mais legível.
- Renovado o centro de controlo interno: operações, catálogo de planos, provisionamento assistido, comunicações, changelog, zona de alto risco, relatórios, suporte, Enterprise, fidelização e manutenção passam a usar superfícies charcoal e texto auxiliar mais legível.
- Corrigida a validação de email no provisionamento assistido, partilhando o mesmo padrão entre o formulário e a API.

- Melhorada a hierarquia visual de cartões, formulários, estados vazios, carregamentos, mensagens de erro e texto secundário, com especial atenção à legibilidade em ecrãs pequenos.
- Simplificada a navegação mobile do site: o acesso profissional fica num único CTA no fundo do menu, sem repetição na lista principal.
- Corrigido o espaçamento superior do login/registo para que o conteúdo não fique por baixo da navbar fixa em mobile e desktop.
- Revistas as páginas públicas de serviços/preços, fidelização, check-in presencial, avaliações e confirmação de email.
- Preservados os contextos que precisam de tratamento próprio, incluindo o tema claro selecionável das marcações, o canvas branco do QR e os websites personalizados das barbearias.

### Provisionamento assistido

- O formulário administrativo permite definir e validar o horário semanal da barbearia antes da entrega do acesso ao cliente.
- O horário é persistido atomicamente com a associação do proprietário, o plano e o primeiro serviço; o provisionamento rejeita horários inválidos ou sem dias de funcionamento.

### Gestão de organizações

- A ficha de cada barbearia passa a apresentar os membros com acesso e os profissionais existentes.
- O administrador pode revogar o acesso de um membro à organização com confirmação; a conta Auth permanece disponível como cliente, os dados históricos são preservados e as permissões legadas/Enterprise são removidas e auditadas.
- A ativação e desativação de profissionais é reversível, sem eliminar o perfil nem o histórico de marcações.
- O nome de cada profissional pode ser editado diretamente na ficha da organização; a operação é validada e auditada, sem alterar as credenciais da conta associada.
- As ações, links e controlos interativos da consola, catálogo de planos, suporte, comunicações, changelog, zona de alto risco, websites personalizados, preços Enterprise e formulário de provisionamento foram ajustados para uma altura/alvo mínimo de 44 px.

- Adicionada uma área global de clientes com pesquisa por nome, email, telemóvel ou ID; permite abrir a barbearia associada, iniciar o provisionamento de uma conta existente ou corrigir contactos sem alterar credenciais.
- O atalho “Preparar barbearia” abre o provisionamento em modo de conta existente, com o email do cliente já preenchido; contas sem email mostram o atalho desativado.
- As alterações ao perfil do cliente são transacionais e ficam registadas na auditoria; o E2E cobre a pesquisa e edição de uma conta sintética.
### Qualidade, acessibilidade e fiabilidade da interface

- Reforçados os contratos de design system, responsividade, contraste e acessibilidade, incluindo alvos de toque, foco visível e navegação por teclado.
- Melhorados os estados de erro e repetição de carregamento em definições, evitando apresentar dados predefinidos como se estivessem guardados.
- Mantidos os indicadores semânticos de estado e os fundos de diálogo necessários à utilização dos modais.

> Esta atualização está em preparação no PR #719. Mantém-se como não publicada até a revisão visual e a validação final da Fase 1 estarem concluídas.

## Releases — 2026-12-15

- O onboarding Enterprise passa a abrir automaticamente quando o plano fica ativo, guarda o progresso e apresenta uma recomendação permanente na dashboard. Localizações adicionais, integrações externas e marcações de teste passam a ser opcionais para concluir a configuração inicial.

### Manutenção global da plataforma

- Adicionada gestão de manutenção global na área administrativa da Silentra, com ativação imediata ou agendada e configuração de título, mensagem e período previsto.
- Adicionado agendamento automático da ativação e, quando explicitamente configurado, da desativação da manutenção, com execução periódica no servidor.
- Criado registo de auditoria das alterações ao estado de manutenção.
- A página principal em `/` passa a apresentar uma experiência de manutenção dedicada, com identidade visual Silentra for Barbers, mensagem configurada, previsão de reposição e ligações úteis para suporte, Instagram e acesso da equipa.
- Durante uma manutenção ativa, os pedidos de páginas públicas são encaminhados para a página de manutenção; os fluxos de autenticação necessários, APIs e recursos estáticos mantêm-se acessíveis.
- O acesso administrativo da plataforma continua disponível para gerir e terminar a manutenção.
- A resposta de manutenção inclui diretivas de não indexação e cache privada, e a verificação de estado falha em modo aberto caso o serviço de manutenção esteja indisponível, evitando bloquear a plataforma por uma falha de consulta.

# Changelog

## Releases — 2026-12-13

### Dashboard, clientes e serviços

- Simplificada a experiência da dashboard em dispositivos móveis e removidos rótulos redundantes dos gráficos, mantendo os valores e escalas.
- Adicionadas alternativas textuais aos gráficos da dashboard e do POS.
- Melhorado o carregamento progressivo das fichas de clientes.
- Introduzidas etiquetas de clientes personalizáveis por nome e cor, com associação a vários clientes e filtros dedicados.
- Adicionada personalização persistente da descrição, categoria e cor dos serviços.
- Melhorados os estados de carregamento, resultados vazios, pesquisa e feedback acessível nos fluxos de equipa e POS.

### Segurança e integridade do POS

- Os convites com o papel de administrador passaram a ser exclusivos do proprietário da barbearia, com validação diretamente na função de base de dados.
- A execução direta da função interna de proteção do POS foi revogada para `anon` e `authenticated`; o trigger e a sua lógica permanecem ativos.
- Removido um índice único redundante das transações do POS, mantendo a proteção de idempotência por organização.

### Novidades dentro da plataforma

- Adicionada a página pública de Novidades à navegação da plataforma, com notificações individuais para acompanhar novas publicações.
- A pré-visualização e o banner de novidades na dashboard passaram a ser opcionais e ficam desligados por defeito.
- A preferência pode ser alterada em Definições → Personalização da dashboard; a página pública de Novidades continua disponível.

### Organizações Enterprise e equipas

- Adicionada gestão de equipas com convites por email, funções configuráveis e permissões individuais limitadas às localizações atribuídas.
- Adicionado onboarding guiado para organizações e localizações, com gravação automática de progresso e modelos reutilizáveis.
- Reforçado o isolamento de dados e permissões por localização na dashboard, CRM, equipa e operações.

### POS, inventário e comissões

- Adicionado um espaço de trabalho POS para organizações com várias localizações, com relatórios e filtros por unidade.
- Expandida a gestão de inventário Enterprise com produtos, variantes, fornecedores, compras, reservas e transferências entre localizações.
- Adicionadas comissões ligadas às linhas de venda do POS, com regras, períodos de liquidação, ajustes auditáveis e exportação de relatórios.

### Agenda e experiência do cliente

- Adicionada a lista de espera inteligente com contexto de localização, preferências de horário e profissional, métricas por unidade e notificações push; a ativação multi-localização é gradual e controlada.
- Melhoradas as preferências de marcação e a possibilidade de repetir reservas no portal de clientes.
- Adicionados bloqueios excecionais na agenda, confirmação de conflitos e ajustes de intervalos por profissional.
- Melhoradas as estimativas de espera no atendimento sem marcação e a identificação da localização nos cartões da agenda mobile.
- A agenda, a disponibilidade pública e o centro de notificações passaram a sincronizar alterações em tempo real, com recuperação automática da ligação.

### Aplicação e experiência mobile

- Adicionada a seleção da identidade visual da PWA por plano: Silentra for Barbers no Free e opção Silentra nos planos Pro e Enterprise.
- Suportados ícones e imagens de identidade em formato WebP.
- Renovada a navegação flutuante da dashboard mobile e melhorados os estados de carregamento com skeletons contextuais.
- Melhorada a experiência mobile do POS, autenticação e diretório público de barbearias.
- Renovadas visualmente as definições de aparência e melhorada a descoberta de barbearias no diretório público.

### Segurança, privacidade e comunicação

- Reforçada a segurança das contas de clientes e profissionais, incluindo suporte a autenticação multifator.
- Adicionado um fluxo controlado de exportação dos dados da barbearia.
- Melhoradas as automações de acompanhamento para respeitar o consentimento promocional e incluir cancelamento de subscrição.
- Adicionados avisos de manutenção programada e alertas no último dia de subscrições Pro e Enterprise.

### Marcações manuais por localização

- O diálogo global e a Agenda passam a transportar a unidade selecionada até à criação da marcação; organizações com localizações não podem concluir uma marcação sem unidade.
- Serviços, profissionais, disponibilidade e bloqueios respeitam as associações da unidade selecionada.
- Datas e horas são interpretadas no fuso IANA da unidade, com rejeição de horas locais inexistentes na mudança da hora.
- A criação de marcações e séries recorrentes por unidade usa a via atómica server-side e preserva os metadados de localização e fuso horário.

### Retenção e comunicação pós-marcação

- Reforçado o consentimento promocional nas automações legadas de marcação e nos follow-ups de clientes inativos: sem consentimento ativo por email e barbearia, o envio é bloqueado.
- Adicionada uma ligação assinada de cancelamento de subscrição aos emails destas automações.
- Limitados os follow-ups de inatividade a um envio por cliente/barbearia em 30 dias, mesmo quando existem várias regras ativas.
- Documentada a auditoria do histórico, repetição de marcações, lembretes, push, fidelização, fiabilidade e custos em `docs/audits/customer-retention-communication.md`.
- Reforçada a QA de comunicação para cobrir os dois caminhos de automação legados e as respetivas guardas de consentimento.

### Enterprise website booking integrations

- Adicionada a fundação server-side para registar integrações de marcação em websites externos, exclusiva do plano Enterprise.
- Adicionado runtime iframe com CSP `frame-ancestors` por allowlist HTTPS, rate limiting por integração/IP e loader JavaScript versionado.
- O catálogo e a criação de reservas verificam a integração no servidor e respeitam a lista de localizações permitidas.
- Gestão autenticada limitada a Owner/Admin; RLS e FK composta mantêm o isolamento entre organizações.
- A configuração de tema é guardada, mas a aplicação visual completa e a interface de gestão continuam pendentes.
- A integração continua em validação; não ativar em produção antes de CI, testes E2E e staging.

## Enterprise multi-location security audit — 2026-12-12

- A API de alteração de marcações por staff valida agora a associação ativa à localização da marcação, em vez de depender apenas da permissão de agenda da organização.

### Legacy location administration authorization — 2026-12-12

- Aplicado o mesmo controlo de acesso por unidade ao endpoint legado `/api/barbershops/[barbershopId]/locations`, incluindo leitura, edição, criação e arquivo.
- Membros só consultam unidades associadas e só editam unidades ativas às quais pertencem; operações estruturais permanecem reservadas ao proprietário.
- Impedida a edição operacional de unidades arquivadas por membros, preservando o acesso histórico sem reabrir permissões de gestão.
- Adicionados contratos de regressão para impedir que o endpoint legado contorne a autorização aplicada na API Enterprise.

- Corrigido o cálculo de permissões de localização para ignorar memberships inativas e validar o tenant da associação.
- Limitada a leitura e edição de localizações às unidades atribuídas ao membro; criação, arquivo e alteração da unidade predefinida ficam reservados ao proprietário.
- Reforçadas as políticas RLS de `locations` e `location_members` para exigir permissão na unidade.
- Corrigidos contratos de QA da disponibilidade por localização e as verificações E2E dos cabeçalhos CSP de embeds.
- Adicionado o relatório `docs/enterprise/multi-location-audit.md`, com cobertura, decisões e riscos de validação pendentes.

## Unreleased — 2026-08-15

### Billing trial notice

- Adicionado um aviso dedicado no `/dashboard/billing` para novos utilizadores elegíveis para os 14 dias grátis do Barbers Pro.
- A elegibilidade do aviso é resolvida server-side através de `/api/stripe/trial-eligibility`, usando a mesma regra aplicada ao checkout.
- O aviso desaparece automaticamente para contas que já possuem histórico de subscrição.
- O CTA do aviso encaminha para `/plans` sem duplicar a lógica de checkout no portal de faturação.

### Checkout promotion code UX

- Removido o campo de Promotion Code dos `PricingCard` para manter a página de preços limpa.
- Os códigos promocionais passam a ser introduzidos no checkout da Stripe, através do campo nativo de Promotion Codes.
