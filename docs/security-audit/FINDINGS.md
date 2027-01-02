# Registo cumulativo de findings

**Baseline:** 2026-12-28  
**Nota:** os findings abaixo refletem observações recolhidas no ciclo de auditoria de 28/12/2026. Antes de implementar qualquer correção, confirmar que continuam presentes na `main` e no ambiente relevante.

## F-001 — Política de leitura pública de serviços

- **Severidade:** Média
- **Estado:** EM CORREÇÃO
- **Confiança:** Confirmado quanto à falha de leitura; risco de exposição adicional é preventivo/latente.
- **Área:** Supabase / RLS / booking público

### Observação
A policy `services_public_booking_read` consulta `locations` e `location_services`, mas o role `anon` não tem SELECT nessas tabelas. Uma consulta direta de serviços como `anon` falhou com SQLSTATE 42501 (permissão negada em `public.locations`). A policy também não replica explicitamente todas as condições de visibilidade pública e estado ativo presentes na política de leitura pública de shops.

### Impacto
A leitura pública de serviços pode falhar para visitantes anónimos. A condição incompleta representa também risco latente caso existam serviços associados a shops privados/inativos ou se os dados mudarem. No snapshot observado, os serviços devolvidos pertenciam a shops atualmente públicos e ativos; não foi demonstrada exposição atual de serviços privados.

### Próximo passo
Validar a migration proposta no PR #731 (CI, pgTAP e E2E); só depois da validação independente e autorização específica preparar eventual aplicação em produção.

---

## F-002 — Grants excessivos na extensão pg_net

- **Severidade:** Média (reclassificada em 2026-12-28 após documentação oficial Supabase)
- **Estado:** EM INVESTIGAÇÃO
- **Confiança:** Confirmado quanto aos grants por omissão; exposição pela Data API não confirmada e exploração não demonstrada.
- **Área:** Supabase / PostgreSQL / extensão

### Observação
O schema `net` apresenta USAGE para PUBLIC e `anon`; 12 funções da extensão tinham ACL nula, resultando em EXECUTE por PUBLIC, incluindo funções HTTP como `http_get`, `http_post` e `http_delete`. Foram observadas migrations de hardening anteriores à reinstalação da extensão; a reinstalação posterior poderá ter reposto os privilégios por omissão.

### Impacto
Se o schema/funções estiverem expostos através da Data API, os grants podem permitir que roles não privilegiados invoquem funcionalidades de rede. A exposição efetiva do schema `net` pela Data API não foi confirmada; não afirmar que existe exploração SSRF.

### Próximo passo
Confirmar configuração de schemas expostos, consumidores legítimos de pg_net e privilégios efetivos. Preparar hardening pós-instalação, incluindo default privileges, sem quebrar jobs legítimos. Qualquer alteração em produção exige autorização específica.

---

## F-003 — Divergência no histórico de migrations

- **Severidade:** Alta
- **Estado:** ABERTO
- **Confiança:** Confirmado no snapshot.
- **Área:** Supabase / migrations / release integrity

### Observação
A comparação normalizada por nome encontrou 426 entradas no histórico de produção e 415 ficheiros de migration na branch principal, 12 nomes registados na base de dados sem correspondência por nome na main, 1 ficheiro da main sem nome correspondente no histórico e 5 nomes duplicados no histórico de produção. Foi também observado um mismatch de timestamp/nome para a migration relacionada com `harden_removed_member_scope_cleanup`.

### Impacto
Existe risco de drift entre o estado versionado e o estado aplicado, dificultando reproduções, deploys e rollback. Os números são contagens de snapshot e devem ser novamente recolhidos.

### Próximo passo
Produzir inventário comparativo completo por versão, nome e checksum/conteúdo. Distinguir migrations renomeadas, duplicadas, aplicadas manualmente e ausentes. Não editar o histórico de produção nem aplicar migrations até existir plano aprovado.

---

## F-004 — Testes de segurança incompatíveis com a implementação RPC atual

- **Severidade:** Média
- **Estado:** RESOLVIDO
- **Confiança:** Validado no HEAD atual de main por CI e E2E isolado; falhas antigas eram específicas de branches desatualizadas.
- **Área:** CI / Supabase / RPC / pgTAP

### Observação
Num ciclo anterior, a CI de uma branch de trabalho falhou porque um contrato estático esperava 13 funções com `search_path` vazio e encontrou 14; também falharam 19 de 54 testes pgTAP de RBAC. Os testes inspecionavam definições de funções públicas, enquanto a arquitetura em teste movia implementações para funções privadas e wrappers públicos SECURITY INVOKER.

### Impacto
A pipeline não fornece validação fiável até os testes refletirem a arquitetura pretendida. As falhas não provam, por si só, uma vulnerabilidade em runtime.

### Próximo passo
Reproduzir os testes na main atual e rever cada assertion. Validar as implementações privadas e acrescentar testes comportamentais de autorização/isolamento por tenant. Não transportar alterações de branches antigas.

---

## F-005 — Índices: redundância potencial e cobertura de foreign keys

- **Severidade:** Média
- **Estado:** EM INVESTIGAÇÃO
- **Confiança:** Sinais confirmados por advisor/catálogo; impacto real por query não demonstrado.
- **Área:** PostgreSQL / performance

### Observação
O advisor reportou 228 foreign keys sem índices de cobertura e 221 índices sem utilização registada. Uma análise de catálogo identificou 8 pares de índices duplicados ou quase idênticos.

### Impacto
Pode existir custo de escrita e manutenção de índices redundantes, ou consultas/junções lentas sem índices adequados. As métricas de utilização dependem da janela desde o último reset e do workload observado.

### Próximo passo
Analisar constraints, queries reais, planos EXPLAIN (ANALYZE, BUFFERS) em ambiente seguro e estatísticas de workload antes de propor alterações. Não remover nem criar índices sem validação.

---

## F-006 — Latência e erros em endpoints de booking/onboarding

- **Severidade:** Média
- **Estado:** EM INVESTIGAÇÃO
- **Confiança:** Métricas observadas no snapshot de 7 dias.
- **Área:** API / performance / fiabilidade

### Observação
No snapshot anterior, foram observadas estas métricas:
- `/api/shops/[id]/booking-data`: 760 pedidos, p95 1,52 s, p99 2,05 s, 18 respostas 5xx.
- `/api/customer-portal/appointments`: 44 pedidos, p95 2,27 s, p99 6,75 s.
- `/api/onboarding/draft`: 24 pedidos, p95 2,17 s, p99 9,50 s.
- `/api/bookings`: 5 pedidos, p95 2,07 s.

### Impacto
Potencial degradação da experiência e falhas em fluxos críticos. A amostra de alguns endpoints é pequena.

### Próximo passo
Atualizar métricas, correlacionar 5xx com traces/logs e analisar queries lentas. Não inferir causa sem traces.

---

## Áreas críticas ainda não verificadas

Estas áreas não devem ser consideradas seguras até existir evidência atual:

- Isolamento multi-tenant de Storage em upload, download, listagem e eliminação.
- Configuração global de MFA e proteção contra passwords comprometidas.
- Fluxos completos de refresh token, logout, rotação e revogação de sessões.
- Autorização e IDOR em todas as rotas/API handlers, incluindo staff.
- Webhooks e billing E2E, incluindo retries, duplicados e eventos fora de ordem.
- Backups, PITR e teste de recuperação.
- Exposição efetiva de schemas PostgreSQL através da Data API.
- GitHub branch protection, secret scanning e Dependabot.
- Verificação de source maps e redaction de dados em observabilidade.
- Jobs/outbox antigos com falhas 404: causa e relevância operacional.

## Histórico

Não remover findings resolvidos. Acrescentar uma entrada com data, evidência de validação e commit/deployment aplicável. Um finding só passa a **RESOLVIDO** depois de validação independente.


## Revalidação — 2026-12-28

### Atualização F-001 — ABERTO / confirmado

Reproduzido novamente em produção. A policy `services_public_booking_read` mantém subqueries a `public.locations` e `public.location_services`. O role `anon` tem SELECT em `public.services` e `public.shops`, mas não em `locations` nem `location_services`. Uma consulta executada sob `SET LOCAL ROLE anon` falhou com SQLSTATE `42501`, permission denied for table `locations`. Impacto funcional confirmado no acesso público aos serviços. Não foi demonstrada exposição de serviços privados. Mantém-se a proposta de helper/view com privilégio mínimo; sem grant amplo.

### Atualização F-002 — ABERTO / confirmado quanto aos privilégios

Recolha atual confirmou USAGE no schema `net` para anon e 12 funções com ACL nula e EXECUTE efetivo para anon, incluindo `http_get`, `http_post` e `http_delete`. O ficheiro atual `supabase/config.toml` só declara `public` e `graphql_public` como schemas expostos; isto não confirma a configuração efetiva da Data API em produção. Não afirmar exploração SSRF. Correção de produção continua bloqueada à espera de autorização específica.

### Atualização F-003 — ABERTO / divergência atualizada

O histórico de produção tem agora 427 entradas no snapshot. Foram observados cinco nomes duplicados (dois registos cada para quatro nomes e três para `billing_document_customer_snapshot`). A migration da campanha tem versão `20261228034311` em produção, enquanto o ficheiro atual na main é `20261227120000_new_year_2027_manual_campaign.sql`. O PR #729 refere `20261228031410_harden_removed_member_scope_cleanup` como aplicado, mas o histórico de produção observado regista `20261228031425_harden_removed_member_scope_cleanup`; o ficheiro correspondente não foi encontrado na main. A comparação integral entre todos os ficheiros atuais da main e o histórico não ficou concluída, pelo que não se atualiza a contagem antiga 426/415 como se fosse atual. Risco de drift continua confirmado; inventário/checksum completo pendente.

### Atualização F-004 — EM INVESTIGAÇÃO

Na branch do PR #730, o CI passou mas o workflow Isolated authenticated E2E falhou no teste pgTAP `enterprise_team_rbac.test.sql`: 4 de 54 assertions falharam (24, 25, 51 e 54), relacionadas com verificação de email/token hash, fail-closed de RPCs delegadas sem scope Enterprise e audit trail de remoção de membros. No PR #729, o E2E falhou durante replay de migration com SQLSTATE `42P13` (não é possível alterar o tipo de retorno existente de `get_my_barbershop_id()`). Estes resultados pertencem às branches dos PRs, não provam falha da main. Na main atual, CI passou e E2E estava ainda em execução. Não reutilizar branches antigas nem assumir que estes PRs são base de correção.

### Atualização F-005 — EM INVESTIGAÇÃO

O advisor atual continua a reportar 228 foreign keys sem índice de cobertura e 221 índices sem utilização registada. Não foi feita análise de planos/workload suficiente para recomendar alterações; nenhum índice foi criado ou removido.

### Atualização F-006 — EM INVESTIGAÇÃO / snapshot antigo

As métricas dos endpoints não foram recolhidas novamente nesta execução. Manter os valores anteriores apenas como histórico, não como métricas atuais.

### Novas notas de validação de repositório

- HEAD de main observado: `c2ee4a75a3fd886506e4a315deebd1a08cfc7c0f`.
- CI de main: sucesso; E2E isolado: em execução no instante da recolha; Vercel deployment check: sucesso.
- PR #729 e #730 têm base SHA anterior `962157606829833b61e603ec565bca5c64e4166a`, um commit atrás de main. Não fazer checkout nem reutilizar estas branches para novas correções.


---

## Revalidação — 2026-12-28 10:12 UTC

### F-001 — ABERTO / confirmado estruturalmente

