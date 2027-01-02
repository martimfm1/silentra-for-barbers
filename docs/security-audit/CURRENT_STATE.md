# Estado atual da auditoria

**Data da baseline:** 2026-12-28  
**Estado global:** INCOMPLETA  
**Ambiente:** produção e repositório, com verificações de leitura; sem alterações de produção.

## Âmbito

A auditoria cobre:

- PostgreSQL/Supabase: RLS, grants, schemas, funções, SECURITY DEFINER, extensões e migrations.
- Autenticação: sessões, refresh tokens, MFA e proteção de credenciais.
- Storage: buckets, políticas, isolamento entre tenants, MIME types e limites.
- Aplicação: autorização por rota, IDOR, validação de input, CSRF, rate limiting, headers e exposição de dados.
- Integrações: webhooks, assinaturas, idempotência e processamento assíncrono.
- Infraestrutura: Vercel, deployments, variáveis de ambiente (apenas nomes/estado, nunca valores), observabilidade e backups.
- Supply chain: dependências, GitHub security features, CI e proteção de branches.
- Operação: cron jobs, filas/outbox, falhas, latência e índices.

## Ambiente identificado

- Repositório: `martimfm1/silentra-for-barbers`
- Branch de referência para o código: `main`
- Projeto Supabase de produção: referência interna registada na sessão de auditoria; não publicar credenciais ou identificadores sensíveis.
- Região Supabase: `eu-west-1`
- Estado reportado pelo serviço: `ACTIVE_HEALTHY`
- PostgreSQL: versão 17.12
- Site de produção: `https://barbers.silentra.me/`

## Limites e precauções

- As observações deste documento são um snapshot, não uma garantia de estado atual permanente.
- As métricas e contagens devem ser novamente recolhidas antes de decisões de correção.
- Não foi autorizado qualquer write em produção nesta campanha.
- Os testes SQL realizados anteriormente foram apenas de leitura ou revertidos com rollback.
- A ausência de erros numa janela curta de logs não demonstra ausência de erros no sistema.
- A falta de acesso a uma configuração ou integração deve ser registada como **NÃO VERIFICADO**, nunca como configuração segura.
- A existência de uma migration no histórico da base de dados não prova que o ficheiro correspondente na branch atual tenha o mesmo conteúdo.

## Resumo executivo do snapshot

| Área | Estado |
|---|---|
| RLS e grants | Parcialmente verificado; existe uma falha funcional/semântica na leitura pública de serviços |
| pg_net | Grants excessivos confirmados; exposição via Data API não confirmada |
| Histórico de migrations | Divergências confirmadas; requer reconciliação |
| Funções RPC | Hardening parcial observado; revisão funcional completa pendente |
| Storage multi-tenant | NÃO VERIFICADO |
| MFA global / leaked password protection | NÃO VERIFICADO |
| Rotas e IDOR | Revisão integral pendente |
| Webhooks e billing E2E | Validação integral pendente |
| Backups/PITR | NÃO VERIFICADO |
| GitHub security settings | NÃO VERIFICADO |
| Performance e índices | Sinais de otimização; alterações não autorizadas nem executadas |
| CI e testes | Contratos de segurança/testes necessitam de validação na branch atual |

## Regra de atualização

Após cada ciclo, atualizar a data, os valores recolhidos e as áreas verificadas. Se uma observação deixar de ser reproduzida, não apagar o histórico: marcar como não reproduzida e explicar a nova evidência.


## Revalidação — 2026-12-28 (execução manual)

- **HEAD atual de main observado:** `c2ee4a75a3fd886506e4a315deebd1a08cfc7c0f` (commit da campanha manual Ano Novo 2027).
- **CI de main:** sucesso no run 7919.
- **E2E isolado de main:** em execução no momento da recolha; ainda sem conclusão.
- **Deployment check Vercel associado ao HEAD:** sucesso.
- **Supabase produção:** ACTIVE_HEALTHY, PostgreSQL 17.12.0.002.
- **Catálogo:** 174 tabelas public, 178 policies; zero tabelas public com RLS desativado e grants de cliente detetadas na query executada.
- **pg_net:** 12 funções com ACL nula e EXECUTE efetivo para anon; anon continua com USAGE no schema net.
- **Serviços públicos:** a policy services_public_booking_read continua a consultar locations/location_services; anon não tem SELECT em nenhuma dessas tabelas. A consulta como role anon reproduziu SQLSTATE 42501: permission denied for table locations.
- **SECURITY DEFINER:** advisor Supabase continua a assinalar 25 funções públicas executáveis por authenticated. A inspeção catalogada confirmou search_path vazio nas 25 funções observadas; a revisão da lógica/autorização de cada uma continua pendente. O aviso não prova, isoladamente, vulnerabilidade.
- **Migrations de produção:** 427 entradas. Foram observados cinco nomes duplicados: enforce_professional_plan_quota (2), prevent_duplicate_active_bookings (2), fix_loyalty_admin_lookup_types (2), harden_client_team_separation (2), billing_document_customer_snapshot (3).
- **Migration Ano Novo:** main contém `20261227120000_new_year_2027_manual_campaign.sql`; produção regista a mesma migration com versão `20261228034311`. Requer reconciliação de versão/conteúdo, sem assumir equivalência.
- **PRs históricos/em aberto:** PR #729 e #730 continuam abertos e usam base SHA `962157606829833b61e603ec565bca5c64e4166a`; main está um commit à frente (HEAD acima). Não reutilizar as respetivas branches. PR #730 está marcado mergeable=false; os seus testes E2E falharam. PR #729 também apresenta falha de replay de migration em E2E.
- **Alterações de produção:** nenhuma realizada nesta execução.

### Estado global

**INCOMPLETA.** F-001 e F-002 continuam confirmados. F-003 mantém divergências que exigem inventário completo da main. F-004 mantém falhas em branches de PR, embora o CI de main tenha passado; E2E de main ainda estava em curso. Áreas críticas de Storage, MFA global, IDOR integral, backups/PITR e settings GitHub continuam por verificar.


## Revalidação — 2026-12-28 10:12 UTC

- **HEAD main:** `a99cee06e32be481c2df0084490c1c20da2cbdf2`, commit `test(e2e): verify split onboarding preview and validation`.
- **CI:** run 7922, success. **Isolated authenticated E2E:** run 2966, success. Log do job confirma `enterprise_team_rbac.test.sql` e três outros ficheiros pgTAP: 4 ficheiros / 102 testes / PASS. Vercel deployment check do commit: success.
- **Supabase produção:** ACTIVE_HEALTHY; PostgreSQL 17.12.0.002; eu-west-1.
- **RLS:** 174 tabelas base em `public`, 174 com RLS, zero sem RLS.
- **F-001:** policy `services_public_booking_read` mantém subqueries a `public.locations` e `public.location_services`; anon não tem SELECT em nenhuma. A policy pública das shops exige `public_profile_enabled IS TRUE`, `is_active IS TRUE` e slug não nulo. A policy de services consulta apenas slug e não replica explicitamente essas condições, embora a RLS de shops deva filtrar linhas. Falha de grants/subquery continua confirmada estruturalmente; o teste de runtime anon não foi repetido neste ciclo.
- **F-002:** pg_net 0.20.4 está registado em `extensions`; schema efetivo de funções continua `net`. 12 funções têm ACL nula e EXECUTE efetivo para anon; anon/authenticated são NOLOGIN; anon/authenticated/service_role têm USAGE em net. `supabase/config.toml` exclui net dos schemas da API. A configuração efetiva da Data API em produção não foi obtida. A KB oficial Supabase, atualizada em 2026-11-04, explica que os grants pertencem ao owner interno `supabase_admin` e que o role postgres não os consegue revogar; também indica que net não é exposto pela Data API por omissão e que anon/authenticated não têm login direto. Rever a severidade e não propor REVOKE que não terá efeito.
- **F-003:** histórico de produção continua com 427 entradas e os mesmos cinco nomes duplicados: quatro com duas entradas e `billing_document_customer_snapshot` com três. `new_year_2027_manual_campaign` está em produção na versão `20261228034311`, enquanto main tem o ficheiro `20261227120000_new_year_2027_manual_campaign.sql`. `harden_removed_member_scope_cleanup` está em produção na versão `20261228031425`; a divergência histórica `20261228031410` continua por reconciliar. Contagem integral de ficheiros da main/checksum não concluída.
- **F-004:** resolvido na main atual: run E2E 2966 passou, incluindo o teste RBAC; 102 testes pgTAP em quatro ficheiros passaram. As falhas anteriores em branches de PR não representam o HEAD atual.
- **F-005:** advisor Performance continua a reportar 228 foreign keys sem índice de cobertura e 221 índices sem utilização registada. Nenhum índice foi alterado.
- **F-006:** no período de 7 dias, Vercel reportou grupo de 18 erros `BOOKING_PROFESSIONALS_ERROR 42703` em `/api/shops/[id]/booking-data`, entre 21 e 24/12; o grupo geral de erros API tem 24 ocorrências / 6 utilizadores, última ocorrência 24/12. Na janela das últimas 24h não apareceu novo evento desse grupo. Causa funcional ainda não confirmada.
- **Storage:** cinco buckets: `avatar`, `banner` e `professional-photos` públicos; `crm-client-reference-photos` e `customer-reference-photos` privados. A única policy Storage observada é SELECT público limitado a avatar/banner. O bucket profissional é deliberadamente público segundo a migration atual; upload passa por endpoint autenticado, valida WebP/dimensões/tamanho e deriva o path do tenant. As rotas CRM de fotografias de referência verificam tenant e consentimento, usam URLs assinados de 300 segundos e bucket privado. Não foi feito teste runtime de isolamento completo upload/download/list/delete.
- **Auth/MFA:** existem policies de escrita em `barbershops` e `shops` que chamam `private.current_session_meets_mfa_assurance()`; a configuração global Auth/MFA e leaked-password protection continuam sem verificação direta.
- **Advisors:** Security continua a reportar 25 funções SECURITY DEFINER públicas executáveis por authenticated e 104 tabelas RLS sem policies; não são, isoladamente, prova de vulnerabilidade. Performance reporta os números acima. Health não devolveu findings.
- **F-007 novo:** logs Vercel das últimas 24h mostram 7 falhas do `PLATFORM_MAINTENANCE_PROXY` (521/522), 2 utilizadores, em `/middleware`, concentradas entre 23:56:41 e 23:57:38 UTC de 27/12; também 2 eventos de `/api/maintenance-notice` com resposta 522. A resposta capturada indica timeout no host Supabase. É falha de disponibilidade observada, não prova de falha de segurança ou indisponibilidade persistente.
- **Sentry:** pesquisa de issues unresolved dos últimos 7 dias nas duas organizações acessíveis não devolveu issues; isto não substitui logs Vercel nem prova ausência de erros.
- **Sem writes:** nenhuma migration, SQL persistente, grant, policy, configuração, secret, deploy ou merge executado. Atualizaram-se apenas os cinco MD da branch documental.

