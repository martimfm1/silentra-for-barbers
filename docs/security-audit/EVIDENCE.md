# Evidências e metodologia

**Snapshot inicial:** 2026-12-28  
**Finalidade:** preservar o que foi observado e separar factos, inferências e lacunas.

## Regras de evidência

Cada nova observação deve conter:
- ID do finding relacionado.
- Data/hora UTC e ambiente (local, preview ou produção).
- Commit SHA ou versão de migration, quando aplicável.
- Comando/query/teste utilizado, sem credenciais.
- Resultado observado, contagens e SQLSTATE/HTTP status relevantes.
- Limitações, amostra e condições do teste.
- Classificação: confirmado, provável, não reproduzido ou não verificado.

Não guardar secrets, tokens, cookies, emails de clientes, nomes de clientes, payloads privados ou resultados com dados pessoais.

## Evidências recolhidas no snapshot de 28/12/2026

### Supabase e RLS
- Projeto reportado como ACTIVE_HEALTHY; PostgreSQL 17.12; região eu-west-1.
- 174 tabelas no schema public e 178 policies no snapshot.
- Não foram encontradas tabelas públicas com grants de cliente e RLS desativado na query executada.
- 104 tabelas com RLS e sem policies não apresentavam grants para anon/authenticated na verificação feita; não foram classificadas automaticamente como vulneráveis.
- Foram identificadas 25 funções SECURITY DEFINER públicas executáveis por authenticated. As funções verificadas tinham search_path vazio e referências a auth.uid(); a revisão integral da lógica permanece pendente.
- Teste read-only com identidade owner e rollback: não devolveu users nem appointments de outros tenants; devolveu 7 services de shops que, no snapshot, eram públicos e ativos.
- Dataset de teste observado: 4 owners, 67 clients e sem utilizadores staff; isolamento de staff não foi testado.
- Teste anon: leitura de shops públicos funcionou; leitura de services falhou com SQLSTATE 42501 ao consultar public.locations.

### pg_net
- Schema net com USAGE para PUBLIC e anon.
- 12 funções de net com ACL nula e EXECUTE efetivo para anon.
- A extensão pg_net estava registada no schema extensions, mas as funções observadas estavam em net.
- O repositório expõe public e graphql_public em supabase/config.toml; a configuração efetiva de schemas expostos na Data API não ficou confirmada.
- A relação causal entre reinstalação e reposição dos grants é uma hipótese forte a confirmar comparando migration e estado atual.

### Migrations
- Snapshot: 426 entradas no histórico de produção; 415 ficheiros na main.
- Comparação normalizada por nome: 12 entradas sem ficheiro correspondente, 1 ficheiro sem entrada correspondente e 5 nomes duplicados no histórico.
- Mismatch específico observado para harden_removed_member_scope_cleanup: versão registada em produção diferente do prefixo de timestamp do ficheiro observado numa branch de trabalho.
- Estes resultados devem ser recolhidos novamente a partir da main atual antes de qualquer reconciliação.

### Performance e operação
- Advisor: 228 foreign keys sem índice de cobertura e 221 índices sem utilização no snapshot.
- Catálogo: 8 pares de índices duplicados/quase duplicados identificados.
- Cron jobs 9 e 13 tinham uma falha cada em 24/12; execuções posteriores observadas tiveram sucesso.
- moneyflow_sync_outbox: 3 linhas antigas com falha HTTP 404 e uma tentativa cada; origem/relevância por confirmar.
- Sem deadlocks e sem lock waits na amostra consultada.
- Uma janela de logs de runtime de aproximadamente 50 minutos não apresentou grupos de erro; isto não invalida 5xx observados na janela de 7 dias.

### CI / repositório
- Num ciclo de branch anterior, CodeQL passou, mas o contrato de segurança estático e os testes pgTAP falharam.
- O erro SQLSTATE 42P13 relativo a get_my_barbershop_id() foi reportado como corrigido numa branch posterior; não assumir que a correção está na main.
- Browser E2E foi ignorado após falha dos testes pgTAP.
- As verificações de GitHub branch protection, Dependabot e secret scanning não estavam acessíveis com as permissões disponíveis.

## O que não constitui prova

- Um PR aberto não prova que o código está correto ou integrado.
- Uma migration aplicada não prova que o ficheiro versionado corresponde ao conteúdo aplicado.
- Um advisor warning não prova vulnerabilidade nem justifica automaticamente uma alteração.
- Uma query sem resultados não prova ausência de risco se a amostra, permissões ou janela forem limitadas.
- Uma janela curta sem erros não prova fiabilidade.
- A ausência de acesso a uma configuração não prova que esteja desativada ou segura.

## Próxima recolha obrigatória

Antes de corrigir findings:
1. Confirmar HEAD atual de main.
2. Repetir queries read-only de grants/RLS/pg_net.
3. Recolher histórico de migrations e comparar com os ficheiros atuais da main.
4. Reexecutar CI/testes relevantes na main atual.
5. Atualizar cada finding com os resultados, sem apagar a evidência histórica.


## Evidência adicional — 2026-12-28 (execução manual)

### HEAD / CI / PRs
- HEAD de main observado através do commit mais recente: `c2ee4a75a3fd886506e4a315deebd1a08cfc7c0f`.
- O commit atual está um commit à frente do SHA `962157606829833b61e603ec565bca5c64e4166a`, usado como base pelos PRs #729 e #730.
- CI de main: run 7919, conclusão success. Isolated authenticated E2E de main: run 2963, status in_progress no momento da consulta. Vercel deployment status associado ao HEAD: success.
- PR #730 head `100454bf8732dcccfb654af750d1bee1736178fa`: CI success; Isolated authenticated E2E failure. Job falhou em 4 assertions de `enterprise_team_rbac.test.sql` (24, 25, 51, 54). PR está open e mergeable=false.
- PR #729 head `6f2933cfb74b46bdabb1ed57a69eaddd0073e0a6`: CI success; Isolated authenticated E2E failure no replay da migration `20261228025702_reconcile_production_rpc_hardening.sql`, SQLSTATE 42P13 ao tentar alterar o tipo de retorno de `get_my_barbershop_id()` de UUID para text. PR está open.

### Supabase atual
- Projeto ACTIVE_HEALTHY; PostgreSQL 17.12.0.002.
- 174 tabelas public, 178 policies, zero tabelas public detetadas com grants de cliente e RLS desativado.
- 25 funções SECURITY DEFINER public executáveis por authenticated no advisor atual; inspeção catalogada mostrou search_path vazio nas 25. A lógica de autorização ainda precisa de revisão individual.
- F-001 reproduzido: anon sem SELECT em `public.locations` e `public.location_services`; anon tem SELECT em `public.services` e `public.shops`. A execução de SELECT em `public.services` sob role anon falhou com SQLSTATE 42501 por permissão em `locations`.
- F-002 reproduzido: schema `net` com USAGE para anon; 12 funções net com ACL nula e EXECUTE efetivo para anon, incluindo endpoints HTTP.
- O `supabase/config.toml` atual declara apenas `public` e `graphql_public` como schemas da API. A configuração efetiva de exposição da Data API em produção não foi obtida.
- Advisor atual: 104 tabelas RLS sem policies; a verificação anterior indicou ausência de grants de cliente nessas tabelas, pelo que não foram classificadas automaticamente como exposição.
- Advisor atual: 228 foreign keys sem índice de cobertura e 221 índices sem utilização.
- Histórico de migrations: 427 entradas. Nomes duplicados: `enforce_professional_plan_quota` (2), `prevent_duplicate_active_bookings` (2), `fix_loyalty_admin_lookup_types` (2), `harden_client_team_separation` (2), `billing_document_customer_snapshot` (3).
- A migration de campanha está registada em produção com versão `20261228034311`, nome `new_year_2027_manual_campaign`; o ficheiro atual na main tem versão `20261227120000` e o mesmo nome. É uma divergência de versão a reconciliar; conteúdo aplicado não foi comparado.
- O histórico de produção regista `20261228031425_harden_removed_member_scope_cleanup`; PR #729 descreve a versão `20261228031410`. O ficheiro de PR não existe na main consultada; o conteúdo exato aplicado não foi comparado.

### Limitações desta execução
- Não foi concluída a contagem completa dos ficheiros de migration da main nem a comparação integral por checksum.
- Não foram novamente consultados os logs detalhados de Vercel/Supabase, métricas p95/p99, Storage, MFA global, backups/PITR, GitHub branch protection, Dependabot ou secret scanning.
- Nenhuma alteração de produção, merge ou deploy foi executada.


## Evidência adicional — 2026-12-28 10:12 UTC

### Repositório / workflows

- Main HEAD `a99cee06e32be481c2df0084490c1c20da2cbdf2`.
- CI run 7922: success; job Essential CI success.
- Isolated authenticated E2E run 2966: success; job Authenticated flows against disposable local Supabase success.
- Logs: `enterprise_team_rbac.test.sql` passou; suite pgTAP com 4 ficheiros e 102 testes, Result PASS.
- Vercel commit status: success.

### Supabase

- Projeto de produção ACTIVE_HEALTHY, PostgreSQL 17.12.0.002, eu-west-1.
- 174 tabelas base no schema public; 174 com RLS ativo; 0 sem RLS.
- Policy `services_public_booking_read`: role anon, SELECT, com subqueries para `locations` e `location_services`. Grants atuais: anon não tem SELECT em ambas; authenticated tem SELECT. Anon tem SELECT em services. A policy pública de shops filtra perfil público, estado ativo e slug não nulo.
- pg_net 0.20.4: extension catalog schema `extensions`; funções no schema `net`. 12 funções, 12 com ACL nula e EXECUTE efetivo para anon. anon/authenticated são NOLOGIN; USAGE de schema existe. Não se consultou o Management API para confirmar a lista de schemas expostos na configuração efetiva da Data API.
- Security issues: 25 funções SECURITY DEFINER públicas executáveis por authenticated; 104 tabelas RLS sem policies. A existência dos avisos não prova falha de autorização; revisão individual permanece pendente.
- Performance issues: 228 foreign keys sem índice de cobertura; 221 índices sem utilização registada. Health issues: nenhum devolvido.
- Storage buckets: avatar (público, 5 MiB, WebP); banner (público, 10 MiB, WebP); professional-photos (público, 4 MiB, WebP); crm-client-reference-photos (privado, 2 MiB, WebP); customer-reference-photos (privado, 5 MiB, JPEG/PNG/WebP).
- Storage policies: uma policy `Public can read barbershop media`, SELECT role public, limitada aos bucket IDs avatar/banner. A ausência de policy pública em professional-photos não torna o bucket privado: o atributo public=true permite leitura pública, conforme intenção declarada na migration.

### Logs Vercel