No projeto de produção, a policy atual `services_public_booking_read` continua a fazer subqueries a `public.locations` e `public.location_services`. O role anon não tem SELECT nestas tabelas, embora tenha SELECT em `public.services`. A condição de shop público é verificada pela policy RLS de `public.shops` (`public_profile_enabled IS TRUE`, `is_active IS TRUE`, slug não nulo), mas a policy de services não replica explicitamente estas condições. Não se repetiu neste ciclo a query de runtime sob role anon; o erro 42501 permanece evidência histórica, e a configuração de grants/policy atual confirma a causa estrutural. Não foi demonstrada exposição de dados privados.

### F-002 — EM INVESTIGAÇÃO / severidade reduzida para Média

Reconfirmados 12 objetos de função em `net` com ACL nula e EXECUTE efetivo para anon, e USAGE de schema para anon/authenticated/service_role. Os roles anon e authenticated são NOLOGIN. O ficheiro atual de configuração exclui `net` da Data API. A documentação oficial Supabase (KB de 2026-11-04) indica que pg_net é propriedade de `supabase_admin`, que grants default não são revogáveis pelo role postgres e que o schema net não é exposto pela Data API por omissão. A configuração efetiva em produção continua por verificar. A recomendação anterior de revogar diretamente estes grants fica suspensa por não ser uma correção suportada. Não existe evidência de SSRF explorável.

### F-004 — RESOLVIDO

No HEAD atual `a99cee06e32be481c2df0084490c1c20da2cbdf2`, CI run 7922 e E2E run 2966 concluíram com sucesso. O log do E2E mostra `enterprise_team_rbac.test.sql` aprovado e quatro ficheiros pgTAP, 102 testes no total, todos PASS. As falhas observadas nos PRs antigos não se reproduziram na main atual. Manter as referências históricas sem usar essas branches como base.

### F-007 — Timeouts do proxy de manutenção

- **Severidade:** Média
- **Estado:** EM CORREÇÃO
- **Confiança:** Confirmado quanto às ocorrências; causa-raiz provável de conectividade upstream.
- **Ambiente/data:** Vercel produção, 2026-12-27 23:56–23:57 UTC; janela consultada 24h em 2026-12-28.
- **Commit/deployment:** deployment de produção associado aos logs; o commit do deployment não foi correlacionado nesta consulta.
- **Método/evidência:** agregação de runtime errors Vercel: 7 eventos 521/522 em `/middleware`, 2 utilizadores; 2 eventos adicionais em `/api/maintenance-notice` com HTML 522 do host Supabase.
- **Impacto:** consulta do estado de manutenção pode falhar e afetar a passagem pelo middleware/endpoint de aviso.
- **Causa-raiz:** não confirmada; sinais apontam para timeout entre Cloudflare e host de origem Supabase.
- **Limitações:** janela curta e episódio concentrado; não prova indisponibilidade persistente.
- **Próximo passo:** correlacionar request IDs/traces, logs Supabase e comportamento de fallback do middleware; testar que a falha do serviço de manutenção não bloqueia indevidamente tráfego normal.

### Áreas Storage — evidência parcial, sem finding confirmado novo

Cinco buckets encontrados. `avatar`, `banner` e `professional-photos` são públicos; `crm-client-reference-photos` e `customer-reference-photos` são privados. A policy pública de Storage permite SELECT apenas em avatar/banner; o bucket profissional é público por configuração do bucket e tem migration explícita para fotografias públicas de profissionais. O endpoint de upload exige autorização de tenant, valida o profissional no mesmo tenant, limita WebP a 4 MB e deriva o caminho do tenant. As rotas CRM verificam o cliente no tenant, consentimento ativo e devolvem signed URLs com TTL de 300 segundos; uploads validam assinatura de ficheiro e reprocessam imagem para remover metadados. Falta teste runtime completo por role/tenant, incluindo download, listagem e eliminação.

### Histórico de migrations

A lista de produção continua com 427 entradas. Duplicados mantêm-se: `enforce_professional_plan_quota` (2), `prevent_duplicate_active_bookings` (2), `fix_loyalty_admin_lookup_types` (2), `harden_client_team_separation` (2), `billing_document_customer_snapshot` (3). A comparação completa por checksum/conteúdo e a contagem atual de ficheiros na main continuam pendentes.

### F-006 — evidência adicional

O grupo `BOOKING_PROFESSIONALS_ERROR 42703` teve última ocorrência a 2026-12-24 e não apareceu na janela Vercel de 24h consultada a 2026-12-28. As colunas selecionadas atualmente na query de `professionals` (`id`, `name`, `avatar_url`, `active`, `weekly_schedule`, `buffer_minutes`, `accepts_multiple_services`) existem no catálogo de produção. A causa histórica não está demonstrada; manter EM INVESTIGAÇÃO até existirem traces/metrics atuais.

### F-007 — impacto de fallback aprofundado

O código atual `proxy.ts` captura erros de manutenção e deixa seguir o pedido normal. Contudo, `app/page.tsx` chama `getPlatformMaintenanceState()` novamente sem try/catch. Se a chamada inicial falhar sem cache válido, a homepage pode continuar a falhar durante a renderização. Os logs 521/522 não confirmam diretamente um 5xx da homepage; o impacto é provável e precisa de teste controlado. Manter severidade Média / EM INVESTIGAÇÃO.

### Estado de correção — 2026-12-28

- **F-001:** EM CORREÇÃO. PR draft #731 propõe helper privado com SECURITY DEFINER/search_path vazio, execução restrita a anon e teste pgTAP. A correção ainda não foi validada.
- **F-007:** EM CORREÇÃO. PR draft #731 implementa fail-open e cache curto para falhas no lookup de manutenção; contrato QA adicionado. A correção ainda não foi validada.
- O PR #731 não tem CI/status observado nesta recolha. Não fazer merge ou deploy.

### Estado CI do PR #731 — recolha posterior

O GitHub Actions iniciou os dois workflows no head do PR #731:
- CI run 7926 — Essential CI: **in_progress**.
- Isolated authenticated E2E run 2970 — Authenticated flows against disposable local Supabase: **in_progress**.
Não existem conclusões finais ainda. F-001 e F-007 continuam EM CORREÇÃO, não resolvidos.


## Revalidação e findings adicionais — 2026-12-28

### Atualização dos findings existentes

- **F-001 — Média / EM CORREÇÃO / confiança alta / produção.** Reproduzido com transação READ ONLY e SET LOCAL ROLE anon: SELECT count(*) FROM public.services termina em 42501 permission denied for table locations. Causa: a policy pública de services consulta locations e location_services sem privilégios de leitura para anon. PR #734 propõe grants de coluna e policies RLS específicas, sem SECURITY DEFINER. Testes pgTAP adicionados; ainda sem CI/E2E final e sem aplicação na produção.
- **F-002 — Informativa / EM INVESTIGAÇÃO / confiança média / produção.** Schema net tem USAGE explícito para anon/authenticated e 12 funções com ACL nula/EXECUTE efetivo. Porém ambos os roles são NOLOGIN, net não consta dos schemas expostos no supabase/config.toml, e a revisão das 25 funções públicas SECURITY DEFINER não encontrou chamadas net.http_*. A configuração efetiva de exposição da Data API em produção continua por confirmar. Não revogar nem alterar grants sem autorização.
- **F-003 — Alta / ABERTO / confiança alta / produção + main.** Main contém 417 ficheiros SQL; produção tem 428 entradas em migration history. Existem nomes de produção sem ficheiro de mesmo nome e múltiplas diferenças históricas de timestamp/nome; harden_removed_member_scope_cleanup (versão de produção 20261228031425) não tem ficheiro de mesmo nome/versão na main. Duas divergências de nome por versão já identificadas: 20260813213000 (sufixo .sql duplicado no nome DB/fonte) e 20261227202838 (prefixo production_hardening_ no registo DB, ausente no ficheiro). Não inferir que 11 migrations estão em falta ou aplicar qualquer alteração: reconciliar SQL/proveniência primeiro.
- **F-004 — Resolvido na main atual / confiança alta.** CI #7947 e isolated authenticated E2E #2991 passaram no HEAD 68820b1d599c24d704455b2e38166daf30776ef0. A falha histórica não se reproduziu na main.
- **F-005 — Média / EM INVESTIGAÇÃO / confiança alta quanto ao advisor.** 228 FKs sem índice de cobertura e 220 índices sem utilização. O advisor não prova degradação no workload nem justifica mudanças automáticas; sem DDL de índices.
- **F-006 — Média / NÃO REPRODUZIDO / confiança média.** Os erros históricos BOOKING_PROFESSIONALS_ERROR 42703 não apareceram na amostra recente e as colunas consultadas existem atualmente. A retenção raw de logs Hobby limita a janela a 1h; causa histórica não demonstrada.
- **F-007 — Média / EM CORREÇÃO / confiança média-alta.** O código main ainda permite falha/espera do lookup de manutenção e a homepage faz chamada separada. PR #734 adiciona timeout de 2,5 s, catch, fallback unavailable e cache curto. Não validado em produção.

### F-008 — Erro de lookup ambíguo no provisionamento Silentra Admin
- **Severidade:** Média.
- **Estado:** EM CORREÇÃO.
- **Confiança:** Alta para o pressuposto de unicidade incorreto; média para a ligação a cada ocorrência observada.
- **Ambiente/data:** Vercel Production, 2026-12-28; duas respostas HTTP 500 observadas na janela raw disponível.
- **Evidência:** GET /api/silentra-admin/provisioning falhou com PostgREST PGRST116 (esperada uma linha, recebidas três). O código main usa maybeSingle() em duas queries a public.users.email; a tabela não tem constraint unique em email. Agregação READ ONLY sem PII: 6 grupos de emails duplicados; maior grupo com 9 perfis.
- **Impacto:** falha de disponibilidade do fluxo administrativo e risco de associação ambígua de identidade/perfil. Não foi demonstrada exposição de dados nem alteração de conta.
- **Causa-raiz:** assumir que email identifica exatamente um profile, apesar de dados legados duplicados.
- **Remediação:** PR #734 usa limit(2); classifica 0/1/2+ linhas e devolve estado ambíguo/HTTP 409 para revisão manual, sem escolher um profile nem escrever dados. Testes unitários e QA estático adicionados. CI/E2E final pendentes.
- **Limitações/próximo passo:** identificar e reconciliar os grupos duplicados exige autorização para alteração de dados; não foi feito. Logs raw Vercel disponíveis só por uma hora.

### F-009 — Token de autenticação Sentry configurado como legível
- **Severidade:** Alta (a reavaliar após confirmar scope do token).
- **Estado:** BLOQUEADO À ESPERA DE AUTORIZAÇÃO.
- **Confiança:** Alta quanto ao estado da configuração Vercel; impacto potencial depende do scope do token não lido.
- **Ambiente/data:** Vercel project, Production + Preview, 2026-12-28.
- **Evidência:** filter_project_envs(decrypt=false) devolveu SENTRY_AUTH_TOKEN com tipo encrypted, sem visibility=secret, e securityIssues=[readable-secret]. Não foi pedido nem lido o valor. A configuração de build usa esta variável na integração Sentry para upload de source maps.
- **Impacto:** membros com permissão de leitura de Config podem conseguir ler uma credencial que deve ser tratada como segredo; possível uso indevido depende do scope configurado no Sentry.
- **Causa-raiz:** token armazenado em modo legível/Config em vez de Secret write-only.
- **Próximo passo bloqueado:** verificar o scope no Sentry e mudar a variável para Secret write-only; ponderar rotação do token; validar build/upload Sentry e redeploy controlado. Requer autorização específica para alterações de configuração e credenciais.
- **Limitações:** nenhum valor, ID de variável ou token foi exposto no registo de auditoria.