### Nota de follow-up — 2026-12-28 10:12 UTC

A inspeção do código atual esclareceu o F-007: `proxy.ts` captura a falha de `getPlatformMaintenanceState()` e continua o fluxo normal, mas `app/page.tsx` volta a chamar a mesma função na renderização da homepage sem tratamento local de erro. Se a consulta falhar antes de existir cache válido, a homepage pode falhar apesar do fallback do proxy. Os logs 521/522 confirmam falhas upstream; não confirmam diretamente que a homepage tenha devolvido 5xx. F-007 mantém-se EM INVESTIGAÇÃO, severidade Média.

O F-006 também foi refinado: o grupo `BOOKING_PROFESSIONALS_ERROR 42703` teve última ocorrência em 2026-12-24 e não apareceu na janela de 24h consultada em 2026-12-28. A consulta read-only ao catálogo atual confirmou que as colunas selecionadas pela query de professionals (`buffer_minutes`, `accepts_multiple_services`, entre outras) existem em produção. Isto reduz a hipótese de uma falha de schema atual, mas não prova resolução histórica nem substitui métricas/traces recentes.

## Campanha de correção — 2026-12-28

Foi criada uma branch nova a partir do HEAD main `a99cee06e32be481c2df0084490c1c20da2cbdf2`: `security/remediate-public-booking-and-maintenance-2026-12-28`. PR draft #731: https://github.com/martimfm1/silentra-for-barbers/pull/731.

- F-001: migration proposta com helper `private.is_public_booking_service(uuid, uuid)`, SECURITY DEFINER, search_path vazio e EXECUTE restrito a anon; a policy deixa de consultar diretamente locations/location_services sob anon. Adicionado teste pgTAP com 11 assertions.
- F-007: `getPlatformMaintenanceState()` passa a devolver estado `unavailable` e fail-open, com cache de 3 segundos, quando o lookup upstream falha. Adicionado contrato QA e integração na CI.
- O PR permanece draft e ainda não há workflow/status de CI associado no momento da recolha. Nenhuma correção está validada.
- Migration não aplicada em produção. Sem merge, deploy ou writes de produção.

### Estado CI do PR #731 — recolha posterior

O GitHub Actions iniciou os dois workflows no head do PR #731:
- CI run 7926 — Essential CI: **in_progress**.
- Isolated authenticated E2E run 2970 — Authenticated flows against disposable local Supabase: **in_progress**.
Não existem conclusões finais ainda. F-001 e F-007 continuam EM CORREÇÃO, não resolvidos.


## Revalidação atual — 2026-12-28

### Código e CI
- main HEAD verificado: 68820b1d599c24d704455b2e38166daf30776ef0.
- CI main #7947 e isolated E2E #2991: sucesso.
- Branch nova derivada desse HEAD: security/audit-remediation-2026-12-28-1428.
- PR draft #734 aberto, base SHA acima, head atual dfeba07113c300ff851536f1fcbee41b3a142941: https://github.com/martimfm1/silentra-for-barbers/pull/734.
- O primeiro CI do PR #734 falhou no typecheck dos testes maintenance-resilience.ts (atribuição direta a NODE_ENV e narrowing AbortSignal); a alteração foi corrigida. CI #7949 e E2E #2993 iniciaram novamente e estavam em execução na última leitura. Não declarar aprovados até conclusão.
- Supabase Preview check do PR foi skipped porque a criação de preview branches está desativada no projeto.
- PR #731 permanece histórico e não foi utilizado como base.

### Produção — Supabase
- Projeto primário em estado ACTIVE_HEALTHY, PostgreSQL 17.12, região eu-west-1.
- 174 tabelas em public; 100% com RLS ativo; nenhuma sem RLS.
- 104 tabelas com RLS sem policies não têm grants de tabela para anon ou authenticated; permanecem default-deny.
- F-001 confirmado por teste read-only como role anon: leitura de services falha com 42501 permission denied for table locations. A migration proposta em PR #734 dá apenas privilégios por coluna necessários e cria policies RLS de leitura pública. Não aplicada.
- 25 funções públicas SECURITY DEFINER executáveis por authenticated observadas com search_path vazio. O source review confirmou checks de auth.uid, tenant, role/permission ou token/expiração conforme função; nenhuma executa net.http_*.
- pg_net 0.20.4 está instalado em extensions; funções em net têm owner supabase_admin e EXECUTE efetivo para anon/authenticated, mas roles são NOLOGIN e net não consta dos schemas expostos em supabase/config.toml. A configuração efetiva da Data API em produção não foi confirmada.
- 428 registos na história de migrations de produção, contra 417 ficheiros SQL na main. A comparação por versão/nome identifica versões históricas sem ficheiro diretamente correspondente e nomes divergentes. Não classificar todas as diferenças como migrations por aplicar: a reconciliação de renomes/reversões ainda está aberta.
- Advisors atuais: 228 foreign keys sem índice de cobertura; 220 índices não utilizados. Não foram criados/removidos índices.
- Buckets: avatar, banner e professional-photos públicos; crm-client-reference-photos e customer-reference-photos privados. Policies e signed URLs inspecionadas; testes runtime completos cross-tenant de upload/download/listagem/eliminação continuam pendentes.

### Produção — Vercel
- Deploy de produção associado à main estava Ready na última consulta.
- Plano Hobby limita logs raw a uma hora; consulta de 24h não é suportada.
- Foram observados 2 erros HTTP 500 no endpoint interno de provisionamento com PGRST116.
- Agregação read-only de users.email: 6 grupos duplicados, maior grupo com 9 perfis; sem emails ou IDs expostos. Não existe unique constraint em email.
- 56 registos de environment variables listados com decrypt=false (nomes/metadados apenas). SENTRY_AUTH_TOKEN está encrypted e foi assinalado pela Vercel com readable-secret, sem visibility=secret. Alteração/rotação bloqueada à espera de autorização.
- O ruleset ativo visível para main inclui apenas proteção contra eliminação e non-fast-forward. A API da branch protection tradicional devolveu 403; reviews e required status checks não confirmados.

### Findings ativos
- F-001 — Média / EM CORREÇÃO / confiança alta.
- F-002 — Informativa / EM INVESTIGAÇÃO; grant efetivo persiste, mas não foi demonstrado caminho pela Data API.
- F-003 — Alta / ABERTO / confiança alta quanto ao drift, reconciliação da proveniência pendente.
- F-004 — RESOLVIDO na main atual; CI/E2E main passaram.
- F-005 — Média / EM INVESTIGAÇÃO.
- F-006 — Média / NÃO REPRODUZIDO recentemente, causa histórica não demonstrada.
- F-007 — Média / EM CORREÇÃO no PR #734.
- F-008 — Média / EM CORREÇÃO no PR #734.
- F-009 — Alta / BLOQUEADO À ESPERA DE AUTORIZAÇÃO (SENTRY_AUTH_TOKEN legível).
- F-010 — Informativa / NÃO VERIFICADO (regras de proteção tradicionais, reviews/status checks).


## Atualização de validação — 2026-12-28 (CI #7950 / E2E #2994)

- PR #734 head: ba63d654c575b0f340a5ff3b363d9e9c0bc9037b; draft, mergeable, sem merge.
- CI #7950 passou em todas as etapas.
- E2E #2994 aplicou todas as migrations no Supabase descartável e passou os testes pgTAP. O build da aplicação ainda estava em curso na última consulta; os percursos Playwright, tenant isolation, MFA e Silentra Admin ainda não têm resultado final.
- Role grants produção: anon sem SELECT de tabela nas duas tabelas alvo; authenticated e service_role mantêm SELECT. Página Enterprise e rotas de gestão usam cliente administrativo. Nenhuma view/materialized view no schema public.
- 174 tabelas public são owned por postgres. Default privileges do role supabase_admin em public são amplos, mas o role é platform-managed e o repositório documenta que migrations não podem alterar esses defaults; as tabelas atuais são owned por postgres e os default ACL de postgres para clientes foram restringidos. Sem prova de impacto em objetos atuais; monitorizar novas tabelas criadas por roles diferentes.
- Cron 7d: 6 jobs sem falhas; 1 falha em silentra-booking-waitlist-offers e 1 em silentra-global-maintenance-scheduler, ambas em 24/12 06:12 UTC; execuções posteriores tiveram sucesso. 8 jobs ativos.
- Outboxes: booking automation 105 concluídas; appointment reminders 3 concluídas/2 canceladas; subscription expiry 5 enviadas; notification queue 4 arquivadas. 3 entradas falhadas antigas em moneyflow_sync_outbox, sem cron/worker ativo; mantidas intactas.
- get_project não expõe Auth/MFA nem estado de backups/PITR. Continuam NÃO VERIFICADOS na produção.
- F-001/F-007/F-008 permanecem EM CORREÇÃO até terminar E2E e validação runtime após eventual autorização para deploy. F-009 continua bloqueado por autorização.


## Atualização — E2E #2994 e logs CI (2026-12-28)

- E2E #2994 terminou success: 30 cenários sintéticos de browser passaram, incluindo onboarding, convites, booking concorrente, isolamento entre tenants, CRM, exportação GDPR, portal do cliente, TOTP AAL1/AAL2 e Silentra Admin. 16 assertions pgTAP da nova migration passaram.
- A execução registou um aviso não fatal ao tentar eliminar uma identidade Auth sintética (Database error deleting user). A purga verificada da barbearia passou e a stack Supabase local foi parada e descartada. A causa individual da FK não foi determinada; sem dados persistentes/produção.
- F-011 — Baixa / EM CORREÇÃO: RATE_LIMIT_SECRET efémero, gerado para o E2E local, apareceu sem máscara nos logs de uma execução. Não era o segredo de produção; produção mantém RATE_LIMIT_SECRET como sensitive/secret. Branch corrigida no SHA ffcd57c626eacec6cf5edc6985ccbbfe85f88012 para executar ::add-mask:: antes de escrever em GITHUB_ENV.
- CI #7952 e E2E #2996, no SHA acima, estavam em execução na última consulta.
- PR #734 permanece draft e não merged. F-001/F-007/F-008 continuam EM CORREÇÃO até aplicação/autorização e validação em produção.


### Última consulta — 2026-12-28 ~15:03 UTC

- Head PR #734: `ffcd57c626eacec6cf5edc6985ccbbfe85f88012`, draft, sem merge; branch diretamente da main SHA `68820b1d599c24d704455b2e38166daf30776ef0`.
- CodeQL e análise Actions/JavaScript-TypeScript: success, sem alertas novos CodeQL no diff.
- CI #7952: lint success, production build em curso.
- E2E #2996: migrations + pgTAP success; credenciais do ambiente local exportadas; build aplicação em curso. A verificação do masking no log ainda pendente.
- Vercel list_deployments não encontrou Preview deployment da branch. Nenhum deploy manual/produção.


## Revalidação atual — 2026-12-29 10:50 UTC