- Janela de 7 dias: 18 ocorrências de `BOOKING_PROFESSIONALS_ERROR 42703` em booking-data, de 21/12 a 24/12; grupo agregado `[SILENTRA]` com 24 ocorrências / 6 utilizadores, última ocorrência 24/12.
- Janela de 24 horas: 7 ocorrências 521/522 no middleware (2 utilizadores) concentradas em 27/12 23:56–23:57 UTC; 2 ocorrências 522 em `/api/maintenance-notice`.
- Sentry: sem issues unresolved nos últimos 7 dias nas duas organizações acessíveis. Resultado limitado ao dataset Sentry consultado.
- Não se registaram IDs de pedidos, IPs, conteúdo de payloads ou dados pessoais nesta baseline.

### Documentação externa atual

A KB oficial Supabase “Revoking access to pg_net objects has no effect” foi atualizada em 2026-11-04 e descreve ownership por `supabase_admin`, grants default e impossibilidade de os revogar pelo role postgres. A documentação pg_net atualizada em 2026-12-18 descreve a extensão e os pressupostos de exposição. Links:
- https://supabase.com/kb/troubleshooting/revoking-access-to-pg_net-objects-has-no-effect-0bbc16
- https://supabase.com/docs/guides/database/extensions/pg_net

### Limitações

Não foi obtida a configuração efetiva de schemas expostos da Data API via Management API. Não se completou o inventário de migrations por checksum/conteúdo. Não foram executados testes runtime completos de Storage, MFA global, refresh tokens, todas as rotas/IDOR, webhooks, PITR/restore ou GitHub security settings. Nenhuma escrita em produção, alteração de código, merge ou deploy ocorreu.

### Follow-up de código — 2026-12-28

- `proxy.ts` captura erros do lookup de manutenção e prossegue com `maintenanceActive=false`.
- `app/page.tsx` chama a mesma função novamente, sem tratamento local de exceção; pode lançar durante a renderização da homepage se o upstream falhar e não houver cache válido.
- Logs Vercel mostram 521/522, mas não correlacionam diretamente esses eventos com status HTTP da homepage.
- O endpoint de booking seleciona colunas de `professionals` que atualmente existem no catálogo de produção. O erro 42703 não foi visto nas últimas 24h; última ocorrência no grupo de 7 dias foi 24/12.

## Correções propostas — 2026-12-28

- Branch nova criada diretamente de main HEAD `a99cee06e32be481c2df0084490c1c20da2cbdf2`: `security/remediate-public-booking-and-maintenance-2026-12-28`.
- PR draft #731 aberto: https://github.com/martimfm1/silentra-for-barbers/pull/731.
- Migration proposta: `20261228101200_fix_public_booking_services_visibility.sql`. Cria `private.is_public_booking_service(uuid, uuid)` como SQL STABLE SECURITY DEFINER, search_path vazio, e concede EXECUTE apenas a anon. A policy pública passa a chamar o helper sem grants SELECT adicionais em locations/location_services.
- Teste pgTAP `public_booking_services_security.test.sql`: 11 assertions para existência, SECURITY DEFINER, search_path, EXECUTE, ausência de SELECT anon, policy e condições de visibilidade.
- F-007: lookup de manutenção passa a capturar falhas, devolver `unavailable=true` e `active=false`, cachear 3 segundos e permitir tráfego normal; QA estático integrado no CI.
- Estado de validação: ainda pendente; não há workflow run/status disponível para o head do PR no momento da recolha. Não declarar resolvido.
- Nenhuma migration foi aplicada em produção e nenhum merge/deploy foi executado.

### Estado CI do PR #731 — recolha posterior

O GitHub Actions iniciou os dois workflows no head do PR #731:
- CI run 7926 — Essential CI: **in_progress**.
- Isolated authenticated E2E run 2970 — Authenticated flows against disposable local Supabase: **in_progress**.
Não existem conclusões finais ainda. F-001 e F-007 continuam EM CORREÇÃO, não resolvidos.


## Evidência independente — 2026-12-28

### Git / CI / PR
- Consulta do ref main: HEAD 68820b1d599c24d704455b2e38166daf30776ef0.
- Main: CI run #7947 e isolated E2E #2991 com conclusão success.
- Nova branch de remediação criada a partir do SHA acima: security/audit-remediation-2026-12-28-1428.
- PR draft #734: https://github.com/martimfm1/silentra-for-barbers/pull/734; base SHA 68820b1...; head atual dfeba07113c300ff851536f1fcbee41b3a142941.
- PR CI #7948 falhou no typecheck de scripts/qa/maintenance-resilience.ts (NODE_ENV readonly e narrowing do AbortSignal). O teste foi corrigido; CI #7949 e E2E #2993 estavam in progress na última consulta.
- Supabase Preview check skipped porque criação de preview branches está desativada. Sem merge/deploy.

### Supabase — queries read-only e resultados
- Inventário pg_class/pg_namespace: 174 tabelas em public, 174 com RLS, 0 sem RLS.
- Policies e grants: 104 tabelas públicas com RLS e sem policy não têm privilégios de tabela SELECT/INSERT/UPDATE/DELETE concedidos a anon/authenticated. Resultado esperado default-deny.
- Reprodução F-001 em transação BEGIN READ ONLY; SET LOCAL ROLE anon; SELECT count(*) FROM public.services; ROLLBACK; devolveu SQLSTATE 42501 / permission denied em locations. Query não alterou estado persistente.
- Catálogo de coluna confirmou existência de locations(id,parent_barbershop_id,active,public_visibility,booking_enabled) e location_services(barbershop_id,service_id,location_id,active).
- 25 funções públicas SECURITY DEFINER executáveis por authenticated foram inventariadas/revistas; todas com search_path = ''. Source review encontrou checks de auth.uid, tenant, role/permission ou token/expiração. Nenhuma fonte contém chamadas net.http_*.
- anon e authenticated: rolcanlogin=false.
- pg_net 0.20.4 em extensions; funções em net têm owner supabase_admin e EXECUTE efetivo para anon/authenticated. net não é listado nos schemas expostos do supabase/config.toml. A exposição efetiva da Data API em produção não foi confirmada.
- Storage: 3 buckets públicos (avatar, banner, professional-photos) e 2 privados (crm-client-reference-photos, customer-reference-photos). RLS/storage policies inspecionadas; testes runtime completos cross-tenant não executados.
- Migration history: 428 linhas na produção vs 417 ficheiros SQL na main. Há nomes canónicos presentes apenas no registo de produção e não reconciliados com ficheiro de mesmo nome; entre eles harden_removed_member_scope_cleanup. Existem divergências de nome para a versão 20261227202838 e duplicação de sufixo .sql na versão 20260813213000. Não executar migration/repair.

### Vercel / provisionamento / configuração
- Logs raw disponíveis só para uma hora no plano Hobby; consulta de 24h foi recusada por retenção.
- Na janela consultada surgiram dois HTTP 500 no endpoint interno de provisionamento, com código PostgREST PGRST116.
- Query de agregação read-only sobre public.users devolveu 6 grupos com email duplicado e máximo 9 rows no maior grupo; nenhum email, UUID ou perfil foi devolvido. Não existe constraint unique em email.
- Listagem Vercel de env vars executada com decrypt=false; foram registados apenas nomes, targets e metadados. SENTRY_AUTH_TOKEN tem type encrypted, sem visibility=secret, e sinalizador readable-secret. Nenhum valor/ID foi lido ou persistido.
- Ruleset ativo visível para main: deletion, non_fast_forward; branch protection tradicional 403 por falta de permissão de leitura. Não inferir ausência total de proteção.

### Alterações propostas na branch de remediação
- 20261228144500_fix_public_booking_location_read_policies.sql: grants column-level e RLS para leitura pública de localizações elegíveis e service assignments ativos; sem SECURITY DEFINER.
- public_booking_location_rls.test.sql: 16 assertions pgTAP incluindo acesso anon e negação de colunas privadas.
- platform-maintenance.ts: timeout 2,5 s, catch, unavailable fallback, cache curto e log apenas de código estável.
- platform-admin-profile-lookup.ts + rota: classifica duplicados em vez de maybeSingle() e 500; GET ambíguo, POST 409; sem writes.
- QA TypeScript/Node adicionado aos scripts existentes.
- Tudo por validar; migration não aplicada; sem alteração na produção.


## Evidência complementar — 2026-12-28

### PR e testes
- PR #734 head ba63d654c575b0f340a5ff3b363d9e9c0bc9037b, draft, mergeable, não merged.
- CI #7950: success em todas as etapas.
- E2E #2994: etapa de aplicação de migrations em Supabase local descartável success; pgTAP success após corrigir expected error messages de throws_ok. Build local estava em in_progress; não há ainda resultado dos percursos browser/MFA/Admin.
- A falha anterior pgTAP era apenas a mensagem esperada errada: Postgres devolveu 42501: permission denied for table locations e 42501: permission denied for table location_services; os testes agora validam ambos o SQLSTATE e mensagem real.

### Grants, views e default ACL
- has_table_privilege: anon = false para SELECT em locations e location_services; authenticated = true; service_role = true. As colunas privadas locations.address e location_services.display_order continuam acessíveis às roles de backend autenticadas/service role, não a anon.
- Página app/site/[slug]/page.tsx usa createAdminClient; rotas Enterprise e booking relevantes também usam service_role. Queries explícitas a location tables server-side não ficam limitadas pelo novo grant anon.
- Nenhuma view ou materialized view em public.
- Todas as 174 tabelas atuais em public pertencem a postgres.
- pg_default_acl do role supabase_admin inclui grants amplos para futuras tabelas e EXECUTE para futuras funções a anon/authenticated; supabase_admin é platform-managed e o repositório documenta que a role normal de migrations não pode alterar esses defaults. Defaults do role postgres para clientes foram restringidos em migrations. Não existe tabela atual owned por supabase_admin; impacto atual não demonstrado.

### Cron / outboxes
- 8 jobs cron ativos.
- Na janela 7d: 6 jobs sem falhas; 1 falha em waitlist-offers e 1 em global-maintenance em 24/12 06:12 UTC. As execuções posteriores até 28/12 tiveram sucesso.
- Estado dos outboxes (contagens sem payload/identificadores): booking automation 105 completed; appointment reminders 3 completed/2 cancelled; subscription reminders 5 sent; notification queue 4 archived; MoneyFlow 3 failed + 1 sent. Nenhum backlog pendente antigo nos outboxes de booking/reminders/subscription.
- Não existe job cron MoneyFlow; main removeu os triggers de enqueue em 20/12. Registos failed mantidos, sem DML.
- API de gestão do projeto não expõe Auth/MFA nem configuração de backups/PITR.


## Evidência — conclusão E2E e nova ocorrência CI (2026-12-28)

