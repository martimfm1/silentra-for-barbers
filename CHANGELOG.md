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

## Unreleased — 2026-12-12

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