### GitHub / main / CI
- HEAD de `main`: `28e7902353cb076d221abf81188e816bd08e6072` (commit de 2026-12-29 01:45 UTC).
- CI run #8134: success. Job Essential CI: lint, production build, contratos design/acessibilidade, API/security, regressões e smoke — todos concluídos com success.
- Isolated authenticated E2E #3149: success. Aplicou migrations na Supabase local descartável, executou pgTAP, build, jornadas sintéticas onboarding/invites/booking/tenant isolation, MFA TOTP AAL1/AAL2 e Silentra Admin; stack descartável parada com sucesso.
- O commit atual de main contém a correção de masking de RATE_LIMIT_SECRET, timeout/fallback de manutenção, tratamento de lookup ambíguo no provisionamento e migration de RLS para booking público. Nenhum novo branch de código foi criado porque não houve implementação nesta execução.
- Logs do job E2E inspecionados sem reproduzir valores: comando `::add-mask::` presente e nenhum valor hexadecimal de RATE_LIMIT_SECRET sem máscara detetado.

### Produção — Vercel
- O deployment que atualmente serve o alias `barbers.silentra.me` está READY, mas foi construído a partir de `main` SHA `fc6e60290024fc694e05e5988a19c3b0786f28f8` (commit “fix(auth): restore reliable hCaptcha rendering”, 2026-12-28 20:08 UTC).
- HEAD de main é posterior e diferente: `28e7902353cb076d221abf81188e816bd08e6072`. Não foi encontrado deployment de produção para o HEAD atual na consulta de deployments mais recentes. A diferença está confirmada; a causa operacional (deploy ainda pendente, bloqueio ou decisão de release) não está determinada.
- SENTRY_AUTH_TOKEN continua com tipo encrypted e sinalizador readable-secret, sem visibility=secret; RATE_LIMIT_SECRET e HCAPTCHA_SECRET_KEY permanecem sensitive/secret. Nenhum valor foi lido.
- A consulta Vercel Security Review devolveu 404 para a listagem de vulnerabilidades; não é evidência de ausência de findings e fica NÃO VERIFICADO.

### Produção — Supabase
- Projeto ACTIVE_HEALTHY; PostgreSQL 17.12.0.002; região eu-west-1.
- 175 tabelas em public; 175 com RLS, 0 sem RLS. Query read-only ao catálogo encontrou 0 tabelas com RLS sem policy e grants de tabela a anon/authenticated.
- Supabase Security Advisor: 105 tabelas com RLS e sem policies (nível INFO). O catálogo confirmou ausência de grants de tabela de cliente nas tabelas sem policy, portanto o estado observado é default-deny, não uma exposição confirmada.
- Migration history: 442 entradas; última versão `20261229003000` (`move_authenticated_security_definer_rpcs_to_private`). A versão `20261229000100` da correção de booking público também consta como aplicada.
- Extensão pg_net 0.20.4 instalada em schema extensions; schema net mantém USAGE para anon e 12 funções com EXECUTE efetivo para anon. O schema net não está incluído em `[api].schemas` de `supabase/config.toml`; exposição pela Data API não demonstrada. F-002 continua em investigação.
- A query de catálogo que conta funções SECURITY DEFINER public executáveis por anon/authenticated devolveu 0/0. A migration atual moveu implementações privilegiadas para private; este resultado reduz o risco anteriormente observado. Não substitui auditoria lógica individual de todas as RPCs privadas.
- Supabase Performance Advisor: 228 foreign keys sem índice de cobertura (nível informativo). Sem alteração de índices.
- Logs Supabase 24h disponíveis: 17 498 edge, 7 655 postgres, 1 642 auth, 324 pgbouncer, 270 workflow, 243 realtime, 135 postgrest, 109 storage e 79 auth audit. Uma contagem textual genérica de “error” não foi usada como métrica de erro, por não distinguir mensagens, severidade e contexto.

### Estado atualizado dos findings
- F-001 — RESOLVIDO; migration presente em produção e leitura anon de services passou (7 linhas). Limitação: locations sem registos; caminho positivo de localização elegível não exercitado.
- F-002 — Informativa / EM INVESTIGAÇÃO.
- F-003 — Alta / ABERTO; 442 migrations atuais, reconciliação completa por versão/conteúdo ainda não concluída.
- F-004 — RESOLVIDO.
- F-005 — Média / EM INVESTIGAÇÃO; 228 FKs sem índice.
- F-006 — Média / NÃO REPRODUZIDO recentemente / evidência insuficiente; logs agregados não permitiram confirmar a causa.
- F-007 — Média / EM CORREÇÃO; patch em main e CI/E2E success, mas deployment de produção observado não contém o HEAD atual.
- F-008 — Média / EM CORREÇÃO; proteção contra perfis ambíguos em main e CI/E2E success, mas deployment de produção observado não contém o HEAD atual; dados duplicados não foram novamente consultados.
- F-009 — Alta / BLOQUEADO À ESPERA DE AUTORIZAÇÃO.
- F-010 — Informativa / NÃO VERIFICADO.
- F-011 — RESOLVIDO; masking presente no workflow e log E2E inspecionado sem valor não mascarado.
- F-012 — Média / ABERTO; deployment de produção está atrás do HEAD atual de main.

**Estado global: INCOMPLETA.** Não foram executados deploys, merges, migrations, DDL/DML, alterações de grants/policies, configuração, secrets ou permissões.


## Estado operacional — 2026-12-29 11:10 UTC

- Main HEAD confirmado: `28e7902353cb076d221abf81188e816bd08e6072`.
- CI #8134 e E2E isolado #3149: success conforme evidência recolhida às 10:50 UTC.
- Produção Vercel anterior: `fc6e60290024fc694e05e5988a19c3b0786f28f8`; main está 5 commits à frente e 0 atrás.
- Deployment de produção criado para o SHA atual: `dpl_FrGD28BjC3P2Tnw9UTL9b6ByZCwP`; estado BUILDING na última consulta. Ainda não existe confirmação de alias/domínio ativo nem validação runtime pós-deploy.
- A instalação de dependências em Vercel emitiu `TypeError: w.detector is not a function` no script install de `@tsparticles/engine@4.4.0`, mas o pnpm terminou, o lockfile passou as supply-chain policies e o build avançou para `tsc --noEmit`. Tratar como warning/erro de script não fatal até observar o resultado final.
- Supabase produção tem 442 migrations registadas; a versão mais recente observada é `20261229003000`, igual à migration mais recente mencionada na main. Isto não substitui reconciliação integral por nome/checksum (F-003).
- Nenhuma migration, SQL de escrita, alteração de secrets/configuração, permissões, dados, merge ou alteração de código foi executada. O deployment foi a única operação de release iniciada.


## Atualização operacional — 2026-12-29 11:55 UTC

