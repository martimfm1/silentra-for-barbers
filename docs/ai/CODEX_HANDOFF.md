# Handoff técnico — Silentra for Barbers
>
> **Objetivo:** transferência de contexto do Codex para Claude Code.
> **Data de corte:** 31 de dezembro de 2026.
> **Repositório:** martimfm1/silentra-for-barbers.
> **Branch de referência:** main.
> **Commit de referência:** 082890d77319af66dbfffe3de224b08b2eaf73e3 (PR #810).
> **Âmbito desta documentação:** leitura e registo do estado existente. Este ficheiro não autoriza alterações de produto, código, schema, configuração ou produção.

## Como ler este documento

Cada afirmação relevante está classificada:

- **CONFIRMADO** — existe evidência direta no código, numa migration, num teste, num documento atual ou num commit identificado.
- **HISTÓRICO** — decisão/implementação anterior que foi substituída, descontinuada ou deixou de representar o estado atual.
- **POR VALIDAR** — o repositório documenta ou prepara o comportamento, mas falta confirmar execução real, estado de produção, configuração externa ou validação integral.
- **EM ABERTO** — trabalho não concluído, dependente de implementação, decisão humana ou gates de lançamento.

A evidência do branch main é prioritária para descrever o código atual. Um PR aberto não é funcionalidade lançada. Uma migration no Git não prova que foi aplicada a um projeto Supabase. Uma configuração no repositório não prova que corresponde ao painel do provider. Quando estas fontes divergem, a divergência é mantida e assinalada.

**Limite de segurança:** não guardar neste ficheiro valores de secrets, tokens, passwords, chaves API, credenciais, dados pessoais de clientes ou conteúdos privados de configuração. Os nomes das variáveis de ambiente podem ser referidos; os respetivos valores nunca.

---

## 1. Objetivo, visão e âmbito do produto

### 1.1 Produto e público

- **CONFIRMADO** — Silentra for Barbers é um produto da família Silentra para gestão e agendamento online de barbearias. O produto junta a experiência pública de marcação às ferramentas de operação diária do proprietário e da equipa. Referências: README.md; docs/BRAND_GUIDELINES.md; docs/DESIGN_SYSTEM.md.
- **CONFIRMADO** — O produto destina-se sobretudo a proprietários de barbearias e respetivas equipas, e permite que os clientes consultem uma página pública e marquem sem criarem uma conta Silentra. A conta de cliente só é necessária para aceder às funcionalidades privadas do portal de cliente. Referência: README.md.
- **CONFIRMADO** — O website de produção documentado é https://barbers.silentra.me/. Não confundir com o website de marketing principal https://www.silentra.me/, que é outro projeto e não pertence ao âmbito deste repositório.
- **CONFIRMADO** — O produto é apresentado como uma plataforma de gestão, não como uma barbearia, loja de produtos de barbeiro ou marca de cosmética. O tagline aprovado é “BUILT FOR THE CRAFT.” Referência: docs/BRAND_GUIDELINES.md.
- **CONFIRMADO** — A experiência de utilizador suporta Português de Portugal (PT-PT) e inglês (EN). O texto português deve ser sempre PT-PT. Referências: README.md, docs/BRAND_GUIDELINES.md, app/locales/ e scripts/qa/i18n-contracts.mjs.

### 1.2 Âmbito funcional atual

- **CONFIRMADO** — Marcações públicas, página pública por barbearia, catálogo de serviços, seleção de profissional quando aplicável, disponibilidade, agenda, horários, pausas, dias encerrados, bloqueios, cancelamentos e reagendamentos.
- **CONFIRMADO** — Gestão de serviços, profissionais, equipa, clientes, histórico, contactos e notas; CRM avançado e segmentação sujeitos a plano/permissões.
- **CONFIRMADO** — Notificações internas, emails transacionais, lembretes, follow-ups e automações de email conforme o plano e a configuração.
- **CONFIRMADO** — Programa de fidelização, avaliações/reviews, estatísticas e relatórios.
- **CONFIRMADO** — Módulos Enterprise para multi-localização, POS, stock/inventário, comissões, relatórios empresariais, landing pages e lista de espera.
- **CONFIRMADO** — Portal de cliente privado em /my-bookings, com identidade de cliente distinta da autenticação profissional; a experiência foi dividida em páginas/separadores próprios no commit 9ae4f4ac1fe5537add4edfcf9685435464427d67, em 31-12-2026.
- **POR VALIDAR** — A disponibilidade comercial exata de cada funcionalidade, limites por cliente e eventuais overrides deve ser confirmada na configuração atual dos perfis de plano em Supabase/Silentra Admin. O código contém uma matriz por defeito, mas a aplicação pode resolver features e limites por configuração persistida.

### 1.3 Fora do âmbito

- **CONFIRMADO** — O website principal Silentra não deve ser alterado como parte deste produto sem pedido explícito. O repositório e o domínio Barbers são independentes.
- **CONFIRMADO** — Faturação fiscal portuguesa, contabilidade oficial e emissão de documentos fiscais não devem ser inferidas a partir dos registos de POS, receitas ou pagamentos internos. Os valores do produto são indicadores operacionais e não substituem o sistema fiscal do comerciante. Referência: docs/architecture/enterprise-booking-platform.md.
- **POR VALIDAR** — Qualquer nova capacidade que produza recibos, faturas, documentos imprimíveis ou documentos fiscais para o cliente exige primeiro classificação fiscal e decisão explícita; não adicionar isso como detalhe de UI.

---

## 2. Regras de negócio e decisões confirmadas

### 2.1 Planos e limites

A matriz de código está em lib/billing/plan-features.ts. O runtime também consulta perfis configuráveis em Supabase através de lib/billing/runtime-plan-features.ts e do RPC platform_plan_has_feature.

| Plano | Features base no código | Limites por defeito no código |
|---|---|---|
| Free | Agenda, marcações, clientes/serviços, reservas online, página/QR, dashboard básico, receita/histórico/notificações básicos e gestão de equipa | 1 profissional; 1 localização |
| Pro | Tudo de Free + CRM/analytics avançados, lembretes e follow-ups, campanhas de email, segmentos, loyalty, relatórios/notificações avançados, diretório e pré-pagamento MB WAY | 5 profissionais; 1 localização |
| Enterprise | Tudo de Pro + multi-localização, dashboard global, permissões avançadas, comissões, inventário, POS, relatórios Enterprise, landing page, custom website e waitlist | Profissionais e localizações sem limite definido no código por defeito |

- **CONFIRMADO** — As features acima são os defaults de código, não garantias contratuais para todas as contas. platform_plan_profile_features e platform_plan_profile_limits podem alterar o conjunto de features/limites servido em runtime. Nunca confiar no plano enviado pelo browser.
- **CONFIRMADO** — A matriz do Free inclui a capacidade interna team_management, mas o limite por defeito é um único profissional. Portanto, não interpretar a presença dessa feature como autorização para adicionar vários profissionais numa conta Free.
- **CONFIRMADO** — O Enterprise herda as features Pro e Free na matriz de código.
- **POR VALIDAR** — Confirmar no ambiente de produção os perfis ativos, quotas aplicadas, exceções administrativas e valores comerciais atuais antes de comunicar preços ou limites como oferta pública.
- **HISTÓRICO / POR VALIDAR** — Conversas anteriores referiram valores de preço e ofertas diferentes para Pro, Enterprise e website próprio. O código ainda contém texto legado de ativação de custom website por 50 €, mas a existência dessa string não prova o preço comercial atual. Usar o catálogo aprovado em produção e os valores/contratos configurados no billing; não reintroduzir preços antigos sem confirmação.

### 2.2 Reserva pública e disponibilidade

- **CONFIRMADO** — O cliente pode marcar através da página pública sem criar conta. O servidor valida tenant, localização, serviço, profissional, horário e disponibilidade; o browser não é fonte de verdade para reservar um horário.
- **CONFIRMADO** — A base de dados é a fonte de verdade para conflitos e disponibilidade. A operação final de criação de reserva usa RPC atómica; a interface apresenta apenas uma pré-visualização e deve voltar a consultar a disponibilidade.
- **CONFIRMADO** — A arquitetura multi-localização usa barbershops como raiz do tenant e locations como unidades filhas. A marcação deve validar que serviço, profissional, localização e barbearia pertencem ao mesmo contexto.
- **CONFIRMADO** — As horas de cada localização devem ser interpretadas no timezone IANA configurado na localização; não assumir Europe/Lisbon para todas as localizações.
- **HISTÓRICO** — A opção de convidado/serviço adicional apresentada anteriormente como “Tens um convidado?” foi posteriormente retirada do âmbito. Não a voltar a introduzir sem decisão explícita.
- **POR VALIDAR** — A implementação atual de seleção de múltiplos serviços, quantidades e bundles deve ser confirmada diretamente no booking drawer e nos RPCs antes de assumir que todos os cenários inicialmente discutidos estão disponíveis em produção. A intenção de produto existiu, mas esta documentação não a promove a funcionalidade confirmada sem essa verificação.

### 2.3 Horário especial

- **CONFIRMADO** — Horário Especial permite ao cliente pedir uma marcação fora do horário normal; a barbearia decide se aceita ou recusa. É independente da reserva normal e a exceção só é efetivada depois de aprovação.
- **CONFIRMADO** — A funcionalidade está desligada por defeito através de allow_special_hour_requests = false. O E2E scripts/e2e/booking-tenant-isolation.mjs verifica esse default.
- **CONFIRMADO** — Um pedido pendente expira exatamente duas horas depois de criado. A migration 20261230172000_special_hour_requests.sql impõe essa regra por constraint.
- **CONFIRMADO** — Ao aceitar, é enviado um link/token de confirmação de utilização única com validade documentada de 24 horas. A confirmação volta a validar disponibilidade e conflito de agenda dentro de uma transação e cria a marcação; a aprovação não reserva por si só um slot indefinidamente.
- **CONFIRMADO** — A confirmação de horário especial é uma exceção controlada à validação do horário normal; não contornar create_booking_atomic nem os mecanismos de concorrência em outras operações.
- **POR VALIDAR** — Confirmar no Supabase de produção que as migrations estão aplicadas, que o job de expiração está ativo e que os emails de decisão/confirmação são entregues.

Referências: supabase/migrations/20261230172000_special_hour_requests.sql; supabase/migrations/20261230190000_special_hour_confirmation.sql; supabase/migrations/20261230231344_grant_special_hour_requests_column_read.sql; app/api/dashboard/special-hour-requests/route.ts; vercel.json.

### 2.4 Pré-pagamento MB WAY de marcações

- **CONFIRMADO** — MB WAY é um fluxo de pré-pagamento manual da marcação e não é o mesmo sistema que a subscrição Stripe da barbearia.
- **CONFIRMADO** — A configuração pertence à barbearia e está desligada por defeito (mbway_enabled false). A ativação está condicionada a Pro/Enterprise e a validação de dados de contacto.
- **CONFIRMADO** — O cliente recebe instruções, comunica que fez o pagamento e o profissional/barbeiro responsável tem de validar manualmente no dashboard. O email ao profissional serve para avisar que o cliente reportou o pagamento e que é necessária validação; não confirma nem valida automaticamente o pagamento.
- **CONFIRMADO** — O estado financeiro da marcação fica separado do estado normal da marcação; existem valores para montante, expiração e revisão. O fluxo prevê aceitar/confirmar, rejeitar e expirar.
- **CONFIRMADO** — A expiração automática é despachada pelo Supabase Cron para o worker HTTP autenticado. A migration 20261231151531_fix_mbway_expiry_worker_duplicate_rpc.sql remove a execução duplicada da mesma lógica de expiração em paralelo com o worker.
- **POR VALIDAR** — Confirmar se MB WAY está ativado por alguma barbearia em produção, estado dos números configurados e execução real do worker/job; o valor default false não prova que todas as contas estão desligadas.
- **CONFIRMADO** — Cliques/repetições na ação de reportar pagamento não devem produzir notificações duplicadas; preservar idempotência e o estado de revisão manual.

Referências: supabase/migrations/20261031112123_manual_mbway_prepayment.sql; commits e3c639843845c12a8bd4c6560e2aecc56cf9c9dd e 25c2a4a60df3ea93ee00e87f33fccf1a995cdb79; supabase/migrations/20261231151531_fix_mbway_expiry_worker_duplicate_rpc.sql.

### 2.5 Autenticação de profissionais e clientes

- **CONFIRMADO** — /registro é o fluxo de criação de conta profissional e cria a identidade/perfil diretamente com role owner. Não deve criar primeiro uma conta client e convertê-la mais tarde.
- **CONFIRMADO** — /my-bookings é o fluxo de identidade do cliente, baseado em email OTP/magic link. Não deve funcionar como uma segunda porta de login profissional.
- **CONFIRMADO** — Convites de equipa devem atribuir o papel profissional apropriado na criação da identidade; não criar primeiro um client.
- **CONFIRMADO** — O servidor cria um intent de criação de conta de utilização única, guarda apenas o hash e o trigger de auth.users consome o intent antes da criação da identidade. O papel inicial não é aceite a partir de metadata controlada pelo utilizador.
- **CONFIRMADO** — O identificador original do perfil CRM do cliente deve manter-se estável; a identidade Supabase Auth liga-se através de auth_user_id. Não assumir que um email igual prova a propriedade de um perfil histórico.
- **CONFIRMADO** — A mudança de email de cliente mantém os emails anteriormente verificados associados à mesma identidade para preservar o histórico. Um email anterior não pode ser reclamado por outra identidade.

Referências: app/api/auth/register/route.ts; app/api/customer-portal/request-code/route.ts; lib/auth/account-creation-intent.ts; supabase/migrations/20261231020000_enforce_auth_account_creation_intents.sql; supabase/migrations/20261129231000_customer_auth_identity_and_portal_sessions.sql; docs/runbooks/customer-auth-identity-rollback.md.

### 2.6 Promoções e trials

- **CONFIRMADO** — TRIALPRO foi alterado para 14 dias de Pro para novos clientes elegíveis. A migration 20261228202545_trialpro_14_day_duration.sql aplica a duração na ativação manual e lib/stripe/constants.ts define TRIAL_PERIOD_DAYS = 14.
- **HISTÓRICO** — A oferta antiga de TRIALPRO de um mês foi substituída. Não usar migrations ou copy antigas de um mês como regra atual.
- **CONFIRMADO** — Existe uma campanha NEW2027 para Pro mensal, em Europe/Lisbon, de 1 a 15 de janeiro de 2027 inclusive, com preço promocional configurado de 4,95 €/mês durante três ciclos pagos e preço normal configurado de 9,90 €/mês depois. Exige o código NEW2027 e é uma campanha para billing manual; a implementação não cria cupão Stripe para esta campanha.
- **CONFIRMADO** — A campanha NEW2027 tem um interruptor controlado pelo Silentra Admin, guardado em platform_settings. Se a configuração não puder ser lida, o código falha fechado e considera a campanha desativada.
- **POR VALIDAR** — O estado atual do interruptor NEW2027 em produção não foi consultado nesta auditoria. Em 31-12-2026 a janela ainda está agendada para começar no dia seguinte; não assumir que está ativada.
- **CONFIRMADO** — A elegibilidade de TRIALPRO verifica histórico de subscrições, billing accounts, customers e atribuições anteriores, tanto no serviço como na transação de ativação.
- **POR VALIDAR** — O banner público components/hero/pro-trial-banner.tsx ainda anuncia “1 mês”, enquanto components/billing/ProTrialNotice.tsx e a lógica atual indicam 14 dias. A copy pública antiga contradiz a regra atual; corrigir em tarefa separada depois de confirmar a campanha que deve ser comunicada.

Referências: lib/stripe/constants.ts; lib/billing/new-year-2027-campaign.ts; services/billing/new-year-2027-campaign.service.ts; app/api/silentra-admin/new-year-2027-campaign/route.ts; app/api/stripe/trial-eligibility/route.ts; scripts/qa/new-year-2027-campaign.ts; migrations 20261228202545_trialpro_14_day_duration.sql, 20261227120000_new_year_2027_manual_campaign.sql e 20261228160000_new_year_2027_required_promotion_code.sql.

---

## 3. Funcionalidades implementadas, incompletas, planeadas e removidas

### 3.1 Implementadas no branch main

- **CONFIRMADO** — Agenda e marcações: criação pública, criação interna, consulta, atualização, cancelamento e reagendamento, com controlos de conflitos e isolamento por tenant.
- **CONFIRMADO** — Horários de funcionamento, pausas, horários semanais, dias encerrados, bloqueios, aviso mínimo para marcação e configuração de confirmação/conclusão automática.
- **CONFIRMADO** — Catálogo de serviços e profissionais, associações profissional-serviço e contexto de localização.
- **CONFIRMADO** — CRM e portal de cliente com perfis, histórico, preferências e funcionalidades privadas.
- **CONFIRMADO** — Customer Hub com preferências/favoritos, páginas do portal, pontos/fidelização e fotos de referência privadas. Referência: migration 20261221193000_customer_portal_hub.sql.
- **CONFIRMADO** — Reviews verificadas por token associado a marcação concluída, com moderação, resposta do proprietário e associação ao profissional. Referências: supabase/migrations/20261221190000_reviews_management.sql e 20261221193000_customer_portal_hub.sql.
- **CONFIRMADO** — Loyalty, segmentos, tags, campanhas e automações de email; o consentimento e o opt-out por canal são tratados separadamente.
- **CONFIRMADO** — Notificações persistentes no dashboard, com destinatários e permissões reavaliados e separação face aos canais de entrega.
- **CONFIRMADO** — Web Push para staff e clientes com subscrição explícita; calendário iCalendar privado e revogável para clientes. Referência: docs/WEB_PUSH.md.
- **CONFIRMADO** — POS, transações, linhas, produtos, stock, movimentos e módulos Enterprise de inventário/comissões.
- **CONFIRMADO** — Multi-localização para Enterprise, com contexto de location nas APIs e nas operações de reserva. A migration 20261208240000_location_booking_availability.sql é descrita em docs/architecture/enterprise-booking-platform.md.
- **CONFIRMADO** — Suporte privado entre proprietários e equipa Silentra, com outbox de email e prioridade derivada do plano. Referência: docs/SUPPORT_CHAT.md.
- **CONFIRMADO** — Changelog da plataforma com importação idempotente por merge SHA e revisão antes de publicação. Referência: docs/CRON.md e AGENTS.md.
- **CONFIRMADO** — Health checks da aplicação e da base de dados. O endpoint da base de dados utiliza a RPC server-only silenciosa silentra_database_health_check, que não lê linhas de negócio. Referência: app/api/health/route.ts, app/api/health/database/route.ts e migration 20261231151527_active_cpu_optimizations.sql.
- **CONFIRMADO** — Otimização de concorrência na geração de relatórios de período, usando leases/locks por tenant e período. Referência: migration 20261231151527_active_cpu_optimizations.sql e commit 082890d77319af66dbfffe3de224b08b2eaf73e3.

### 3.2 Implementadas parcialmente / prontas para validação adicional

- **EM ABERTO** — Integração de booking em websites externos para Enterprise. A base inclui booking_integrations, origens permitidas, location scoping, loader e iframe cross-origin, endpoints versionados e idempotência. Ainda é necessário validar a gestão completa no dashboard, aplicação integral do tema, CSP/CORS/Origin em browsers reais, testes E2E de origem válida/inválida, integração desativada, localização cruzada e validação em staging. Não instalar o snippet em websites reais até esses gates passarem.
- **POR VALIDAR** — O código de embed e API externa aparece em main, mas o estado de ativação e das migrations no ambiente de produção não foi confirmado.
- **EM ABERTO** — Estratégia operacional compatível com o plano atual para executar o worker HTTP de automações booking_completed. docs/CRON.md indica que a conclusão automática PostgreSQL está agendada, mas o dispatch do worker de automações concluídas ainda requer estratégia de execução compatível antes de ser considerado ativo.
- **POR VALIDAR** — Os testes E2E reais de vários fluxos, contra um Supabase descartável e staging, não são substituídos por scripts QA estáticos nem por green CI isolada.

Referências: docs/architecture/enterprise-website-booking-integration-audit.md; docs/architecture/enterprise-booking-platform.md; supabase/migrations/20261212100000_enterprise_booking_integrations.sql; supabase/migrations/20261213181000_enterprise_booking_idempotency.sql; app/api/enterprise/booking-integrations/route.ts; app/api/v1/booking-integrations/; public/embed/v1.js.

### 3.3 Em curso em PRs, não lançadas

- **EM ABERTO** — Twilio para WhatsApp e SMS está numa PR aberta #786, com kill switch desligado por defeito. A PR descreve adaptador central, templates PT/EN, callbacks, consentimento e fallback, mas não está integrada em main; não anunciar nem ativar como funcionalidade lançada. A ativação depende de saldo, remetentes verificados, templates aprovados e aprovação humana.
- **EM ABERTO** — Migração de Vercel para Cloudflare Workers está na PR draft #784. O Worker remoto continua documentado como placeholder; não é runtime de produção.
- **EM ABERTO** — Teste E2E para provisionamento ambíguo de perfis Silentra Admin na PR #800.
- **EM ABERTO** — Correção fail-open do estado de manutenção da homepage está duplicada em PRs #792, #796 e #799. Consolidar e escolher uma única implementação autoritativa antes de integrar.
- **POR VALIDAR** — Os estados de CI e revisão de todos os PRs mudam; voltar a consultar o GitHub antes de continuar o trabalho.

### 3.4 Planeadas / propostas que não devem ser tratadas como compromisso atual

- **EM ABERTO** — Completar o booking embed Enterprise e publicar um contrato de integração estável após cumprir os gates de segurança.
- **EM ABERTO** — Terminar baseline/reconstrução determinística do schema Supabase a partir de um dump remoto real e validado.
- **EM ABERTO** — Confirmar testes automatizados para billing Stripe com test clocks/CLI e webhooks fora de ordem.
- **EM ABERTO** — Gerar e manter tipos TypeScript a partir do schema Supabase; o relatório de billing indica que não existe atualmente um ficheiro de tipos gerados completo.
- **EM ABERTO** — Testar restore de backups/PITR e aprovar RPO/RTO reais.
- **EM ABERTO** — Concluir auditorias de permissões e scope de localização em todos os módulos Enterprise.
- **EM ABERTO** — Rever necessidades futuras de inbox/outbox persistente para side effects de webhooks Stripe que ultrapassem a atualização do read model.
- **EM ABERTO** — Fazer revisão jurídica final de RGPD, termos, política de privacidade, retenção, eliminação/exportação e lista de subprocessadores.

### 3.5 Removidas, substituídas ou não adotadas

- **HISTÓRICO** — Better Auth foi considerado numa discussão de autenticação e existiu trabalho/proposta relacionado. A conversa posterior pediu a remoção do PR Better Auth. O main atual não inclui a dependência Better Auth e usa Supabase Auth; não ressuscitar a migração sem nova decisão humana. O estado atual do main prevalece.
- **HISTÓRICO** — A opção de convidado “Tens um convidado?” foi retirada do fluxo. Não reintroduzir.
- **HISTÓRICO** — A oferta TRIALPRO de um mês foi substituída por 14 dias.
- **HISTÓRICO** — O cron de expiração de pré-pagamentos MB WAY foi ajustado para um único dispatch autenticado pelo Supabase Cron, evitando chamar a mesma função de expiração duas vezes.
- **HISTÓRICO** — A implementação de billing duplicada em lib/stripe foi consolidada atrás de services/billing e BillingService; seguir os serviços atuais em vez de reativar caminhos antigos. Referência: docs/billing-review-report.md.
- **HISTÓRICO** — Propostas anteriores de publicar uma API genérica de escrita para booking de terceiros foram adiadas. A decisão técnica atual de V1 é loader JavaScript + iframe cross-origin; não expor Supabase/PostgREST diretamente. Referência: docs/architecture/enterprise-website-booking-integration-audit.md.
- **HISTÓRICO** — A prova pública de parceria/cliente “GBGB BARBERSHOP” foi corrigida no commit cc6d4fbc31cd7057fc10cfb107b01cc796864a1a para a referência real “AGENDA DO VICTOR”. Não ressuscitar claims ou provas sociais que não estejam verificadas.

---

## 4. Arquitetura técnica real, versões e estrutura do repositório

### 4.1 Stack observada em main

- **CONFIRMADO** — Next.js 16.5.3 (App Router), React 19.3.1, TypeScript, Tailwind CSS 4 e shadcn/ui.
- **CONFIRMADO** — Supabase JS 2.121.0-range e @supabase/ssr 0.12.7-range para Auth, PostgreSQL, Storage e Realtime.
- **CONFIRMADO** — Stripe SDK 23.4.0-range; versão da API Stripe definida em lib/stripe/constants.ts como 2026-12-16.endive.
- **CONFIRMADO** — Resend para email transacional; Sentry 11.29.0-range; PostHog JS 1.467.13.
- **CONFIRMADO** — Ferramentas de UI incluem Geist, Tailwind, shadcn, Radix/Base UI, Lucide/Tabler; visualizações usam Recharts; mapas usam Leaflet/React Leaflet.
- **CONFIRMADO** — packageManager no package.json é pnpm 12.29.0.
- **POR VALIDAR** — docs/DEVELOPMENT.md ainda indica Node.js 22 e pnpm 12.10.1, enquanto .github/workflows/ci.yml usa Node 24 e pnpm 12.29.0. A CI e o package.json são evidência operacional mais recente, mas o runtime local suportado deve ser confirmado e a documentação desatualizada deve ser corrigida separadamente.
- **CONFIRMADO** — Build executa typecheck antes de next build e utiliza webpack; o modo de desenvolvimento também usa webpack. Referência: package.json.

### 4.2 Organização principal

- **CONFIRMADO** — app/ contém páginas App Router e route handlers por domínio.
- **CONFIRMADO** — components/ contém UI partilhada, páginas/áreas compostas e componentes do cliente.
- **CONFIRMADO** — lib/ contém clientes e helpers de Supabase, auth, billing, segurança, observabilidade, realtime, notificações e utilitários.
- **CONFIRMADO** — services/ contém serviços de domínio, incluindo billing.
- **CONFIRMADO** — supabase/migrations/ contém alterações incrementais do schema, funções, policies, triggers e jobs. supabase/config.toml contém a configuração local da CLI.
- **CONFIRMADO** — scripts/qa/ contém os contratos de QA estáticos/automatizados; scripts/e2e/ contém percursos E2E isolados; .github/workflows/ contém CI.
- **CONFIRMADO** — docs/ contém regras de agentes, identidade de marca, design system, desenvolvimento, deployment, cron, operações de produção, arquitetura, billing, Push e runbooks.
- **CONFIRMADO** — public/ contém assets públicos, manifest/PWA, sitemap/LLM material e o loader do booking embed.
- **POR VALIDAR** — O número exato de páginas, rotas API e módulos evolui frequentemente; não usar contagens antigas guardadas em conversas como métricas atuais do repositório.

### 4.3 Padrão arquitetural

- **CONFIRMADO** — A API autentica, valida e normaliza inputs; os serviços de domínio orquestram providers e persistência; PostgreSQL/RPC é usado para operações transacionais e concorrentes.
- **CONFIRMADO** — Os handlers mutáveis devem validar allowlist de campos, tamanho/Content-Type, origem quando aplicável, tenant, ownership e permissões do lado do servidor.
- **CONFIRMADO** — Operações críticas, como criar marcação, efetuar transações POS, resgatar promoções e confirmar pedidos de horário especial, não devem depender apenas de validação client-side.
- **CONFIRMADO** — Usar o service role apenas em código server-side depois da autorização explícita. Não expor chaves de service role no browser.
- **POR VALIDAR** — Algumas rotas declaram runtime Node.js explicitamente devido a SDKs/crypto; não assumir que toda a aplicação é compatível com Edge/Workers sem a suite de compatibilidade da migração Cloudflare.

---

## 5. Autenticação, autorização, roles e permissões

### 5.1 Provider e sessões

- **CONFIRMADO** — O provider implementado em main é Supabase Auth, com sessões server/browser através de Supabase SSR. Better Auth não é a implementação atual.
- **CONFIRMADO** — Registo profissional em app/api/auth/register/route.ts usa validação de email, password policy, rate limiting, hCaptcha e intent de criação de role owner.
- **CONFIRMADO** — Portal de cliente usa OTP/magic link de email em app/api/customer-portal/request-code/route.ts, com envio via Resend, cooldown/rate limiting e resposta genérica para reduzir enumeração de contas.
- **CONFIRMADO** — A sessão do portal associa a autenticação verificada ao perfil CRM sem alterar os IDs históricos. As sessões antigas sem identidade Auth associada não devem ser automaticamente promovidas como sessões válidas.
- **CONFIRMADO** — MFA/assurance é considerado no portal: booking_portal_sessions guarda auth_assurance_level e a política documentada rejeita sessões AAL1 quando a conta tem fator MFA verificado.
- **POR VALIDAR** — Configuração efetiva de MFA, email confirmation, SMTP/Resend e redirect URLs em produção/preview deve ser confirmada no dashboard Supabase e provider.

### 5.2 Roles canónicos

- **CONFIRMADO** — Roles documentados/canónicos: owner, admin, manager, barber, receptionist, staff e client. Referências: docs/database-rebuild.md; docs/database-refactor.md; migrations de normalização de roles.
- **CONFIRMADO** — owner é o proprietário da barbearia; admin tem permissões de administração; manager/barber/receptionist/staff têm acessos definidos pelo role e permissões granulares; client pertence ao portal de cliente.
- **CONFIRMADO** — Silentra Platform Admin é uma autorização separada, resolvida por allowlist de identidade estável, através de requirePlatformAdmin(). Não confundir o admin da plataforma com role admin de uma barbearia.
- **CONFIRMADO** — As permissões de equipa incluem chaves funcionais e podem ser persistidas no modelo de staff permissions/permissions JSON; os endpoints têm de reavaliar as permissões no servidor.
- **POR VALIDAR** — Confirmar a matriz exata de cada role e as permissões JSON atuais antes de alterar navegação, ações ou acesso a dados. O nome da role, por si só, não prova autorização para toda a área.

### 5.3 Criação e associação de contas

- **CONFIRMADO** — supabase/migrations/20261231020000_enforce_auth_account_creation_intents.sql cria grants de uma utilização, guarda apenas hash e consome o token no trigger BEFORE INSERT de auth.users. O papel não pode ser selecionado diretamente por metadata manipulável.
- **CONFIRMADO** — O trigger handle_new_user cria o perfil public.users apenas com o papel validado pelo intent.
- **CONFIRMADO** — O registo profissional não passa por client; o portal de cliente só opera sobre identidade de cliente e não emite OTP a perfis profissionais.
- **CONFIRMADO** — Convites profissionais devem criar a role final autorizada, sem criar um perfil intermédio client.
- **CONFIRMADO** — complete_barbershop_onboarding liga o owner à barbearia apenas quando barbershops.created_by corresponde a auth.uid(); a alteração normal de barbershop_id/role através do cliente é bloqueada.
- **POR VALIDAR** — O PR #800 cobre um caso de provisionamento ambíguo de perfis Platform Admin; validar o resultado E2E e a consolidação do caso antes de assumir que esse caso está resolvido em produção.

### 5.4 Isolamento e segurança

- **CONFIRMADO** — RLS é obrigatória e a autorização por tenant depende do perfil autenticado e do barbershop_id resolvido no servidor/base de dados.
- **CONFIRMADO** — Helpers privados como private.has_barbershop_permission e private.user_has_barbershop_permission são usados para autorização e notificações; tópicos Realtime não substituem autorização.
- **CONFIRMADO** — Não confiar em IDs de tenant, role, plano ou ownership enviados pelo browser.
- **CONFIRMADO** — Nunca contornar uma falha de RLS removendo policies ou concedendo acesso global; corrigir o helper/policy e adicionar teste negativo A→B.
- **POR VALIDAR** — Auditoria integral de todas as funções SECURITY DEFINER e policies da história completa de migrations continua a ser necessária. Um teste QA estático não demonstra o estado efetivo do Postgres remoto.

---

## 6. Base de dados, relações, RLS, triggers e migrations

### 6.1 Entidades principais observadas

A lista abaixo é uma orientação para navegar no domínio, não um inventário completo garantido do schema remoto.

- **CONFIRMADO** — Tenancy/perfis: barbershops (raiz do tenant), shops (perfil público/marketplace ligado à barbearia), users (perfil interno/CRM), professionals, staff_permissions e barbershop_invite_codes.
- **CONFIRMADO** — Booking: appointments, services, professionals, schedule_blocks e estruturas relacionadas com horários, atribuições de serviços e disponibilidade.
- **CONFIRMADO** — Localizações: locations, location_members, relações de localização-profissional/serviço, regras de marcação por localização e timezone próprio.
- **CONFIRMADO** — Billing: subscriptions, subscription_requests, barbershop_billing_accounts, customers, atribuições de planos e tabelas de configuração/perfis de plano.
- **CONFIRMADO** — Cliente: booking_portal_sessions, customer_account_emails, customer_portal_profiles, customer_reference_photos e relações da identidade Auth com o perfil CRM.
- **CONFIRMADO** — Notifications/automations: dashboard_notifications, notification_subscriptions, customer_notification_subscriptions, filas/outboxes de lembretes, marketing e notificações; tabelas de regras e execuções de automação.
- **CONFIRMADO** — Enterprise: booking_integrations, booking_integration_idempotency, booking_integration_events, booking_waitlist, POS transactions/items, inventory products/movements, comissões, relatórios e localização.
- **CONFIRMADO** — Outros domínios: loyalty_accounts, loyalty_rewards, loyalty_redemptions, loyalty_transactions, reviews, review_submission_tokens, audit_logs e suporte.
- **POR VALIDAR** — A existência, nomes, colunas, constraints e relações exatas têm de ser obtidos do schema remoto atual e da migration history do ambiente alvo antes de uma migration destrutiva ou de uma refatoração ampla.

### 6.2 Relações e fronteiras de tenant

- **CONFIRMADO** — barbershops é a raiz de tenant usada para billing e autorização; locations pertence a uma barbearia através de parent_barbershop_id.
- **CONFIRMADO** — shops é a representação pública associada à barbearia. Integrações de booking usam FK composta (barbershop_id, shop_id) para impedir associação de um perfil público a outro tenant.
- **CONFIRMADO** — appointments tem contexto de barbershop, service, professional, client e, quando aplicável, location. As referências devem ser revalidadas dentro da operação transacional.
- **CONFIRMADO** — O ID do perfil CRM do cliente não deve ser substituído pelo ID Auth. A ligação é através de auth_user_id e aliases de email verificado.
- **CONFIRMADO** — Operações POS podem referenciar barbearia, localização, cliente e marcação; produtos e serviços têm de pertencer à mesma barbearia/contexto da transação.
- **POR VALIDAR** — Rever todas as FKs compostas e constraints tenant-aware no schema remoto atual, em especial os módulos antigos que foram evoluindo antes de existir contexto de localização.

### 6.3 RLS, policies e funções

- **CONFIRMADO** — RLS é parte da fronteira de segurança multi-tenant. Tabelas sensíveis de servidor usam RLS e revogam grants de anon/authenticated, ficando acessíveis através de rotas autenticadas e service_role.
- **CONFIRMADO** — Exemplos: auth_account_creation_intents, booking_integrations, booking_integration_idempotency/events, customer_account_emails, customer_reference_photos e special_hour_requests têm acesso direto limitado; o servidor medeia o fluxo.
- **CONFIRMADO** — Algumas tabelas permitem acesso autenticado muito limitado, como leitura do próprio registo ou atualização de read_at, sempre com policy específica.
- **CONFIRMADO** — Funções/RPCs críticas devem usar search_path fixo/seguro, validação de inputs, grants explícitos e funções SECURITY INVOKER sempre que possível; funções SECURITY DEFINER só quando necessário e com superfície mínima.
- **CONFIRMADO** — O realtime usa canais privados para dados de staff e invalidation payloads mínimos para disponibilidade pública; nunca difundir nomes, emails, telefones ou linhas completas de appointments. Referência: docs/architecture/realtime.md.
- **POR VALIDAR** — Não inferir que todas as tabelas novas têm policy correta apenas por ver RLS numa migration. Confirmar grants, policies e comportamento como anon, authenticated e service_role no projeto de destino.

### 6.4 Migrations relevantes por fase

Referências principais (não é uma lista exaustiva):

| Data/período | Migration/documento | Âmbito |
|---|---|---|
| 2026-08 | 20260805000000_harden_billing.sql | Constraints, índices e RLS para billing |
| 2026-08 | 20260812… normalize_schema_roles_and_onboarding_rls.sql e 20260812170000_database_rls_canonicalization.sql | Roles canónicos, onboarding e RLS |
| 2026-08 | 20260827180000_schedule_booking_completion_with_pg_cron.sql | Conclusão automática de marcações |
| 2026-10 | 20261017115827_platform_support_chat.sql e 20261017130000_support_notify_every_message.sql | Suporte privado e notificações por mensagem |
| 2026-10 | 20261031112123_manual_mbway_prepayment.sql | Pré-pagamento MB WAY manual |
| 2026-11 | 20261123010746_manual_marketing_campaigns_and_preferences e 20261206202214_marketing_channel_preferences | Campanhas, quotas e consentimento por canal |
| 2026-11 | 20261129231000_customer_auth_identity_and_portal_sessions.sql | Identidade do cliente, aliases verificados e sessão de portal |
| 2026-11 | 20261129143000_broadcast_appointment_changes.sql | Realtime para alterações de marcações |
| 2026-12 | 20261208240000_location_booking_availability.sql | Disponibilidade e marcações por localização |
| 2026-12 | 20261210195500_realtime_public_availability_forward_fix.sql | Broadcast público mínimo para disponibilidade |
| 2026-12 | 20261212100000_enterprise_booking_integrations.sql e 20261213181000_enterprise_booking_idempotency.sql | Integrações externas e idempotência |
| 2026-12 | 20261221193000_customer_portal_hub.sql e 20261221190000_reviews_management.sql | Hub de cliente, fotos privadas e reviews |
| 2026-12 | 20261228202545_trialpro_14_day_duration.sql | TRIALPRO de 14 dias |
| 2026-12 | 20261230172000_special_hour_requests.sql e 20261230190000_special_hour_confirmation.sql | Horário Especial e confirmação atómica |
| 2026-12-31 | 20261231020000_enforce_auth_account_creation_intents.sql | Controlo seguro da role inicial de identidades Auth |
| 2026-12-31 | 20261231151527_active_cpu_optimizations.sql | Health RPC e leases para geração de relatórios |
| 2026-12-31 | 20261231151531_fix_mbway_expiry_worker_duplicate_rpc.sql | Um único dispatcher para expiração MB WAY |

### 6.5 Risco da baseline e do snapshot schema.sql

- **CONFIRMADO** — docs/database-rebuild.md e docs/database-refactor.md dizem que a pasta de migrations é incremental e não contém a migration inicial que cria todo o schema original. As migrations iniciais já pressupõem tabelas existentes.
- **CONFIRMADO** — Existe um ficheiro supabase/schema.sql no repositório, mas a inspeção do seu conteúdo mostra um snapshot de âmbito parcial/legado: contém 38 definições de tabela e objetos/policies antigas e não inclui vários domínios acrescentados por migrations recentes, como as novas estruturas do Customer Hub, account intents, Special Hours e booking integrations. Não tratar esse ficheiro como baseline completa atual.
- **POR VALIDAR** — A data/linhagem exata do snapshot supabase/schema.sql e a correspondência com o schema remoto de produção não estão confirmadas.
- **CONFIRMADO** — Não executar supabase db reset, drop schema public cascade, squash de migrations ou alterações destrutivas contra produção. Não editar migrations já aplicadas; criar migrations novas e forward-only.
- **EM ABERTO** — Fazer dump real do schema remoto, validar num projeto descartável, comparar tabelas, índices, constraints, funções, triggers, RLS, grants, Storage e extensões; só depois planear uma baseline canónica.
- **CONFIRMADO** — Para produção, verificar migration history e usar dry-run antes de supabase db push. O rollback da aplicação não reverte a migration SQL.

Referências: docs/database-rebuild.md; docs/database-refactor.md; docs/DEPLOYMENT.md; docs/PRODUCTION_OPERATIONS.md; supabase/schema.sql.

---

## 7. Reservas, pagamentos, subscrições, notificações e integrações

### 7.1 Booking engine e concorrência

- **CONFIRMADO** — A base de dados é a autoridade final para slots e prevenção de sobreposição. A UI não pode assegurar que uma vaga continua livre depois de ter sido mostrada.
- **CONFIRMADO** — As RPCs de booking normal e por localização fazem validação atómica de tenant, serviço, profissional, horário e conflito; manter a lógica partilhada e não criar uma segunda implementação paralela.
- **CONFIRMADO** — Os eventos Realtime são hints de invalidação, e o cliente volta a consultar dados autorizados. Não enviar rows completas de appointments para canais.
- **CONFIRMADO** — A lista de espera e a recuperação de slots fazem parte do âmbito Enterprise e devem respeitar a mesma validação tenant/location.
- **POR VALIDAR** — O teste de concorrência real no Supabase e a cobertura A→A/A→B devem ser executados contra staging/DB descartável antes de mudanças estruturais.

### 7.2 Billing de subscrições

- **CONFIRMADO** — Billing usa uma fronteira de aplicação centralizada em services/billing. BillingService coordena; SubscriptionService mantém o read model; route handlers autenticam e validam. Referência: docs/billing-review-report.md.
- **CONFIRMADO** — Stripe Checkout e Billing Portal são alojados pelo Stripe. Os price IDs aceites têm de estar configurados; não aceitar preço arbitrário do browser. URLs de retorno são limitadas à origem da aplicação.
- **CONFIRMADO** — O webhook tem de ser idempotente e lidar com eventos repetidos/fora de ordem. Eventos observados no código incluem checkout.session.completed, checkout.session.async_payment_succeeded/failed, customer.subscription.created/updated/deleted, invoice.paid e invoice.payment_failed.
- **CONFIRMADO** — O read model de subscrição é atualizado de forma idempotente por user_id; o plano efetivo deve ser resolvido no servidor e sujeito a overrides/features persistidos.
- **CONFIRMADO** — Enterprise é quote-based/manual para novas vendas, não exigindo price IDs Stripe Enterprise como condição para o fluxo comercial atual. O ficheiro .env.example contém variáveis opcionais de preço Enterprise; isso não significa que sejam obrigatórias ou usadas para o modelo de venda atual.
- **CONFIRMADO** — Também existe billing manual, com pedidos, revisão/ativação, promoções e avisos de expiração; não misturar o seu ciclo de vida com o webhook Stripe.
- **POR VALIDAR** — Confirmar no Stripe Dashboard os produtos/preços ativos, webhooks, Customer Portal, modo test/live e o PaymentModeService do ambiente alvo.
- **EM ABERTO** — Testes completos com Stripe CLI/test clocks e eventos fora de ordem/retries continuam recomendados em docs/billing-review-report.md.
- **EM ABERTO** — O relatório de billing recomenda uma inbox/outbox durável para efeitos secundários de webhooks que ultrapassem a atualização do read model.
- **POR VALIDAR** — O tratamento fiscal e a recolha de NIF/IVA não devem ser assumidos como resolvidos pelo Checkout. O relatório confirma que a recolha de tax ID foi removida do fluxo de Checkout e pede confirmação jurídica/fiscal em separado.

### 7.3 Pagamentos manuais

- **CONFIRMADO** — Pagamentos manuais de subscrição e MB WAY de marcação são processos distintos.
- **CONFIRMADO** — MB WAY reportado pelo cliente gera estado pendente de revisão humana e não uma confirmação automática de pagamento.
- **CONFIRMADO** — A documentação de MB WAY exige email separado para o profissional responsável, com dados relevantes da marcação e ligação ao dashboard; a notificação não valida o pagamento.
- **POR VALIDAR** — Confirmar estado do cron, prazos efetivos, templates, idempotência e entrega de email no ambiente de produção.

### 7.4 Email, Push, Realtime e automações

- **CONFIRMADO** — Resend é o provider de emails transacionais (auth/OTP, booking, lembretes, billing, suporte e notificações).
- **CONFIRMADO** — A aceitação do pedido pelo provider não é prova de entrega final. O estado accepted deve ser interpretado como aceitação técnica pelo provider.
- **CONFIRMADO** — Lembretes automáticos por email podem ocorrer 24 horas antes e, opcionalmente, 2 horas antes; a configuração é de Pro/Enterprise. Fila idempotente, cancelamento de eventos de marcações canceladas/reagendadas e retries são documentados em docs/CRON.md.
- **CONFIRMADO** — Web Push é standards-based; não exige provider pago nem Apple Developer Program. Em iPhone/iPad é necessário iOS/iPadOS compatível e instalar a web app no Home Screen; um separador Safari normal não recebe Push. Referência: docs/WEB_PUSH.md.
- **CONFIRMADO** — Subscrições staff e clientes são separadas. A subscrição de cliente é ligada ao email/identidade verificada no portal.
- **CONFIRMADO** — O cliente pode criar feed de calendário privado iCalendar para Apple Calendar/Google Calendar; o link é revogável e deve ser tratado como credencial.
- **CONFIRMADO** — Supabase Realtime é usado para atualizações do dashboard, disponibilidade pública (payload mínimo) e notifications privadas. PostgreSQL mantém-se fonte de verdade. Referência: docs/architecture/realtime.md.
- **EM ABERTO** — Worker booking_completed/outbox ainda precisa de uma estratégia de dispatch compatível com o plano de deployment, de acordo com docs/CRON.md.
- **POR VALIDAR** — Confirmar no provider e Supabase Vault se cada cron/job está ativo, sem duplicados, e se os secrets correspondentes estão alinhados; não basta ler o SQL de agendamento no Git.

### 7.5 Twilio, WhatsApp e SMS

- **CONFIRMADO** — O README atual diz que o envio automático de WhatsApp/SMS não está disponível na aplicação lançada.
- **EM ABERTO** — PR #786 prepara Twilio com templates WhatsApp Utility, SMS Pro, fallback controlado, callbacks idempotentes, consentimento por versão e kill switch. PR não integrada em main: não ativar, não anunciar e não remover o aviso atual de indisponibilidade até merge e validação.
- **POR VALIDAR** — A ativação futura requer saldo/provider, remetentes aprovados, templates WhatsApp aprovados, callbacks e configuração de produção. Marketing SMS permanece separado do consentimento transacional.

### 7.6 Integrações externas

- **CONFIRMADO** — Stripe, Supabase e Resend são dependências principais.
- **CONFIRMADO** — VAPID/Web Push é gerido pela própria aplicação.
- **CONFIRMADO** — O booking embed Enterprise segue decisão loader JavaScript + iframe cross-origin, com origens HTTPS exatas, sem wildcards e API externa versionada.
- **POR VALIDAR** — Mapbox/cartografia e outras integrações opcionais precisam de confirmação de variáveis e uso atual por ambiente.
- **EM ABERTO** — Não expor diretamente Supabase/PostgREST nem publicar uma API genérica de escrita para parceiros sem contrato, autenticação, rate limit, Origin, CORS, CSP e versionamento definidos.

---

## 8. Infraestrutura, ambientes, deployments e observabilidade

### 8.1 Estado de produção atual

- **CONFIRMADO** — A documentação atual do projeto aponta Vercel como plataforma de deployment e Supabase como backend PostgreSQL/Auth/Storage/Realtime. Referências: docs/DEPLOYMENT.md; README.md.
- **CONFIRMADO** — PR #784 declara expressamente que a Vercel continua a servir produção enquanto o Worker Cloudflare não for validado.
- **CONFIRMADO** — Na auditoria de 31-12-2026 incluída na PR #784, o Worker remoto ainda servia o placeholder “Hello world” e não executava a aplicação Next.js. O DNS barbers.silentra.me continuava na Vercel.
- **POR VALIDAR** — Não foi feita uma consulta ao painel Vercel/DNS durante esta tarefa. O estado externo atual deve ser revalidado antes de deployment/cutover.
- **POR VALIDAR** — vercel.json contém git.deploymentEnabled = false, enquanto a integração GitHub/Vercel deixou um comentário de Preview Ready na PR #810. Confirmar o significado e configuração efetiva no projeto Vercel antes de alterar o fluxo de deployment.
- **CONFIRMADO** — vercel.json fixa a região dub1 e define cron jobs diários para publish/import de changelog e relatórios Enterprise, bem como job de expiração Special Hour. O estado real dos jobs tem de ser confirmado no provider.
- **CONFIRMADO** — Vercel Hobby tem limitações para crons de alta frequência segundo docs/CRON.md; jobs frequentes foram movidos para Supabase Cron/pg_cron quando aplicável.
- **POR VALIDAR** — Confirmar quais dos jobs estão realmente configurados e ativos em Supabase Cron e Vercel, com URL/secret do Vault alinhados e sem duplicações.

### 8.2 Migração Cloudflare

- **EM ABERTO** — PR #784, branch migration/cloudflare-workers, é draft/WIP e não foi merged. Base/head registadas na PR; head em 49ad2b2e16d01e400eb3ac9aaae5b88edbbb5906.
- **CONFIRMADO** — A branch usa OpenNext para Next.js, Wrangler 4.177.0, Worker de staging isolado, cron wrapper, Sentry cron check-ins, Cloudflare Images e WebP sanitizer, mantendo Supabase como backend.
- **CONFIRMADO** — O PR documenta 37 bindings runtime do Worker como plain_text e zero secrets encriptados no momento da auditoria; alguns valores sensíveis tinham de ser migrados para Worker Secrets. Os secrets de Cloudflare Builds não são automaticamente disponibilizados ao runtime Worker.
- **CONFIRMADO** — O PR identifica CRON_SECRET e STRIPE_WEBHOOK_SECRET do Worker runtime como placeholders inválidos para produção. Também identifica LOYALTY_REDEMPTION_SECRET em falta na auditoria aos ambientes acessíveis; o valor ativo teria de ser recuperado da fonte original antes do cutover, nunca inventado ou regenerado sem plano.
- **CONFIRMADO** — O PR declara que o DNS ainda aponta para Vercel e que o comando de deploy continuava em dry-run. Não fazer deploy live, alterar DNS ou anexar o domínio até todos os gates estarem completos.
- **EM ABERTO** — Gates: CI/E2E/compatibilidade verdes; secrets convertidos para o tipo correto; placeholders removidos; secrets ativos recuperados; sessão Supabase, MFA, isolamento, uploads, Stripe webhooks, emails, PWA, crons e observabilidade testados em Workers; carga/custos/rollback validados.
- **POR VALIDAR** — O inventário remoto Cloudflare incluído na PR é um snapshot de 31-12-2026 e pode mudar; voltar a auditar o painel antes de tomar decisões.

Referência: PR #784 — https://github.com/martimfm1/silentra-for-barbers/pull/784.

### 8.3 Ambientes e variáveis

- **CONFIRMADO** — .env.example documenta a superfície de configuração para Supabase, hCaptcha, Stripe, billing manual, Resend, cron, rate limiting, loyalty, PostHog, Sentry, PWA/Web Push, Mapbox/cartografia e integrações opcionais.
- **CONFIRMADO** — Preview e Production devem usar credenciais e endpoints próprios; não partilhar chaves Stripe de test/live entre ambientes.
- **CONFIRMADO** — Nunca fazer commit de .env.local, secrets ou credenciais. Nunca usar NEXT_PUBLIC_ em secrets server-side.
- **POR VALIDAR** — Confirmar as variáveis obrigatórias por ambiente através do validador env-check/env-contract sem mostrar valores. Não copiar secrets do Vercel para Cloudflare via logs ou mensagens.
- **POR VALIDAR** — Alguns nomes de variáveis antigas/integrações sem referência no código foram identificados na PR #784 como candidatos a limpeza. Não apagar sem provar que não são utilizados em produção, workflows, Supabase Vault ou providers.

### 8.4 Observabilidade

- **CONFIRMADO** — Sentry está integrado em client, server e Edge instrumentation. As configurações de amostragem/redaction são mantidas em lib/observability/sentry.ts e sentry.*.config.ts.
- **CONFIRMADO** — PostHog usa host EU documentado no código/configuração, requer consentimento de analytics, tem autocapture desligado e mascara inputs/textos sensíveis. Tracking do browser deve respeitar cookie consent.
- **CONFIRMADO** — Os logs e erros devem omitir tokens, emails, telefones, bodies completos e detalhes sensíveis de providers; utilizar IDs de pedido/correlação e códigos de erro estáveis.
- **CONFIRMADO** — Health endpoints: /api/health e /api/health/database. O segundo chama RPC server-only e devolve estado genérico, sem linhas do negócio.
- **CONFIRMADO** — README documenta status.silentra.me como página pública de estado.
- **POR VALIDAR** — Confirmar no Sentry/PostHog/Phare o estado real dos projetos, alertas, owners e retenção. O código integrado não prova que existem alertas operacionais ativos.
- **POR VALIDAR** — O runbook diz que não existe evidência de restore testado nesta branch. Não declarar Disaster Recovery validado sem exercício real.
- **POR VALIDAR** — RPO 24h / RTO 4h em docs/PRODUCTION_OPERATIONS.md são objetivos provisórios sujeitos a aprovação, não SLAs ou garantias.

---

## 9. Design system, UX, acessibilidade e internacionalização

### 9.1 Identidade

- **CONFIRMADO** — docs/BRAND_GUIDELINES.md é a fonte canónica para a identidade de marca e docs/DESIGN_SYSTEM.md v1.0 é a referência operacional de UI.
- **CONFIRMADO** — Silentra for Barbers é uma expressão de produto da mesma família Silentra, não uma marca independente.
- **CONFIRMADO** — Preservar os assets de logótipo existentes, em particular public/logo.png quando aplicável. Não redesenhar, reinterpretar, gerar por IA ou substituir o logótipo.
- **CONFIRMADO** — Paleta oficial: background #09090B, surface #171719, surface-elevated #202023, texto #FFFFFF/#F5F5F5/#A1A1AA e acentos #10B981/#34D399. Não criar uma paleta própria para Barbers.
- **CONFIRMADO** — Geist é a tipografia primária. Apple é referência de qualidade/execução, não autorização para copiar layouts, assets, copy ou identidade Apple.

### 9.2 Princípios de interface

- **CONFIRMADO** — Estética minimalista, premium, editorial e tecnológica. Conteúdo antes da decoração, hierarquia forte, superfícies discretas, mobile-first e produto real em destaque.
- **CONFIRMADO** — Evitar gradientes decorativos, glow/neon, glassmorphism generalizado, sombras excessivas, cartões aninhados sem utilidade, ilustrações SaaS genéricas e mockups fictícios.
- **CONFIRMADO** — Verde é acento para ações/foco/seleção e estados positivos, não preenchimento indiscriminado.
- **CONFIRMADO** — Escala de espaçamento baseada em 4 px, com preferência por múltiplos de 8 px; botões/inputs cerca de 10 px de raio, cartões 16 px e modais/drawers 16–20 px.
- **CONFIRMADO** — Alvos de toque de pelo menos 44 × 44 px sempre que possível; inputs com labels visíveis e associadas, foco acessível e mensagens de erro acionáveis.
- **CONFIRMADO** — Nenhuma página deve criar scroll horizontal involuntário. Em mobile adaptar tabelas e grelhas em vez de comprimir o desktop.
- **CONFIRMADO** — Movimento funcional, curto (aprox. 100–500 ms), usando opacity/transform quando adequado e respeitando prefers-reduced-motion.
- **CONFIRMADO** — Liquid Glass só é aceite em superfícies de navegação/camadas temporárias quando acrescenta contexto, nunca como decoração em formulários e conteúdo.

### 9.3 Acessibilidade e QA visual

- **CONFIRMADO** — CI inclui contratos de Design System, motion, UX, overflow, botões, agenda/dialogs e acessibilidade de appointment/dialog.
- **CONFIRMADO** — Commits recentes acrescentaram correções de reduced-motion, labels compactas e variações de tabela/agenda. Referência: commit ebf8cbfbcd9902fcaf21ca67e08228fcfba50cd3, 31-12-2026.
- **POR VALIDAR** — Os contratos estáticos não substituem testes manuais de teclado, VoiceOver/NVDA, contraste e browsers reais, em desktop e mobile.
- **CONFIRMADO** — Não introduzir dependências UI ou sistemas de componentes novos sem primeiro inspecionar shadcn/UI e os componentes existentes.
- **CONFIRMADO** — Antes de alterações visuais, ler AGENTS.md, docs/BRAND_GUIDELINES.md e docs/DESIGN_SYSTEM.md.

### 9.4 Internacionalização

- **CONFIRMADO** — A plataforma tem PT-PT e EN; user-facing Portuguese deve ser PT-PT, nunca PT-BR.
- **CONFIRMADO** — Copy, estados, emails e campanhas devem respeitar o idioma da barbearia/cliente conforme a operação; não assumir sempre português.
- **CONFIRMADO** — Alterações à copy devem atualizar as duas línguas e os contratos scripts/qa/i18n-contracts.mjs e scripts/qa/ui-copy-audit.mjs quando aplicável.
- **POR VALIDAR** — Rever cobertura total de strings novas e templates externos antes de cada lançamento.

---

## 10. Testes, CI/CD, práticas Git e regras para produção

### 10.1 Comandos principais

- **CONFIRMADO** — Instalação reprodutível: pnpm install --frozen-lockfile.
- **CONFIRMADO** — Verificações base: pnpm typecheck; pnpm lint; pnpm build.
- **CONFIRMADO** — QA global: pnpm qa. O script atual agrega um número elevado de suites por domínio.
- **CONFIRMADO** — Smoke test: iniciar servidor com pnpm start e executar pnpm qa:smoke.
- **CONFIRMADO** — QA por domínio: pnpm qa:api, pnpm qa:plans, pnpm qa:security, pnpm qa:database-security, pnpm qa:manual-payments, pnpm qa:stripe-billing, pnpm qa:auth-account-state, pnpm qa:passkeys, pnpm qa:hcaptcha, pnpm qa:i18n, pnpm qa:observability, pnpm qa:performance, pnpm qa:enterprise-location-booking e outros definidos no package.json.
- **CONFIRMADO** — .github/workflows/ci.yml usa install frozen, lint, build/typecheck, contratos UX/accessibility, API/security, billing e regressões do produto, e smoke QA contra servidor local.
- **POR VALIDAR** — A CI do commit que se pretende alterar tem de ser reconsultada no GitHub; uma execução verde antiga não prova que o HEAD atual está verde.
- **CONFIRMADO** — scripts/qa contém verificações de contratos e não deve ser confundido com testes de integração de infraestrutura ou validação ao vivo de providers.
- **POR VALIDAR** — Executar E2E com Supabase descartável e staging para todos os fluxos sensíveis; não assumir que testes estáticos provam que RLS, triggers e providers estão configurados em produção.

### 10.2 Workflow Git

- **CONFIRMADO** — Criar branch a partir de main, implementar uma unidade de alteração, executar typecheck/lint/QA relevante, rever alterações sensíveis e abrir PR. Referência: docs/DEVELOPMENT.md.
- **CONFIRMADO** — Nunca reescrever migrations já aplicadas; acrescentar migration nova, forward-only, idempotente quando possível.
- **CONFIRMADO** — Títulos de PR seguem Conventional Commits com categoria feat/fix/improve/perf/security/announcement e scope quando útil.
- **CONFIRMADO** — Alterações só internas (documentação técnica, testes, CI, manutenção) devem usar [changelog:skip] no título ou label correspondente.
- **CONFIRMADO** — Changelog é agrupado por PR merged, não por commit. Importador é idempotente pelo merge SHA e cria drafts; não publica sozinho. Antes de publicar no Silentra Admin, rever benefício, PT-PT/EN, categoria e conteúdo interno.
- **CONFIRMADO** — Não declarar testes, deploys, migrations ou publicação concluídos sem evidência verificável. Referência: AGENTS.md.

### 10.3 Gates de produção

- **CONFIRMADO** — Antes de deployment: typecheck, lint, build e QA relevante; rever migrations, RLS, grants, RPCs, envs e providers.
- **CONFIRMADO** — Aplicar primeiro em staging com schema/migration history compatíveis; testar isolamento A→A/A→B, quotas Free/Pro/Enterprise, booking concorrente, login, onboarding, billing, webhooks e emails.
- **CONFIRMADO** — Depois de deploy: testar páginas públicas, booking, login, dashboard, billing, checkout, headers de segurança, logs e health endpoints.
- **CONFIRMADO** — Rollback da aplicação não reverte migrations SQL. Preferir migration corretiva forward-only; restore de backup exige plano aprovado e validação de integridade.
- **CONFIRMADO** — Nunca executar db reset, drop schema, modificar secrets ou DNS, fazer deploy live, ativar integrações pagas ou alterar billing sem pedido/aprovação explícita do responsável.
- **POR VALIDAR** — Configurar e testar backups, restore, alertas, RPO/RTO, runbooks e procedimentos de incidentes; os documentos ainda assinalam lacunas.

---

## 11. PRs, branches, tarefas abertas, incidentes e migrações em curso

### 11.1 Estado Git de referência

- **CONFIRMADO** — A auditoria consultou main até ao commit 082890d77319af66dbfffe3de224b08b2eaf73e3, merged em 31-12-2026 via PR #810.
- **CONFIRMADO** — PR #810, “perf: reduzir Active CPU em relatórios e monitorização”, está merged. Acrescentou health RPC read-only, lock leases para relatórios e correção do cron duplicado MB WAY.
- **CONFIRMADO** — PR #798, “Fix professional vs customer authentication separation”, está merged no commit 1485d4a81eb9646d74bf601390069236affa52b9 em 30-12-2026.
- **CONFIRMADO** — O commit 0bdcae873d157d04eb125ed09f315766c288b7a7, de 31-12-2026, implementa a atribuição de roles no momento da criação de identidade.
- **CONFIRMADO** — O commit 9ae4f4ac1fe5537add4edfcf9685435464427d67, de 31-12-2026, divide o portal do cliente em páginas próprias.
- **CONFIRMADO** — O commit 666920b5871f752bcc89a540729566c877e3f85a introduz o Design System; o commit 245ca336df734e40f5764d4c66dd80e98859e5b6 reforça as regras para agentes.
- **POR VALIDAR** — A lista de PRs/branches é um snapshot do momento da auditoria. Consultar GitHub antes de escolher uma branch de trabalho ou assumir que um PR ainda está aberto.

### 11.2 PRs abertos no snapshot

| PR | Estado observado | Objetivo / risco |
|---|---|---|
| #784 | Draft, WIP, migration/cloudflare-workers | Migração Cloudflare. Worker remoto placeholder; secrets/runtime e gates de compatibilidade não concluídos. Vercel mantém produção. |
| #786 | Aberta, [changelog:skip], Twilio desativado | Preparação WhatsApp/SMS. Não está integrada em main; kill switch false por defeito. |
| #792 | Aberta | F-007: homepage deve falhar aberta quando lookup de manutenção falha. |
| #796 | Aberta | Correção semelhante ao F-007, branch criada sobre SHA anterior. |
| #799 | Aberta | Correção semelhante ao F-007, criada sobre SHA mais recente do grupo. |
| #800 | Draft, aberta | E2E de provisionamento ambíguo de perfis Silentra Admin; dados sintéticos e cleanup. |

- **EM ABERTO** — Consolidar #792/#796/#799 numa correção única ou confirmar por que são necessárias abordagens distintas; evitar três PRs concorrentes para o mesmo finding.
- **EM ABERTO** — Fazer merge da Twilio apenas após revisão de consentimento, segurança, templates, saldo e decisão explícita de ativação.
- **EM ABERTO** — Não fazer cutover Cloudflare até todos os gates listados na secção 8.2 passarem.
- **EM ABERTO** — Confirmar resultado e merge do E2E #800.

Links:
- PR #784: https://github.com/martimfm1/silentra-for-barbers/pull/784
- PR #786: https://github.com/martimfm1/silentra-for-barbers/pull/786
- PR #792: https://github.com/martimfm1/silentra-for-barbers/pull/792
- PR #796: https://github.com/martimfm1/silentra-for-barbers/pull/796
- PR #799: https://github.com/martimfm1/silentra-for-barbers/pull/799
- PR #800: https://github.com/martimfm1/silentra-for-barbers/pull/800
- PR #810 merged: https://github.com/martimfm1/silentra-for-barbers/pull/810
- PR #798 merged: https://github.com/martimfm1/silentra-for-barbers/pull/798

### 11.3 Migrations e operações que precisam de confirmação

- **POR VALIDAR** — Confirmar no projeto Supabase real se migrations 20261231020000, 20261231151527 e 20261231151531 foram aplicadas e se a migration history coincide com main.
- **POR VALIDAR** — Confirmar jobs Supabase Cron/Vault para marketing, booking completion, booking outbox, lembretes, expiração de subscrições e pré-pagamentos MB WAY.
- **POR VALIDAR** — Confirmar o cron Vercel para publish/import do changelog, relatórios Enterprise e expiração Special Hour; confrontar o plano Vercel e frequência suportada.
- **POR VALIDAR** — Confirmar a migration history de staging e produção antes de qualquer db push.
- **EM ABERTO** — Preparar uma baseline baseada num dump atual de produção e validar num ambiente isolado.
- **POR VALIDAR** — Confirmar se a auditoria de segurança F-007 está encerrada depois de uma eventual integração de #799.

### 11.4 Incidentes e findings conhecidos

- **CONFIRMADO** — F-007 refere exceções/timeout inesperado no lookup de manutenção da homepage; o comportamento desejado é fail-open, só apresentando manutenção quando o control plane confirma explicitamente active=true.
- **CONFIRMADO** — A otimização #810 trata duas fontes de Active CPU: health probe que lia uma linha de negócio e geração concorrente de relatórios; substitui a leitura por RPC boolean e protege a geração por lock lease.
- **CONFIRMADO** — A mesma PR corrigiu duplicação de consulta à expiração MB WAY no cron e worker.
- **POR VALIDAR** — O estado de produção após estes fixes e eventuais alertas associados não foi consultado externamente nesta tarefa.

---

## 12. Decisões antigas entretanto revogadas e respetivas razões

| Decisão/abordagem antiga | Estado atual | Razão/evidência |
|---|---|---|
| Better Auth como alternativa ou substituto de Supabase Auth | **HISTÓRICO** | A conversa posterior pediu remoção do PR Better Auth; main atual usa Supabase Auth, @supabase/ssr e RPC/triggers Supabase para intents de role. |
| TRIALPRO de um mês | **HISTÓRICO** | Migration 20261228202545_trialpro_14_day_duration.sql define 14 dias; constants e notice atual também indicam 14 dias. |
| Perfil profissional criado inicialmente como client e convertido mais tarde | **HISTÓRICO** | É explicitamente proibido pelo fluxo atual. A role inicial é atribuída server-side no trigger Auth a partir de intent de uma utilização. |
| Portal de clientes partilhado com login profissional | **HISTÓRICO** | PR #798 separou os fluxos; /my-bookings usa OTP exclusivo de cliente. |
| Booking embed implementado como formulário duplicado no website do cliente ou API genérica aberta | **HISTÓRICO** | Decisão Enterprise V1 é loader + iframe cross-origin e API versionada, com origem exata e validação server-side. |
| Execução direta da expiração MB WAY e do worker no mesmo ciclo | **HISTÓRICO** | Migration 20261231151531 remove chamada duplicada e deixa o worker autenticado executar a rotina completa. |
| Vercel como destino futuro exclusivo | **HISTÓRICO / POR VALIDAR** | Existe migração Cloudflare em draft, mas a Vercel continua a servir produção no snapshot atual. A migração alvo não está concluída. |
| Envio automático WhatsApp/SMS considerado funcional | **HISTÓRICO / EM ABERTO** | README atual diz indisponível; Twilio existe em PR #786 aberta e desativada. |
| O snapshot supabase/schema.sql como baseline completa | **HISTÓRICO / POR VALIDAR** | Os docs de DB dizem que a história de migrations não contém a baseline original; o snapshot existente é parcial/antigo face aos domínios atuais. |
| Cron de alta frequência colocado na Vercel Hobby | **HISTÓRICO** | Os workers frequentes foram direcionados para Supabase Cron/pg_cron quando possível, para respeitar limitações de frequência. |

---

## 13. Problemas conhecidos, riscos, dívida técnica e próximas tarefas

### 13.1 Riscos P0/P1

- **POR VALIDAR — Cloudflare/secrets:** PR #784 regista secrets de runtime em plaintext, placeholders inválidos, falta de LOYALTY_REDEMPTION_SECRET no inventário acessível e diferença entre Builds vars e Worker runtime secrets. Não fazer cutover.
- **POR VALIDAR — Estado de produção:** confirmar domínio DNS, deployment ativo, SHA servido e configuração real Vercel. O ficheiro vercel.json desativa deployment Git, mas a integração Vercel reportou Preview Ready na PR #810.
- **POR VALIDAR — Schema:** confirmar migration history e schema remoto. O supabase/schema.sql existente não é baseline completa; migrations antigas pressupõem schema preexistente.
- **POR VALIDAR — Segurança multi-tenant:** fazer E2E real A→A/A→B e por localização, incluindo staff sem permissões, convites, clientes com emails antigos, notificações e serviços.
- **POR VALIDAR — Backups/restore:** runbook não tem evidência de restore testado. Confirmar backups/PITR, retenção e testar restore isolado.
- **POR VALIDAR — Billing:** confirmar eventos Stripe, Customer Portal, preços e modalidade ativa; não executar testes com live credentials sem procedimento aprovado.
- **POR VALIDAR — Legal/fiscal:** rever termos, política de privacidade, DPA, subprocessadores, retenção, pedidos de titulares, faturação e tratamento fiscal.

### 13.2 Dívida técnica

- **EM ABERTO** — Baseline/rebuild Supabase e schema types gerados.
- **EM ABERTO** — Integração de booking externa: concluir UI, theme, CSP/CORS/Origin e E2E.
- **EM ABERTO** — Outbox/worker para automações booking_completed.
- **EM ABERTO** — Stripe test clocks/CLI e cobertura dos casos de reentrega/ordenação.
- **EM ABERTO** — Rever funções SECURITY DEFINER antigas e normalizar search_path/grants.
- **EM ABERTO** — Rever endpoints públicos que ainda possam precisar de rate limiting, body validation e autorização transacional.
- **EM ABERTO** — Melhorar monitorização e alertas operacionais e validar quotas/custos Supabase Realtime e Vercel.
- **EM ABERTO** — Atualizar os docs DEVELOPMENT/PRODUCTION_READINESS que ainda contêm versões/checklists anteriores ao estado atual.
- **POR VALIDAR** — Resolver copy contraditória de TRIALPRO: um banner ainda diz 1 mês, enquanto a regra/copy atual é 14 dias.
- **POR VALIDAR** — Verificar o estado real da campanha NEW2027 em platform_settings antes de 1 de janeiro de 2027 e confirmar comunicação/preço/condições.
- **POR VALIDAR** — Confirmar política comercial do custom website; a string 50 € no código não prova preço atualmente aprovado.
- **POR VALIDAR** — Verificar se algum cron usa uma frequência que não corresponde ao plano/provider atual.

### 13.3 Sequência de trabalho recomendada para Claude Code

1. **CONFIRMADO — Primeiro passo de contexto:** ler AGENTS.md, este handoff, docs/BRAND_GUIDELINES.md, docs/DESIGN_SYSTEM.md, docs/DEVELOPMENT.md, docs/DEPLOYMENT.md, docs/CRON.md e docs/PRODUCTION_OPERATIONS.md.
2. **POR VALIDAR — Reconciliação do estado:** confirmar branch/HEAD, PRs abertos, deployment atual, environments e Supabase migration history em modo read-only.
3. **POR VALIDAR — Segurança de dados:** comparar schema remoto, supabase/schema.sql e todas as migrations aplicadas; não executar DDL neste passo.
4. **EM ABERTO — Consolidar backlog:** resolver PRs duplicadas F-007, fechar os gates de segurança do booking embed e documentar o plano real da migração Cloudflare.
5. **EM ABERTO — Gates operacionais:** testar backups/restore, crons, webhooks, emails, Push, billing e observabilidade em staging.
6. **CONFIRMADO — Em todas as alterações futuras:** branch própria, Conventional Commit, changelog skip para alterações internas, typecheck/lint/QA, PR e evidência concreta dos testes.
7. **CONFIRMADO — Produção:** não fazer deploy, alterar DNS, aplicar migrations destrutivas, ativar Twilio ou alterar billing sem autorização explícita e checklist validada.

### 13.4 Instrução operacional para Claude Code

- Tratar este handoff como mapa e índice, não como substituto da leitura do código.
- Antes de cada tarefa, inspecionar o estado real de main e os ficheiros afetados. Não copiar cegamente decisões antigas deste documento.
- Quando código, documentação, migrations e conversas divergirem, registar a divergência, identificar a fonte mais recente e não fazer uma alteração abrangente sem decisão.
- Não transformar uma proposta em feature confirmada; não assumir que PR aberto está lançado, que migration está aplicada ou que provider está configurado.
- Não inventar nomes de tabelas, funções, permissões, preços, limites, URLs, credenciais ou estado de produção.
- Nunca expor secrets, tokens, passwords, dados pessoais, payloads de clientes ou valores de variáveis de ambiente.
- Preservar isolamento multi-tenant, RLS, grants, idempotência, concorrência, consentimentos e audit trail.
- PT-PT no interface/copy portuguesa; EN também atualizado.
- Não redesenhar o logótipo nem criar uma segunda linguagem visual.
- Não alegar que testes, deploys ou migrations foram executados sem output verificável.

---

## 14. Confirmações humanas necessárias

Esta secção é deliberadamente uma lista de perguntas de validação, não uma decisão automática.

1. **EM ABERTO** — Qual é o deployment e SHA que serve realmente barbers.silentra.me? A Vercel continua oficialmente como produção e rollback?
2. **EM ABERTO** — Porque é que vercel.json tem git.deploymentEnabled=false e qual é o fluxo correto de Preview/Production no painel Vercel?
3. **EM ABERTO** — Qual é o estado real da migration history Supabase em produção e staging? As migrations de 31-12-2026 já estão aplicadas?
4. **EM ABERTO** — Existe um dump atual do schema remoto, validado e completo? Quem aprova a criação da baseline canónica?
5. **EM ABERTO** — A migração Cloudflare continua aprovada como objetivo? Qual é a prioridade e quem aprova cutover, secrets e DNS?
6. **EM ABERTO** — Onde está guardado o valor ativo de LOYALTY_REDEMPTION_SECRET e qual é o procedimento aprovado para o migrar sem o expor ou rodar inadvertidamente?
7. **EM ABERTO** — Qual é o catálogo comercial atual de Free/Pro/Enterprise e quais são os preços/limites aprovados? Existem overrides ativos de plano?
8. **EM ABERTO** — A campanha NEW2027 deve estar ativada pelo Silentra Admin a partir de 1-01-2027? Confirmar preço, três ciclos, janela e texto público.
9. **EM ABERTO** — Deve TRIALPRO continuar disponível após a campanha NEW2027? Confirmar o comportamento por modalidade de pagamento e atualizar a copy pública obsoleta numa tarefa separada.
10. **EM ABERTO** — O pré-pagamento MB WAY está ativo em produção para alguma barbearia? O worker, emails e prazos foram validados com dados sintéticos?
11. **EM ABERTO** — A integração Twilio deve avançar? Só ativar depois de confirmar orçamento, saldo, remetentes, templates, consentimento, callback e aprovação expressa.
12. **EM ABERTO** — Qual das PRs #792/#796/#799 é a correção F-007 autoritativa e quais devem ser encerradas?
13. **EM ABERTO** — Qual é o estado de execução E2E/merge da PR #800?
14. **EM ABERTO** — A gestão Enterprise do booking embed está aprovada para lançamento? Quem valida a allowlist, CSP/CORS/Origin e teste em websites reais?
15. **EM ABERTO** — Quais os jobs Cron ativos em Supabase e Vercel, e qual é o plano atual que suporta cada frequência?
16. **EM ABERTO** — Existem backups/PITR e um restore testado? Quais são RPO/RTO aprovados, em vez dos objetivos provisórios do runbook?
17. **EM ABERTO** — Quem aprova revisão legal/fiscal, DPA, subprocessadores, retenção e eliminação/exportação de dados?
18. **EM ABERTO** — Node 24/pnpm 12.29.0 são a toolchain oficial local, alinhada com CI, ou a equipa pretende manter Node 22? Atualizar DEVELOPMENT.md depois da decisão.
19. **EM ABERTO** — A taxa histórica de custom website de 50 € ainda é válida? Não a comunicar até haver confirmação do catálogo/contrato atual.
20. **EM ABERTO** — Os critérios de acesso por role e localização estão aprovados e completos para todos os módulos Enterprise?

---

## Referências prioritárias

Começar por estes ficheiros e depois seguir os imports/migrations usados no código real:

- AGENTS.md
- README.md
- docs/BRAND_GUIDELINES.md
- docs/DESIGN_SYSTEM.md
- docs/DEVELOPMENT.md
- docs/DEPLOYMENT.md
- docs/CRON.md
- docs/PRODUCTION_OPERATIONS.md
- docs/PRODUCTION_READINESS.md
- docs/database-rebuild.md
- docs/database-refactor.md
- docs/billing-review-report.md
- docs/WEB_PUSH.md
- docs/SUPPORT_CHAT.md
- docs/architecture/realtime.md
- docs/architecture/enterprise-booking-platform.md
- docs/architecture/enterprise-website-booking-integration-audit.md
- docs/runbooks/customer-auth-identity-rollback.md
- package.json
- .env.example
- .github/workflows/ci.yml
- vercel.json
- lib/billing/plan-features.ts
- lib/billing/runtime-plan-features.ts
- services/billing/
- lib/auth/
- app/api/auth/register/route.ts
- app/api/customer-portal/
- app/api/bookings/
- app/api/enterprise/booking-integrations/
- app/api/v1/booking-integrations/
- supabase/migrations/
- scripts/qa/
- scripts/e2e/

**Última nota:** este documento reflete o estado de código/documentação consultado em 31-12-2026, não uma auditoria live de todos os providers. Revalidar branch, PRs, migrations e ambientes antes de qualquer ação de escrita ou produção.