### F-010 — Proteção de branch main não totalmente demonstrada
- **Severidade:** Informativa.
- **Estado:** NÃO VERIFICADO.
- **Confiança:** Alta quanto ao conteúdo do ruleset visível; baixa quanto ao conjunto completo de proteções.
- **Ambiente/data:** GitHub repository, 2026-12-28.
- **Evidência:** o ruleset ativo visível para main contém apenas deletion e non_fast_forward; não define required pull request, approvals ou required status checks. O endpoint da branch protection tradicional devolveu 403 Resource not accessible by integration.
- **Impacto:** não é possível demonstrar nesta sessão que merge só ocorre após review/CI verde.
- **Próximo passo:** obter acesso de leitura de administração ou exportar a configuração de branch protection para validar reviews, status checks e bypass. Não alterar regras sem autorização.

### Estado da campanha PR #734

O PR draft #734 foi criado numa branch nova diretamente do HEAD main 68820b1d599c24d704455b2e38166daf30776ef0; head atual após correção de dois erros TS no teste maintenance-resilience.ts: dfeba07113c300ff851536f1fcbee41b3a142941. PR #731 não foi utilizado. CI #7949 e E2E #2993 estavam em execução na última recolha. Nenhum finding da campanha fica RESOLVIDO até validação independente no ambiente aplicável.


## Evidência adicional — grants, cron e filas (2026-12-28)

- F-001 / confirmação da fronteira: em produção, anon não tem SELECT de tabela nem acesso a colunas privadas nas tabelas-alvo; authenticated e service_role mantêm grants diretos. app/site/[slug]/page.tsx, rotas Enterprise e booking consultam via createAdminClient/service_role. Não existem views/materialized views em public. A migration proposta continua por validar no E2E completo e não foi aplicada em produção.
- F-007/F-008: CI #7950 concluída com sucesso; E2E #2994 aplicou migrations e passou os testes pgTAP. Build local e percursos autenticados ainda em curso na última consulta; manter findings EM CORREÇÃO.
- Observação operacional sem finding de segurança separado: 8 cron jobs ativos. Na janela 7d, 6 sem falhas; waitlist-offers e global-maintenance tiveram cada um uma falha no mesmo instante de 24/12 06:12 UTC, com muitas execuções posteriores bem-sucedidas. Outboxes de booking, reminders e subscription sem itens pendentes antigos.
- Observação operacional MoneyFlow: 3 registos failed persistem em moneyflow_sync_outbox, sem job cron/worker ativo na main; a main removeu os triggers que criavam novos eventos. Não foi feita limpeza de dados. Confirmar intenção de manter/arquivar os registos apenas numa tarefa autorizada.
- Default ACL supabase_admin: grants amplos para futuras tabelas/funções em public estão definidos para o role platform-managed supabase_admin; o catálogo confirma que as 174 tabelas atuais são owned por postgres. As migrations restringem os defaults de postgres para roles cliente. O código histórico documenta que a role de migrations não pode alterar os defaults do supabase_admin. Não há evidência de que objetos atuais da aplicação tenham sido criados por esse role; manter como limitação/monitorização, não como finding confirmado.


### F-011 — Chave efémera do E2E exposta sem máscara nos logs

- Severidade: Baixa.
- Estado: EM CORREÇÃO (patch submetido; validação CI/E2E pendente).
- Confiança: Alta.
- Ambiente/data: GitHub Actions, workflow Isolated authenticated E2E, execução #2994, 2026-12-28.
- Evidência: o workflow gera uma chave aleatória para RATE_LIMIT_SECRET da Supabase local descartável e exporta-a via GITHUB_ENV; a listagem de ambiente nos logs de uma etapa subsequente mostrou o valor sem máscara. Não era nem correspondia à chave de produção, e a base local é destruída no fim da job.
- Impacto: exposição desnecessária de uma chave efémera de teste a quem tenha acesso aos logs; sem capacidade sobre produção, porque a chave é específica do processo/instância descartável e não é reutilizada.
- Causa-raiz: variável escrita em GITHUB_ENV sem registar previamente o valor com o comando de mascaramento do runner.
- Remediação: commit ffcd57c626eacec6cf5edc6985ccbbfe85f88012 move ::add-mask:: para antes da exportação de RATE_LIMIT_SECRET. CI #7952 e E2E #2996 em execução na última consulta.
- Limitações/próximo passo: confirmar no log da nova execução que o runner substitui o valor por ***; não é necessária rotação de qualquer segredo de produção.


### Atualização final F-011 — 2026-12-28 ~15:03 UTC

O patch `ffcd57c626eacec6cf5edc6985ccbbfe85f88012` usa `::add-mask::` antes de exportar a chave local efémera. CodeQL e Actions/JS-TS analysis passaram. CI #7952 ainda estava em build; E2E #2996 passou migrations e pgTAP e estava a compilar a aplicação. O log da execução que confirma a máscara ainda não foi consultado; manter F-011 EM CORREÇÃO até verificar `***` na saída.


## Revalidação — 2026-12-29 10:50 UTC

### F-001 — RESOLVIDO (confiança alta; produção)
- A migration `20261229000100_fix_public_booking_location_read_policies` consta no histórico atual de produção.
- Query read-only executada como role anon: `SELECT count(*) FROM public.services` terminou sem erro e devolveu 7. A falha anterior 42501 ao consultar locations deixou de se reproduzir.
- A migration mantém grants por coluna e policies RLS; os testes pgTAP e E2E da main atual passaram.
- Limitação: public.locations tem 0 registos no momento da recolha, pelo que não foi possível provar o caminho positivo de visibilidade de uma localização elegível nem exercitar todos os campos. A resolução refere-se à falha de leitura pública de services originalmente reportada, não a uma certificação integral do booking público.

### F-002 — EM INVESTIGAÇÃO / Informativa
- Revalidado em produção: pg_net 0.20.4 instalado; anon mantém USAGE no schema net e EXECUTE efetivo em 12 funções net.
- `supabase/config.toml` da main expõe apenas public e graphql_public; net não está na lista. Não foi demonstrado endpoint Data API que permita invocar as funções.
- Não executar REVOKE nem alterar configuração sem evidência de caminho explorável e autorização. Próximo passo: confirmar configuração efetiva de schemas expostos no projeto e ACLs completas de cada função net.

### F-003 — ABERTO / Alta
- Histórico de migrations de produção reconsultado: 442 entradas; última versão 20261229003000.
- A migration 20261229003000 está associada à movimentação de implementações SECURITY DEFINER autenticadas para private e consta no histórico de produção.
- A contagem atual de ficheiros SQL de main e a reconciliação individual de cada versão/checksum ainda não foram obtidas. Não inferir drift apenas pela comparação com os números antigos (417/428); manter o finding aberto até reconciliação atual completa.

### F-004 — RESOLVIDO
- CI #8134 e E2E #3149 passaram na main atual.

### F-005 — EM INVESTIGAÇÃO / Média
- Performance Advisor atual reporta 228 foreign keys sem índice de cobertura. Sem EXPLAIN/BUFFERS, workload representativo e avaliação de constraints, não há fundamento para criar/remover índices.

### F-006 — NÃO REPRODUZIDO recentemente; confiança baixa
- Foram consultados agregados de logs Supabase de 24h, mas a contagem textual de “error” não é uma classificação fiável de erros. Não foi possível confirmar a recorrência do erro histórico nem correlacioná-lo com endpoints/traces. Não reduzir a severidade histórica nem declarar resolução.

### F-007 — EM CORREÇÃO / Média
- O patch de resiliência/timeout de 2,5 s, cache curto e fallback está em main; CI #8134 e E2E #3149 passaram.
- O deployment de produção associado ao alias barbers.silentra.me ainda aponta para SHA fc6e60290024fc694e05e5988a19c3b0786f28f8, anterior ao HEAD main 28e7902353cb076d221abf81188e816bd08e6072. Não foi validado em produção. Não fechar.

### F-008 — EM CORREÇÃO / Média
- O código atual em `app/api/silentra-admin/provisioning/route.ts` limita a pesquisa a dois perfis e devolve estado ambíguo sem selecionar arbitrariamente um perfil; o contrato QA exige `PROFILE_LOOKUP_AMBIGUOUS`.
- CI #8134 e E2E #3149 passaram. O deployment de produção observado ainda está no SHA anterior ao patch. Os grupos de email duplicados não foram novamente agregados nesta execução. Não fechar.

### F-009 — BLOQUEADO À ESPERA DE AUTORIZAÇÃO / Alta
- Revalidação Vercel com decrypt=false: SENTRY_AUTH_TOKEN continua encrypted, sem visibility=secret e com security issue readable-secret.
- Nenhum valor foi lido. Alterar tipo/visibilidade ou rodar rotação exige autorização específica e plano coordenado Vercel/Sentry.

### F-010 — NÃO VERIFICADO / Informativa
- Não foi possível recolher nesta execução a configuração integral de branch protection legacy, reviews obrigatórias e required status checks. O snapshot anterior do ruleset não foi promovido a evidência atual.

### F-011 — RESOLVIDO / Baixa
- Main atual inclui `::add-mask::` antes da exportação de RATE_LIMIT_SECRET para GITHUB_ENV.
- E2E #3149 passou; logs do job foram inspecionados sem expor o conteúdo e não contêm padrão de valor hexadecimal não mascarado. A correção está validada no pipeline atual.

### F-012 — ABERTO / Média — deployment de produção atrás da main
- Ambiente: Vercel Production, alias `barbers.silentra.me`.
- Observação em 2026-12-29 10:48 UTC: deployment READY criado em 2026-12-28 20:08 UTC a partir do commit `fc6e60290024fc694e05e5988a19c3b0786f28f8`; HEAD main atual é `28e7902353cb076d221abf81188e816bd08e6072`, de 2026-12-29 01:45 UTC.
- Método: listagem de deployments de produção e leitura dos aliases do deployment.
- Impacto: correções de F-007/F-008 e alterações de segurança posteriores ao SHA deployed podem não estar ativas no site público. A migration F-001 já aparece aplicada na base de dados, mas o código web ainda está num deployment anterior.
- Causa-raiz: não determinada; pode tratar-se de release pendente, bloqueio ou decisão de deploy.
- Confiança: alta quanto à divergência de SHA; média quanto ao impacto funcional concreto.
- Próximo passo: confirmar intenção de release, avaliar CI/deployment checks e obter autorização explícita antes de deploy. Não executar deploy nesta auditoria.

### Estado de segurança adicional — 2026-12-29
- 175/175 tabelas public com RLS; zero sem RLS.
- 105 tabelas RLS sem policies identificadas pelo advisor, mas 0 com grants de tabela a anon/authenticated na query de catálogo. Não é exposição confirmada.
- Zero funções SECURITY DEFINER em public com EXECUTE para anon ou authenticated na query atual.
- Schema net: 12 funções com EXECUTE para anon e USAGE, mas não consta dos schemas expostos em config; risco de caminho remoto não demonstrado.


## Atualização — 2026-12-29 11:10 UTC

### F-012 — divergência main/produção
- Severidade: Média; estado mantém-se ABERTO até validação pós-deploy; confiança alta.
- Main confirmado: `28e7902353cb076d221abf81188e816bd08e6072`.
- Deployment anterior: `fc6e60290024fc694e05e5988a19c3b0786f28f8`.
- Compare GitHub: main 5 commits ahead, 0 behind.
- Foi iniciado deployment Vercel de produção para o SHA atual: `dpl_FrGD28BjC3P2Tnw9UTL9b6ByZCwP`; estado BUILDING na última consulta. Não considerar resolvido antes de READY, confirmação de `barbers.silentra.me` no deployment e smoke/runtime.