- Main HEAD: `1fe55b770c654aeb8fde150f1ada8dd2e3a8a356` (merge PR #726). A main está 60 commits à frente de `28e7902353cb076d221abf81188e816bd08e6072`, sem commits atrás.
- Branch nova criada diretamente do HEAD atual: `security/remediate-open-findings-2026-12-29`.
- CI #8156: instalação dependencies success; lint success; build ainda em curso na última consulta.
- Isolated E2E #3170: stack Supabase descartável a iniciar; migrations/pgTAP/browser flows ainda pendentes.
- Vercel produção `dpl_BVkvXk62eq2CFVECYZnBqTeTJyw7` está BUILDING para o SHA atual. Alias customizado ainda não atribuído na última observação.
- Deployment anterior `dpl_FrGD28BjC3P2Tnw9UTL9b6ByZCwP` está READY e tem alias `barbers.silentra.me`, mas executa SHA antigo `28e7902...`; não é prova de publicação da main atual.
- O aviso de instalação `@tsparticles/engine@4.4.0` visto num deployment anterior não bloqueou a instalação nem o build, que terminou READY. CI #8156 também reporta instalação success. Logs completos atuais de build não estão acessíveis; aviso não reproduzido na CI, mas não se declara corrigido.
- O ambiente de execução desta sessão não conseguiu resolver DNS de `barbers.silentra.me`; smoke HTTP externo não foi possível. Não inferir falha do site a partir desta limitação.
- O inventário Supabase read-only continua a reportar 442 migrations, última `20261229003000_move_authenticated_security_definer_rpcs_to_private`. A reconciliação integral com ficheiros da main atual não está concluída.
- F-007/F-008: implementação atual em main confirma fallback `unavailable` com timeout de 2,5 s/cache 3 s e lookup de profiles/auth com limite 2 e respostas ambíguas 409. Validação CI/E2E atual ainda em curso; não fechar.
- Sem alterações de produção, secrets, permissões, migrations ou dados.


## Current state addendum — 2026-12-29T12:14:09.190Z

### Production
- Main SHA: `1fe55b770c654aeb8fde150f1ada8dd2e3a8a356` (confirmed as PR #756 base; remediation branch is 3 commits ahead, 0 behind).
- Production deployment: `dpl_BVkvXk62eq2CFVECYZnBqTeTJyw7`, READY, alias `barbers.silentra.me`.
- HTTP smoke: GET `/` → 200; GET `/api/maintenance-notice` → 200 with `{"notice":null}`.
- Remediation PR #756 remains draft/open; no merge or deployment of its changes.

### Remediation in validation
- `supabase/config.toml`: local Auth email OTP length changed from 6 to 8, matching `/api/customer-portal/verify-code`'s exact eight-digit check.
- `scripts/e2e/booking-tenant-isolation.mjs`: generated OTP assertion now requires exactly eight digits.
- `lib/observability/sentry.ts`: static trace lifecycle selected so the consent gate in `beforeSendTransaction` is honored; span redaction adapted to static span JSON and transaction request data is sanitized.
- PR head SHA: `44e2a4851a8156645f707b5d379e3f4d9af1df6c`. CI #8159 and isolated E2E #3173 have started; results pending.

### Runtime and Supabase evidence
- Sentry unresolved issue search (7d): 0 results.
- Vercel production logs: intermittent `PLATFORM_MAINTENANCE_LOOKUP_UNAVAILABLE TIMEOUT`; fallback path executes. The maintenance API remains 200.
- Supabase edge logs (11:40–12:10 UTC): 124 maintenance-table requests, 0 non-2xx, p50 29.5 ms, p95 139.5 ms, max 677 ms.
- Supabase project status ACTIVE_HEALTHY. `get_issues`: security/performance/health checks complete, no active issues. Advisors are INFO-only: RLS enabled/no policy 105; unindexed FK 228; unused index 218; Auth absolute connection cap 1.
- `pg_net` 0.20.4 exists. `net` schema and its functions are granted to anon/authenticated at SQL privilege level, but repo API config exposes only public/graphql_public and no DB function source referencing net HTTP functions was found. Confirm live Data API exposure before any grant change.

### Secret blocker
- `SENTRY_AUTH_TOKEN` Vercel env record remains integration-managed, encrypted, and flagged `readable-secret`. The Vercel integration has `secretRotation=false`; Sentry connector has no token creation tool. User authorized rotation, but available APIs cannot create the required credential or convert this integration-owned variable to Sensitive. No secret mutation was performed.


## Follow-up — 2026-12-29 12:20 UTC

- PR #756 CI #8159: **success**, every essential step passed.
- E2E #3173: disposable Supabase startup, all repo migrations, pgTAP waitlist/tenant/DST checks, local-only credential export and Playwright install passed. App build is currently running; synthetic authenticated journeys remain pending.
- Migration inventory at main SHA `1fe55b770c654aeb8fde150f1ada8dd2e3a8a356`: repo 430 SQL migration files; Supabase history 442 rows; exact version+name 263; same name/different version 165; DB names without exact file name 14; repo names without exact DB name 2. Two likely name-variant pairs leave 12 DB history rows without identifiable current repo files. Five migration names are duplicated in DB history. No checksums are exposed by the history API.
- GitHub branch protection endpoint: 403 Resource not accessible by integration. F-010 cannot be confirmed through current connector permissions.
- No production DB mutation, migration repair, merge or deployment of PR #756.


## Privilege follow-up — 2026-12-29 12:24 UTC

- RLS advisor: 105 public tables have RLS enabled with no policies; a read-only privilege check confirms anon and authenticated have zero table privileges (SELECT/INSERT/UPDATE/DELETE) on all 105. This is deny-by-default, not a current exposure.
- pg_net: schema `net` has PUBLIC USAGE and its HTTP functions have PUBLIC EXECUTE via default ACL. Three HTTP functions are in `net`, while extension catalog reports pg_net 0.20.4 under `extensions`. Five active cron jobs call `net.http_post`, all with `username=postgres`. Repo PostgREST config excludes `net`; live API schema configuration remains unverified.
- No grant or schema permission changes performed. A precise revocation plan must preserve postgres-owned cron jobs and be separately approved.


## Production snapshot — 2026-12-29 12:50 UTC

- Current production alias `barbers.silentra.me` is READY on SHA `6d6e7e6717ec190f927eeac7ff342d258adbcc1c`. Main is 2 commits ahead, with only a changelog QA script difference; no runtime-code divergence found in this comparison.
- PR #758 is the refreshed draft on current main. CI #8171 and isolated E2E #3176 are still running. PR #756 is stale (8 commits behind) and its successful runs are historical evidence only.
- Read-only production edge-log snapshot (24h): 16,025 HTTP 200, p95 origin 267 ms; 1,927 HTTP 201, p95 27 ms; 153 HTTP 404, p95 470 ms; 2 HTTP 500, p95 63.7 ms. Auth logs show 152 Auth Admin user_not_found lookups and 22 /user 403 stale/deleted identity responses. Avoid interpreting these counts as unique affected users or confirmed application errors without request-level correlation.
- Confirmed failure: two Auth Admin DELETE attempts for one identity returned 500 with PostgreSQL `permission denied for table shops`; see F-013. No production changes were made.


## Addendum 2026-12-29 13:27 UTC — estado após PR #758
- `main` atual: `842b8857adb30616041677c74bf0295e53aaba9f` (merge squash do PR #758).
- PR #758: CI Essential e E2E autenticado em Supabase descartável passaram no HEAD `509441aee52e6d0194c0c74352de44e7ccf0d986`; merge concluído. Não foram executadas alterações à DB live, secrets ou permissões.
- Produção Vercel ainda aponta para o SHA `6d6e7e6717ec190f927eeac7ff342d258adbcc1c` na última consulta. O merge não prova que o novo código está publicado.
- PR #760: correção de login para devolver tokens de sessão apenas após autenticação bem-sucedida; CI/E2E em curso.
- PR #761: substitui IDs de perfis CRM órfãos por ligações Auth explícitas ou resolução por email única via RPC existente; CI/E2E em curso.
- PR #762: hardening Dependabot/Dependency Review/SECURITY.md e remoção da exceção GHSA antiga; Dependency Review passou, CI em curso. O workflow CodeQL avançado duplicado foi removido porque GitHub default setup está ativo.
- PRs #756, #757 e #754 fechados como versões substituídas. PR #748 permanece aberto, sem merge devido às migrations por rever. PR #759 permanece aberto, sem merge devido à falha de QA de faturação manual e à alteração Stripe anual.
- Nenhum finding fica fechado por estes merges. F-006 aguarda validação do PR #761 e evidência runtime; F-013, F-002 e F-003 continuam sem autorização de alteração live; F-009 e F-010 permanecem bloqueados/por verificar.


## Addendum 2026-12-29 13:32 UTC — main e validação pendente
- `main` atual: `a7e1c0c22ba2ced187dd8ecd0d90089590f12706`, com PR #758 e #762 integrados.
- PR #762: CI e Dependency Review concluídos com sucesso antes do merge; removeu a configuração CodeQL avançada que colidia com GitHub default setup.
- PR #764 (login password/session) e #765 (Auth Admin stale lookup) foram criados a partir deste HEAD. CI/E2E/Dependency Review ainda em curso; não fazer merge antes de todos os checks relevantes passarem.
- PR #760/#761 antigos foram fechados por divergência de base. PR #748/#759 foram convertidos para draft devido aos respetivos bloqueios.
- Produção Vercel ainda não mostra deployment do novo SHA; deployment READY mais recente observado continua no SHA `6d6e7e6717ec190f927eeac7ff342d258adbcc1c`. O merge de código não equivale a publicação live.
- Nenhum DDL, DML, migration, grant, policy, secret ou dado live foi alterado. F-013/F-002/F-003 mantêm-se bloqueados; F-006 aguarda validação; F-009/F-010 permanecem por resolver/verificar.


## Addendum 2026-12-29 13:45 UTC — main atual e deployment em curso
- `main`: `d6703650fa3c4d7ef0fdfe3d5dc1bc6787470f2e`.
- PR #764 integrado (`50362d54`): login por palavra-passe agora devolve a sessão Supabase ao handler browser com `Cache-Control: no-store`; o handler sincroniza a sessão antes de navegar. CI/E2E/Dependency Review verdes.
- PR #765 integrado (`d6703650`): elimina o fallback de `profile.id` como Auth ID; recupera identidade pelo RPC existente e só aceita uma correspondência única. CI/E2E/Dependency Review verdes.
- Deployment Vercel production criada para o SHA atual: `dpl_GHVVEQyphG8qTLQEzyH9wgGxNqgg`, estado BUILDING na última leitura. A deployment anterior READY continua no SHA `6d6e7e6717ec190f927eeac7ff342d258adbcc1c`; a nova ainda não foi validada live.
- Sem alterações à DB live, migrations, permissões, secrets ou dados.


## Revalidação operacional — 2026-12-30 10:49 UTC

### GitHub e produção
- HEAD main: `d9bd0319129515bb2b909bc1881f30f3fb9a044e` (commit 2026-12-30 04:14:19 UTC; assinatura GitHub verificada).
- CI push #8488: completed/success. Commit statuses: Vercel Deployments success e Vercel project deployment success.
- Vercel production deployment `dpl_BKSa41vX6zAdRzkGUCiytfdGsfjb`: READY, target production, SHA exatamente igual a main, alias `barbers.silentra.me`, aliasError null. F-012 passa a RESOLVIDO — A VALIDAR; falta smoke HTTP independente. DNS/HTTP não foi possível neste ambiente (resolver temporariamente indisponível), pelo que não se conclui que o site esteja offline.
- Ruleset ativo main: apenas `deletion` e `non_fast_forward`; sem regra de pull request, approvals ou required status checks. Endpoint branch protection reporta enforcement off. F-010 passa a ABERTO, severidade Média, confiança alta para as regras observadas.

### Supabase live — leituras
- Projeto ACTIVE_HEALTHY; PostgreSQL 17.12.0.002.
- Query read-only: 175 tabelas public, 175 com RLS, zero sem RLS.
- Migration history: 442 linhas; versão máxima `20261229003000`. Reconciliação versão/nome/conteúdo com main não concluída (F-003 mantém-se).
- `public.sync_barbershop_details_to_shops()` permanece SECURITY INVOKER; trigger `trigger_sync_barbershop_details` presente em `public.barbershops`. F-013 revalidado como ABERTO/confirmado, severidade Média.
- Schema `net`: anon tem USAGE e EXECUTE nas três funções HTTP verificadas (`http_post/get/delete`). Configuração Data API efetiva continua sem prova; não há conclusão de explorabilidade. F-002 mantém-se em investigação.
- Advisors INFO: 105 RLS/no-policy; 228 FKs sem índice de cobertura; 217 índices sem utilização registada. Sem alterações de índices.

### Limitações e estado
- Não foi possível recolher smoke HTTP externo devido a falha temporária de DNS no ambiente de auditoria.
- Não foram revalidados nesta execução: logs runtime de 24h, Auth/MFA live settings, sessão/refresh revocation em produção, Storage cross-tenant, webhooks/replay, cron/outbox, backups/PITR, source maps/secret rotation e migration checksums.
- Nenhuma alteração de código, migration, SQL de escrita, grants/policies, configuração, secret, dados, permissões, merge ou deploy foi executada.
- Estado global: INCOMPLETA.


## Atualização — 2026-12-30 13:55 UTC

- HEAD main revalidado: `d9bd0319129515bb2b909bc1881f30f3fb9a044e`.
- Branch de correção nova: `security/remediation-2026-12-30`, criada diretamente desse SHA.
- PR draft #792: `fix(security): make homepage maintenance lookup fail-open`; head `13243ae604f965fee0fb7f3ab0f1d46324708330`.
- F-007: corrigido o caminho de exceção inesperada na homepage. A homepage passa a continuar em fail-open e só apresenta manutenção quando o estado foi efetivamente confirmado como ativo. Contrato QA atualizado. Validação CI/E2E ainda pendente; estado permanece EM CORREÇÃO.
- F-006: o código atual da main já evita enviar IDs de perfil CRM como fallback ao Auth Admin. Falta validação runtime/métricas atuais para fechar o finding.
- F-008: o código atual da main já trata resultados duplicados como ambíguos, sem escolher um perfil. Falta validação runtime e eventual reconciliação de dados, que não foi autorizada.
- F-010: permanece NÃO VERIFICADO/BLOQUEADO para alteração; não foram alteradas regras de branch. F-013: continua confirmado; migration SECURITY DEFINER não criada nem aplicada porque requer autorização específica.
- F-002/F-003/F-005/F-009 e áreas críticas mantêm-se pendentes. Nenhum merge, deploy, SQL/migration, grant, secret ou alteração de permissões foi executado.


## Follow-up de validação — 2026-12-30 13:57 UTC

- Vercel Production deployment `dpl_BKSa41vX6zAdRzkGUCiytfdGsfjb` confirmado READY, branch `main`, SHA `d9bd0319129515bb2b909bc1881f30f3fb9a044e`; alias `barbers.silentra.me` associado. F-012 pode ser considerado resolvido quanto ao alinhamento SHA/deployment, mantendo smoke HTTP independente como limitação.
- Vercel runtime errors: nenhuma ocorrência agregada na janela de 24h consultada. Isto não prova ausência de falhas fora da janela nem valida por si só F-006/F-007/F-008.
- PR #792: Dependency Review passou; CI #52764407762 continua IN_PROGRESS no step Lint; build, QA, API/security, regressões e smoke ainda pendentes. Não marcar F-007 resolvido.
- O PR #792 continua draft e não foi merged/deployed. Nenhuma escrita em produção, alteração de permissions, secrets, migrations ou grants.


## Revalidação e remediação — 2026-12-30 22:12 UTC

### GitHub
- HEAD de `main` confirmado pela branch API: `1dd21d2156324abe3c56f3fadcc508acdecfb765`, commit `feat: implement special-hour requests`, assinatura verificada.
- PR #792: draft, head `13243ae604f965fee0fb7f3ab0f1d46324708330`, base SHA antigo `d9bd0319129515bb2b909bc1881f30f3fb9a044e`. Dependency Review success; CI run #8498 terminou failure no step Lint. PR não foi integrado nem publicado.
- Nova branch `security/remediation-2026-12-30-main-1dd21d2`, criada diretamente do HEAD atual. PR draft #796, head `dc03f32c125403a84aadbb581d761f84a863e09b`, base main SHA `1dd21d2156324abe3c56f3fadcc508acdecfb765`.
- PR #796 altera apenas `app/page.tsx` e `scripts/qa/public-booking-maintenance.mjs`: captura exceção inesperada do lookup de manutenção, mantém a homepage em fail-open e reforça a assertion QA. Ainda sem CI/E2E/status checks associados no momento da recolha.
- Não houve merge, deploy, alterações de regras de proteção ou writes de produção.

### Estado da remediação
- F-007: EM CORREÇÃO; PR #796 substitui a proposta obsoleta #792. Exige CI, QA, E2E relevante, revisão do diff e validação runtime independente antes de fechar.
- F-013: ABERTO/confirmado e BLOQUEADO para migration/DDL, pois a autorização específica anterior foi recusada. Apenas investigação read-only permitida.
- F-010: ABERTO/confirmado; nenhuma alteração ao ruleset/branch protection autorizada ou executada.
- F-002/F-003/F-005/F-009 e áreas críticas permanecem pendentes conforme os findings e limitações já registados.
- Estado global: INCOMPLETA; não declarar release pronto para produção.


### Follow-up CI — 2026-12-30 22:13 UTC

- PR #796 Dependency Review #360: success.
- CI #8589: in progress; dependências instaladas com sucesso, Lint em execução, build/QA/security/regressões/smoke pendentes.
- Não foi devolvido workflow Isolated authenticated E2E para o head #796.
- Vercel Deployments status check: success, sem evidência de production deployment/alias.
- PR #796 continua draft, sem merge ou deploy. F-007 continua EM CORREÇÃO.


## Follow-up — CI e F-013 — 2026-12-30 22:16 UTC

- CI #8589 do PR #796 falhou no Lint devido a `react-hooks/error-boundaries`: JSX de `PlatformMaintenancePage` estava dentro de try/catch. Correção aplicada na mesma branch, com estado calculado dentro do try/catch e JSX renderizado depois. Novo head `a22ba56efb9a1e09ab7ef5aaf30c3d152536c618`; CI do novo head ainda não apareceu na consulta.
- F-013: catálogo live confirma função `SECURITY INVOKER`, owner postgres, search_path public, executa UPDATE em shops com valores de NEW; trigger AFTER INSERT OR UPDATE na tabela barbershops. Não é trigger de DELETE nem está diretamente associado a eliminação de Auth. Privilégio UPDATE autenticado existe; anon não tem UPDATE. Policies exigem owner/admin do mesmo tenant e MFA. A hipótese de falha durante Auth delete fica sem suporte nesta evidência.
- F-013 mantém-se em investigação; não alterar para SECURITY DEFINER sem uma reprodução que demonstre falha real e análise de RLS. Sem DDL/migration.


## Follow-up — correção do contrato QA — 2026-12-30 22:xx UTC

- A CI #8590 do PR draft #796 terminou com **failure** no job Essential CI, step API and security checks. O build de produção e os contratos de design/acessibilidade executaram; a falha concreta ocorreu em qa:public-booking-maintenance.
- Causa: a assertion QA usava uma regex global que atravessava o catch e encontrava o JSX corretamente renderizado depois do bloco. Portanto, era um falso positivo do teste; não demonstrava JSX dentro do try/catch.
- Correção aplicada em scripts/qa/public-booking-maintenance.mjs: o teste agora extrai apenas o corpo do bloco try até ao respetivo catch e verifica que esse corpo não contém JSX. Commit: 4cd04485e56655821fcbbf5a4ff7366dfe26bd1e.
- PR #796 continua draft/open, head atualizado para esse commit, base main 1dd21d2156324abe3c56f3fadcc508acdecfb765; main não avançou na consulta. O commit novo ainda não tinha workflows/status checks associados no instante da recolha.
- F-007 permanece EM CORREÇÃO até CI completa, E2E relevante, revisão do diff e validação runtime independente. Vercel status check success anterior não é prova de publicação em produção.
- Nenhuma migration, DDL, SQL de escrita, alteração de grants/policies, secret, ruleset, merge ou deploy foi executado. F-013 e F-010 mantêm os bloqueios de autorização já documentados.


## Estado CI atualizado — 2026-12-30 22:xx UTC

- Após o commit de correção 4cd04485e56655821fcbbf5a4ff7366dfe26bd1e, GitHub Actions iniciou CI #8594 (run 52856585353), atualmente IN_PROGRESS; Dependency Review #365 terminou SUCCESS.
- Na última consulta, setup/checkout/dependências concluíram e o Lint estava IN_PROGRESS; build, QA, API/security, regressões e smoke ainda pendentes.
- Main permanece em 1dd21d2156324abe3c56f3fadcc508acdecfb765. PR #796 continua draft/open, sem merge ou deploy. Não há conclusão sobre F-007 até terminar a CI, validar E2E e runtime.


## Atualização — CI concluída e revisão F-013 — 2026-12-30 23:xx UTC

### PR #796 / F-007
- CI #8594 (run 52856585353) terminou SUCCESS no commit 4cd04485e56655821fcbbf5a4ff7366dfe26bd1e. Essential CI passou: lint, production build, design/UX/accessibility contracts, API/security checks, regressões e smoke. O smoke confirmou 17/17 rotas. CodeQL terminou SUCCESS; Dependency Review #365 terminou SUCCESS.
- O step de arranque do servidor teve uma tentativa inicial de curl recusada enquanto o servidor iniciava; o wait/smoke posterior passou e confirmou /, /login, /plans, páginas públicas, /api/health e redirects autenticados. /api/health/database devolveu 503 no ambiente CI com Supabase placeholder; o smoke considera este comportamento esperado para o ambiente isolado, não é prova de DB saudável.
- O workflow dinâmico adicional PR #796 é CodeQL (path dynamic/github-code-scanning/codeql), não E2E autenticado. Não foi identificada execução Isolated authenticated E2E para este SHA. CI verde não substitui E2E autenticado nem validação runtime independente.
- PR #796 permanece draft/open, head 4cd04485e56655821fcbbf5a4ff7366dfe26bd1e, base main 1dd21d2156324abe3c56f3fadcc508acdecfb765, dois ficheiros alterados, mergeable=true no snapshot; sem merge/deploy. Vercel check success não prova alias/produção READY.
- F-007: CI validada; manter EM VALIDAÇÃO até E2E relevante e smoke/runtime independente após autorização de publicação. Não fazer merge.

### F-013 — evidência read-only adicional
- Catálogo confirma `sync_barbershop_details_to_shops()` como SECURITY INVOKER, owner postgres, search_path=public, apenas UPDATE de shops por `barbershop_id = NEW.id`; trigger AFTER INSERT OR UPDATE em barbershops, sem evento DELETE.
- Wrapper público `create_barbershop_onboarding(...)` é SECURITY INVOKER e chama `private._impl_create_barbershop_onboarding(...)`, que é SECURITY DEFINER, owner postgres, search_path vazio. O helper insere primeiro em barbershops e só depois cria a linha shops; no INSERT inicial o trigger executa UPDATE sem linha shops correspondente, logo é um no-op esperado. Durante a chamada do helper SECURITY DEFINER, o trigger invoker herda o contexto efetivo do owner da função.
- Outros caminhos de atualização (config, weekly schedule, avatar, directory visibility, settings admin, special-hour) incluem helpers SECURITY DEFINER com owner postgres; a função trigger invoker corre no contexto efetivo desses chamadores. Para updates diretos sob authenticated, as policies observadas em barbershops/shops limitam owner/admin do tenant e exigem MFA, pelo que a atualização secundária também está sujeita a RLS nesse contexto.
- Não há evidência que associe este trigger a eliminação de Auth, nem erro runtime reproduzido. A hipótese inicial de falha de Auth delete não é sustentada. F-013 permanece ABERTO para validação de fluxo real/callers concretos e eventual correlação de logs, mas não há base para alterar SECURITY DEFINER nem para criar migration. Autorização anterior para DDL continua recusada.

### Limites mantidos
- Nenhuma escrita em Supabase, migration, DDL, grants/policies, secret, ruleset, merge ou deploy. F-010 e F-009 continuam dependentes de autorização/ação manual conforme o plano. Release global permanece incompleto devido aos findings e validações pendentes.


## Investigação read-only adicional — F-002 / F-003 — 2026-12-30 23:xx UTC

### F-002 — privilégios pg_net (evidência forte de regressão)
- `pg_net` está registado em `extensions` (v0.20.4), mas os seus 12 objetos de função e 3 relações pertencem ao schema `net`.
- ACL live do schema `net`: `PUBLIC`, `anon`, `authenticated`, `service_role`, `postgres` e roles de Supabase têm USAGE. `has_schema_privilege` confirma USAGE para anon/authenticated.
- Para as 12 funções em `net`, incluindo `http_get`, `http_post`, `http_delete`, `http_collect_response` e helpers internos, `proacl` está NULL; o ACL default efetivo concede EXECUTE a PUBLIC. `has_function_privilege` confirma EXECUTE para anon/authenticated nas funções consultadas.
- O ledger live contém `20261228002231 restrict_pg_net_to_privileged_roles` e `20261228002247 explicitly_revoke_pg_net_public_access`, mas os respetivos ficheiros não existem na branch main atual. Existe depois a migration `20261228025825_reinstall_pg_net_in_extensions_schema.sql`, que faz DROP EXTENSION e CREATE EXTENSION sem uma revogação explícita posterior de USAGE/EXECUTE. A sequência é consistente com a reintrodução dos ACLs por defeito após a hardening anterior; tratar como causa provável forte, não como prova absoluta até validar a execução histórica e o comportamento da extensão.
- **Estado:** F-002 permanece ABERTO / ALTA PRIORIDADE. Não executar REVOKE/GRANT nem alterar schema/extension sem autorização específica. Plano: validar chamadas legítimas e roles dependentes; preparar hardening pós-reinstalação com permissões mínimas, testar em ambiente isolado e pedir autorização antes de qualquer alteração.

### F-003 — migration history / ficheiros
- Supabase `list_migrations`: 448 entradas live. A branch main contém 439 ficheiros em `supabase/migrations`.
- A comparação por slug encontrou versões live sem ficheiro correspondente na main, incluindo `restrict_pg_net_to_privileged_roles`, `explicitly_revoke_pg_net_public_access`, `harden_security_definer_search_paths`, `harden_remaining_security_definer_search_paths`, `enforce_team_seat_limits_on_enterprise_invites`, `sync_enterprise_professional_invite_acceptance`, `remove_legacy_tenant_wide_write_policies` e `restore_tenant_write_policies_with_restrictive_guards`. Alguns outros casos podem ser renomeações/versões equivalentes e exigem reconciliação individual.
- Existem também ficheiros na main com timestamps que diferem dos respetivos registos live (por exemplo, o conjunto de special-hour requests), pelo que a diferença de contagens não deve ser interpretada isoladamente como migrations perdidas. Não executar repair, migration sync ou DDL; reconciliar versões, hashes e conteúdo numa análise read-only primeiro.
- **Estado:** F-003 ABERTO / CONFIRMADO como drift documental a reconciliar; sem escrita no ledger nem aplicação de migrations.

### Estado global após esta recolha
- F-007: CI #8594 SUCCESS, CodeQL SUCCESS, Dependency Review #365 SUCCESS e smoke 17/17; PR #796 continua draft. Falta E2E autenticado e validação runtime independente.
- F-013: hipótese de falha em Auth DELETE não sustentada; sem reprodução runtime e sem DDL.
- F-002 tornou-se prioridade devido a permissões live mais amplas do que o esperado após migração de reinstalação.
- Nenhuma escrita em Supabase, alteração de ACL, migration, secret, ruleset, merge ou deploy foi executada.


## F-002 — confirmação de privilégios em objetos pg_net — 2026-12-30 23:xx UTC

A análise read-only adicional elevou a preocupação sobre os grants live:
- `net.http_request_queue` e `net._http_response`: RLS desativada; ACL concede `arwdDxtm` a PUBLIC (todos os privilégios de tabela). `has_table_privilege` confirma INSERT e SELECT para anon e authenticated.
- `net.http_request_queue_id_seq`: ACL concede privilégios de sequência a PUBLIC; anon/authenticated conseguem SELECT.
- `net.http_get`, `net.http_post`, `net.http_delete` e helpers têm `prosecdef=false` (SECURITY INVOKER), mas as funções e o schema `net` têm EXECUTE/USAGE efetivos para PUBLIC, anon e authenticated. Os corpos HTTP inserem diretamente na queue e chamam `net.wake()`; não foi executada qualquer chamada de rede.
- `pg_net` está registado em `extensions`, mas os seus objetos membros (12 funções, 3 relações) residem em `net`. A migration versionada `20261228025825` recria a extensão sem um passo explícito subsequente de revogação. Os registos live anteriores de revogação existem, mas os ficheiros dessas migrations não estão na main atual.
- A leitura de `current_setting('pgrst.db_schemas', true)` devolveu NULL; por isso, a exposição de `net` através da Data API/PostgREST continua NÃO CONFIRMADA. Não afirmar exploração remota. Contudo, os privilégios SQL de PUBLIC/anon/authenticated são efetivos no catálogo e constituem uma configuração insegura que exige correção controlada.

**Reavaliação:** F-002 passa de severidade Média para **Alta (condicional à superfície de acesso)**. Potencial: submissão de pedidos HTTP arbitrários e leitura/escrita da queue/responses por roles não privilegiados caso o schema esteja exposto ou exista acesso SQL com esses roles. Exploração não demonstrada e não testada. Bloqueado para correção em produção até autorização específica para alterações de grants/schema. A correção proposta deve revogar permissões PUBLIC/anon/authenticated sobre schema, funções, tabelas e sequências de pg_net e conceder apenas aos roles de serviço estritamente necessários, mas só após confirmar dependências e validar em ambiente isolado.


## Follow-up — dependências pg_net e Storage — 2026-12-30 23:xx UTC

### F-002 — callers legítimos confirmados
- Pesquisa na main encontrou chamadas `net.http_post` apenas nas migrations/definições de cron de booking automation outbox, appointment reminders, waitlist offers, marketing e subscription expiry notifications.
- `cron.job` live confirma cinco jobs relacionados, todos com `username=postgres`: `silentra-appointment-reminders`, `silentra-booking-automation-outbox`, `silentra-booking-waitlist-offers`, `silentra-marketing` e `silentra-subscription-expiry-notifications`.
- Isto demonstra que os callers conhecidos não necessitam de privilégios anon/authenticated. O plano mínimo de correção pode preservar execução de `postgres`/roles internos necessários e remover PUBLIC/anon/authenticated, depois de validar eventuais outros consumidores. Não foi feita chamada HTTP nem alteração de grants.

### Storage — revisão read-only parcial
- Buckets: `avatar`, `banner` e `professional-photos` são públicos; `crm-client-reference-photos` e `customer-reference-photos` são privados.
- `storage.objects` e `storage.buckets` têm RLS ativa. A única policy devolvida em `storage` é SELECT público limitado a buckets `avatar` e `banner`; não há policy client-side para buckets privados nem para escrita direta.
- Rotas analisadas: CRM reference photos usa `requireModuleContext`, valida cliente no barbershop atual, consentimento ativo, grava em path derivado de `barbershopId/clientId`, e emite signed URLs de 300s; customer portal filtra por `auth_user_id` e emite URLs de 300s; media upload valida tenant/profissional e deriva o path a partir do `barbershopId`, usando admin client no servidor.
- A amostra não demonstra cross-tenant exposure nos três fluxos analisados. A auditoria Storage permanece PARCIAL: falta inventário de todos os endpoints, buckets, signed URL lifecycle, objetos órfãos e validação runtime negativa entre tenants. Não alterar policies/grants.

 
## Estado atual adicional — recolha read-only de 2026-12-30

### Código e baseline
- `main` HEAD: `2743698353c07042589977b78dcdbd9c51ec0f6d`.
- Supabase produção: PostgreSQL 17.12.0.002, projeto ACTIVE_HEALTHY na região eu-west-1.
- Ledger live: 451 migrations; árvore de `main`: 442 ficheiros SQL.

### F-002 — pg_net: reclassificação
- `pg_net` v0.20.4 está registado em `extensions`; os objetos membros continuam no schema `net`, owner `supabase_admin`.
- `net` tem USAGE por PUBLIC, anon, authenticated, service_role e roles internos. As funções têm ACL NULL/default, com EXECUTE efetivo por PUBLIC. As tabelas `http_request_queue` e `_http_response` têm ACL explícita PUBLIC com todos os privilégios; RLS está desativada. Estes grants são confirmados no catálogo, mas não são prova de que a API pública os exponha.
- Event trigger ativo `issue_pg_net_access` chama `extensions.grant_pg_net_access()` em CREATE EXTENSION e concede USAGE de `net` a anon/authenticated e roles internas. O script oficial da extensão também aplica grants PUBLIC às tabelas; a documentação Supabase explica que estes grants são geridos pela plataforma e que REVOKE como postgres não tem efeito, porque os objetos pertencem a supabase_admin.
- `anon` e `authenticated` são NOLOGIN; `pg_net.username=postgres`. Os cinco cron jobs identificados usam postgres. O `supabase/config.toml` versionado expõe apenas `public` e `graphql_public`; a configuração efetiva PostgREST/Data API de produção não foi obtida via ferramentas disponíveis.
- Documentação consultada: https://supabase.com/docs/guides/database/extensions/pg_net e https://supabase.com/kb/troubleshooting/revoking-access-to-pg_net-objects-has-no-effect-0bbc16.
- Conclusão corrigida: não há exposição remota demonstrada; o desenho documentado é seguro desde que `net` permaneça não exposto e os logins SQL continuem confiáveis. Não executar REVOKE/GRANT, nem tentar contrariar ACLs geridos por supabase_admin. F-002 permanece em investigação apenas para confirmar a configuração efetiva de exposição.
  
### F-014 — RPC de configuração do Horário Especial
- A função `public.set_special_hour_requests_enabled(uuid,boolean)` está no schema public, owner postgres, SECURITY DEFINER, search_path=public; authenticated tem EXECUTE e anon não.
- O corpo verifica autenticação, pertença do user à barbearia e role owner/admin; não verifica o nível MFA via `private.current_session_meets_mfa_assurance()`.
- `public.barbershops` tem policy restritiva `mfa_assurance_required` para UPDATE/ALL. O helper verifica AAL2 quando existem fatores verificados; postgres tem BYPASSRLS. A função SECURITY DEFINER contorna a policy e não replica explicitamente o controlo MFA.
- Security Advisor Supabase em 2026-12-30 reportou um WARN `authenticated_security_definer_function_executable` nesta função. O teste pgTAP existente valida permissões e restantes contratos de Special Hours, mas não testa AAL1/AAL2 para esta configuração.
- Classificação provisória: F-014 ABERTO, severidade Média; testar AAL1 com fator verificado (deve falhar) e AAL2 (deve passar), sem alterar produção.

### F-003 — reconciliação de migrations
- 442 ficheiros em main / 451 entradas live.
- 274 correspondências exatas de versão; 167 correspondências de nome com versão diferente; 11 registos sem ficheiro com o mesmo nome. Existe uma situação inversa com nome histórico/versão divergente.
- Não interpretar os 9 registos de diferença como migrations perdidas; há vários casos de timestamps alterados e nomes legados. Reconciliar statement SQL, conteúdo atual, git history e idempotency/proveniência antes de qualquer repair.

### F-010 — GitHub ruleset
- Ruleset ativo ID 17378179, target branch default, contém somente `deletion` e `non_fast_forward`. Não exige pull request, aprovação ou checks.
- Endpoint de branch protection clássica devolveu 403; esse aspeto permanece não verificado. Não modificar ruleset sem autorização.

### PR #796 / F-007
- PR continua draft/open, head `4cd04485e56655821fcbbf5a4ff7366dfe26bd1e`, base antiga `1dd21d2156324abe3c56f3fadcc508acdecfb765`; main atual `2743698353c07042589977b78dcdbd9c51ec0f6d`.
- Essential CI #8594, CodeQL e Dependency Review passaram. Supabase Preview foi skipped; não há E2E autenticado associado ao SHA. F-007 não está fechado.

 
## Estado adicional — 2026-12-30 (main 87128f)

- Main HEAD: `87128fcef4d4c8816496c3f3f7128262abf00046`. Supabase produção continua saudável (PG 17.12.0.002); queries realizadas nesta iteração foram SELECT-only.
- Migrations: 442 ficheiros no repositório, 451 entradas live; 274 versões exatas, 167 nomes com versão divergente e 10 registos sem correspondência exata de versão/nome. Ver a reconciliação detalhada em FINDINGS/EVIDENCE. Não executar repair ou db push.
- Ficheiros rastreados que reproduzem estado final de parte do histórico divergente:
  - `20261228025702_reconcile_production_rpc_hardening.sql` consolida as definições SECURITY DEFINER com search_path vazio, limites de seats Enterprise e sync de profissional em convites.
  - `20261206203000_enterprise_location_booking_foundation.sql` contém a implementação final de `create_booking_atomic` com normalização de dígitos coerente com a função live.
  - `20261203170000_harden_storage_and_module_write_permissions.sql` cria guards RESTRICTIVE de permissões de módulo para services/professionals e outras tabelas.
  - `20261202211956_enforce_mfa_assurance_for_authenticated_rls.sql` cria guards MFA RESTRICTIVE.
- A diferença principal ainda aberta é o par live `20261228024214` / `20261228024239`: produção mantém policies tenant permissivas com os nomes antigos `Permitir ...`, enquanto main tem policies tenant canónicas com nomes diferentes. Os guards RESTRICTIVE atuais estão presentes e limitam as operações, mas não foi demonstrada equivalência comportamental completa entre helpers `get_my_barbershop_id()` e `current_barbershop_id()`. F-003 permanece ABERTO até comparação funcional/pgTAP de uma base descartável autorizada.
- F-014: SECURITY DEFINER `set_special_hour_requests_enabled` continua sem chamada explícita a `private.current_session_meets_mfa_assurance()`. SECURITY INVOKER não é correção direta: authenticated não tem SELECT/UPDATE nem column UPDATE em `public.barbershops`. Correção candidata é validação explícita AAL/MFA dentro do RPC mantendo a autorização tenant/role e search_path vazio; requer migration e testes AAL1/AAL2. Nenhuma escrita executada.
- F-007: PR draft #799 aberto; Essential CI ainda IN_PROGRESS; CodeQL, Dependency Review e análise JS/TS/Actions SUCCESS; Supabase Preview SKIPPED. Vercel main SHA 87128f READY e alias barbers.silentra.me confirmado, mas não inclui a correção do PR.
- Auditoria e release continuam incompletos.


## Atualização de estado — 2026-12-30 (continuação)

- Main permanece em 87128fcef4d4c8816496c3f3f7128262abf00046.
- Branch documental permanece audit/security-baseline-2026-12-28; HEAD anterior à presente atualização: beace75afa9b11adeb5402f3a6d31b2c7c4c463e.
- PR #799 permanece open/draft/unmerged, agora no head dd3c0aab1fde34d85b927b3ecff8b61f43b6211d, base main 87128f....
- O Essential CI falhou inicialmente devido a uma expectativa antiga em scripts/qa/database-security-contracts.mjs: o serviço já usa a view barbershop_dashboard_settings, não a tabela base. A verificação foi alinhada com a arquitetura atual e agora valida tenant, MFA, allowlist de colunas e permissões da view. A nova CI permanece IN_PROGRESS no build de produção na última consulta; lint e instalação passaram. Os restantes checks de segurança/análise indicados no README passaram; Supabase Preview skipped.
- F-003 recebeu evidência read-only adicional sobre a equivalência do tenant lookup e a aplicação AND dos guards RESTRICTIVE. Continua aberto para validação funcional completa e reconciliação histórica.
- F-002 continua não verificado quanto à configuração PostgREST efetiva; os parâmetros consultados por current_setting devolveram NULL.
- Vercel production continua READY para o SHA main 87128f... e alias barbers.silentra.me; não inclui o PR. Não foi possível confirmar smoke HTTP independente.
- Nenhuma ação restrita foi executada: sem writes SQL/produção, migrations/DDL, ACL/policies/grants, secrets, ruleset, merge ou deploy. O estado global mantém-se incompleto.


## Resultado CI — 2026-12-30

Essential CI no head dd3c0aab1fde34d85b927b3ecff8b61f43b6211d terminou SUCCESS. Production build, lint, design/UX/accessibility contracts, API/security checks, product/billing/Admin regressions e CI-local smoke terminaram com sucesso. A auditoria API cobriu 293 route handlers; a auditoria estática 1472 ficheiros; 169 product contracts e 43 checks de pagamentos manuais passaram. Smoke test verificou 17/17 rotas no servidor local da pipeline.

Limites importantes: a pipeline usou NEXT_PUBLIC_SUPABASE_URL e anon key de placeholder; /api/health/database respondeu 503. Este resultado não valida a ligação Supabase real nem a produção. O build também avisou que não existia Sentry auth token e não criou release/source maps nesta execução; não inferir a configuração do deployment real. CodeQL, Dependency Review, Analyze JS/TS e Analyze Actions SUCCESS; Supabase Preview SKIPPED.

PR #799 permanece draft, aberto e unmerged. F-007 continua EM VALIDAÇÃO até smoke/runtime independente da homepage em produção e integração autorizada. A produção permanece no commit main 87128f..., sem a alteração do PR.


## Observabilidade e workload — atualização 2026-12-30

F-006: Sentry mostra zero issues unresolved level:error nos últimos 7 dias. Quatro grupos históricos desse intervalo estão todos resolved. O erro de checkout (2 ocorrências, 03:36 UTC de 30-12) era compatível com o UI antigo a permitir applyPromotionCode mesmo quando a sessão Stripe não aceitava códigos. O commit 9ba953c46d073032652c61da27955b9367ecdb0d, às 03:42:59 UTC, passou a esconder os controlos quando a resposta da sessão não autoriza promoções; o código atual recebe allowPromotionCodes do backend e guarda a condição. Outros erros resolved: insertBefore em /agendadovictor (1), hydration da homepage (6, última em 24-12) e downtime monitor (1, 24-12). Vercel não encontrou runtime errors em 24h; logs error/fatal agrupados em 30m vazios. Retenção de logs individuais limitada a uma hora no plano Hobby.

Supabase logs nas últimas 24h não mostram respostas 5xx nas fontes edge, PostgREST, Auth e Storage; também não foi encontrada a palavra error nas mensagens Postgres, workflow, Auth, Storage e PostgREST consultadas. Esta evidência reduz a urgência imediata, mas não cobre todos os percursos, browsers ou métricas de latência.

F-005: pg_stat_statements stats_reset = 2026-12-15 00:51:22 UTC. Desde esse reset, chamadas mais frequentes incluem global maintenance (22.966; média 11,20 ms), MB WAY expiry (4.596; 47,61 ms), booking completion (2.298; 50,61 ms). get_platform_admin_reports tem 59 chamadas e média 462,59 ms. Crons de maintenance, MB WAY e booking completion estão agendados a cada minuto, 5 minutos e 10 minutos, respetivamente; contadores são compatíveis com cadência, mas não bastam para concluir indexação/latência. F-005 continua aberto.


## Estado operacional — produção e PRs — 2026-12-31

Main está em `1485d4a81eb9646d74bf601390069236affa52b9`. O deployment Vercel `dpl_5eTiozmVftPZpSG1P4ZnyQHtuAbB` está READY em production, com `barbers.silentra.me` atribuído. Smoke HTTP real devolveu 200 na homepage, login, `/api/health` (healthy) e `/api/health/database` (healthy). Source maps foram carregados no Sentry para Node.js e Edge. F-012 fica validado para deployment/rotas básicas, sem substituir testes funcionais mais amplos.

PR #799 (F-007) foi alinhado à main atual, head `cb7980beac76b7fe2685d0616c2ac2cda01517e1`, base `1485d4a...`, open/draft/unmerged/mergeable. CodeQL, Dependency Review e análises JS/TS/Actions success; Essential CI ainda IN_PROGRESS. O smoke da produção não exercita o caminho de exceção inesperada do helper de manutenção, pelo que F-007 continua em validação.

PR #800 (F-008), head `4ff88094be5271ecca7cac6fba27e906ca71346d`, base `1485d4a...`, open/draft/unmerged/mergeable. Essential CI/CodeQL/Dependency Review/Analyze JS-TS/Actions success. E2E autenticado local já arrancou Supabase descartável, aplicou migrations e passou pgTAP; build da app em execução. Ainda sem resultado do teste de perfil duplicado no último poll.

F-005: nova leitura das 447 FKs públicas encontra 233 sem índice de prefixo esquerdo estrito e 224 sem cobertura das leading columns por qualquer ordem, em 107 tabelas. Nenhuma destas tabelas excede 1 MB ou 10.000 linhas estimadas; a maior tem 496 kB. Sem criação/remoção de índices; avaliar com plans e crescimento.


## Revalidação dos checks — 2026-12-31

PR #799: Essential CI, CodeQL, Dependency Review, Analyze Actions e Analyze JS/TS passaram. Supabase Preview skipped. Continua open/draft/unmerged/mergeable na base main 1485d4a....

PR #800: Essential CI, CodeQL, Dependency Review, Analyze Actions e Analyze JS/TS passaram. Workflow Isolated authenticated E2E continua em build contra a Supabase descartável após migrations e pgTAP concluídos com sucesso. Ainda não foi executado o cenário de perfis duplicados. Mantém-se open/draft/unmerged/mergeable.


## F-005 — relatório de administração e planos — 2026-12-31

A média observada de `get_platform_admin_reports(30)` é 462,59 ms em 59 chamadas desde o reset de pg_stat_statements em 15-12. A função faz várias contagens, incluindo a tabela `platform_api_logs` (28 MB, ~75.565 linhas estimadas). O plano read-only da contagem por data usa `platform_api_logs_created_at_idx`; a contagem filtrada para 5xx usa Index Only Scan em `platform_api_logs_status_created_at_idx`. O índice `platform_api_logs_route_created_at_idx` tem 7.776 kB e contador idx_scan=0 na leitura atual, sem base suficiente para remover. F-005 permanece aberto para monitorização e avaliação por workload; nenhuma alteração de índices.


## F-013 — confirmação da cadeia de execução — 2026-12-31

Catálogo live confirmou FK `barbershops.created_by -> auth.users(id) ON DELETE SET NULL`; o efeito referencial atualiza barbershops.created_by. O trigger `trigger_sync_barbershop_details` é AFTER INSERT OR UPDATE em `public.barbershops` e chama `public.sync_barbershop_details_to_shops()`. A função executa UPDATE em `public.shops`, é SECURITY INVOKER (prosecdef=false), search_path public. `shops` tem RLS ativo e `supabase_auth_admin` não tem UPDATE em `shops` nem `barbershops`. Esta cadeia é coerente com os dois HTTP 500 Auth documentados por permission denied on table shops (42501). Não houve DELETE experimental nem DDL; a correção permanece bloqueada.


## Estado E2E e Advisor — 2026-12-31

PR #800 na execução original `52866149393` terminou E2E SUCCESS: onboarding/tenant isolation, MFA AAL1/AAL2 e provisioning Silentra Admin passaram. O log confirma explicitamente duplicate profile emails → GET ambiguous e POST HTTP 409, sem provisioning/associação. O resultado Admin inclui 18 cenários; tenant purge sintético concluído e stack local descartada.

Foi registado um aviso de cleanup separado em `booking-tenant-isolation.mjs`: uma entre sete identidades sintéticas não foi apagada, com mensagem Auth genérica `Database error deleting user`. O log não identifica label/código; não há prova de relação com F-013. O novo head do PR adiciona diagnóstico por etiqueta/código sem UUID/email: `b8548fd79f383f16e536401e788e1175fb111f51`. A segunda execução `52867877399` está IN_PROGRESS a iniciar Supabase local, sem logs ainda disponíveis.

Supabase Advisor: um warning Security (RPC de Horário Especial/F-014); zero warnings Performance e Health. Não foram efetuadas alterações live.


## Revalidação operacional — 2026-12-31 10:48 UTC

### Refs e produção
- `main` HEAD confirmado: `cc6d4fbc31cd7057fc10cfb107b01cc796864a1a`.
- Branch documental antes desta atualização: `7a97a01ac157e0f87e60512612213f0cf9712875`.
- Vercel deployment `dpl_5S9vF8Wkf5DNrwfTqTDqJmhdGVsn`: READY, target production, Git SHA igual ao HEAD atual de main, alias `barbers.silentra.me`. A leitura confirmou estado/alias, mas não foi possível repetir o smoke HTTP através do leitor web nesta execução.
- Supabase projeto ACTIVE_HEALTHY, PostgreSQL 17.12.0.002.

### Supabase — recolha read-only
- 176 tabelas públicas com RLS ativa.
- O único SECURITY DEFINER em schema public com EXECUTE efetivo para authenticated é `set_special_hour_requests_enabled(uuid,boolean)`; permanece SECURITY DEFINER com `search_path=public`. O Security Advisor reporta um warning correspondente (F-014).
- 106 tabelas com RLS e sem policies aparecem como notices informativos; não inferir exposição: confirmar grants e utilização backend-only individualmente.
- 233 FKs sem índice de cobertura aparecem no Performance Advisor; manter triagem por workload/EXPLAIN, sem indexação em massa.
- `pg_net` v0.20.4 permanece instalado no schema `extensions`. `current_setting('pgrst.db_schemas', true)` e `pgrst.db_extra_search_path` continuam NULL na sessão SQL; isso não revela a configuração efetiva do PostgREST. `anon` e `authenticated` são NOLOGIN; os restantes roles LOGIN observados são roles internos da plataforma. A exposição Data API de `net` não foi confirmada.
- Logs unificados entre 2026-12-30 10:48 UTC e 2026-12-31 10:48 UTC: 11.993 edge, 81 PostgREST, 671 Auth e 73 Storage entries; zero status 5xx nas quatro fontes.

### GitHub / CI
- CI de main no SHA atual: run #8640 SUCCESS.
- PR #799: head `cb7980beac76b7fe2685d0616c2ac2cda01517e1`, base `1485d4a81eb9646d74bf601390069236affa52b9`, open/draft/unmerged. Essential CI #8635 SUCCESS; Dependency Review SUCCESS. Continua sem integração e sem teste runtime controlado do erro inesperado.
- PR #800: head `b8548fd79f383f16e536401e788e1175fb111f51`, base `1485d4a81eb9646d74bf601390069236affa52b9`, open/draft/unmerged. E2E #3441 SUCCESS: migrations locais, pgTAP, build, jornadas autenticadas, TOTP AAL1/AAL2 e 18 cenários Silentra Admin passaram; duplicate profiles produziu GET ambiguous + POST 409 sem provisionamento. O log identifica falha de cleanup Auth da identidade sintética `customer-portal`, código 500 / mensagem genérica; stack local destruída. Causa não atribuída.
- Ruleset ativo de main ID 17378179 contém apenas `deletion` e `non_fast_forward`; não exige PR, review ou status checks. A branch API indica proteção clássica desativada / checks enforcement off.

### Novo finding F-015
O workflow `.github/workflows/support-email-cron.yml` corre de cinco em cinco minutos e requer `secrets.CRON_SECRET`. Run agendado #152 (52949566724), em 2026-12-31 10:38:46 UTC, falhou antes do curl: o log mostra `CRON_SECRET` vazio e a mensagem de variáveis obrigatórias. A rota de produção rejeita pedidos sem `CRON_SECRET`; o worker de retry não foi invocado. Não foi consultado nem alterado o valor de qualquer secret. Estado: BLOQUEADO À ESPERA DE AUTORIZAÇÃO/configuração; severidade Média; confiança Alta quanto à falha do job, causa exata da ausência ainda por determinar.

### Limitações
Auth/session e refresh-token revocation exaustivos, configuração MFA global, todos os endpoints Storage e signed URLs, webhooks/replay/idempotência, todas as queues/outboxes/crons, backups/PITR, exposição efetiva PostgREST e configuração/rotação de secrets continuam sem validação integral. Não houve writes, migrations, DDL, ACL/policy/grant, secrets, ruleset, merge ou deploy.


## Estado operacional — 2027-01-01 10:49 UTC

### GitHub / produção
- Último commit observado no histórico de main: `8e39ab26375d4a5769ca969c17950eee8f8894a5`, commit de 2027-01-01 01:39:46 UTC; CI de push associado SUCCESS.
- Deployment Vercel de produção: `dpl_61PuuUFovdK8K1wH2jsMcsb3Wfew`, READY, branch main, SHA `ab5085edab777537dd28006d80c04b91735eca5b`. O deployment está atrás do commit mais recente observado em main. O alias de produção não foi validado por smoke HTTP nesta execução. F-012 reaberto.
- Workflow Support Email Retry Cron: execução agendada #? (run `53084963700`) SUCCESS; job `164383115821` SUCCESS. A resposta do worker foi `ok:true`, processed=0, sent=0, failed=0. O valor do secret permaneceu mascarado e não foi consultado.

### Supabase / produção
- Projeto ACTIVE_HEALTHY; PostgreSQL 17.12.0.002.
- 178 tabelas públicas com RLS ativa.
- Roles anon e authenticated: zero roles cliente com LOGIN.
- pg_net 0.20.4 instalado no schema extensions; pg_cron 1.6.4.
- Única função SECURITY DEFINER pública com EXECUTE por authenticated: `set_special_hour_requests_enabled`; `proconfig={search_path=public}`.
- Security Advisor: 1 warning `authenticated_security_definer_function_executable` e 108 notices `rls_enabled_no_policy`. Os notices não provam exposição; cada tabela exige validação de grants e dependências.
- Histórico live: 456 migrations. Não foi obtida comparação completa por checksum/conteúdo com os ficheiros versionados.

### Limitações
Não foi possível confirmar a configuração efetiva de schemas PostgREST via SQL/Management API. A configuração versionada exclui net, mas não é prova isolada da configuração live. Não foram reexecutados testes Auth/session revocation, Storage cross-tenant completos, webhooks/replay, backups/PITR, revisão integral de rotas/IDOR, Dependabot/secret scanning ou reconciliação de migrations.

### Secrets — metadados Vercel, 2027-01-01 10:52 UTC

Consulta `filter_project_envs(decrypt=false)`; não foram lidos valores.
- `SENTRY_AUTH_TOKEN`: tipo encrypted, targets Production/Preview, securityIssues contém `readable-secret`. F-009 permanece bloqueado à espera de autorização para corrigir o tipo/visibilidade e, se necessário, rodar a credencial.
- `CRON_SECRET`: tipo sensitive, visibility secret, targets Production/Preview, sem securityIssues. A execução agendada de 01/01 foi bem-sucedida.


## Estado operacional — 2027-01-02 10:11 UTC

### GitHub / Vercel
- HEAD atual de main: `ff5429b5e336acc762ed692234560128b01f8ffd`, commit 2027-01-02 10:09:03 UTC (#832).
- CI push #8816 e Isolated authenticated E2E #3577 associados ao SHA atual: ambos `in_progress` no momento da consulta; não contar como sucesso.
- Deployment Vercel production: `dpl_3sqGvEhGt2jeks8RK9S9sHWC7eRn`, READY, SHA `7d8ad315e4ca873a5b7bc0655254806ac657a1a7`; comparação GitHub confirma main seis commits à frente e zero atrás. Aliases devolvidos pelo deployment não incluem explicitamente `barbers.silentra.me`; não foi possível validar o alias customizado nem smoke HTTP (a consulta web ao domínio falhou). F-012 ABERTO.
- Branch API: `protected=true` mas `protection.enabled=false`, required status checks enforcement `off`; F-010 continua sem proteção clássica/checks obrigatórios confirmados.

### Supabase / produção
- ACTIVE_HEALTHY; PostgreSQL 17.12.0.002; eu-west-1.
- Query read-only: 179 tabelas públicas com RLS; 109 destas sem policies. Security Advisor confirma 109 notices INFO `rls_enabled_no_policy`; não equivalem automaticamente a exposição. Advisor também confirma 1 WARN `authenticated_security_definer_function_executable`, a função F-014.
- Ledger `supabase_migrations.schema_migrations`: 462 entradas; versão máxima `20270102100000`. Main tem 453 ficheiros `supabase/migrations/*.sql`; diferença de nove, F-003 mantém-se.
- `set_special_hour_requests_enabled`: SECURITY DEFINER, `search_path=public`, EXECUTE authenticated=true, anon=false. F-014 permanece ABERTO.
- Quatro funções sync de barbershop→shops: SECURITY DEFINER, `search_path=public, pg_temp`; EXECUTE false para authenticated, anon e supabase_auth_admin. F-013 passa a RESOLVIDO — A VALIDAR, pendente de teste runtime independente do delete Auth.
- Performance Advisor foi consultado; notices de FKs/índices não justificam alterações automáticas. Health Advisor devolveu lista vazia nesta consulta.

### Secrets (Vercel metadata, decrypt=false)
- `SENTRY_AUTH_TOKEN`: type encrypted, securityIssues `readable-secret`, targets Production/Preview. F-009 continua BLOQUEADO À ESPERA DE AUTORIZAÇÃO.
- `CRON_SECRET`: type sensitive, visibility secret, sem securityIssues, Production/Preview. F-015 mantém RESOLVIDO, sujeito a monitorização.

### Código revisto nesta execução
- `app/api/silentra-admin/email-templates/route.ts`: GET/POST exigem `requirePlatformAdmin`; POST chama `assertSameOrigin`, valida alias e confirmação explícita, regista resultado em audit_logs. Sem teste runtime nesta execução.
- `app/api/barbershops/contact-email/route.ts`: exige sessão e role owner/admin, limita JSON a 1024 bytes e chave contactEmail, valida email e filtra update pelo barbershop_id do perfil. Sem teste runtime cross-tenant/CSRF nesta execução.

### Limitações
Não foram repetidos testes runtime de Auth delete, MFA AAL1/AAL2, Storage cross-tenant, webhooks/replay, queues/outboxes, backups/PITR, todos os endpoints/IDOR, nem reconciliação de migration contents. Smoke HTTP custom domain não concluído. Não foram consultados valores de secrets.