- E2E #2994 (SHA ba63d654...) terminou success. Job incluiu aplicação completa das migrations na Supabase local descartável, pgTAP, build, server start, 30 cenários Playwright de booking/tenant/CRM/GDPR/portal, MFA TOTP AAL1/AAL2 e operações Silentra Admin. Cleanup do stack local terminou success.
- Log do E2E #2994 contém uma mensagem de falha não fatal ao executar admin.auth.admin.deleteUser para uma identidade sintética (Database error deleting user). A purga da barbearia sintética através do caminho verificado terminou success; o stack local foi parado e descartado. A identidade individual que falhou não foi atribuída a uma FK específica, pelo que a causa fica não determinada.
- Na mesma saída, a variável RATE_LIMIT_SECRET efémera criada para o ambiente local foi impressa sem máscara pelo runner nas secções de ambiente das etapas seguintes. É uma chave nova por execução e apenas local/teste; não foi a variável de produção. Nenhum valor é reproduzido na baseline.
- Remediação no workflow: gerar a chave uma vez, registar ::add-mask:: antes de a exportar para GITHUB_ENV; commit ffcd57c626eacec6cf5edc6985ccbbfe85f88012. CI #7952 e E2E #2996 a decorrer para comprovar o masking.
- Vercel Production RATE_LIMIT_SECRET e HCAPTCHA_SECRET_KEY mantêm type=sensitive, visibility=secret; o único alerta de segredo legível continua a ser SENTRY_AUTH_TOKEN (F-009).


### F-011 — Chave efémera de E2E nos logs CI

- Execução #2994 evidenciou uma chave `RATE_LIMIT_SECRET` aleatória, exclusiva da Supabase descartável, não mascarada. Não era a chave de produção nem foi reutilizada fora do job. O valor foi excluído deste registo.
- Patch na workflow no SHA `ffcd57c626eacec6cf5edc6985ccbbfe85f88012`: gera a chave, envia `::add-mask::` ao runner e só depois a exporta para `GITHUB_ENV`.
- CodeQL e análise Actions/JS-TS do SHA novo: success, sem novos CodeQL alerts no diff.
- E2E #2996: migrations e pgTAP passaram; build local estava em progresso. CI #7952: lint passou, production build em progresso. A consulta do log do job para verificar `***` ainda não foi realizada porque a execução não terminou. F-011 permanece EM CORREÇÃO.
- PR #734 draft, sem merge. Não foi criado Vercel preview deployment para a branch.


## Evidência independente — 2026-12-29 10:50 UTC

### GitHub / CI
- HEAD main: `28e7902353cb076d221abf81188e816bd08e6072`.
- CI run #8134 e Isolated authenticated E2E #3149: ambos completed/success.
- CI incluiu lint, build de produção, contratos de design/acessibilidade, API/security, regressões e smoke.
- E2E incluiu aplicação das migrations na Supabase descartável, pgTAP, build, jornadas sintéticas de onboarding/invites/booking/isolamento tenant, MFA TOTP AAL1/AAL2 e Silentra Admin. Cleanup da stack descartável terminou success.
- Log do job E2E: presença de `::add-mask::`; pesquisa local no conteúdo do log não encontrou padrão hexadecimal de RATE_LIMIT_SECRET não mascarado. Não foi reproduzido qualquer valor.

### Supabase produção — estado e catálogo
- get_project: ACTIVE_HEALTHY, PostgreSQL 17.12.0.002, eu-west-1.
- list_migrations: 442 entradas; últimas versões: 20261229000100 fix_public_booking_location_read_policies; 20261229000500 silentra_admin_barbershop_workspace; 20261229000600 silentra_admin_service_catalog; 20261229000700 silentra_admin_professional_settings; 20261229001500 fix_invite_join_ambiguous_barbershop_id; 20261229003000 move_authenticated_security_definer_rpcs_to_private.
- Query read-only ao catálogo public: 175 tabelas, 175 com RLS, 0 sem RLS; 0 tabelas com RLS sem policy e com grants de tabela a anon/authenticated.
- Security Advisor: 105 tabelas RLS sem policies, nível INFO. Sem grants de tabela cliente, o resultado observado permanece default-deny.
- Performance Advisor: 228 foreign keys sem índice de cobertura. Health Advisor: lista vazia.
- Extensões: pg_net 0.20.4 instalado em extensions; pg_cron 1.6.4, pgcrypto 1.3, supabase_vault 0.3.2.
- Query read-only: anon tem USAGE no schema net e EXECUTE em 12 funções desse schema. `supabase/config.toml` da main lista `schemas = ["public", "graphql_public"]`; net não está exposto pela configuração versionada. Não se demonstrou invocação através da Data API.
- Query read-only ao catálogo: 0 funções SECURITY DEFINER em public com EXECUTE para anon e 0 com EXECUTE para authenticated. Esta observação confirma a alteração de superfície pública após a migration de hardening; não substitui revisão semântica de cada implementação privada.

### Validação de F-001 em produção
- Migration `20261229000100_fix_public_booking_location_read_policies` consta no histórico de migrations de produção.
- Transação read-only com `SET LOCAL ROLE anon`: `SELECT count(*) FROM public.services` devolveu 7 sem SQLSTATE 42501.
- Consulta de locations devolveu 0 registos; não havia dados elegíveis para testar o caminho positivo de visibilidade. A resolução de F-001 é limitada à falha de leitura pública original.

### Vercel produção
- Projeto `silentra-for-barbers`: deployment READY associado ao alias `barbers.silentra.me`, commit deployed `fc6e60290024fc694e05e5988a19c3b0786f28f8`, criado 2026-12-28 20:08 UTC.
- Main HEAD é `28e7902353cb076d221abf81188e816bd08e6072`; divergência confirmada.
- Env list recolhida com decrypt=false. SENTRY_AUTH_TOKEN: encrypted, sem visibility=secret, securityIssues readable-secret. HCAPTCHA_SECRET_KEY e RATE_LIMIT_SECRET: sensitive/secret, sem securityIssues. REVENUECAT_WEBHOOK_AUTH_TOKEN: sensitive/secret. Valores nunca consultados.
- Vercel Security Review listagem devolveu 404; não foi possível validar vulnerabilidades do serviço. Estado NÃO VERIFICADO.

### Logs
- Janela consultada: 2026-12-28 10:45 UTC a 2026-12-29 10:45 UTC.
- Eventos agregados por source: edge_logs 17 498; postgres_logs 7 655; auth_logs 1 642; pgbouncer_logs 324; workflow_run_logs 270; realtime_logs 243; postgrest_logs 135; storage_logs 109; auth_audit_logs 79.
- A pesquisa textual genérica de “error” foi considerada inadequada para classificar incidentes; não foi usada para confirmar nem descartar F-006.

### Limitações desta execução
- Não foram novamente executados testes Storage cross-tenant em produção, nem operações de upload/download/listagem/eliminação.
- Auth/MFA global, leaked-password protection, refresh/revocation live, backups/PITR, webhook replay/idempotência E2E, cron/outbox e logs de incidentes com correlação não foram integralmente revalidados.
- Não foi possível validar branch protection legacy e required checks.
- Não foi obtida contagem atual completa de ficheiros de migration da main nem comparação por checksum; F-003 continua aberto.
- Vercel Security Review 404 não permite concluir ausência de vulnerabilidades.


### F-012 — divergência entre main e produção
- Consulta direta do ref `main` confirmou SHA `28e7902353cb076d221abf81188e816bd08e6072`.
- Consulta do deployment READY com alias `barbers.silentra.me` confirmou SHA deployed `fc6e60290024fc694e05e5988a19c3b0786f28f8`.
- A divergência é objetiva; não foi efetuada operação de deploy nem alteração de alias. A causa do atraso não é conhecida.


## Evidência independente — 2026-12-29 11:10 UTC

- `main` confirmado por fetch de commit: `28e7902353cb076d221abf81188e816bd08e6072` (`security: harden public booking RLS and maintenance resilience`).
- GitHub compare `fc6e60290024fc694e05e5988a19c3b0786f28f8...main`: `ahead_by=5`, `behind_by=0`. O diff inclui os patches atuais de `lib/internal/platform-maintenance.ts`, provisionamento ambíguo e a suite QA correspondente, bem como migrations de segurança já registadas em produção.
- Combined status exposto para o SHA atual devolveu Vercel deployment success; CI #8134 e E2E #3149 estavam documentados como success na recolha de 10:50 UTC.
- Supabase `list_migrations`: 442 registos; última versão `20261229003000_move_authenticated_security_definer_rpcs_to_private`. As migrations `20261229000100`, `20261229001500` e `20261229003000` constam da lista aplicada. O resultado completo conserva duplicados e divergências históricas; não prova reconciliação integral.
- Vercel: deployment `dpl_FrGD28BjC3P2Tnw9UTL9b6ByZCwP`, target production, GitHub `main`, SHA `28e7902353cb076d221abf81188e816bd08e6072`. Estado BUILDING na última observação; domínio customizado ainda não confirmado no novo deployment.
- Logs iniciais de build: clone concluído, dependências instaladas com pnpm 12.29.0, lockfile passou supply-chain policies. O script de instalação `@tsparticles/engine@4.4.0` imprimiu `TypeError: w.detector is not a function`; o processo de instalação terminou e a pipeline avançou para `tsc --noEmit`. Resultado final do build ainda não disponível.
- Não foram consultados valores de variáveis de ambiente, tokens, credenciais ou dados pessoais. Não foi feita qualquer alteração em Supabase, secrets, código ou permissões.


## Evidência — 2026-12-29 11:55 UTC

- Baseline lida novamente nos cinco ficheiros da branch documental antes de qualquer ação.
- GitHub `fetch_commit(main)` confirmou `1fe55b770c654aeb8fde150f1ada8dd2e3a8a356`, mensagem merge PR #726. Compare com SHA `28e7902...`: ahead_by 60, behind_by 0.
- Criada branch `security/remediate-open-findings-2026-12-29` diretamente do SHA `1fe55b...`.
- Workflow CI run #8156: install dependencies success, lint success, production build in_progress na última observação. Isolated E2E #3170: disposable Supabase a iniciar, etapas seguintes pendentes.
- Vercel deployment de produção `dpl_BVkvXk62eq2CFVECYZnBqTeTJyw7`, SHA `1fe55b...`, estado BUILDING; alias customizado ainda não atribuído.
- Deployment anterior `dpl_FrGD28BjC3P2Tnw9UTL9b6ByZCwP` READY com alias `barbers.silentra.me`, mas SHA `28e7902...`, não o HEAD atual.
- Verificação de código atual: `lib/internal/platform-maintenance.ts` contém AbortSignal.timeout(2500), cache 3000ms, fallback unavailable e log sem headers/URL/secrets. `app/page.tsx` verifica `maintenance.active` e o fallback não lança exceção. Provisioning GET/POST consulta até 2 profiles e 2 Auth matches; casos ambíguos devolvem status ambíguo/409 sem seleção arbitrária.
- Supabase list_migrations read-only: 442 entradas; última `20261229003000_move_authenticated_security_definer_rpcs_to_private`.
- Aviso anterior de tsParticles não impediu build anterior de completar READY; CI #8156 instalou dependências com sucesso. Logs de build atuais não foram recuperados, pelo que a ausência do warning no deployment atual não está provada.
- Smoke HTTP não executado: resolução DNS do domínio falhou no ambiente desta sessão. A API de logs runtime devolveu zero logs para filtros da janela e deployment, o que não é evidência de ausência de erros.
- Nenhuma alteração de produção, migration, SQL de escrita, secrets, grants/policies, permissões ou dados.


## Evidence log — 2026-12-29T12:14:09.190Z