### F-007/F-008 — estado de código
As correções estão presentes no HEAD atual de main e CI/E2E #8134/#3149 passaram conforme evidência da execução anterior. Ainda não são consideradas validadas em produção; dependem do deployment iniciado e de testes runtime pós-release.

### F-009 — secret Sentry
Mantém-se bloqueado à espera de autorização específica para alterar a visibilidade de `SENTRY_AUTH_TOKEN` e coordenar eventual rotação. A instrução geral para corrigir e publicar não foi usada para alterar/rodar uma credencial sem confirmação do âmbito exato.

### F-003 — migrations
A produção reporta 442 entradas e a última versão `20261229003000`; a reconciliação completa por nome e conteúdo/checksum continua pendente. Não editar histórico nem aplicar migrations de reparação.


## Revalidação — 2026-12-29 11:55 UTC

### F-012 — divergência main/produção
- Main mudou para `1fe55b770c654aeb8fde150f1ada8dd2e3a8a356`, 60 commits depois do SHA usado no deployment manual anterior.
- Vercel criou automaticamente `dpl_BVkvXk62eq2CFVECYZnBqTeTJyw7` para o SHA atual, target production, estado BUILDING. Sem alias `barbers.silentra.me` confirmado ainda. Estado ABERTO.

### F-007 — resiliência da manutenção
- Código atual em main: timeout AbortSignal 2,5 s, cache 3 s e retorno `unavailable` fail-open com log de código estável. `app/page.tsx` usa o estado sem exceção quando o lookup falha. Estado mantém-se EM CORREÇÃO até CI/E2E atuais e runtime pós-deploy.

### F-008 — lookup ambíguo no provisionamento
- Código atual em main limita lookup de profiles/Auth a 2; se houver mais de um, devolve estado ambíguo/409 e não escolhe perfil arbitrariamente. Estado mantém-se EM CORREÇÃO até CI/E2E atuais e testes sintéticos pós-deploy. Nenhum dado real foi alterado.

### Warning tsParticles
- `@tsparticles/engine@4.4.0` imprimiu `TypeError: w.detector is not a function` no log de instalação de deployment anterior. Esse deployment concluiu build e ficou READY; a instalação de dependências na CI #8156 concluiu success. Logs completos do deployment atual não estavam disponíveis; classificar como não bloqueante e não reproduzido na CI, não como correção confirmada. Não mexer em dependências sem reprodução.

### Restantes
- F-003: 442 migrations registadas em produção; versão máxima observada `20261229003000`; comparação integral de ficheiros/versões/conteúdo ainda não concluída.
- F-009 continua BLOQUEADO À ESPERA DE AUTORIZAÇÃO específica para alteração write-only/rotação do token Sentry.
- F-002/F-005/F-006/F-010 e áreas críticas por verificar permanecem abertos/investigação/não verificados conforme registo anterior.


## Evidence update — 2026-12-29T12:14:09.190Z

- **F-002 (pg_net / API exposure):** Live SQL confirms pg_net 0.20.4, with `USAGE` on schema `net` and `EXECUTE` on its functions for anon/authenticated. The checked-in API config exposes only `public` and `graphql_public`; no public/private/cron database function source references `net.http_post/get/delete`. This reduces the apparent REST exposure but does not prove live project API settings; keep open pending verification of deployed Data API schema configuration and a consumer inventory. Do not revoke grants without an approved change.
- **F-003 (migration reconciliation):** Supabase reports 442 applied migrations and the database migration history table has 442 live rows. Counts alone do not prove exact version/name/checksum parity with the current main tree; keep open.
- **F-005 (indexes/workload):** Advisors report 228 unindexed FKs and 218 unused indexes at INFO level. Table stats show high scan counts on very small tables (e.g. 1–71 live rows); this is not sufficient evidence to add/drop indexes. Keep open pending workload-specific EXPLAIN (ANALYZE, BUFFERS) and production query attribution.
- **F-006 (errors/latency):** Sentry unresolved issues query returned zero results over 7d. Current Vercel deployment logs show no confirmed fatal runtime error in the inspected 30-minute window, but do show intermittent maintenance lookup timeout warnings. Supabase edge logs for the same endpoint show 124 successful requests (0 non-2xx, p95 origin 139.5 ms). Keep open pending broader request/tracing correlation.
- **F-007 (maintenance resilience):** Current main contains a bounded 2.5s request, short cache, stable reason-code logging, and unavailable fallback. Production logs prove timeout events still occur; homepage continues through fallback and API smoke remains 200. Not resolved until timeout frequency/root cause and runtime behaviour are validated.
- **F-008 (ambiguous provisioning):** Current main contains bounded profile/Auth lookup and explicit ambiguous responses. Fresh isolated E2E validation is pending in PR #756; do not close yet.
- **F-009 (Sentry token storage):** Still open/blocked. The integration-owned Vercel env var is encrypted and flagged `readable-secret`; integration reports no secret-rotation capability and available Sentry connector has no auth-token creation action. No token was created and no environment value was changed. Requires manual token creation and Vercel replacement via supported UI/API.
- **F-012 (production parity):** Current main deployment is READY and smoke checks return 200 on the custom domain. PR #756 is not merged, so its fixes are not in production. Keep open until PR validation, approved merge/deploy, and post-deploy checks.


## Migration and CI reconciliation — 2026-12-29 12:20 UTC

- **F-003 remains open and elevated:** exact HEAD main contains 430 migration SQL files; production Supabase history contains 442 rows. Only 263 match exact version+name. Another 165 have the same name but a different version, indicating substantial version drift/renumbering. Fourteen DB rows have names not found in current repo and two repo files have no exact DB name; two pairs appear to be naming variants, leaving 12 DB history entries without an identifiable current file. Five migration names are duplicated in DB history (including three rows named `billing_document_customer_snapshot`). Supabase history exposes version/name only, not SQL checksums. Do not repair or apply migrations until the full provenance and SQL content of the 12 untracked entries and version remaps are reconciled.
- **PR #756 validation:** CI #8159 passed all essential jobs. E2E #3173 has passed disposable DB startup, all repository migrations, pgTAP and Playwright install; local app build and authenticated journeys remain in progress.
- **F-010 remains open:** GitHub branch-protection endpoint returned 403 due to integration access; no administrative state change was attempted.


## Privilege validation — 2026-12-29 12:24 UTC

- **RLS advisor / no-policy tables:** 105 public tables have RLS enabled and no policies. Effective privileges for anon/authenticated are zero for SELECT/INSERT/UPDATE/DELETE across all 105. Classify as safe default-deny, not a data exposure; no policy should be added merely to silence the advisor.
- **F-002 pg_net:** live catalog shows PUBLIC USAGE on schema `net` and PUBLIC EXECUTE on `net.http_post/get/delete` via default ACL. No direct anon/auth grants on those functions. Five active pg_cron jobs invoke `net.http_post` and run as `postgres`. Checked-in PostgREST config does not expose `net`; live Data API exposed schemas could not be verified via current DB setting. This is a least-privilege issue with no demonstrated REST path, not proof of unauthenticated remote access. Keep open pending live schema verification and a controlled, approved privilege plan.


## F-013 — Eliminação de identidade Auth falha ao sincronizar barbearia — ABERTO / confirmado

**Severidade: Média (operação administrativa falha; impacto confirmado em pelo menos duas tentativas).**

- Supabase Auth logs registam duas tentativas `DELETE /auth/v1/admin/users/:id` com HTTP 500, ambas para a mesma identidade, com `ERROR: permission denied for table shops (SQLSTATE 42501)`.
- A FK `public.barbershops.created_by -> auth.users(id)` usa `ON DELETE SET NULL`. A tabela `public.barbershops` tem o trigger `trigger_sync_barbershop_details` (`AFTER INSERT OR UPDATE`) que chama `public.sync_barbershop_details_to_shops()`.
- A função executa `UPDATE public.shops` mas está como SECURITY INVOKER. A tabela `public.shops` tem RLS ativo e o role interno de Supabase Auth não tem privilégios de tabela; o trigger falha durante o update provocado pelo FK, abortando a eliminação Auth.
- A função pertence a `postgres`, e RLS em `public.shops` não está FORCE. A correção proposta é uma migration controlada para tornar esta função SECURITY DEFINER, fixar `search_path = ''` e manter referências totalmente qualificadas, sem conceder permissões adicionais ao role Auth.
- **Não corrigido em produção:** não foi criada/aplicada migration nem alterado DDL. Requer autorização explícita. Validar numa base descartável a eliminação de utilizador com `created_by` ligado, sincronização da linha `shops`, ausência de efeitos laterais e preservação dos restantes dados.

### F-006 — evidência operacional adicional — 2026-12-29

- Edge logs (últimas 24h): 16,025 respostas 200, p95 origin 267 ms; 1,927 respostas 201, p95 27 ms; 153 respostas 404, p95 470 ms; 2 respostas 500, p95 63.7 ms.
- 152 respostas Auth Admin `user_not_found` ocorreram em lookups `/admin/users/:id`; 22 respostas `/user` foram 403 `user_not_found`, compatíveis com sessões de identidades apagadas. A base tem 53 perfis client sem ligação Auth e sem correspondência atual por ID, mas não foi feita correlação individual entre esses perfis e todos os eventos. Investigar o lookup em `app/api/silentra-admin/high-risk/route.ts` antes de classificar como erro funcional.
- F-006 permanece aberto para workload/EXPLAIN e correlação de erros de aplicação. Não há evidência suficiente para concluir que os p95 do gateway representam latência end-to-end.


## Addendum 2026-12-29 13:27 UTC — estado de findings
- F-006: foi preparada uma correção code-only no PR #761 para não chamar Auth Admin com `profile.id` quando falta `auth_user_id`; só aceita `auth_user_id` explícito ou correspondência única pelo RPC já existente. CI/E2E pendentes. Não fechar F-006 antes de validar e medir a redução de `user_not_found`.
- F-013: continua confirmado e sem correção live; migration SECURITY DEFINER ainda aguarda autorização explícita.
- F-002 e F-003: continuam sem alteração live; revogações/grants e migration repair exigem aprovação específica.
- F-009 e F-010: continuam bloqueados por capacidades/permissões das integrações.
- PR #758 foi integrado em `842b885`; não fecha automaticamente findings runtime. Produção ainda não foi confirmada no novo SHA.
- PR #760, #761 e #762 aguardam checks completos; PR #748 e #759 não devem ser integrados no estado atual.


## Addendum 2026-12-29 13:32 UTC — estado após PR #762
- PR #758 e PR #762 foram integrados na main (HEAD `a7e1c0c`). Ambos tiveram CI verde; #758 teve também E2E autenticado verde; #762 teve Dependency Review verde.
- F-006: correção de código agora está no PR #765, recriado sobre o HEAD atual. CI/E2E pendentes; não fechar até confirmar redução real de `user_not_found` e correlação de logs.
- Login: correção e teste QA agora estão no PR #764, recriado sobre o HEAD atual. CI/E2E pendentes.
- F-013 continua confirmado e sem correção live; migration SECURITY DEFINER ainda aguarda autorização explícita.
- F-002 e F-003 continuam sem alteração live; revogações/grants e migration repair exigem aprovação específica.
- F-009 e F-010 continuam bloqueados por capacidades/permissões das integrações.
- PR #748/#759 estão em draft e não integrados; não fechar findings por merges de código sem validação runtime.