- GitHub compare `main...security/remediate-open-findings-2026-12-29`: base/merge-base `1fe55b770c654aeb8fde150f1ada8dd2e3a8a356`; remediation head `44e2a4851a8156645f707b5d379e3f4d9af1df6c`; ahead 3, behind 0. Changed files: `supabase/config.toml`, `scripts/e2e/booking-tenant-isolation.mjs`, `lib/observability/sentry.ts`.
- PR #756: open, draft, not merged. CI run #8159 and isolated E2E #3173 pending/in progress at evidence capture.
- Production Vercel deployment `dpl_BVkvXk62eq2CFVECYZnBqTeTJyw7`: READY, custom domain alias `barbers.silentra.me`; HTTP GET / = 200; GET /api/maintenance-notice = 200 and `{"notice":null}`.
- Sentry issue search: `is:unresolved`, period 7d, project `silentra-for-barbers`: zero issues.
- Vercel runtime logs: `[PLATFORM_MAINTENANCE_LOOKUP_UNAVAILABLE] TIMEOUT` observed on production deployment; fallback path did not block homepage response.
- Supabase edge log aggregate, 2026-12-29 11:40–12:10 UTC, path `/rest/v1/platform_maintenance_notice`: requests 124; non-2xx 0; p50 origin 29.5 ms; p95 139.5 ms; max 677 ms.
- Supabase SQL read-only checks: project ACTIVE_HEALTHY; pg_net 0.20.4; anon/authenticated have schema USAGE and function EXECUTE on `net`; no matching database function source found for `net.http_post/get/delete`. Checked-in `supabase/config.toml` API schemas are `public`, `graphql_public` only.
- Supabase advisors: no active `get_issues` findings; INFO advisories include 105 RLS-enabled/no-policy tables, 228 unindexed foreign keys, 218 unused indexes, and Auth absolute connection cap.
- Vercel env metadata only (decrypt=false): `SENTRY_AUTH_TOKEN` id `hcrC4ClQmOFPsYpy`, integration configuration `icfg_Kou00mSOcTJdkAN8yB3qn7Ss`, type `encrypted`, security issue `readable-secret`; value not decrypted or printed. Integration metadata reports `secretRotation=false`.
- No database writes, migrations, grants, RLS changes, secret rotations, merges, or deployments of PR #756 occurred.


## Additional evidence — 2026-12-29 12:20 UTC

- GitHub CI run #8159: completed success; lint, production build, design/UX/a11y, API/security, core regressions, server startup/wait and smoke all successful.
- GitHub isolated E2E run #3173: disposable Supabase startup success; apply all 430 repository migrations success; pgTAP waitlist/tenant/DST tests success; local credentials export success; Playwright install success; app build in progress at capture.
- GitHub tree at exact main SHA `1fe55b770c654aeb8fde150f1ada8dd2e3a8a356`: 430 files under `supabase/migrations/`. Supabase `list_migrations`: 442 version/name rows. Programmatic comparison: 263 exact version+name; 165 same name/different version; 14 DB names absent from current repo; 2 repo names absent from DB; 5 repeated DB migration names. Two name pairs are plausible naming variants; 12 DB rows remain without a current file match. No checksum data is available in migration history.
- GitHub `GET /repos/martimfm1/silentra-for-barbers/branches/main/protection`: 403 `Resource not accessible by integration`; branch protection not verified.
- No production database migration, migration repair, SQL write, RLS/grant/policy mutation, merge or PR deployment performed.


## Privilege evidence — 2026-12-29 12:24 UTC

- Read-only SQL aggregate: `rls_tables_without_policies=105`, `anon_with_any_table_privilege=0`, `authenticated_with_any_table_privilege=0` across SELECT/INSERT/UPDATE/DELETE.
- pg_net 0.20.4 extension namespace: `extensions`. Catalog inspection: schema `net` has PUBLIC USAGE; HTTP functions `net.http_post(text,jsonb,jsonb,jsonb,integer)`, `net.http_get(text,jsonb,jsonb,integer)`, `net.http_delete(text,jsonb,jsonb,integer,jsonb)` have NULL ACL/default PUBLIC EXECUTE; no explicit anon/authenticated function ACL entries. Five active cron jobs (waitlist offers, marketing, booking automation outbox, appointment reminders, subscription expiry notifications) call `net.http_post` and run as `postgres`.
- Repository `supabase/config.toml` exposes `public` and `graphql_public`, not `net`. Live `pgrst.db_schemas` and extra search path settings returned NULL via SQL and are not confirmed.
- No permissions, schema grants, or database objects were modified.


## Evidência adicional — 2026-12-29 12:50 UTC

- PR #758: branch `security/remediate-open-findings-2026-12-29-v2`, base main atual, draft. CI #8171 e E2E #3176 ainda in progress no momento da captura. A versão anterior PR #756 teve CI #8159 e E2E #3173 success, mas estava 8 commits behind; não usar esses resultados como validação do novo head.
- Vercel deployment do alias de produção: ID `dpl_2bb8wcsntECbZx4VBdNUsgWL4mti`, state READY, target production, SHA `6d6e7e6717ec190f927eeac7ff342d258adbcc1c`, alias `barbers.silentra.me`. Comparação GitHub: main está 2 commits à frente e a diferença é apenas `scripts/qa/changelog.mjs`.
- Supabase edge logs (24h): status 200=16,025 (p95 origin 267 ms); 201=1,927 (p95 27 ms); 404=153 (p95 470 ms); 500=2 (p95 63.7 ms). Auth logs: 152 `user_not_found` em `/admin/users/:id`, 22 `user_not_found` em `/user`.
- Os dois Auth DELETE 500 têm a mensagem PostgreSQL `permission denied for table shops`. Catálogo confirma `barbershops_created_by_fkey` ON DELETE SET NULL para auth.users; trigger `trigger_sync_barbershop_details` AFTER INSERT OR UPDATE em `public.barbershops`; função `public.sync_barbershop_details_to_shops()` é SECURITY INVOKER, propriedade postgres, e faz UPDATE em `public.shops`. `public.shops` tem RLS ativo, não FORCE RLS; role `supabase_auth_admin` não tem SELECT/INSERT/UPDATE/DELETE na tabela.
- Não houve migration, DDL, DML, grant, policy, secret, merge ou deploy de PR #758.


## Addendum 2026-12-29 13:27 UTC — evidência GitHub/Vercel
- GitHub PR #758: merge confirmado em `842b8857adb30616041677c74bf0295e53aaba9f`; checks CI Essential e Isolated authenticated E2E concluídos com sucesso no head `509441aee52e6d0194c0c74352de44e7ccf0d986`.
- GitHub PR #760 head `37539f81526ecb9f6375e93aa7af2087aa2efaaf`: CI e E2E em execução na última consulta.
- GitHub PR #761 head `61f19ebeb04a558e836cc34e78924583dfd591a2`: CI e E2E em execução na última consulta.
- GitHub PR #762 head `7fedc4adefcfa205e51ab94e786bf2bf0dc15626`: Dependency Review concluído com sucesso; CI em execução na última consulta.
- GitHub PR #754 foi fechado após remoção do workflow CodeQL avançado duplicado; PR #762 é a substituição sem esse workflow. Default CodeQL setup permanece ativo segundo a mensagem de erro do GitHub.
- Vercel: deployment de produção mais recente observado continua READY no SHA `6d6e7e6717ec190f927eeac7ff342d258adbcc1c`; não foi observado deployment do merge #758 até à consulta.
- Nenhuma migration, SQL de escrita, DDL, DML, RLS/policy/grant, secret ou dado live foi alterado.


## Addendum 2026-12-29 13:32 UTC — evidência GitHub/Vercel adicional
- GitHub PR #762: merge confirmado em `a7e1c0c22ba2ced187dd8ecd0d90089590f12706`; CI e Dependency Review concluídos com sucesso no head `7fedc4adefcfa205e51ab94e786bf2bf0dc15626`.
- GitHub PR #764 head `37a0364fdbc51dfd9a970fe7f35443f7b7a71d47`: CI, E2E e Dependency Review em execução na última consulta.
- GitHub PR #765 head `448c2ca0aa6aa132fe938c5d363f6b3553182b31`: Dependency Review concluído com sucesso; CI/E2E em execução na última consulta.
- GitHub PR #760 e #761 foram fechados e substituídos devido a divergência com o novo HEAD da main. PR #754 foi fechado e substituído por #762. PRs #748/#759 estão em draft.
- Vercel produção: nenhuma deployment nova observada para os commits #758/#762; SHA live observado continua `6d6e7e6717ec190f927eeac7ff342d258adbcc1c`.
- Nenhuma alteração live a migrations, DDL, DML, RLS/policies/grants, secrets ou dados.


## Addendum 2026-12-29 13:45 UTC — evidência adicional
- GitHub PR #764 merged: commit `50362d54e5cc3bdfdab24e411a0f0669f492968c`; head validado `37a0364fdbc51dfd9a970fe7f35443f7b7a71d47`; CI, E2E isolado e Dependency Review success.
- GitHub PR #765 merged: commit `d6703650fa3c4d7ef0fdfe3d5dc1bc6787470f2e`; head validado `448c2ca0aa6aa132fe938c5d363f6b3553182b31`; CI, E2E isolado e Dependency Review success.
- Vercel deployment `dpl_GHVVEQyphG8qTLQEzyH9wgGxNqgg` criada para main SHA `d6703650...`, target production, state BUILDING na última consulta. URL de deployment `silentra-for-barbers-cn3of36t3-silentra-for-barbers.vercel.app`.
- Vercel deployment READY anterior ainda no SHA `6d6e7e6717ec190f927eeac7ff342d258adbcc1c`; ainda não foi verificado o alias de produção no novo SHA.
- Nenhuma operação de escrita em Supabase live, grants, RLS/policies, migrations ou secrets.


## Evidência — 2026-12-30 10:49 UTC

- GitHub branch API: main SHA `d9bd0319129515bb2b909bc1881f30f3fb9a044e`; assinatura verificada; commit push CI run #8488 success. Commit status inclui checks Vercel success.
- Vercel: deployment production `dpl_BKSa41vX6zAdRzkGUCiytfdGsfjb`, READY, source SHA igual a main, alias `barbers.silentra.me`, aliasError null. Tentativa de GET público não concluída: DNS resolver do ambiente de auditoria devolveu temporary failure. Isto é limitação de observabilidade, não prova de falha do origin.
- GitHub ruleset API (ruleset 17378179): enforcement active, alvo default branch, regras exclusivamente deletion e non_fast_forward, sem pull_request/required_status_checks/required_reviews. Branch endpoint: protected=true, mas protection.enabled=false e required_status_checks enforcement off. F-010 reclassificado como risco confirmado de governança.
- Supabase get_project: ACTIVE_HEALTHY, PostgreSQL 17.12.0.002, eu-west-1.
- Supabase execute_sql (SELECT apenas): `public_tables=175`, `rls_tables=175`, `no_rls_tables=0`; `migration_rows=442`, `max_migration_version=20261229003000`; função de sincronização SECURITY DEFINER=false; trigger presente=1; anon_net_http_exec=3; anon_net_usage=1.
- Supabase issues/advisors: RLS enabled/no policy 105; unindexed FKs 228; unused indexes 217. Todos INFO. Não foi feita análise de workload para índices.
- Supabase extension list confirma pg_net 0.20.4 no schema extensions. A query de privilégios prova concessão efetiva a anon, mas não prova que net esteja exposto via PostgREST live.
- Todas as queries SQL foram SELECT read-only. Nenhum dado pessoal, secret ou valor de credencial foi consultado/registado.


## Plano de correção — atualização 2026-12-30 13:55 UTC

1. PR #792: aguardar CI, QA `qa:public-booking-maintenance` e E2E relevante; rever o diff e só depois considerar F-007 RESOLVIDO — A VALIDAR. O finding só pode ficar RESOLVIDO após verificação independente no ambiente aplicável.
2. F-013: preparar e testar migration SECURITY DEFINER com `search_path = ''` apenas após autorização explícita específica para criar migration/DDL; não aplicar em produção sem autorização de aplicação separada.
3. F-010: não modificar ruleset/branch protection sem autorização específica para exigir PR, aprovação e checks; confirmar antes os nomes reais dos checks obrigatórios.
4. F-009: rotação e alteração de visibilidade do token Sentry permanecem bloqueadas até autorização específica e capacidade segura de rotação. Nunca ler ou registar valores.
5. F-003: continuar reconciliação read-only de versões, nomes, checksums e proveniência; não reparar o histórico nem executar migrations.
6. F-002/F-005/F-006/F-008: obter evidência runtime e workload atual; não alterar grants, índices ou dados sem justificação e autorização específica.
7. Manter auditoria aberta enquanto existirem findings não verificados, em correção, bloqueados ou áreas críticas sem evidência.


## Follow-up de validação — 2026-12-30 13:57 UTC

- Vercel Production deployment `dpl_BKSa41vX6zAdRzkGUCiytfdGsfjb` confirmado READY, branch `main`, SHA `d9bd0319129515bb2b909bc1881f30f3fb9a044e`; alias `barbers.silentra.me` associado. F-012 pode ser considerado resolvido quanto ao alinhamento SHA/deployment, mantendo smoke HTTP independente como limitação.
- Vercel runtime errors: nenhuma ocorrência agregada na janela de 24h consultada. Isto não prova ausência de falhas fora da janela nem valida por si só F-006/F-007/F-008.
- PR #792: Dependency Review passou; CI #52764407762 continua IN_PROGRESS no step Lint; build, QA, API/security, regressões e smoke ainda pendentes. Não marcar F-007 resolvido.
- O PR #792 continua draft e não foi merged/deployed. Nenhuma escrita em produção, alteração de permissions, secrets, migrations ou grants.


## Evidência — 2026-12-30 22:12 UTC

- GitHub branch API confirmou `main` em `1dd21d2156324abe3c56f3fadcc508acdecfb765`; assinatura do commit verificada.
- PR #792: head `13243ae604f965fee0fb7f3ab0f1d46324708330`, base SHA `d9bd0319129515bb2b909bc1881f30f3fb9a044e`; Dependency Review run #272 success; CI run #8498 failure, job Essential CI, step Lint. Os restantes passos foram skipped. Não foi obtido detalhe da mensagem do lint nesta recolha.
- PR #796: branch nova criada diretamente de `1dd21d2156324abe3c56f3fadcc508acdecfb765`; head `dc03f32c125403a84aadbb581d761f84a863e09b`; draft, aberto, não merged. Alterações limitadas a `app/page.tsx` e `scripts/qa/public-booking-maintenance.mjs`.
- O diff de aplicação envolve a chamada de manutenção num try/catch, usa o marcador estável `PLATFORM_MAINTENANCE_HOMEPAGE_UNAVAILABLE` sem serializar erro/request data e preserva a condição `maintenance.active`. O QA exige explicitamente o fallback.
- Consulta de runs/status ao head #796 ainda não devolveu workflows nem status checks; a ausência de checks não é evidência de sucesso.
- Nenhuma migration, SQL de escrita, grant, policy, secret, configuração, dados, regra de proteção, merge ou deploy foi alterado.


## CI follow-up — PR #796 — 2026-12-30 22:13 UTC

- Dependency Review run #360: completed/success.
- CI run #8589: in_progress. Job Essential CI: setup, checkout, pnpm, Node e install dependencies success; Lint in_progress; build, design/accessibility, API/security, regression, server e smoke pendentes.
- A pesquisa de workflow runs no evento pull_request não devolveu Isolated authenticated E2E para o head #796.
- Combined commit status apresenta Vercel Deployments success. Não foi interpretado como prova de deployment READY em produção.


## Evidência adicional — F-013 — 2026-12-30 22:16 UTC

Query read-only ao catálogo live:
- Definição: `public.sync_barbershop_details_to_shops()`, owner `postgres`, `prosecdef=false` (SECURITY INVOKER), `proconfig={search_path=public}`.
- Corpo da função executa UPDATE em `public.shops`, mapeando name, phone, address, opening/closing/lunch times, closed_days e updated_at a partir de `NEW`; retorna NEW.
- Trigger: `trigger_sync_barbershop_details AFTER INSERT OR UPDATE ON public.barbershops FOR EACH ROW`; não é DELETE.
- ACL: authenticated tem privilégio UPDATE em `public.shops`; anon não; service_role sim.
- Policies de `shops`: UPDATE permissivo para owner/admin do mesmo barbershop; policy restritiva MFA obrigatória. SELECT público depende de public_profile_enabled, is_active e slug. Policies de `barbershops` restringem UPDATE a owner/admin e também exigem MFA.
- Interpretação limitada: a hipótese anterior de que este trigger falha ao eliminar uma identidade Auth não é sustentada pelo evento do trigger. A presença de RLS ainda pode condicionar a atualização de shops conforme o caller. Não foi reproduzido erro runtime.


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

 
## Evidência read-only — 2026-12-30 (continuação)

### F-002 — pg_net / Supabase
Consultas SELECT ao catálogo de produção confirmaram:
- extensão pg_net v0.20.4 registada em `extensions`, owner supabase_admin, objetos de funções/tabelas no schema `net`;
- `net` USAGE efetivo para PUBLIC, anon, authenticated, service_role, postgres e supabase_functions_admin;
- funções net com `proacl=NULL`, EXECUTE efetivo por anon/authenticated;
- `http_request_queue` e `_http_response` com RLS off e ACL PUBLIC `arwdDxtm`; sequência com ACL PUBLIC `rwU`;
- event trigger `issue_pg_net_access` (ddl_command_end, CREATE EXTENSION) aponta para `extensions.grant_pg_net_access()`. O corpo desta função concede USAGE de net a supabase_functions_admin, postgres, anon, authenticated e service_role;
- `pg_net.username=postgres`, setting vindo de configuração do servidor. Cinco cron jobs conhecidos com chamadas pg_net usam `username=postgres`.
- `anon` e `authenticated` têm `rolcanlogin=false`; `authenticator` tem LOGIN e SET ROLE para anon/authenticated/service_role, comportamento de gateway PostgREST. A documentação Supabase informa que net não é exposto na Data API por defeito e os roles cliente não se ligam diretamente.
- `supabase/config.toml` em main lista schemas de API `public`, `graphql_public`; não foi possível ler a configuração efetiva PostgREST/Data API da produção.
- `pg_default_acl` para funções supabase_admin em schemas extensions/public não concede a anon/authenticated; a EXECUTE em funções net decorre do ACL default PostgreSQL (proacl NULL). As tabelas PUBLIC resultam dos grants incorporados na instalação da extensão, conforme a KB oficial.
- Referências: https://supabase.com/docs/guides/database/extensions/pg_net (atualizada em 2026-12-28); https://supabase.com/kb/troubleshooting/revoking-access-to-pg_net-objects-has-no-effect-0bbc16 (atualizada em 2026-11-04). A KB diz que os objetos pertencem a supabase_admin, REVOKE como postgres não tem efeito, os grants são reaplicados em CREATE EXTENSION e remover os grants PUBLIC às tabelas quebra chamadas feitas por postgres.
- Não foi executada chamada HTTP, teste de exploração ou alteração de ACL.

### F-014 — RPC e MFA
Consultas read-only:
- `pg_get_functiondef('public.set_special_hour_requests_enabled(uuid,boolean)')` revelou SECURITY DEFINER, owner postgres, search_path=public; o corpo só verifica auth.uid(), tenant e owner/admin, depois atualiza barbershops.
- `has_function_privilege`: authenticated EXECUTE true; anon false.
- `pg_roles`: postgres BYPASSRLS true; authenticated BYPASSRLS false.
- `pg_policies`: barbershops tem policy UPDATE owner/admin e policy ALL restritiva `mfa_assurance_required` via `private.current_session_meets_mfa_assurance()`.
- Definição do helper MFA: se o utilizador tem fator verificado, exige JWT aal=aal2; sem fator verificado, permite a sessão autenticada.
- Security Advisor reportou WARN `authenticated_security_definer_function_executable` para este RPC.
- O teste `supabase/tests/special_hour_requests_security.test.sql` não inclui assertions de MFA/AAL para esta função. Não foi realizado teste runtime de sessão AAL1/AAL2.

### F-003 / F-010 / F-007
- Main HEAD `2743698353c07042589977b78dcdbd9c51ec0f6d`; árvore tem 442 migrations SQL; Supabase ledger tem 451 entradas. 274 versões exatas, 167 nomes com versão divergente, 11 nomes live sem ficheiro com o mesmo slug; 1 ficheiro local com provável registo de nome histórico. Comparação não prova migration em falta.
- Ruleset API GET ID 17378179: active, default branch, regras `deletion` e `non_fast_forward`, bypass actors vazio e current_user_can_bypass=never. GET branch protection clássico deu HTTP 403.
- PR #796 GET: open, draft, unmerged; head 4cd0448..., base SHA 1dd21d2..., main atual 2743698.... Check runs: Essential CI SUCCESS, CodeQL SUCCESS, Dependency Review SUCCESS; Supabase Preview SKIPPED. Nenhum Isolated authenticated E2E observado.
- Nenhuma escrita em Supabase/GitHub, alteração de ACL, migration, secret, ruleset, merge ou deploy.

 
## Evidência e reconciliação — 2026-12-30 (main 87128f)

### F-003 — contagens
- Árvore Git main `87128fcef4d4c8816496c3f3f7128262abf00046`: 442 ficheiros SQL em `supabase/migrations`.
- Ledger live `supabase_migrations.schema_migrations`: 451 entradas.
- 274 timestamps/versões exatos; 167 nomes lógicos repetidos com versão live diferente; 10 entradas sem ficheiro com o mesmo nome lógico nem timestamp local.
- Live:
  - `20261109131450` — `20261109123000_manual_booking_auto_confirmation`
  - `20261109131524` — `fix_manual_booking_phone_normalization`
  - `20261228000234` — `harden_security_definer_search_paths`
  - `20261228000535` — `harden_remaining_security_definer_search_paths`
  - `20261228001409` — `enforce_team_seat_limits_on_enterprise_invites`
  - `20261228001739` — `sync_enterprise_professional_invite_acceptance`
  - `20261228002231` — `restrict_pg_net_to_privileged_roles`
  - `20261228002247` — `explicitly_revoke_pg_net_public_access`
  - `20261228024214` — `remove_legacy_tenant_wide_write_policies`
  - `20261228024239` — `restore_tenant_write_policies_with_restrictive_guards`