## Addendum 2026-12-29 13:45 UTC — findings e merges
- F-006: remediação code-only integrada em #765. O código deixa de enviar IDs de perfil CRM sem `auth_user_id` para Auth Admin e tenta resolver email apenas por correspondência única via RPC existente. A redução real de `user_not_found` ainda precisa de ser confirmada nos logs após deployment; F-006 permanece aberto.
- Login: remediação integrada em #764; sessão de browser sincronizada com tokens retornados em resposta `no-store`. CI/E2E verdes, mas falta smoke test live após deployment.
- F-013: continua confirmado, sem correção live; migration SECURITY DEFINER ainda sem autorização específica.
- F-002/F-003: continuam sem alteração live; revogações/grants e migration repair exigem aprovação específica.
- F-009/F-010 continuam bloqueados por limitações do conector/permissões. Nenhum finding foi encerrado exclusivamente por merge.


## Revalidação — 2026-12-30 10:49 UTC

### F-010 — ABERTO / Média / confirmado
A consulta atual ao ruleset ativo `main` (ID 17378179) confirmou que as únicas regras são `deletion` e `non_fast_forward`. A branch API indica `protection.enabled=false` e required status checks enforcement `off`. Não há regras de PR obrigatório, approvals ou required checks no ruleset observado. Impacto: pushes diretos/alterações sem review e sem CI obrigatório não estão bloqueados por estas regras. Confiança alta quanto ao ruleset observado; não foi possível provar se existem controles externos adicionais fora do ruleset. Próximo passo: autorização explícita para configurar PR obrigatório, approvals e checks mínimos; não alterar durante auditoria.

### F-012 — RESOLVIDO — A VALIDAR
Em 2026-12-30, deployment production READY `dpl_BKSa41vX6zAdRzkGUCiytfdGsfjb` corresponde exatamente ao HEAD main `d9bd0319129515bb2b909bc1881f30f3fb9a044e` e lista o alias `barbers.silentra.me`, sem aliasError. O mismatch de SHA foi eliminado. Falta smoke HTTP pós-deploy: tentativa de resolução DNS/HTTP falhou temporariamente no ambiente de auditoria. Não declarar totalmente validado até smoke independente.

### F-013 — revalidação 2026-12-30
Query read-only ao catálogo confirma `public.sync_barbershop_details_to_shops()` com `prosecdef=false` e trigger `trigger_sync_barbershop_details` presente em `public.barbershops`. A causa-raiz permanece ativa em produção; finding continua ABERTO/confirmado, Média. Migration SECURITY DEFINER com search_path vazio continua a exigir autorização específica antes de qualquer DDL live.

### Snapshot de segurança Supabase
Query read-only: PostgreSQL 17.12, 175 tabelas public com RLS e zero sem RLS; 442 migrations registadas, máximo `20261229003000`; anon USAGE em `net` e EXECUTE nas três funções HTTP consultadas. Advisors: 105 RLS/no-policy, 228 FKs sem índice, 217 índices não utilizados (todos INFO). Não inferir exposição a partir do advisor; não alterar grants/índices sem análise e autorização.


## Evidência — 2026-12-30 13:55 UTC

- Código de main: `app/page.tsx` chamava `getPlatformMaintenanceState()` sem catch no render da homepage. Embora o helper e o proxy tenham fallback, uma exceção inesperada que escapasse do helper podia propagar-se e falhar a homepage.
- Correção proposta no PR #792: try/catch local com comportamento fail-open e log apenas de código estável, sem incluir erro, URL, headers ou segredo. O estado de manutenção só é aplicado quando a leitura devolve `active=true`.
- `scripts/qa/public-booking-maintenance.mjs` reforçado para exigir o catch e a condição `maintenance.active`.
- HEAD base confirmado: `d9bd0319129515bb2b909bc1881f30f3fb9a044e`; head PR: `13243ae604f965fee0fb7f3ab0f1d46324708330`.
- PR #792 está draft. Na recolha inicial ainda não havia status checks publicados; validação final pendente. Não inferir sucesso a partir da ausência de checks.
- Não foram executadas alterações em produção.


## Follow-up de validação — 2026-12-30 13:57 UTC

- Vercel Production deployment `dpl_BKSa41vX6zAdRzkGUCiytfdGsfjb` confirmado READY, branch `main`, SHA `d9bd0319129515bb2b909bc1881f30f3fb9a044e`; alias `barbers.silentra.me` associado. F-012 pode ser considerado resolvido quanto ao alinhamento SHA/deployment, mantendo smoke HTTP independente como limitação.
- Vercel runtime errors: nenhuma ocorrência agregada na janela de 24h consultada. Isto não prova ausência de falhas fora da janela nem valida por si só F-006/F-007/F-008.
- PR #792: Dependency Review passou; CI #52764407762 continua IN_PROGRESS no step Lint; build, QA, API/security, regressões e smoke ainda pendentes. Não marcar F-007 resolvido.
- O PR #792 continua draft e não foi merged/deployed. Nenhuma escrita em produção, alteração de permissions, secrets, migrations ou grants.


## Atualização de estado — 2026-12-30 22:12 UTC

### F-007 — lookup de manutenção na homepage
A main atual `1dd21d2156324abe3c56f3fadcc508acdecfb765` ainda contém a chamada `getPlatformMaintenanceState()` sem catch local em `app/page.tsx`. A correção foi reaplicada numa branch nova criada desse HEAD, PR draft #796 (head `dc03f32c125403a84aadbb581d761f84a863e09b`). O código captura exceções inesperadas, regista apenas o marcador estável `[PLATFORM_MAINTENANCE_HOMEPAGE_UNAVAILABLE]` e continua a homepage; a página de manutenção só é apresentada quando `maintenance.active` é verdadeiro. O contrato QA exige o catch e a condição de estado ativo.

**Estado:** EM CORREÇÃO. Não marcar resolvido: no momento da recolha, o PR #796 ainda não tinha CI/E2E/status checks associados e não foi validado em runtime.

### Atualização do PR anterior
O PR #792 ficou baseado no SHA antigo `d9bd0319129515bb2b909bc1881f30f3fb9a044e`, anterior ao HEAD atual de main. A CI #8498 terminou com falha no Lint; Dependency Review passou. Foi substituído operacionalmente pelo PR #796, sem merge do PR antigo.

### F-013 / F-010
F-013 mantém-se ABERTO/confirmado. A migration SECURITY DEFINER continua bloqueada: a autorização específica anterior foi recusada; não criar migration nem executar DDL. F-010 mantém-se ABERTO/confirmado; não alterar ruleset/branch protection sem autorização específica.


### F-007 — atualização CI — 2026-12-30 22:13 UTC

PR #796 Dependency Review #360 passou. CI #8589 está em execução, com Lint em curso e restantes steps pendentes. Não existe ainda workflow Isolated authenticated E2E associado ao head consultado. O check Vercel Deployments está success, mas não prova deployment production. Estado permanece EM CORREÇÃO.


### F-013 — revisão da hipótese — 2026-12-30 22:16 UTC

A inspeção read-only da definição e trigger altera a hipótese inicial: `sync_barbershop_details_to_shops()` é SECURITY INVOKER, owner postgres, `search_path=public`, e executa UPDATE em `public.shops` com campos de `NEW`. O trigger associado é `AFTER INSERT OR UPDATE` em `public.barbershops`; não dispara em DELETE nem é invocado diretamente por eliminação de Auth. O role authenticated tem privilégio UPDATE em shops; anon não. A policy UPDATE de shops restringe a owner/admin do mesmo tenant e exige MFA via policy restritiva.

**Estado:** ABERTO / EM INVESTIGAÇÃO. A hipótese anterior de falha no fluxo de eliminação Auth não é sustentada pelo trigger observado. Ainda é necessário verificar se o contexto RLS do caller e a transação real podem causar falha em inserts/updates de barbershops, e se o comportamento esperado requer atualização de shops quando não existe linha correspondente. Não recomendar SECURITY DEFINER sem reprodução e análise de segurança. Sem migration/DDL.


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

 
## Atualização de findings — 2026-12-30 (continuação read-only)

### F-002 — pg_net: reduzir severidade e corrigir plano
**Estado:** EM INVESTIGAÇÃO — risco de exposição não demonstrado. **Severidade residual: Baixa/condicional.**

Os grants PUBLIC e USAGE para anon/authenticated continuam visíveis no catálogo live. A documentação oficial atual da Supabase esclarece que são grants padrão/geridos pela plataforma: `net` não é exposto pela Data API por defeito; anon/authenticated são NOLOGIN; o worker usa role postgres; e os grants de objetos, pertencentes a supabase_admin, não podem ser revogados pelo role postgres. O script da extensão volta a aplicar grants em CREATE EXTENSION. O event trigger `issue_pg_net_access` reintroduz explicitamente USAGE no schema. A configuração versionada expõe apenas public/graphql_public. A configuração efetiva de produção não foi lida, pelo que a garantia deve ser verificada pelo owner no Dashboard/Management API. Não há exploração demonstrada, nem justificar a severidade Alta anterior; não tentar REVOKE/GRANT. Esta nota substitui as recomendações de revogação das entradas anteriores, preservando o histórico.

### F-014 — novo: RPC SECURITY DEFINER pode contornar MFA
**Estado:** ABERTO. **Severidade: Média (provisória).**
`public.set_special_hour_requests_enabled(uuid,boolean)` executa como postgres (BYPASSRLS), autoriza authenticated, valida auth.uid(), tenant e role owner/admin, mas não verifica MFA/AAL. A policy restritiva de `barbershops` exige `private.current_session_meets_mfa_assurance()`, que exige AAL2 quando o utilizador tem fator MFA verificado. O RPC faz UPDATE sob SECURITY DEFINER e contorna a policy sem repetir a condição MFA. Supabase Security Advisor também sinaliza o SECURITY DEFINER executável por authenticated. Ainda falta teste runtime em AAL1/AAL2. Correção candidata: SECURITY INVOKER para herdar RLS (ou validação explícita do helper MFA, mantendo contexto cuidadosamente qualificado) e search_path vazio; adicionar teste pgTAP/runtime de MFA e autorização tenant.

### F-003 — atualização da reconciliação
**Estado:** ABERTO.
Main: 442 ficheiros SQL. Ledger live: 451 entradas. Correspondências por versão exata: 274; mesmo nome com versão/timestamp diferente: 167; 11 registos sem ficheiro de mesmo nome. A discrepância não prova migrations perdidas: nomes históricos e timestamps foram alterados. Continuar reconciliação por statement/content hash e Git history, sem repair/DDL.

### F-010 — regras de branch
**Estado:** ABERTO / BLOQUEADO para alterações de configuração.
Ruleset ativo 17378179 contém apenas bloqueio de deletion e non-fast-forward; não requer PR, approvals ou checks. A branch protection clássica não pôde ser lida (403). Requer autorização para desenhar/aplicar um ruleset que exija PR, uma aprovação e CI obrigatório, com bypass limitado.

### F-007 — PR #796
**Estado:** EM VALIDAÇÃO.
CI #8594, CodeQL e Dependency Review passaram, mas Supabase Preview foi skipped e não há E2E autenticado. O PR continua draft/open e baseia-se no SHA antigo 1dd21d2..., enquanto main é 2743698.... Não integrar; qualquer continuação deve partir do HEAD main atual numa branch nova depois da revisão do diff.

 
## Atualização — 2026-12-30 (F-003/F-014/F-007)

### F-003 — migrações live vs main
**Estado:** ABERTO — divergência histórica parcialmente reconciliada, equivalência funcional incompleta.