- Prova de convergência: migration `20261228025702_reconcile_production_rpc_hardening.sql` contém definições finais das funções hardening (search_path vazio), `enterprise_create_team_invite` com limite de seats, `enterprise_accept_team_invite` a sincronizar apenas profissionais elegíveis e `sync_barber_professional` com search_path vazio.
- Prova de convergência booking: `20261206203000_enterprise_location_booking_foundation.sql` define `create_booking_atomic` com telefone normalizado por `regexp_replace(...,'[^0-9]','g')`; a definição live contém a mesma normalização.
- Prova dos guards: `20261203170000_harden_storage_and_module_write_permissions.sql` cria policies RESTRICTIVE `member_permission_guard_insert/update/delete` para services e professionals; `20261202211956_enforce_mfa_assurance_for_authenticated_rls.sql` cria `mfa_assurance_required` RESTRICTIVE em professionals e outras tabelas.
- As duas migrations de policies live 24214/24239 removem e voltam a criar permissive policies tenant com nomes antigos. Main tem policies tenant canónicas no `20260812170000_database_rls_canonicalization.sql`; produção tem políticas permissivas antigas e os guards RESTRICTIVE. A query live confirma as permissive e restrictive lado a lado. Não foi demonstrada equivalência do helper tenant em todos os cenários. O par continua uma divergência real no histórico de fonte, ainda sem prova de bypass devido aos guards restritivos.
- As duas migrations pg_net de revoke não devem ser restauradas como SQL aplicável: Supabase platform-managed ACL, não exposição `net` por defeito, worker/cron usam postgres; revogar como postgres não corrige e pode quebrar a extensão.

### F-014 — MFA
- `public.set_special_hour_requests_enabled(uuid,boolean)`: owner postgres, SECURITY DEFINER, search_path=public, EXECUTE authenticated; corpo valida auth.uid(), tenant e owner/admin, depois UPDATE em barbershops.
- `private.current_session_meets_mfa_assurance()`: SECURITY DEFINER, search_path vazio; quando existe fator MFA verificado, exige JWT AAL2.
- `barbershops` tem policy UPDATE owner/admin e policy ALL RESTRICTIVE `mfa_assurance_required`.
- `authenticated` não tem SELECT/UPDATE nem update column privilege em `public.barbershops`, pelo que trocar o RPC para SECURITY INVOKER faria falhar a operação em vez de passar por RLS.
- Supabase Security Advisor alerta `authenticated_security_definer_function_executable` nesta função. Não houve teste runtime AAL1/AAL2.

### F-007 / PR #799
- Branch `security/remediation-2026-12-30-main-87128-f007`, head `5c14f6fcd48d08803b8a2b1719a30ad6bc60e8d5`, base main `87128fcef4d4c8816496c3f3f7128262abf00046`.
- PR #799 open/draft/unmerged. CodeQL SUCCESS, Dependency Review SUCCESS, Analyze JS/TS SUCCESS, Analyze Actions SUCCESS, Essential CI IN_PROGRESS, Supabase Preview SKIPPED.
- Vercel deployment `dpl_2P14MZ9DqQjWTnXazzVNgNp1VPug` READY, main SHA 87128f..., alias `barbers.silentra.me`. Não inclui PR #799.
- Nenhum SQL de escrita, migration, DDL, grant, secret, ruleset, merge ou deploy foi executado.


## Evidência — 2026-12-30 (F-003 / F-007 / F-002)

### F-007 — resultado e correção do contrato CI
- PR #799 head inicial 5c14f6fcd48d08803b8a2b1719a30ad6bc60e8d5; primeira falha Essential CI no passo pnpm qa:database-security.
- Log identificou AssertionError em scripts/qa/database-security-contracts.mjs:550: contrato exigia .from('barbershops') para o dashboard settings service.
- O ficheiro real app/dashboard/_services/barbershop.service.ts usa .from('barbershop_dashboard_settings' as any).select(<lista explícita>).
- Migration já rastreada 20261230233000_create_tenant_scoped_barbershop_dashboard_settings_view.sql define view com security_barrier=true, seleção explícita de colunas, actor.id=(select auth.uid()), actor.barbershop_id=b.id, private.current_session_meets_mfa_assurance(), revoke a PUBLIC/anon/authenticated e grant SELECT a authenticated.
- O contrato QA foi atualizado para verificar estes factos no commit dd3c0aab1fde34d85b927b3ecff8b61f43b6211d, blob 678b576b3f79d1f4bbda4f6884c456e53e21611e.
- Nova CI: setup, dependências e lint success; build production IN_PROGRESS na última leitura. CodeQL, Dependency Review e Analyze Actions/JS-TS success; Supabase Preview skipped. PR open/draft/unmerged, base 87128f....
- O deployment de produção Vercel dpl_2P14MZ9DqQjWTnXazzVNgNp1VPug está READY, target production, commit 87128f..., alias barbers.silentra.me. Não corresponde ao head do PR.
- Nenhum smoke HTTP foi confirmado; nenhuma operação de publicação executada.

### F-003 — SELECTs em produção e fonte rastreada
- public.get_my_barbershop_id(): RETURNS text, SECURITY INVOKER, search_path='', body chama private._impl_get_my_barbershop_id().
- private._impl_get_my_barbershop_id(): RETURNS text, SECURITY DEFINER, search_path='', body lê barbershop_id::text de public.users para id=auth.uid().
- users.id é PRIMARY KEY.
- public.current_barbershop_id() não foi encontrada no catálogo live consultado. A migration rastreada 20260812170000_database_rls_canonicalization.sql define-a RETURNS uuid, SECURITY DEFINER, search_path=public, lendo o mesmo campo e utilizador. A migration rastreada mais recente endurece get_my_barbershop_id() para implementação direta SECURITY DEFINER com search_path vazio e preserva o tipo text da história live.
- Policies live em services e professionals: tenant policies PERMISSIVE antigas com get_my_barbershop_id(); guards de escrita RESTRICTIVE com private.has_barbershop_permission(...); guards MFA RESTRICTIVE com private.current_session_meets_mfa_assurance().
- Fonte rastreada 20261203170000_harden_storage_and_module_write_permissions.sql constrói guards RESTRICTIVE de permissões de módulo para as mesmas tabelas; 20261202211956_enforce_mfa_assurance_for_authenticated_rls.sql cria guards MFA RESTRICTIVE.
- Função live private.has_barbershop_permission: SECURITY DEFINER, search_path vazio, verifica auth.uid(), barbershop_id igual e permissões do owner/member. Helper MFA exige AAL2 para contas com fator verificado.
- Consulta de privilégios de schema: anon/authenticated/service_role sem CREATE em public; authenticated sem CREATE em private.
- A equivalência do tenant mapping é apoiada pelo PK e pelas expressões observadas. Diferenças no wrapper/tipo/search_path e ausência de teste funcional completo mantêm F-003 aberto.

### F-002 — limite de configuração
- SELECT de current_setting('pgrst.db_schemas', true) e current_setting('pgrst.db_extra_search_path', true) devolveu NULL.
- Isto não confirma a configuração efetiva PostgREST. net ausente em supabase/config.toml é evidência versionada, não leitura de configuração live.
- Sem REVOKE/GRANT ou alteração da extensão.


## Resultado da pipeline — PR #799 — 2026-12-30

- Commit validado: dd3c0aab1fde34d85b927b3ecff8b61f43b6211d; CI run 52864541370; job 163654273554.
- Conclusão Essential CI: SUCCESS. Passaram setup, instalação, lint, production build, design/UX/accessibility contracts, API/security checks, Core product/billing/Admin regressions, start production server, readiness e smoke.
- Log API audit: 293 route handlers reviewed.
- Log static security audit: 1472 tracked source files checked.
- Contrato public booking visibility / maintenance fail-open passou.
- Product contract checks: 169 passed.
- New Year 2027 date-boundary e manual integration checks passaram.
- Manual payment contract checks: 43 passed; modo por defeito MANUAL confirmado pela QA.
- Smoke no servidor local da pipeline: 17/17 rotas. GET /, /login, /plans, /software-gestao-barbearia, /agenda-online-barbearia, /api/health e /api/public/status responderam 200; rotas dashboard redirecionaram para /login; /status redirecionou para status.silentra.me.
- /api/health/database devolveu 503 durante este smoke. A pipeline tinha NEXT_PUBLIC_SUPABASE_URL=https://ci.invalid.supabase.co e anon key placeholder, pelo que não se trata de um teste de conectividade à base de dados real.
- Build log incluiu warnings Sentry "No auth token provided", sem criar release nem upload de source maps. Ambiente CI não permite concluir se o deployment de produção tem a variável configurada.
- Check runs do commit: CodeQL SUCCESS, Dependency Review SUCCESS, Essential CI SUCCESS, Analyze Actions SUCCESS, Analyze JS/TS SUCCESS, Supabase Preview SKIPPED.
- PR #799 permanece open/draft/unmerged; base main 87128f.... Sem merge, deploy ou operação de produção.


## Runtime e query workload — evidência 2026-12-30

### Sentry
- Organização silentra, região DE; projeto silentra-for-barbers.
- Pesquisa level:error, período 7d: quatro issues, todas resolved; pesquisa is:unresolved level:error, 7d: zero resultados.
- SILENTRA-FOR-BARBERS-S: IntegrationError applyPromotionCode sem allow_promotion_codes; firstSeen/lastSeen 2026-12-30 03:36:13–03:36:14 UTC; duas ocorrências; release 6571051d4b35036bc5c77b4551fca518b60d332f. Release criado 02:56:33, deploy concluído 02:59:02. Commit 9ba953c46d073032652c61da27955b9367ecdb0d às 03:42:59 alterou o componente para condicionar o campo de promoção a allowPromotionCodes. Main atual recebe a flag da resposta do endpoint Stripe e esconde o controlo quando falsa.
- SILENTRA-FOR-BARBERS-R: insertBefore NotFoundError, path /agendadovictor, 1 ocorrência, 2026-12-28 18:19:13 UTC, resolved.
- SILENTRA-FOR-BARBERS-G: hydration error na homepage, 6 ocorrências, última em 2026-12-24 21:24:54 UTC, resolved.
- SILENTRA-FOR-BARBERS-Q: downtime monitor, 1 ocorrência em 2026-12-24 21:15:44 UTC, resolved.
- O evento de checkout não tinha source maps aplicados para alguns chunks; frames ficaram minificados. Não inferir estado de production SENTRY_AUTH_TOKEN a partir da build CI.