Contagem no HEAD main `87128fcef4d4c8816496c3f3f7128262abf00046`: 442 ficheiros de migration; ledger live: 451 entradas. 274 versões exatamente correspondentes; 167 nomes lógicos coincidentes com timestamps diferentes; 10 registos sem ficheiro com o mesmo nome lógico nem versão local.

Classificação dos 10 casos:
- Manual booking/phone normalization (2): a cadeia rastreada atual contém a funcionalidade final; a função live `create_booking_atomic` usa normalização `[^0-9]`, presente na definição rastreada posterior `20261206203000_enterprise_location_booking_foundation.sql`. Histórico/versões ainda diferem.
- Security definer search_path + Enterprise seat/invite sync (4): o estado final está coberto pela migration rastreada `20261228025702_reconcile_production_rpc_hardening.sql`; não há os ficheiros originais individuais.
- pg_net grants (2): reintroduzir as revogações seria inadequado face ao modelo gerido da Supabase. Mantém-se a divergência histórica, sem remediação ACL.
- Tenant policies professionals/services (2): live tem policies permissivas tenant com nomes antigos, juntamente com guards RESTRICTIVE de módulo/MFA. Main tem policies tenant canónicas e os mesmos tipos de guards restritivos. A equivalência dos predicados e efeitos sobre todos os membros ainda não foi provada; manter aberto.

### F-014 — MFA no RPC Horário Especial
**Estado:** ABERTO, severidade Média provisória.
`set_special_hour_requests_enabled` continua SECURITY DEFINER, authenticated EXECUTE, owner postgres; valida tenant e owner/admin, mas não chama o helper MFA. A função contorna RLS ao atualizar barbershops. Conversão simples para SECURITY INVOKER não é viável porque authenticated não tem SELECT/UPDATE/column UPDATE em barbershops. Correção candidata: chamada explícita ao helper MFA dentro da função, com search_path vazio e referências qualificadas; testar sessão com factor verificado em AAL1 (deve recusar) e AAL2 (deve permitir), mais sessão sem fator, tenant diferente e papel não autorizado. Requer migration; sem autorização nova, não aplicar.

### F-007 — PR #799
**Estado:** EM CORREÇÃO / CI PENDENTE.
Nova branch baseada diretamente no main 87128f; PR draft #799, head 5c14f6f..., 2 ficheiros. Essential CI IN_PROGRESS na última leitura; CodeQL, Dependency Review, Analyze JS/TS e Analyze Actions SUCCESS; Supabase Preview SKIPPED. Vercel main SHA 87128f READY e alias barbers.silentra.me, mas a correção ainda não está em main/produção. Não integrar nem publicar.

### F-002 e F-010
F-002 mantém avaliação residual sem exploração demonstrada e depende de confirmação da configuração efetiva de exposição PostgREST. Não revogar grants pg_net. F-010 permanece aberto: ruleset ativo só contém deletion/non-fast-forward; branch protection clássica não acessível (403).

Sem alteração de produção, DDL/migration, grants/policies, secrets, ruleset, merge ou deploy.


## Atualização — 2026-12-30 (revalidação F-003 / F-007 / F-002)

### F-007 — homepage fail-open / PR #799
**Estado:** EM CORREÇÃO — CI em execução; runtime não verificado.

O primeiro Essential CI do PR #799 falhou em scripts/qa/database-security-contracts.mjs:550. A asserção exigia que app/dashboard/_services/barbershop.service.ts lesse diretamente de barbershops. A implementação atual lê da view tenant-scoped barbershop_dashboard_settings com seleção explícita de colunas; a asserção estava desatualizada relativamente à migration já existente 20261230233000_create_tenant_scoped_barbershop_dashboard_settings_view.sql. A QA foi corrigida no commit dd3c0aab1fde34d85b927b3ecff8b61f43b6211d para verificar acesso à view, filtro por utilizador/tenant, exigência MFA e privilégios autenticados exclusivos. Isto não afrouxa a política.

Na última consulta ao novo head, Essential CI estava IN_PROGRESS no build de produção; setup, instalação e lint passaram. CodeQL, Dependency Review, Analyze JS/TS e Analyze Actions passaram; Supabase Preview foi skipped. O PR permanece draft e não merged. Não existe runtime smoke independente da homepage; F-007 não está resolvido.

### F-003 — migrações e tenant policies
**Estado:** ABERTO — equivalência do predicado tenant melhor sustentada; reconciliação histórica e teste comportamental integral pendentes.

Consultas read-only em produção:
- public.get_my_barbershop_id() live é RETURNS text, SECURITY INVOKER, search_path='', e delega em private._impl_get_my_barbershop_id().
- A implementação privada é SECURITY DEFINER, search_path='', e seleciona public.users.barbershop_id por id=auth.uid().
- users.id é PRIMARY KEY.
- A cadeia rastreada atual ainda contém public.current_barbershop_id() RETURNS uuid, SECURITY DEFINER, search_path=public, que seleciona o mesmo users.barbershop_id por u.id=auth.uid(); get_my_barbershop_id() é um wrapper para esse helper na migration canónica.
- Produção tem permissive tenant policies antigas em services e professionals, usando get_my_barbershop_id() = barbershop_id. Também tem guards RESTRICTIVE de módulo para INSERT/UPDATE/DELETE e guards RESTRICTIVE MFA. O modelo RESTRICTIVE combina com a permissive tenant policy por AND.
- private.has_barbershop_permission é SECURITY DEFINER com search_path vazio e confirma simultaneamente utilizador autenticado, tenant e permissões adequadas. private.current_session_meets_mfa_assurance exige AAL2 quando existe fator MFA verificado.
- Roles anon/authenticated/service_role não têm CREATE em schema public; authenticated não tem CREATE em private.

A evidência apoia equivalência do tenant lookup ao nível do valor devolvido, com diferenças de wrapper/return type e configuração do helper na cadeia histórica. Não foi executado teste negativo/integrado de todos os papéis, tenants e operações numa base descartável. Não marcar resolvido e não efetuar migration repair.

### F-002 — exposição efetiva de pg_net
**Estado:** EM INVESTIGAÇÃO (risco condicional; exposição Data API não confirmada).

current_setting('pgrst.db_schemas', true) e current_setting('pgrst.db_extra_search_path', true) devolveram NULL na sessão SQL usada. Isto não prova quais os schemas efetivamente expostos pelo PostgREST. A configuração versionada continua a excluir net; é necessária confirmação no Dashboard/Management API. Não fazer REVOKE/GRANT nem recriar a extensão.

### F-014 — MFA no RPC Horário Especial
Permanece ABERTO, severidade Média provisória. Não foi feita alteração DDL/migration. Mantém-se a correção candidata com verificação explícita MFA no SECURITY DEFINER, search_path vazio e testes AAL1/AAL2; a simples conversão para SECURITY INVOKER não é viável devido aos privilégios ausentes de authenticated na tabela base.

Sem merge, deploy, migration, escrita SQL, alteração de ACL, secret ou ruleset.


## Atualização CI — F-007 — 2026-12-30

**Estado:** EM VALIDAÇÃO — CI verde; runtime de produção ainda não verificado.

O Essential CI do PR #799 no head dd3c0aab1fde34d85b927b3ecff8b61f43b6211d terminou SUCCESS. Build production, lint, design/UX/accessibility, API/security, regressões product/billing/Admin e smoke local passaram. Foram verificados 293 route handlers, 1472 ficheiros de segurança estática, 169 contratos de produto e 43 checks de pagamentos manuais. O smoke local passou 17/17 rotas.

O smoke foi executado no servidor Next local da pipeline com configuração Supabase placeholder; /api/health/database devolveu 503. Não é prova de conectividade real nem de produção. O deployment Vercel de produção continua no SHA main 87128f... e não inclui o PR. Não fechar F-007 sem smoke/runtime independente em produção e integração autorizada.

O build CI emitiu warnings do Sentry por ausência de auth token e não criou release nem source maps nesta execução. Não inferir que o token do deployment de produção está ausente; F-009 mantém-se bloqueado pela autorização para rotação.


## Atualização — runtime Sentry/Vercel e workload SQL — 2026-12-30

### F-006 — runtime errors / latência
**Estado:** SEM ERROS ATIVOS OBSERVADOS NESTA AMOSTRA; finding permanece ABERTO para latência, cobertura e validação runtime.

Sentry: zero issues unresolved level:error nos últimos 7 dias. Quatro issues resolvidos no período:
- SILENTRA-FOR-BARBERS-S: erro de promo code no checkout, duas ocorrências às 03:36 UTC de 30-12. No release 6571051... o formulário chamava applyPromotionCode mesmo quando allow_promotion_codes da sessão era false. Commit 9ba953c46d073032652c61da27955b9367ecdb0d (03:42:59 UTC) passou a esconder os controlos quando a sessão não permite promoções; a implementação atual condiciona a UI ao booleano devolvido pela sessão. Issue resolved.
- SILENTRA-FOR-BARBERS-R: NotFoundError insertBefore em /agendadovictor, uma ocorrência em 28-12, resolved.
- SILENTRA-FOR-BARBERS-G: hydration error na homepage, seis ocorrências entre 17-11 e 24-12, resolved.
- SILENTRA-FOR-BARBERS-Q: downtime monitor, uma ocorrência em 24-12, resolved.

Vercel: get_runtime_errors sem resultados nas últimas 24h; runtime logs error/fatal vazios em 30m. Hobby retém apenas uma hora de logs individuais. Supabase: nenhuma resposta 5xx nas fontes edge_logs, postgrest_logs, auth_logs e storage_logs na janela de 24h consultada; nenhuma mensagem "error" nas fontes Postgres/workflow/Auth/Storage/PostgREST consultadas. Não é uma garantia contra erros em todos os clientes/rotas.

O Sentry não aplicou source maps a alguns chunks do evento de checkout, deixando frames minificados. Isto não prova que o SENTRY_AUTH_TOKEN esteja ausente em produção. A build CI avisou que não tinha auth token, pelo que não criou release/source maps nessa execução. F-009 continua bloqueado para rotação/inspeção de secrets.

### F-005 — indexes
**Estado:** ABERTO — workload inicial revisto; sem mudança de schema aprovada.

pg_stat_statements stats_reset em 2026-12-15 00:51 UTC; métricas são acumuladas desde esse momento. Entre os top statements: process_platform_maintenance_schedule 22.966 chamadas / média 11,20 ms; expire_manual_mbway_prepayments 4.596 / 47,61 ms; process_automatic_booking_completion 2.298 / 50,61 ms; get_platform_admin_reports 59 / 462,59 ms. Os crons correspondentes correm em cada minuto, 5 minutos e 10 minutos. Estes contadores não demonstram por si só que faltem índices nem sustentam DROP/CREATE. Os 228 FKs sem índice de cobertura e 220 índices sem scans permanecem candidatos a revisão individual com planos, tamanho da tabela, selectividade, uso e impacto das escritas.


## Atualização — verificação real de produção e PRs — 2026-12-31

### F-012 — deployment e smoke de produção
**Estado:** DEPLOYMENT READY E SMOKE BÁSICO PASSOU; testes funcionais alargados continuam pendentes.

Main `1485d4a81eb9646d74bf601390069236affa52b9` está publicado pelo deployment Vercel `dpl_5eTiozmVftPZpSG1P4ZnyQHtuAbB`, READY, com alias `barbers.silentra.me`. Pedidos HTTP reais ao domínio:
- `/`: 200 HTML
- `/login`: 200 HTML
- `/api/health`: 200, `healthy`
- `/api/health/database`: 200, `healthy`