### Vercel / Supabase runtime
- Vercel get_runtime_errors, since 24h: "No runtime errors found".
- Vercel get_runtime_logs, environment production, since 30m, levels error/fatal: sem grupos/linhas.
- Pedido de logs individuais para 24h foi recusado porque Hobby retém apenas uma hora; não interpretar como zero logs nessa janela alargada.
- Supabase query_logs, janela default 24h: nenhuma linha com response.status_code LIKE '5%' nas fontes edge_logs, postgrest_logs, auth_logs e storage_logs.
- Query event_message com "error" não devolveu linhas nas fontes postgres_logs, workflow_run_logs, auth_logs, storage_logs e postgrest_logs.
- A janela e as fontes consultadas não equivalem a observabilidade completa da aplicação.

### F-005 — pg_stat_statements / cron
- pg_stat_statements_info.stats_reset = 2026-12-15 00:51:22.684267+00.
- Top statements observados desde reset: process_platform_maintenance_schedule 22.966 calls, total 257.310,4 ms, mean 11,20 ms; expire_manual_mbway_prepayments 4.596 calls, total 218.830,6 ms, mean 47,61 ms; process_automatic_booking_completion 2.298 calls, total 116.309,1 ms, mean 50,61 ms; get_platform_admin_reports 59 calls, total 27.293 ms, mean 462,59 ms.
- Cron entries: silentra-global-maintenance-scheduler * * * * *; silentra-mbway-prepayment-expiry */5 * * * *; silentra-booking-completion */10 * * * *.
- Dados cumulativos não indicam p95 nem carga por janela, e não bastam para justificar index changes.


## Produção e PRs — evidência 2026-12-31

### Vercel / HTTP
- Deployment `dpl_5eTiozmVftPZpSG1P4ZnyQHtuAbB` state READY, target production, git commit `1485d4a81eb9646d74bf601390069236affa52b9`, alias `barbers.silentra.me`.
- `https://barbers.silentra.me/`: HTTP 200, text/html, matched path `/`.
- `https://barbers.silentra.me/login`: HTTP 200, text/html, matched path `/login`.
- `https://barbers.silentra.me/api/health`: HTTP 200, JSON `ok=true`, `status=healthy`.
- `https://barbers.silentra.me/api/health/database`: HTTP 200, JSON `ok=true`, `status=healthy`.
- Build events: `Successfully uploaded source maps to Sentry` para Edge e Node.js. Apenas resultado do build, sem leitura de tokens/secret.
- Sentry baggage nos HTML reporta release `1485d4a...`, consistente com deployment ativo.

### PR #799 — F-007
- Base `1485d4a81eb9646d74bf601390069236affa52b9`; head `cb7980beac76b7fe2685d0616c2ac2cda01517e1`.
- Open/draft/unmerged/mergeable.
- Checks no último poll: CodeQL SUCCESS, Dependency Review SUCCESS, Analyze Actions SUCCESS, Analyze JS/TS SUCCESS, Essential CI IN_PROGRESS, Supabase Preview SKIPPED.
- O novo head foi montado com o tree atual de main e três ficheiros da correção; a QA de dashboard preserva as novas verificações de RLS/security_invoker introduzidas em main, e acrescenta os contratos da view de settings e fail-open.

### PR #800 — F-008
- Base `1485d4a81eb9646d74bf601390069236affa52b9`; head `4ff88094be5271ecca7cac6fba27e906ca71346d`.
- Open/draft/unmerged/mergeable; uma alteração em `scripts/e2e/platform-admin-operations.mjs`.
- Checks: Essential CI SUCCESS, CodeQL SUCCESS, Dependency Review SUCCESS, Analyze JS/TS SUCCESS, Analyze Actions SUCCESS, Supabase Preview SKIPPED.
- Workflow Isolated authenticated E2E `52866149393`, job `163659792639`: Start disposable Supabase SUCCESS; apply all repository migrations SUCCESS; pgTAP waitlist/tenant/DST SUCCESS; export local credentials SUCCESS; install Playwright SUCCESS; app build IN_PROGRESS na última leitura. O cenário dedicado de duplicate-profile ainda não correu.

### FK/index coverage
- 447 FKs públicas.
- 233 sem índice cuja leading columns correspondem estritamente à sequência de colunas da FK.
- 224 sem índice cujas leading columns cubram o conjunto das colunas FK em qualquer ordem.
- 107 tabelas com pelo menos uma FK não coberta por esse critério; maior tabela 496 kB; nenhuma >1 MB; nenhuma com >10k linhas estimadas.
- Diferença para contagem histórica 228 deve ser mantida explícita devido ao critério diferente. Sem DDL/index change.


## Checks finais — PRs #799 e #800 — 2026-12-31

### PR #799
Head cb7980beac76b7fe2685d0616c2ac2cda01517e1, base 1485d4a.... Check runs:
- CodeQL SUCCESS
- Essential CI SUCCESS
- Review dependency changes SUCCESS
- Analyze (actions) SUCCESS
- Analyze (javascript-typescript) SUCCESS
- Supabase Preview SKIPPED

### PR #800
Head 4ff88094be5271ecca7cac6fba27e906ca71346d, base 1485d4a.... Check runs:
- CodeQL SUCCESS
- Essential CI SUCCESS
- Review dependency changes SUCCESS
- Analyze (actions) SUCCESS
- Analyze (javascript-typescript) SUCCESS
- Supabase Preview SKIPPED
- Authenticated flows against disposable local Supabase IN_PROGRESS. Job steps: local Supabase start SUCCESS; all repo migrations SUCCESS; pgTAP waitlist/tenant/DST SUCCESS; local credentials export SUCCESS; Playwright install SUCCESS; app build against local Supabase IN_PROGRESS; browser/auth journeys, MFA and Silentra Admin duplicate-profile scenario pending.


## F-005 — query plans e indexes de platform_api_logs — 2026-12-31

- `public.get_platform_admin_reports(p_days integer DEFAULT 30)`: SECURITY DEFINER, `search_path=public`; 59 calls, total ~27.293 ms, média ~462,59 ms no período cumulativo desde 2026-12-15 00:51 UTC.
- Relações do relatório: `platform_api_logs` 28 MB/~75.565 linhas; `appointments` 544 kB/~215; `audit_logs` 408 kB/~492; `subscriptions` 304 kB/~7; `barbershops` 216 kB/~3; `users` 168 kB/~71; restantes tabelas consultadas abaixo de 160 kB.
- EXPLAIN (FORMAT JSON), consulta agregada por created_at: Index Scan via `platform_api_logs_created_at_idx`, custo total estimado 1366,01.
- EXPLAIN (FORMAT JSON), 5xx por período: Index Only Scan via `platform_api_logs_status_created_at_idx`, custo total estimado 8,78.
- `platform_api_logs_route_created_at_idx`: tamanho 7.776 kB, idx_scan=0 na leitura; pkey também idx_scan=0. Sem prova da janela de reset/uso externo e sem remoção proposta.
- EXPLAIN sem ANALYZE; sem workload pesada; sem DDL.


## F-013 — trigger/FK/privileges — evidência live 2026-12-31

Consulta read-only do catálogo de produção:
- Constraint `barbershops_created_by_fkey`: FK (`created_by`) REFERENCES `auth.users(id)` ON DELETE SET NULL.
- Trigger `trigger_sync_barbershop_details`: AFTER INSERT OR UPDATE em `public.barbershops`, função `sync_barbershop_details_to_shops()`.
- Função `public.sync_barbershop_details_to_shops()`: SECURITY INVOKER (`prosecdef=false`), owner postgres, `search_path=public`; executa UPDATE `public.shops` e usa NEW.
- `public.shops`: RLS enabled=true, FORCE RLS=false.
- Privilégios: `supabase_auth_admin` não tem UPDATE em `public.shops` nem `public.barbershops`.
- Auth logs documentados previamente: duas chamadas DELETE admin com HTTP 500, erro PostgreSQL `permission denied for table shops`, SQLSTATE 42501.

A FK em si não invoca diretamente o trigger; a atualização referencial dispara o AFTER UPDATE existente. Nenhum DELETE foi executado para revalidar. A evidência de catálogo e os erros históricos são concordantes.


## E2E duplicate profiles e cleanup diagnostic — 2026-12-31

### Execução inicial do PR #800
- Run `52866149393`, job `163659792639`, conclusão SUCCESS.
- Passos: build local, servidor local, synthetic onboarding/invite/booking/tenant isolation SUCCESS; TOTP AAL1/AAL2/PostgREST MFA SUCCESS; Silentra Admin plans/provisioning SUCCESS; Supabase stack stop/discard SUCCESS.
- Linha de log: `PASS Duplicate profile emails return an explicit ambiguous state and HTTP 409 without provisioning or selecting either profile.`
- `PLATFORM_ADMIN_E2E_RESULT`: 18 entries em passed, incluindo o cenário duplicado.
- `CLEANUP synthetic barbershop purged through verified deletion.` presente.
- Um warning anterior, no percurso booking-tenant-isolation: `E2E cleanup failed for synthetic Auth user (Database error deleting user).` Sem identificação de label, code ou UUID no log antigo. Não atribuir ao F-013.
- O cleanup warning não falhou o job; o stop da Supabase local confirmou a destruição da stack.

### Nova instrumentação
- PR #800 commit `b8548fd79f383f16e536401e788e1175fb111f51`, blob `eceaba9cf6978287c0273f0e5b4cce0d79a2bb9f`, script `scripts/e2e/booking-tenant-isolation.mjs`.
- Adiciona Map dos IDs sintéticos para labels e loga label + code/status/name + error.message. Não escreve ID nem email.
- Run `52867877399`: na última leitura, instalação e configuração local SUCCESS; Start disposable local Supabase IN_PROGRESS; não havia ainda logs disponíveis.


## Evidência — 2026-12-31 10:48 UTC

### GitHub / Vercel
- `GET /repos/martimfm1/silentra-for-barbers/branches/main`: SHA `cc6d4fbc31cd7057fc10cfb107b01cc796864a1a`; branch API `protected=true`, mas protection clássica `enabled=false`, required status checks enforcement `off`.
- Branch documental antes desta atualização: SHA `7a97a01ac157e0f87e60512612213f0cf9712875`.
- CI main run #8640: SUCCESS.
- Ruleset 17378179 ativo, target default branch, regras exclusivamente `deletion` e `non_fast_forward`; bypass actors vazio.
- PR #799 head `cb7980beac76b7fe2685d0616c2ac2cda01517e1`, base `1485d4a81eb9646d74bf601390069236affa52b9`, draft/open/unmerged; CI #8635 SUCCESS e Dependency Review SUCCESS.
- PR #800 head `b8548fd79f383f16e536401e788e1175fb111f51`, base `1485d4a81eb9646d74bf601390069236affa52b9`, draft/open/unmerged; Isolated authenticated E2E run #3441 (`52867877399`) SUCCESS. Steps confirm disposable Supabase, migrations, pgTAP, build, browser journeys, TOTP AAL1/AAL2, Silentra Admin e teardown com sucesso.
- O log do E2E #3441 regista: `E2E cleanup failed for synthetic Auth user (customer-portal; code=500; message=Database error deleting user).` Também confirma duplicate profile emails → GET ambiguous / POST 409 sem provisionamento e 18 cenários Admin passados. O aviso não falhou o job; stack local foi destruída. Sem UUID/email registados.
- Deployment Vercel `dpl_5S9vF8Wkf5DNrwfTqTDqJmhdGVsn`: READY, production, SHA `cc6d4fbc31cd7057fc10cfb107b01cc796864a1a`, alias `barbers.silentra.me`. Não houve smoke HTTP independente nesta execução.

### Supabase / PostgreSQL
- Projeto `silentra for barbers`: ACTIVE_HEALTHY; PostgreSQL 17.12.0.002.
- Consulta read-only em 2026-12-31 10:48:08 UTC: 176 tabelas public com RLS ativa; zero roles cliente `anon`/`authenticated` com LOGIN; único SECURITY DEFINER público com EXECUTE authenticated = `set_special_hour_requests_enabled`.
- Consulta adicional confirmou essa função `prosecdef=true`, `proconfig={search_path=public}`, EXECUTE authenticated=true.
- Security Advisor: 1 warning, `authenticated_security_definer_function_executable`, sobre a função acima; 106 notices informativos RLS-sem-policy. Performance Advisor: 233 notices de FKs sem índice de cobertura e 1 notice informativo de alocação Auth DB connections. Health Advisor: zero issues.
- `pg_net` instalado v0.20.4 no schema `extensions`. `current_setting('pgrst.db_schemas', true)` e `pgrst.db_extra_search_path` retornaram NULL. Roles LOGIN adicionais observados são roles internos Supabase/Postgres; anon/authenticated permanecem NOLOGIN.
- Logs unificados de 2026-12-30 10:48 UTC a 2026-12-31 10:48 UTC: edge_logs 11.993 entradas, postgrest_logs 81, auth_logs 671, storage_logs 73; zero status 5xx nas quatro fontes. Isto não cobre logs Vercel individuais nem todas as métricas/erros de aplicação.

### F-015 — workflow Support Email Retry Cron
- Workflow atual `.github/workflows/support-email-cron.yml`: schedule `*/5 * * * *`; injeta `secrets.CRON_SECRET` como variável `CRON_SECRET`; aborta se vazia antes do curl.
- Run scheduled #152 `52949566724`, 2026-12-31 10:38:46 UTC, commit `cc6d4fbc31cd7057fc10cfb107b01cc796864a1a`, conclusão FAILURE.
- Job `163935557756`: o log mostra `SUPPORT_NOTIFICATIONS_CRON_URL` presente e `CRON_SECRET` vazio; mensagem `SUPPORT_NOTIFICATIONS_CRON_URL and CRON_SECRET are required.`; exit code 1. O curl não foi executado.
- Rota atual `app/api/cron/support-email-notifications/route.ts`: `authorized()` devolve false se `process.env.CRON_SECRET` não existir; GET devolve 401 antes de chamar `retryDueSupportEmailNotifications`.
- Nenhum valor de secret foi consultado, registado ou alterado. O run prova ausência de injeção no contexto Actions naquele momento, não se a origem é secret inexistente, nome incorreto ou escopo/environment.

### Referências públicas atuais
- Supabase, `pg_net: Async Networking`, atualizado em 2026-12-29: <https://supabase.com/docs/guides/database/extensions/pg_net>. A documentação afirma que os grants default de net não expõem os objetos via Data API quando `net` não está nos schemas expostos e que anon/authenticated são NOLOGIN.
- Supabase KB, revoking access to pg_net objects has no effect: <https://supabase.com/kb/troubleshooting/revoking-access-to-pg_net-objects-has-no-effect-0bbc16>. Indica grants geridos pela plataforma e recomenda restringir roles com LOGIN / manter net fora dos schemas expostos.
- GitHub Docs, protected branches: <https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches>.

### Limitações
Não foi possível obter configuração efetiva PostgREST via current_setting ou Management API; não foram lidos secrets GitHub/Vercel; não foram testados todos os buckets/endpoints Storage, webhooks/replay, queues/outboxes/crons, backups/PITR, OAuth/session revocation em todos os fluxos ou branches/rulesets além da leitura indicada. Nenhuma escrita em produção ou alteração de configuração.


## Evidência — 2027-01-01 10:49 UTC

### GitHub / Vercel
- Último commit observado no histórico de main: `8e39ab26375d4a5769ca969c17950eee8f8894a5`, criado em 2027-01-01 01:39:46 UTC. O workflow CI associado ao evento push terminou SUCCESS.
- Deployment Vercel production atual observado: `dpl_61PuuUFovdK8K1wH2jsMcsb3Wfew`, READY, branch main, SHA `ab5085edab777537dd28006d80c04b91735eca5b`, criado em 2027-01-01 01:25:11 UTC. Não corresponde ao último commit observado em main.
- Workflow `.github/workflows/support-email-cron.yml` continua agendado a cada cinco minutos e injeta `secrets.CRON_SECRET`; a rota de produção continua a exigir `process.env.CRON_SECRET`.
- Run agendado `53084963700`, job `164383115821`: SUCCESS. Resposta do worker: `ok:true, processed:0, sent:0, failed:0`. Secret mascarado; não consultar nem registar valor.

### Supabase / PostgreSQL
- Projeto `silentra for barbers`: ACTIVE_HEALTHY; PostgreSQL 17.12.0.002.
- Query read-only: 178 tabelas públicas com RLS; anon/authenticated NOLOGIN; pg_net 0.20.4 em schema extensions; pg_cron 1.6.4.
- Query read-only: `set_special_hour_requests_enabled` é SECURITY DEFINER, `search_path=public`, EXECUTE por authenticated.
- Security Advisor: 1 warning `authenticated_security_definer_function_executable`; 108 notices `rls_enabled_no_policy`.
- Histórico de migrations live: 456 entradas. Não foi feita reconciliação integral com os ficheiros SQL de main.

### Configuração versionada
- `supabase/config.toml` em main declara `schemas = ["public", "graphql_public"]`; `net` não consta da lista versionada de schemas expostos.
- Esta configuração não confirma a configuração efetiva no Dashboard/Management API do projeto live.

### Referências públicas
- Supabase pg_net: https://supabase.com/docs/guides/database/extensions/pg_net — documentação consultada em 2027-01-01; explica que net não é exposto pela Data API por omissão e que anon/authenticated são NOLOGIN.
- Supabase Advisors: https://supabase.com/docs/guides/observability/advisors — catálogo atual de verificações de segurança, performance e saúde.
- GitHub protected branches: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches — regras de PR, reviews e status checks.


### F-009 — metadata de secret atualizada
Em 2027-01-01 10:52 UTC, Vercel foi consultado com decrypt=false. `SENTRY_AUTH_TOKEN` mantém tipo encrypted e securityIssues `readable-secret` em Production/Preview. `CRON_SECRET` está como sensitive/secret, sem securityIssues, em Production/Preview. Nenhum valor foi lido, guardado ou apresentado.

## Evidência — 2027-01-02 10:11 UTC

### Fonte documental
Os cinco ficheiros obrigatórios foram lidos na branch `audit/security-baseline-2026-12-28` antes de qualquer consulta externa. HEAD documental no início: `0cecd9d0a26d4936933b11f54329ee63c715380e`.

### GitHub / Vercel
- Branch main: `ff5429b5e336acc762ed692234560128b01f8ffd`, commit 2027-01-02 10:09:03 UTC, PR #832.
- CI push run 8816 / ID 53282659539: in_progress. Isolated authenticated E2E run 3577 / ID 53282659566: in_progress.
- Vercel deployment `dpl_3sqGvEhGt2jeks8RK9S9sHWC7eRn`: READY, production, SHA `7d8ad315e4ca873a5b7bc0655254806ac657a1a7`, criado 2027-01-01 21:41 UTC. GitHub compare: main 6 commits ahead, 0 behind. Aliases devolvidos não incluem explicitamente `barbers.silentra.me`; smoke HTTP ao domínio não pôde ser concluído.
- GitHub branch API: `protected=true`, `protection.enabled=false`, required status checks enforcement `off`.

### Supabase / PostgreSQL
- Projeto `silentra for barbers`: ACTIVE_HEALTHY; PostgreSQL 17.12.0.002; eu-west-1.
- Security Advisor observado em 2027-01-02 10:10:59 UTC: 1 WARN `authenticated_security_definer_function_executable` para `set_special_hour_requests_enabled`; 109 INFO `rls_enabled_no_policy`. Health Advisor: lista vazia.
- Query read-only catálogo: 179 tabelas public com RLS; 109 sem policies.
- Query read-only ledger: 462 registos, max version `20270102100000`.
- Tree GitHub main: 453 ficheiros SQL sob `supabase/migrations/`.
- RPC `set_special_hour_requests_enabled`: SECURITY DEFINER=true; config `search_path=public`; authenticated EXECUTE=true; anon EXECUTE=false.
- Quatro funções sync barbershop→shops: SECURITY DEFINER=true; config `search_path=public, pg_temp`; EXECUTE false para authenticated, anon e supabase_auth_admin.

### Vercel env metadata
Consulta `filter_project_envs(decrypt=false)`; valores não consultados nem incluídos neste registo:
- `SENTRY_AUTH_TOKEN`: type encrypted; targets Production/Preview; securityIssues `readable-secret`.
- `CRON_SECRET`: type sensitive; visibility secret; targets Production/Preview; securityIssues vazio.

### Revisão estática de código main
- `app/api/silentra-admin/email-templates/route.ts`: GET e POST chamam `requirePlatformAdmin`; POST chama `assertSameOrigin`, valida alias através de allowlist `EMAIL_TEMPLATES`, exige confirmação literal e escreve evento de auditoria. O serviço Resend faz PATCH/POST template e POST publish, com timeout de 10s e retry limitado a 429.
- `app/api/barbershops/contact-email/route.ts`: sessão obrigatória, role owner/admin, query/update filtrados por barbershop_id derivado do perfil, body limitado a 1024 bytes e allowlist de uma chave; sem teste runtime nesta execução.
- Migration `20270101150000_align_api_and_member_access_rules.sql` altera funções de sync para SECURITY DEFINER, fixa `search_path=public, pg_temp` e revoga EXECUTE a public/anon/authenticated.
- Migration `20270101220000_delete_managed_clients_with_barbershop.sql` adiciona helpers privados SECURITY DEFINER com search_path vazio e atualiza funções públicas de eliminação de barbearia; sem execução manual nesta auditoria.
- Migration `20270102100000_barbershop_contact_email.sql` adiciona coluna contact_email e constraint de formato; a versão aparece no ledger live.

### Limitações
A consulta HTTP ao domínio falhou; não houve smoke runtime. Não foram executados testes de publicação Resend, CSRF, tenant isolation da nova rota, Auth delete, MFA AAL1/AAL2, Storage, webhook replay, queues/outboxes ou backups/PITR. CI/E2E atual estavam em progresso. Nenhuma escrita em produção.