O build confirma source maps Sentry uploaded para Node e Edge. Isto confirma o smoke básico e DB health na janela consultada, não toda a plataforma ou todos os percursos.

### F-007 — homepage fail-open / PR #799
**Estado:** CI a executar após rebase para main atual; smoke básico de produção passa, mas o cenário de exceção inesperada não está reproduzido em produção.

PR #799 permanece draft/open/unmerged e mergeable. Head `cb7980beac76b7fe2685d0616c2ac2cda01517e1`, base `1485d4a...`. CodeQL, Dependency Review, Analyze Actions e Analyze JS/TS success; Essential CI IN_PROGRESS na última leitura. A correção mantém-se isolada até CI completo e revisão. Não inferir que o smoke de homepage normal testa o catch fail-open.

### F-008 — ambiguidade de provisioning
**Estado:** teste E2E sintético adicional em execução no PR #800.

PR #800 mantém um caso descartável com dois perfis `public.users` com o mesmo email e identidades Auth distintas. Espera GET `status=ambiguous`, POST `409 PROFILE_LOOKUP_AMBIGUOUS`, zero barbearias criadas e nenhum perfil associado. Essential CI, CodeQL, Dependency Review e análises JS/TS/Actions passaram. A pipeline E2E já arrancou Supabase local, aplicou todas as migrations e passou pgTAP; o build da aplicação ainda estava em curso na última leitura. Não marcar o comportamento dedicado como testado até o workflow terminar e o log confirmar o cenário e cleanup.

### F-005 — cobertura FK por leading-index key
Consulta read-only às 447 FKs públicas:
- 233 sem correspondência estrita de índice líder pela ordem da FK;
- 224 sem índice cujas leading key columns contenham todas as colunas da FK, mesmo em ordem diferente;
- 107 tabelas com pelo menos uma FK não coberta por este critério;
- maior tabela 496 kB; nenhuma acima de 1 MB nem de 10.000 linhas estimadas.

A diferença face ao valor histórico 228 resulta da metodologia/estado de inventário. As contagens são sinais para triagem, não ordens de criação de índices. Não há justificação atual para indexação em massa; obter EXPLAIN/workload e acompanhar crescimento. Nenhum DDL foi executado.


## Estado de CI consolidado — PR #799 / PR #800 — 2026-12-31

### F-007 / PR #799
Todos os checks observados concluíram SUCCESS: Essential CI, CodeQL, Dependency Review, Analyze Actions e Analyze JS/TS; Supabase Preview SKIPPED. O PR está aberto, draft e mergeable na main atual. A correção de código e os contratos estão validados por CI; a produção normal responde 200, mas o smoke não provoca uma exceção do control plane. F-007 continua em validação até revisão/integração autorizada e teste controlado específico.

### F-008 / PR #800
Essential CI, CodeQL, Dependency Review, Analyze Actions e Analyze JS/TS SUCCESS; Supabase Preview SKIPPED. Isolated authenticated E2E permanece IN_PROGRESS, depois de aplicar todas as migrations e passar pgTAP na DB local descartável. O build da aplicação contra a DB local está IN_PROGRESS. Não há ainda evidência do cenário de duplicate profiles; não fechar F-008 até log PASS e cleanup completo.


## Atualização F-005 — relatório administrativo e índices de logs — 2026-12-31

A função `public.get_platform_admin_reports(integer)` é SECURITY DEFINER, search_path public; tem 59 chamadas e média de execução 462,59 ms desde o reset de pg_stat_statements em 15-12-2026. A função constrói um relatório com várias contagens/subconsultas; a maior relação consultada neste conjunto é `platform_api_logs` (28 MB, ~75.565 linhas estimadas), enquanto appointments, audit_logs, subscriptions, users e restantes relações indicadas estão abaixo de 1 MB.

Planos EXPLAIN (sem ANALYZE, sem execução do SELECT):
- filtro temporal em `platform_api_logs.created_at`: Index Scan via `platform_api_logs_created_at_idx`, custo total estimado 1366,01;
- filtro temporal + status_code >= 500: Index Only Scan via `platform_api_logs_status_created_at_idx`, custo estimado 8,78.
- `platform_api_logs_route_created_at_idx` tem tamanho 7.776 kB e `idx_scan=0` na leitura atual. `platform_api_logs_pkey` também mostra zero scans. Não remover: a janela/reset do contador de pg_stat_user_indexes e as workloads associadas não foram estabelecidos aqui.

Esta evidência sugere que as duas consultas temporais identificadas já têm cobertura indexada. A média da função administrativa pode refletir a agregação de várias contagens, não uma única falta de índice. Manter F-005 aberto para medições e crescimento; não fazer alterações em índices.


## F-013 — evidência causal adicional — 2026-12-31

**Conclusão:** a cadeia live do trigger explica os erros de eliminação Auth previamente observados; não é necessário executar uma nova eliminação para reproduzir o risco.

- FK live: `barbershops_created_by_fkey`, `FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL`.
- Trigger live: `trigger_sync_barbershop_details AFTER INSERT OR UPDATE ON public.barbershops FOR EACH ROW EXECUTE FUNCTION sync_barbershop_details_to_shops()`. Não é um trigger Auth direto.
- Função live `public.sync_barbershop_details_to_shops()`: UPDATE `public.shops` usando `NEW.name/phone/address/opening_time/closing_time/lunch_start/lunch_end/closed_days`; devolve NEW.
- Propriedade da função: postgres; `prosecdef=false` (SECURITY INVOKER); `search_path=public`.
- `public.shops.relrowsecurity=true`, `relforcerowsecurity=false`.
- `has_table_privilege('supabase_auth_admin','public.shops','UPDATE')=false` e igual para `public.barbershops`.
- Auth logs anteriormente consultados têm duas tentativas de admin user delete com HTTP 500 e `permission denied for table shops (42501)`.

Mecanismo: o FK `ON DELETE SET NULL` provoca UPDATE de barbershops; o trigger AFTER UPDATE corre no contexto invoker Auth e tenta atualizar shops, falhando sem privilégio sob RLS. A função não sendo SECURITY DEFINER é a causa estrutural provável e compatível com os logs.

A remediação candidata continua controlada: SECURITY DEFINER com `search_path=''`, qualificações completas e testes numa Supabase descartável. Sem autorização expressa, não criar migration nem alterar live DDL. F-013 mantém-se confirmado e aberto.


## Atualização — F-008 E2E concluído; cleanup separado por esclarecer — 2026-12-31

### F-008 — ambiguidade de provisioning
**Estado:** COMPORTAMENTO VALIDADO EM SUPABASE DESCARTÁVEL; integração do PR ainda pendente.

A execução `52866149393` / job `163659792639` terminou SUCCESS. O log confirma literalmente que emails com perfis duplicados são tratados como estado `ambiguous` no GET e HTTP `409 PROFILE_LOOKUP_AMBIGUOUS` no POST, sem criar barbearia nem escolher/associar qualquer perfil. A jornada de Silentra Admin passou 18 cenários e stack local foi descartada. PR #800 continua draft/open/unmerged.

### Aviso de cleanup E2E — investigação separada
Na jornada `booking-tenant-isolation.mjs`, uma tentativa de remover identidade Auth sintética falhou com `Database error deleting user`. O log original não indica qual das sete labels nem código/status, e a mensagem ocorreu após purge da barbearia sintética. A função live `delete_barbershop_after_verification` remove barbershop e dependências através de SECURITY DEFINER; a stack local foi destruída depois do job. Não há evidência suficiente para associar este aviso a F-013 ou concluir que haja resíduo persistente.

PR #800 head atualizado para `b8548fd79f383f16e536401e788e1175fb111f51` com instrumentação que associa cada Auth UUID a etiqueta sintética e regista label+code/status/name+mensagem, sem PII. A segunda execução `52867877399` está IN_PROGRESS na inicialização da Supabase local. Não fechar esta anomalia de teste até obter um novo resultado e, se repetir, identificar a label e erro.



## Revalidação cumulativa — 2026-12-31 10:48 UTC

| ID | Severidade | Estado atual | Confiança | Evidência principal |
|---|---|---|---|---|
| F-001 | Alta (histórico) | RESOLVIDO, com limitação documentada | Alta | Migration live e teste read-only anon; sem localização elegível com registo para teste integral |
| F-002 | Baixa/condicional | EM INVESTIGAÇÃO | Média | pg_net v0.20.4 em extensions; roles cliente NOLOGIN; schema Data API efetivo não confirmado |
| F-003 | Alta | ABERTO | Alta para drift; média para impacto | Ledger live e ficheiros main ainda exigem reconciliação por conteúdo |
| F-004 | Média (histórico) | RESOLVIDO | Alta | CI/E2E e contratos pgTAP anteriores |
| F-005 | Baixa/Média | ABERTO | Média | Advisor atual: 233 FKs sem índice de cobertura; sem prova de necessidade de DDL |
| F-006 | Média | ABERTO / sem 5xx nesta amostra | Média | 0 status 5xx em edge/PostgREST/Auth/Storage nas últimas 24h; cobertura/latência incompletas |
| F-007 | Média | EM VALIDAÇÃO | Alta para CI; baixa para runtime da exceção | PR #799 Essential CI SUCCESS; draft e sem reprodução controlada em produção |
| F-008 | Média | EM VALIDAÇÃO | Alta no E2E descartável | PR #800 E2E SUCCESS e 18 cenários Admin; PR ainda não integrado |
| F-009 | Alta | BLOQUEADO À ESPERA DE AUTORIZAÇÃO | Alta quanto à configuração previamente observada | Rotação/inspeção do SENTRY_AUTH_TOKEN não autorizada; valores nunca consultados |
| F-010 | Média | NÃO VERIFICADO / alteração bloqueada | Alta para ruleset observado | Ruleset ativo só contém deletion e non_fast_forward; branch protection clássica desativada |
| F-011 | Baixa (histórico) | RESOLVIDO | Alta | Masking validado em workflow/CI posterior |
| F-012 | Média (histórico) | RESOLVIDO — A VALIDAR | Alta para Vercel | Deployment READY para o HEAD atual e alias ligado; smoke HTTP atual não repetido |
| F-013 | Alta | ABERTO / confirmado | Alta | FK ON DELETE SET NULL, trigger SECURITY INVOKER, falta de UPDATE ao role Auth e Auth logs 500 |
| F-014 | Média | ABERTO / confirmado | Alta | Advisor warning e SQL: SECURITY DEFINER, search_path=public, EXECUTE authenticated |
| F-015 | Média | BLOQUEADO À ESPERA DE AUTORIZAÇÃO/configuração | Alta para falha do job | Run agendado #152: CRON_SECRET vazio; job termina antes de invocar worker |

### F-007 — revalidação
PR #799 no head `cb7980beac76b7fe2685d0616c2ac2cda01517e1`: Essential CI #8635 e Dependency Review SUCCESS. Continua draft/open/unmerged, com base anterior ao HEAD main atual. CI não valida a exceção real do control plane; não integrar/deployar sem autorização.

### F-008 — revalidação e aviso de cleanup
PR #800 no head `b8548fd79f383f16e536401e788e1175fb111f51`: E2E #3441 SUCCESS. Foram aprovados migrations locais, pgTAP, build, jornadas autenticadas, TOTP AAL1/AAL2 e 18 cenários Admin, incluindo GET ambiguous e POST 409 para email duplicado sem provisionamento. O cleanup voltou a registar falha de eliminação Auth da identidade sintética `customer-portal` (código 500, mensagem genérica). A stack descartável foi destruída; não há evidência de resíduo em produção nem causa atribuída. Não associar automaticamente a F-013.

### F-014 — revalidação live
Consulta read-only confirmou que `public.set_special_hour_requests_enabled(uuid,boolean)` continua SECURITY DEFINER, `search_path=public`, e EXECUTE por authenticated. Security Advisor mantém um único warning de segurança correspondente. Sem DDL/migration; finding permanece aberto.

### F-015 — novo finding: worker de retry de emails de suporte não executado
- **Severidade:** Média.
- **Estado:** BLOQUEADO À ESPERA DE AUTORIZAÇÃO/configuração.
- **Confiança:** Alta para o job falhado; média para a causa raiz de configuração.
- **Ambiente/data:** GitHub Actions scheduled / produção, 2026-12-31 10:38:46 UTC.
- **Commit:** `cc6d4fbc31cd7057fc10cfb107b01cc796864a1a`.
- **Método/evidência:** run #152 `52949566724`; log do job `163935557756` mostra URL configurada, `CRON_SECRET` vazio e saída antes de executar curl. Workflow corre a cada cinco minutos. A rota `/api/cron/support-email-notifications` devolve 401 se `CRON_SECRET` não existir ou não corresponder.
- **Impacto:** tentativas de retry de emails de suporte não são despachadas por este workflow; pode acumular notificações elegíveis. Não há evidência de perda de dados nem de backlog atual.
- **Causa-raiz:** o secret não foi injetado no contexto Actions neste run; não é possível distinguir secret ausente, nome/escopo errado ou configuração de environment sem acesso administrativo. Não ler nem revelar valores.
- **Limitações:** um run confirmado; não foi possível verificar metadata de secrets por API nem consultar valores. Não se alterou GitHub/Vercel.
- **Próximo passo:** confirmar/configurar o secret Actions `CRON_SECRET` com o mesmo valor configurado no ambiente de produção, sem o partilhar no chat; executar manualmente o workflow e confirmar HTTP 200 e resultado do worker; depois observar a execução agendada seguinte.

### Nota F-013 / cleanup E2E
A falha de cleanup da identidade `customer-portal` ocorreu numa Supabase local descartável e não identifica o mesmo mecanismo de F-013. Manter as duas observações separadas até haver evidência causal.

Nenhum finding foi apagado. Não houve migration, SQL de escrita, DDL, ACL/policy/grant, secret, alteração de ruleset, merge ou deploy.


## Revalidação — 2027-01-01 10:49 UTC

### F-012 — divergência entre main e produção reaberta
- **Severidade:** Média.
- **Estado:** ABERTO.
- **Confiança:** Alta quanto à divergência de commits.
- **Ambiente/data:** GitHub main e Vercel Production, 2027-01-01 10:49 UTC.
- **Commit main observado:** `8e39ab26375d4a5769ca969c17950eee8f8894a5`.
- **Deployment production:** `dpl_61PuuUFovdK8K1wH2jsMcsb3Wfew`, READY, SHA `ab5085edab777537dd28006d80c04b91735eca5b`.
- **Método/evidência:** leitura read-only de histórico de commits e deployment Vercel. O deployment está em commit anterior ao último commit observado em main.
- **Impacto:** a produção ainda não contém pelo menos as alterações do commit mais recente de main. Não foi demonstrado impacto funcional ou vulnerabilidade direta; é regressão de paridade/release integrity.
- **Causa-raiz:** deployment automático ainda não atualizado para o HEAD observado.
- **Limitações:** não foi repetido smoke HTTP da homepage/API nesta execução; não foi verificado se existe deployment mais recente em build/queued além do deployment de produção reportado.
- **Próximo passo:** verificar deployment de main correspondente ao SHA atual, confirmar READY, alias barbers.silentra.me e smoke pós-deploy. Não disparar deployment sem autorização.

### F-015 — retry cron revalidado e resolvido
- **Severidade:** Média (histórica).
- **Estado:** RESOLVIDO.
- **Confiança:** Alta para execução agendada bem-sucedida e resposta do worker.
- **Ambiente/data:** GitHub Actions scheduled / produção, 2027-01-01 03:54 UTC.
- **Commit:** `8e39ab26375d4a5769ca969c17950eee8f8894a5`.
- **Método/evidência:** workflow run `53084963700`, job `164383115821`, ambos SUCCESS. O log mostra o worker a responder com `ok:true`, processed=0, sent=0, failed=0. A chamada passou pelo `curl --fail-with-body`; o job terminou sem erro.
- **Impacto:** o problema de não-injeção de CRON_SECRET observado no run anterior não se reproduziu; o worker foi invocado.
- **Causa-raiz anterior:** falha de injeção do secret no contexto Actions naquele run. A causa de configuração original não foi isolada, mas a execução posterior comprova funcionamento atual.
- **Limitações:** uma execução agendada bem-sucedida; não foi lido nem comparado qualquer valor de secret. O resultado processed=0 não testa o envio de uma notificação real.
- **Próximo passo:** manter monitorização das execuções agendadas; não alterar secret ou workflow.

### F-014 — revalidação live
Consulta read-only de 2027-01-01 confirma a função pública `set_special_hour_requests_enabled` SECURITY DEFINER, `search_path=public`, EXECUTE por authenticated. Security Advisor mantém 1 warning correspondente. F-014 continua ABERTO; não houve DDL ou migration.

### F-002 — evidência de configuração versionada
O `supabase/config.toml` atual na main expõe `public` e `graphql_public`, excluindo `net`. O projeto live continua com anon/authenticated NOLOGIN e pg_net 0.20.4 em `extensions`. A configuração efetiva do PostgREST em produção continua sem confirmação independente; manter EM INVESTIGAÇÃO, sem afirmar exploração SSRF e sem REVOKE/GRANT.

### Snapshot Supabase
178 tabelas públicas com RLS; 456 migrations live; 108 notices RLS-sem-policy e 1 warning SECURITY DEFINER para authenticated. Estes números são fotografia de 2027-01-01 e não substituem a revisão individual de grants/policies.

### F-009 — revalidação de metadados Vercel — 2027-01-01 10:52 UTC
- **Severidade:** Alta (mantida; scope do token não foi consultado).
- **Estado:** BLOQUEADO À ESPERA DE AUTORIZAÇÃO.
- **Confiança:** Alta quanto ao finding de metadata.
- **Ambiente/data:** Vercel Production e Preview, 2027-01-01 10:52 UTC.
- **Método/evidência:** `filter_project_envs(decrypt=false)`; `SENTRY_AUTH_TOKEN` continua `type=encrypted` e securityIssues inclui `readable-secret`. Não foi consultado qualquer valor.
- **Impacto:** pessoas com permissões adequadas de leitura de configuração podem ter acesso a uma credencial que deve ser write-only; impacto real depende do scope do token, não consultado.
- **Próximo passo:** autorização específica para alterar o tipo/visibilidade para Secret e, após isso, avaliar rotação do token Sentry e validar upload de source maps. Não alterar configuração/secret sem autorização.


## Revalidação — 2027-01-02 10:11 UTC

### F-012 — deployment drift
- **Severidade:** Média.
- **Estado:** ABERTO.
- **Confiança:** Alta.
- **Ambiente/data:** GitHub/Vercel production, 2027-01-02 10:11 UTC.
- **Commit:** main `ff5429b5e336acc762ed692234560128b01f8ffd`; deployment production `7d8ad315e4ca873a5b7bc0655254806ac657a1a7`.
- **Método/evidência:** Vercel `open_deployments` devolveu READY; GitHub compare confirma seis commits de main à frente do SHA de produção. Aliases listados não incluem o domínio customizado `barbers.silentra.me`. Consulta web ao domínio não acessível.
- **Impacto:** produção não contém seis commits atuais de main; paridade de release comprometida.
- **Causa-raiz:** deployment automático de produção ainda não acompanhou main.
- **Limitações:** não foi feito deploy; CI/E2E do HEAD atual ainda estavam in_progress; não houve smoke HTTP independente.
- **Próximo passo:** aguardar CI/E2E, confirmar domínio/alias e planear publicação; deploy requer autorização.

### F-013 — função de sincronização durante eliminação Auth
- **Severidade:** Alta.
- **Estado:** RESOLVIDO — A VALIDAR.
- **Confiança:** Alta para a alteração de catálogo; média para a resolução funcional completa.
- **Ambiente/data:** Supabase produção, 2027-01-02 10:11 UTC.
- **Commit/migration:** migration main `20270101150000_align_api_and_member_access_rules.sql`; ledger live tem 462 entradas e max version `20270102100000`.
- **Método/evidência:** query read-only ao catálogo confirma `sync_barbershop_details_to_shops`, `sync_barbershop_address_to_shops`, `sync_barbershop_name_to_shops` e `sync_barbershop_phone_to_shops` como SECURITY DEFINER, `search_path=public, pg_temp`; EXECUTE negado a authenticated, anon e supabase_auth_admin. A migration que altera estas funções está refletida no ledger live.
- **Impacto:** a causa-raiz anterior (trigger invoker sem UPDATE em shops) foi tratada estruturalmente no catálogo live.
- **Causa-raiz/correção:** funções de trigger agora executam com privilégios do owner e search_path fixado; sem grants adicionais aos roles de cliente/Auth admin.
- **Limitações:** não foi executado delete de utilizador em produção (proibido); não foi concluído nesta execução teste descartável independente que prove o fluxo completo e ausência de efeitos laterais.
- **Próximo passo:** teste isolado com barbershop/identidade sintéticos, verificar FK SET NULL, sincronização shops e cleanup; só depois promover a RESOLVIDO.

### F-014 — RPC de Horário Especial/MFA
- **Severidade:** Média.
- **Estado:** ABERTO.
- **Confiança:** Alta.
- **Ambiente/data:** Supabase produção, 2027-01-02 10:11 UTC.
- **Método/evidência:** catálogo read-only confirma SECURITY DEFINER, `search_path=public`, EXECUTE authenticated=true e anon=false. Security Advisor confirma WARN `authenticated_security_definer_function_executable` para `public.set_special_hour_requests_enabled(uuid,boolean)`.
- **Impacto:** qualquer utilizador authenticated pode invocar RPC privilegiado; a garantia MFA explícita continua sem validação/correção demonstrada.
- **Próximo passo:** preservar checks tenant e owner/admin, exigir assurance AAL2 no RPC e testar AAL1/AAL2/sem fator/tenant e role incorretos em Supabase descartável; DDL/migration exige autorização.

### F-003 — reconciliação de migrations
Query read-only em produção: 462 registos no ledger, versão máxima `20270102100000`. Tree recursiva de main: 453 ficheiros SQL de migrations. Diferença de nove continua sem reconciliação por conteúdo/checksum; manter ABERTO, sem migration repair/db push.

### F-009 — metadados Vercel
Revalidação 2027-01-02 10:11 UTC, decrypt=false: `SENTRY_AUTH_TOKEN` type encrypted e securityIssues `readable-secret` em Production/Preview. F-009 permanece BLOQUEADO À ESPERA DE AUTORIZAÇÃO. `CRON_SECRET` continua sensitive/secret sem warnings.

### F-010 — proteção de main
GitHub branch endpoint devolve `protected=true`, mas `protection.enabled=false` e required status checks enforcement `off`. Confirma a ausência de proteção clássica/checks obrigatórios na API consultada; rulesets efetivos/bypass e permissões administrativas não foram totalmente auditados. Manter estado anterior e não alterar regras.

### F-015 — cron de suporte
Mantém RESOLVIDO com base na execução agendada bem-sucedida de 2027-01-01. Metadados Vercel de 2027-01-02 confirmam CRON_SECRET sensitive/secret sem securityIssues; não foi executado novo dispatch nem lido valor.
