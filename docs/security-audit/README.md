# Auditoria de Segurança — Silentra for Barbers

**Baseline:** 2026-12-28  
**Branch de documentação:** `audit/security-baseline-2026-12-28`  
**Estado:** auditoria em curso; não certificada como concluída.

## Fonte de verdade

Esta pasta é a nova fonte de verdade operacional para a auditoria. As próximas revisões devem começar por estes documentos e atualizá-los com evidência recente.

Não usar branches antigas, PRs antigos ou documentos históricos como base de implementação. Podem ser consultados apenas para contexto histórico, nunca como prova do estado atual. Toda a conclusão relevante tem de ser novamente verificada contra o código atual, a configuração atual e/ou o ambiente de produção.

## Documentos

- [Estado atual](./CURRENT_STATE.md) — âmbito, ambiente e limitações da auditoria.
- [Findings](./FINDINGS.md) — registo cumulativo de problemas, riscos e estado.
- [Evidências e metodologia](./EVIDENCE.md) — observações verificadas, método, limitações e proveniência.
- [Plano de correção](./REMEDIATION_PLAN.md) — sequência segura de investigação, correção e validação.

## Regras obrigatórias

1. Não reutilizar branches antigas como base de trabalho. Cada nova campanha de correção deve partir da `main` atual, numa branch nova, salvo instrução explícita em contrário.
2. Não assumir que um PR, migration ou commit antigo representa o estado atual.
3. Antes de alterar qualquer finding, recolher evidência atual e registar data, ambiente, método e resultado.
4. Distinguir sempre **confirmado**, **provável**, **não verificado** e **não reproduzido**.
5. Não declarar um finding resolvido apenas porque existe uma alteração de código. Exigir testes relevantes e verificação independente no ambiente aplicável.
6. Não executar alterações em produção — migrations, SQL de escrita, grants, policies, configuração, secrets ou deploys — sem autorização explícita e específica.
7. Não fazer merge de PRs sem autorização explícita.
8. Nunca registar tokens, passwords, chaves, dados pessoais ou payloads sensíveis. Redigir identificadores e valores confidenciais.
9. Preservar histórico: não apagar findings; atualizar o estado e acrescentar evidência datada.
10. A auditoria só pode ser considerada concluída quando todos os findings confirmados estiverem resolvidos ou formalmente aceites como risco, e todas as áreas críticas tiverem sido verificadas.

## Estados permitidos

- **ABERTO** — problema confirmado, por resolver.
- **EM INVESTIGAÇÃO** — falta evidência suficiente para confirmar causa/impacto.
- **EM CORREÇÃO** — existe trabalho de correção em curso.
- **BLOQUEADO À ESPERA DE AUTORIZAÇÃO** — a ação necessária exige autorização do utilizador.
- **NÃO VERIFICADO** — não foi possível validar de forma suficiente.
- **RESOLVIDO — A VALIDAR** — correção aplicada, falta validação independente.
- **RESOLVIDO** — correção e validação concluídas.
- **ACEITE COMO RISCO** — risco explicitamente aceite, com responsável e data.
- **NÃO APLICÁVEL** — justificação documentada.

## Registo de alterações

| Data | Alteração |
|---|---|
| 2026-12-28 | Criação da baseline documental independente para a nova auditoria. |


## Última execução

**2026-12-28 — revalidação da baseline:** a task diária foi atualizada para usar exclusivamente estes documentos como fonte operacional. A execução manual confirmou novamente F-001 e F-002 em produção, recolheu novo estado de migrations e CI e acrescentou evidência aos restantes documentos. A auditoria permanece incompleta. Ver [CURRENT_STATE.md](./CURRENT_STATE.md), [FINDINGS.md](./FINDINGS.md) e [EVIDENCE.md](./EVIDENCE.md).


## Execução — 2026-12-28 10:12 UTC

A auditoria foi repetida contra a main atual e a produção. HEAD atual de main: `a99cee06e32be481c2df0084490c1c20da2cbdf2`. CI run 7922 e Isolated authenticated E2E run 2966 terminaram com sucesso; o log E2E confirma 102 testes pgTAP em quatro ficheiros, incluindo `enterprise_team_rbac.test.sql`, todos aprovados. Vercel deployment check: success.

A ligação Supabase voltou a estar operacional. Produção está ACTIVE_HEALTHY, PostgreSQL 17.12.0.002. Revalidaram-se grants/policies, extensão pg_net, inventário de migrations, advisors, buckets Storage e logs Vercel. F-004 passou a RESOLVIDO. F-001 e F-003 mantêm-se. F-002 foi reclassificado após documentação oficial atualizada da Supabase: os grants são defaults geridos pela plataforma e não se deve insistir em REVOKE pelo role postgres; a exposição real de net continua por verificar. Novo F-007 regista timeouts no proxy de manutenção. Nenhuma alteração de código ou produção foi executada; só esta documentação foi atualizada.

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


## Adenda — revalidação operacional de 2026-12-28

A baseline continua autoritativa. Esta recolha foi refeita contra a main atual e o ambiente de produção, não contra snapshots históricos.

- HEAD confirmado de main: 68820b1d599c24d704455b2e38166daf30776ef0.
- Branch nova criada diretamente desse HEAD: security/audit-remediation-2026-12-28-1428.
- PR draft #734: https://github.com/martimfm1/silentra-for-barbers/pull/734. Head atual após correção dos testes: dfeba07113c300ff851536f1fcbee41b3a142941. Não houve merge nem deploy.
- PR #731 e a sua proposta SECURITY DEFINER não foram reutilizados nem alterados.
- F-001 reproduzido em produção com role anon: SELECT de public.services falha com 42501 por falta de SELECT em locations. PR #734 propõe grants por coluna + RLS, sem SECURITY DEFINER; migration não aplicada.
- F-007 tem correção de código proposta no PR #734 (timeout 2,5 s, cache curto e fallback fail-open).
- Novo F-008: lookup interno de provisionamento assume unicidade de users.email; dois HTTP 500 PGRST116 observados. A tabela não tem unique constraint em email; agregação read-only encontrou 6 grupos duplicados, maior grupo com 9 perfis. PR #734 passa a devolver estado ambíguo/409 sem escolher conta.
- Novo F-009: Vercel assinala SENTRY_AUTH_TOKEN com readable-secret; o registo é encrypted, sem classificação Secret write-only. Correção de configuração/credencial bloqueada à espera de autorização específica.
- F-003 mantém-se aberto: 417 ficheiros SQL em main contra 428 registos na história de produção; existem versões sem ficheiro diretamente correspondente e nomes históricos divergentes, incluindo harden_removed_member_scope_cleanup. Reconciliação por versão/conteúdo ainda não concluída.
- F-004 revalidado como resolvido na main atual: CI #7947 e E2E #2991 passaram. CI do PR #734 falhou inicialmente em dois erros TS dos testes novos; foram corrigidos no commit acima e a nova CI #7949 e E2E #2993 estavam em execução na última consulta.
- O ruleset ativo visível para main só impede eliminação e force-push. A leitura da branch protection tradicional devolveu 403; reviews/status checks não confirmados.
- 174 tabelas públicas têm RLS. 104 tabelas sem policies não concedem privilégios de tabela a anon/authenticated (default-deny). As 25 funções públicas SECURITY DEFINER executáveis por authenticated observadas têm search_path vazio e verificações de identidade/tenant; nenhuma invoca net.http_*.
- F-002 foi reduzido em severidade/confiança de exploração: o schema net não está na lista de schemas expostos no supabase/config.toml, roles anon/authenticated são NOLOGIN e não foi encontrada RPC pública SECURITY DEFINER que invoque pg_net. O grant efetivo em net continua presente e a configuração efetiva da Data API em produção não foi lida; manter em investigação.
- F-005 mantém 228 FKs sem índice de cobertura e 220 índices sem utilização registada; sem workload suficiente para justificar alterações.
- F-006 não foi reproduzido na janela recente; retenção de logs raw no plano Vercel Hobby limita a consulta a uma hora.
- Auth/MFA efetivo de produção, refresh/session revocation, IDOR/BOLA exaustivo, upload cross-tenant, backups/PITR, webhooks/replay completos, cron/outbox e secret scanning/Dependabot continuam sem validação integral.

**Estado global: auditoria NÃO concluída.** Não foram executadas migrations, SQL de escrita, alterações de grants/policies, alterações de configuração/segredos, writes de produção, merges ou deploys.


## Adenda de validação pgTAP e runtime — 2026-12-28

- PR #734: commit atual ba63d654c575b0f340a5ff3b363d9e9c0bc9037b, draft, aberto, mergeable, não merged.
- CI #7950: sucesso completo (lint, build, contratos de design/acessibilidade, API/segurança, regressões e smoke).
- E2E isolado #2994: migrations aplicadas em Supabase descartável e todos os testes pgTAP passaram após corrigir duas assertions para validar as mensagens reais permission denied; build local da aplicação estava ainda em execução na última consulta. Browser flows, tenant isolation, TOTP/MFA e Silentra Admin continuam pendentes de resultado.
- Produção: confirmação de grants mostra anon sem SELECT de tabela em locations/location_services; authenticated e service_role mantêm SELECT direto. Página Enterprise e rotas de gestão usam createAdminClient/service_role. Não há views nem materialized views em public.
- Default ACL: permissões amplas configuradas para objetos criados por supabase_admin são platform-managed; todas as 174 tabelas atuais da aplicação pertencem a postgres. Os defaults para postgres foram restringidos nas migrations existentes. Registar como limitação operacional, não como exposição atual demonstrada.
- Cron: 8 jobs ativos; últimas 7d com 0 falhas em 6 jobs e 1 falha isolada em cada um de waitlist-offers e global-maintenance em 24/12 06:12 UTC, seguida de execuções bem-sucedidas. Outboxes de booking/reminders/subscription sem backlog pendente antigo. Existem 3 registos failed no outbox legado MoneyFlow e não há worker cron ativo; não foram apagados.
- Storage: 3 buckets públicos e 2 privados; ainda faltam testes runtime cross-tenant completos.
- A API get_project não expõe configurações Auth/MFA, backups nem PITR; não inferir estado configurado.
- Estado geral permanece ABERTO: F-001/F-007/F-008 aguardam validação E2E completa e produção; F-003, F-005, F-009, F-010 permanecem ativos ou não verificados.


## Adenda — conclusão da execução E2E e higiene dos logs CI (2026-12-28)

- E2E #2994 terminou com success: 30 cenários de browser/tenant/booking/CRM/GDPR passaram; os testes TOTP confirmaram bloqueio em AAL1 e autorização em AAL2, incluindo revogação de sessões; a suite Silentra Admin passou os fluxos de provisionamento, catálogo, RBAC e revogação. pgTAP (16 assertions do novo teste incluídas) passou, migrations aplicadas apenas na Supabase local descartável, stack parada e descartada.
- Aviso não fatal no E2E #2994: admin.auth.admin.deleteUser não conseguiu eliminar uma identidade Auth sintética (Database error deleting user). A purga verificada da barbearia sintética passou; a base local foi destruída no final. Sem impacto/alteração em produção. A causa exata da FK que bloqueou a eliminação individual não foi atribuída à identidade específica; não inferir que o cleanup de todos os objetos teve sucesso.
- Novo F-011: a chave efémera de RATE_LIMIT_SECRET, gerada para a instância local descartável, apareceu sem máscara nos logs de uma execução. Não era a chave de produção nem é reutilizada fora do E2E. Foi corrigido no commit ffcd57c626eacec6cf5edc6985ccbbfe85f88012: comando ::add-mask:: antes de exportar a variável para GITHUB_ENV. CI #7952 e E2E #2996 foram disparados para validar a alteração e estavam em execução na última consulta.
- PR #734 permanece draft, base main 68820b1d599c24d704455b2e38166daf30776ef0, head ffcd57c626eacec6cf5edc6985ccbbfe85f88012. Não merged; nenhuma migration ou alteração de configuração aplicada na produção.
- F-001/F-007/F-008 têm correções em código/migration testadas no E2E descartável, mas continuam EM CORREÇÃO até chegar a produção e haver validação runtime independente.


## Estado final observado — 2026-12-28, ~15:03 UTC

A última revisão do PR #734 está no SHA `ffcd57c626eacec6cf5edc6985ccbbfe85f88012`, draft, sem merge. CodeQL e análise de actions/Javascript/TypeScript concluíram success; CI #7952 continua em build; E2E #2996 completou aplicação de migrations, pgTAP e exportação de credenciais locais, estando no build da aplicação. Ainda não há prova de que a variável efémera está mascarada nos logs desta segunda execução. Sem preview deployment Vercel e sem alteração de produção. F-011 permanece EM CORREÇÃO.


## Execução — 2026-12-29 10:50 UTC

Revalidação integral contra a baseline documental e recolha atual em main/produção. HEAD de main confirmado: `28e7902353cb076d221abf81188e816bd08e6072`. CI #8134 e Isolated authenticated E2E #3149 passaram integralmente. A migration `20261229000100_fix_public_booking_location_read_policies` consta no histórico atual de produção; teste read-only como anon passou a ler 7 serviços (a tabela locations não tem registos, pelo que a visibilidade de uma localização elegível não pôde ser exercitada). F-001 passou a RESOLVIDO com esta limitação documentada. F-011 passou a RESOLVIDO após confirmação do comando de masking no workflow e ausência de valor hexadecimal não mascarado nos logs consultados.

Novo F-012: deployment de produção associado ao alias `barbers.silentra.me` continua a apontar para o commit `fc6e60290024fc694e05e5988a19c3b0786f28f8`, enquanto main está em `28e7902353cb076d221abf81188e816bd08e6072`. F-007 e F-008 estão integrados em main e CI/E2E passaram, mas ainda não estão no deployment observado. Nenhum deploy, merge, migration ou write foi executado nesta execução.

A produção Supabase está ACTIVE_HEALTHY (PostgreSQL 17.12.0.002). Foram observadas 175 tabelas public, todas com RLS; zero tabelas sem RLS e zero tabelas RLS-sem-policy com grants de tabela a anon/authenticated. O advisor reporta 105 tabelas RLS sem policies (informativo, default-deny observado). Foram confirmados 12 EXECUTE de funções em schema net para anon e USAGE no schema; net não consta dos schemas expostos em supabase/config.toml. Não foi demonstrado caminho Data API. Ficam por validar as áreas e limitações indicadas nos documentos cumulativos.


## Execução de remediação e release — 2026-12-29 11:10 UTC

A pedido explícito do utilizador, foi iniciada a publicação em produção da main validada, sem reutilizar branches antigas. HEAD confirmado: `28e7902353cb076d221abf81188e816bd08e6072`; CI #8134 e Isolated E2E #3149 constam como success na recolha de 10:50 UTC. Comparação com o commit anteriormente servido (`fc6e60290024fc694e05e5988a19c3b0786f28f8`) confirmou main 5 commits à frente e 0 atrás. Deployment Vercel de produção criado para o SHA exato `28e7902353cb076d221abf81188e816bd08e6072`, ID `dpl_FrGD28BjC3P2Tnw9UTL9b6ByZCwP`, estado BUILDING na última observação. Não marcar F-012 resolvido até READY, alias barbers.silentra.me confirmado e smoke/runtime pós-deploy. Nenhuma alteração de código, migration, secret, dados ou permissões foi feita nesta execução. A auditoria permanece incompleta.


## Iteração de remediação — 2026-12-29 11:55 UTC

A nova execução começou pela leitura integral dos cinco documentos desta baseline. A main avançou desde a recolha anterior: HEAD atual `1fe55b770c654aeb8fde150f1ada8dd2e3a8a356` (merge PR #726). Foi criada a branch nova `security/remediate-open-findings-2026-12-29` diretamente desse SHA; sem checkout/reutilização de branches antigas. CI #8156 e Isolated E2E #3170 estão em execução; lint da CI passou e instalação de dependências terminou com sucesso. Deployment Vercel automático `dpl_BVkvXk62eq2CFVECYZnBqTeTJyw7` está BUILDING para o mesmo SHA. O deployment manual anterior `dpl_FrGD28BjC3P2Tnw9UTL9b6ByZCwP` terminou READY e recebeu alias barbers.silentra.me, mas é do SHA antigo `28e7902...` e não representa a main atual. Não declarar F-012 resolvido até o deployment do SHA atual ficar READY, receber alias customizado e passar smoke/runtime.

O aviso anterior `@tsparticles/engine@4.4.0: TypeError: w.detector is not a function` não impediu a instalação nem o build do deployment antigo (READY); a instalação de dependências na CI #8156 também terminou success, sem falha reportada. Não foi possível recuperar logs completos de build atuais para confirmar ausência do aviso; classificar como warning não bloqueante/não reproduzido na CI, não como defeito corrigido. Não alterar versão/dependência sem reprodução.

Nenhuma migration, SQL de escrita, DDL/DML, grant/policy, secret, configuração de produção, merge ou alteração de dados foi executada. F-009 continua bloqueado por autorização específica; F-003, F-002, F-005, F-006 e F-010 continuam sem evidência suficiente para fechar. Auditoria aberta.


## Iteration update — 2026-12-29T12:14:09.190Z

- Production is now running the current main SHA `1fe55b770c654aeb8fde150f1ada8dd2e3a8a356`; Vercel deployment `dpl_BVkvXk62eq2CFVECYZnBqTeTJyw7` is READY and the custom domain `barbers.silentra.me` is attached. Independent HTTP smoke checks returned 200 for `/` and `/api/maintenance-notice`.
- Draft remediation PR [#756](https://github.com/martimfm1/silentra-for-barbers/pull/756) is three commits ahead of main and contains: local Supabase OTP length aligned to the production eight-digit verifier, a strict eight-digit E2E assertion, and Sentry trace-consent filtering moved to the static lifecycle. CI run #8159 and isolated E2E run #3173 are pending/in progress. No merge or deployment of this PR has occurred.
- Production runtime logs show occasional maintenance lookup timeouts; the application falls back safely, and the public maintenance endpoint still returns 200. Supabase edge logs for the same query show 124 requests, zero non-2xx, p50 29.5 ms, p95 139.5 ms, max 677 ms; this suggests intermittent Vercel-to-Supabase request-path timeouts rather than a consistently slow database query.
- Supabase advisors currently report INFO-level findings only: 105 RLS-enabled tables without policies, 228 unindexed foreign keys, 218 unused indexes, and Auth's absolute connection cap. No blanket policy/index changes are authorized or justified by these advisories alone.
- `pg_net` 0.20.4 is installed; `net` schema usage and function EXECUTE privileges are granted to `anon` and `authenticated`, but repository `supabase/config.toml` exposes only `public` and `graphql_public`, and no database function source referencing `net.http_post/get/delete` was found. Live Data API schema configuration remains unverified; F-002 stays open.
- F-009 remains unresolved. The Vercel `SENTRY_AUTH_TOKEN` is integration-managed (`configurationId` present), type `encrypted`, and flagged `readable-secret`. The connected Sentry API exposes no token-creation action and the integration configuration reports no secret-rotation capability; no secret was read, replaced, deleted, or exposed. A manual Sentry token and Vercel secret replacement is still required.
- Sentry returned no unresolved issues in the last seven days. The production SDK warning about ignored `beforeSendTransaction` led to the remediation in PR #756; do not close this item until CI and deployed runtime confirm the warning is gone and consent filtering is effective.

The audit remains open; findings requiring database writes, permissions, secrets, branch protection, migration reconciliation, or workload validation are not closed by this iteration.


## Follow-up — 2026-12-29 12:20 UTC

- PR #756 CI run #8159 completed successfully across all 13 essential steps: lint, production build, design/accessibility, API/security, core regressions, production server and smoke test.
- Isolated E2E run #3173 has passed disposable Supabase startup, all 430 repository migrations, pgTAP waitlist/tenant/DST tests, local credential setup and Playwright installation. Application build is in progress; authenticated journeys have not run yet.
- Full migration inventory comparison: 430 SQL files in the exact main tree SHA `1fe55b770c654aeb8fde150f1ada8dd2e3a8a356`; 442 rows in Supabase migration history. 263 entries match both version and name; 165 share a name but have a different version; 14 DB rows have no exact filename name match; 2 repository files have no exact DB name match. Two of those appear to be naming variants of one another (manual booking auto-confirmation and production hardening); 12 DB history entries remain without an identifiable current repository file. Five migration names occur multiple times in DB history. The history table provides no SQL checksums, so exact content equivalence cannot be proven from this source.
- GitHub branch-protection GET endpoint returned 403 `Resource not accessible by integration`; F-010 remains unverified.
- No migration repair, migration application to production, database writes, policy/grant changes, merge or deployment of PR #756 occurred.


## Privilege follow-up — 2026-12-29 12:24 UTC

- The 105 public tables with RLS enabled and no policies have zero effective table privileges for both `anon` and `authenticated` across SELECT/INSERT/UPDATE/DELETE. This advisor item is currently a safe default-deny posture, not evidence of an exposure.
- pg_net privilege inspection: the `net` schema has PUBLIC USAGE; `net.http_post`, `net.http_get` and `net.http_delete` have default PUBLIC EXECUTE (NULL ACL). The extension catalog reports pg_net 0.20.4 under schema `extensions`, while the inspected HTTP functions are under `net`. Five active pg_cron jobs call `net.http_post`, all owned by `postgres`. The checked-in PostgREST schema list excludes `net`; live PostgREST configuration remains unavailable through SQL settings. No anon/authenticated direct grants were found on the three HTTP functions; the effective privilege derives from PUBLIC defaults.
- This is unnecessary broad SQL privilege, but no grant revocation was made. Before changing it, confirm live Data API schema exposure and retain the five postgres-owned cron jobs. Explicit approval for the exact privilege revocation is still required.



## Audit update — 2026-12-29 12:50 UTC

- PR #756 was superseded because its branch fell 8 commits behind main. Its CI and isolated E2E both passed, but those results do not validate the current base.
- A fresh branch derived from current main was created as `security/remediate-open-findings-2026-12-29-v2`; draft PR #758 contains the OTP and Sentry consent fixes. Fresh CI run #8171 and isolated E2E run #3176 are still in progress. Do not merge until both pass on the current PR head.
- The production alias `barbers.silentra.me` is READY on SHA `6d6e7e6717ec190f927eeac7ff342d258adbcc1c`. Main is 2 commits ahead; the only difference found is `scripts/qa/changelog.mjs`, so no runtime-code drift was identified in that comparison. PR #758 is not deployed.
- Production log review found 16,025 HTTP 200 edge requests (p95 origin 267 ms), 1,927 HTTP 201 (p95 27 ms), 153 HTTP 404 (p95 470 ms), and 2 HTTP 500 (p95 63.7 ms) in the 24-hour window. The 404s are predominantly Supabase Auth admin user lookups returning user_not_found; 22 Auth /user requests returned 403 for deleted-user/stale-session identities. This remains a diagnostic lead, not proof of a customer-facing outage.
- A confirmed account-deletion failure is documented as F-013 below. No production migration, SQL write, permission change, merge, or PR deployment was performed.


## Addendum 2026-12-29 13:27 UTC — integração e remediações em curso
- PR #758 foi integrado na `main` por squash no commit `842b8857adb30616041677c74bf0295e53aaba9f`. CI Essential e E2E autenticado em Supabase descartável passaram no HEAD exato. Inclui OTP local de 8 dígitos, correção de consentimento/redação Sentry e fix da asserção de changelog.
- A integração não equivale a deploy live: a última deployment de produção observada continua no SHA `6d6e7e6717ec190f927eeac7ff342d258adbcc1c`; confirmar novo deployment e smoke test antes de marcar qualquer runtime finding como resolvido.
- PR #760 (login/password session sync) e #761 (evitar Auth Admin lookups com IDs de perfis CRM órfãos) foram recriados a partir do novo HEAD e aguardam CI/E2E. Os PRs antigos #756 e #757 foram fechados como substituídos.
- PR #762 substitui #754: mantém Dependabot, Dependency Review, SECURITY.md e auditoria de dependências, sem workflow CodeQL avançado duplicado porque o setup default do GitHub está ativo. Dependency Review passou; CI ainda em execução. PR #754 foi fechado como substituído.
- PR #748 continua sem merge: inclui migrations de workspace Admin que exigem revisão específica e rollout controlado; não aplicar migrations/DDL na produção sem autorização explícita.
- PR #759 continua sem merge: CI falhou no contrato QA de faturação manual; a branch também adiciona validação de preço anual Stripe. Não integrar até alinhar a implementação com o fluxo manual pretendido e passar CI.
- F-013 (trigger na eliminação Auth), F-002 (privilégios pg_net) e F-003 (migration drift) continuam bloqueados por falta de autorização específica para DDL/grants/reconciliação de histórico em produção. F-009 continua bloqueado por limitações do conector para rotação do token; F-010 continua por verificar por falta de permissão de leitura da proteção da branch.
- F-006 recebe remediação de código em PR #761, ainda não validada. Mantém-se aberto até CI/E2E e nova medição/correlação de logs.


## Addendum 2026-12-29 13:32 UTC — segundo merge e PRs rebasados
- PR #762 foi integrado na `main` por squash no commit `a7e1c0c22ba2ced187dd8ecd0d90089590f12706`. Dependency Review e CI passaram. Inclui Dependabot, Dependency Review, SECURITY.md, remoção da exceção GHSA antiga e QA de auditoria sem allowlist de advisories ignorados. O workflow CodeQL avançado duplicado foi removido; o setup default do GitHub está ativo.
- PRs #760/#761 foram fechados porque ficaram divergidos após #762. Foram recriados a partir do novo HEAD como PR #764 (login/session sync) e #765 (Auth lookups órfãos). Ambos aguardam CI/E2E e Dependency Review.
- PR #748 e #759 foram convertidos para draft: #748 contém migrations ainda sem revisão/autorizações para rollout; #759 falhou QA de faturação manual e ainda contém alterações à validação de preço Stripe anual.
- PRs #754, #756 e #757 permanecem fechados como substituídos. PRs #758 e #762 estão merged.
- Vercel continua sem deployment observado para os merges recentes; último deployment de produção observado permanece no SHA `6d6e7e6717ec190f927eeac7ff342d258adbcc1c`. Não declarar runtime em produção.
- Nenhum finding foi fechado por estes merges. F-013, F-002 e F-003 continuam sem autorização para DDL/grants/reconciliação live; F-006 aguarda validação do PR #765 e nova evidência; F-009/F-010 continuam bloqueados.


## Addendum 2026-12-29 13:45 UTC — PRs de login e Auth integrados
- PR #764 (login/session sync) foi integrado por squash no commit `50362d54e5cc3bdfdab24e411a0f0669f492968c`. CI, E2E autenticado isolado e Dependency Review passaram no HEAD `37a0364fdbc51dfd9a970fe7f35443f7b7a71d47`.
- PR #765 (evitar Auth Admin lookups com IDs CRM órfãos) foi integrado por squash no commit `d6703650fa3c4d7ef0fdfe3d5dc1bc6787470f2e`. CI, E2E autenticado isolado e Dependency Review passaram no HEAD `448c2ca0aa6aa132fe938c5d363f6b3553182b31`.
- `main` atual: `d6703650fa3c4d7ef0fdfe3d5dc1bc6787470f2e`.
- Foi iniciada manualmente uma deployment Vercel target production para o SHA da main: `dpl_GHVVEQyphG8qTLQEzyH9wgGxNqgg`, URL `silentra-for-barbers-cn3of36t3-silentra-for-barbers.vercel.app`. Estado observado: BUILDING. Não atribuir ainda o alias `barbers.silentra.me` nem declarar live até READY e smoke test.
- Os quatro PRs #758/#762/#764/#765 estão merged. PR #748 e #759 permanecem draft e bloqueados pelos motivos anteriormente descritos.
- Nenhuma migration, DDL, DML, RLS/policy/grant, secret ou dado da DB live foi alterado. Findings F-013, F-002 e F-003 continuam dependentes de autorização específica; F-006 aguarda confirmação runtime após publicação.


## Execução — 2026-12-30 10:49 UTC

A baseline foi lida antes da recolha. Main confirmado em `d9bd0319129515bb2b909bc1881f30f3fb9a044e`; CI push #8488 e os dois checks de commit (Vercel Deployments e Vercel deployment) estão success. Deployment production `dpl_BKSa41vX6zAdRzkGUCiytfdGsfjb` está READY, contém exatamente esse SHA e tem o alias `barbers.silentra.me`. A tentativa de smoke HTTP/DNS nesta execução falhou por indisponibilidade de resolução DNS no ambiente de auditoria; não se inferiu indisponibilidade do serviço. F-012 passa a RESOLVIDO — A VALIDAR até smoke independente.

Supabase live continua ACTIVE_HEALTHY, PostgreSQL 17.12. Read-only catalog: 175 tabelas public, todas com RLS, zero sem RLS; migration history 442 linhas, versão máxima `20261229003000`; `sync_barbershop_details_to_shops()` continua SECURITY INVOKER e trigger presente; anon mantém USAGE no schema net e EXECUTE em três funções HTTP consultadas. Advisor: 105 RLS/no-policy, 228 FKs sem índice e 217 índices sem utilização (INFO). F-013 permanece confirmado. Ruleset ativo de main foi lido integralmente: apenas deletion e non_fast_forward, sem required reviews/status checks; branch protection API reporta enforcement off. F-010 passa a ABERTO/Média/confirmado. Sem writes, alterações de código, migrations, secrets, permissões, merge ou deploy nesta execução. Auditoria incompleta.


## Campanha de correção — 2026-12-30 13:55 UTC

Foi criada a branch nova `security/remediation-2026-12-30` diretamente do HEAD main `d9bd0319129515bb2b909bc1881f30f3fb9a044e`. PR draft #792: https://github.com/martimfm1/silentra-for-barbers/pull/792. A alteração cobre o fail-open da homepage para falhas inesperadas no lookup de manutenção e reforça o contrato QA. O PR aguarda CI e revisão; não foi feito merge ou deploy. Nenhuma operação de produção, migration, alteração de permissões ou secrets foi executada.


## Follow-up de validação — 2026-12-30 13:57 UTC

- Vercel Production deployment `dpl_BKSa41vX6zAdRzkGUCiytfdGsfjb` confirmado READY, branch `main`, SHA `d9bd0319129515bb2b909bc1881f30f3fb9a044e`; alias `barbers.silentra.me` associado. F-012 pode ser considerado resolvido quanto ao alinhamento SHA/deployment, mantendo smoke HTTP independente como limitação.
- Vercel runtime errors: nenhuma ocorrência agregada na janela de 24h consultada. Isto não prova ausência de falhas fora da janela nem valida por si só F-006/F-007/F-008.
- PR #792: Dependency Review passou; CI #52764407762 continua IN_PROGRESS no step Lint; build, QA, API/security, regressões e smoke ainda pendentes. Não marcar F-007 resolvido.
- O PR #792 continua draft e não foi merged/deployed. Nenhuma escrita em produção, alteração de permissions, secrets, migrations ou grants.


## Iteração de remediação — 2026-12-30 22:12 UTC

A baseline documental foi relida antes da nova iteração. HEAD de `main` confirmado: `1dd21d2156324abe3c56f3fadcc508acdecfb765`. A branch anterior `security/remediation-2026-12-30` / PR #792 ficou baseada no SHA antigo `d9bd0319129515bb2b909bc1881f30f3fb9a044e`; a CI #8498 terminou com falha no step Lint e Dependency Review passou. Não reutilizar essa branch/PR.

Foi criada `security/remediation-2026-12-30-main-1dd21d2` diretamente do HEAD atual e aberto PR draft #796: https://github.com/martimfm1/silentra-for-barbers/pull/796. A alteração aplica fail-open local na homepage para exceções inesperadas do lookup de manutenção e reforça o contrato QA. Head atual: `dc03f32c125403a84aadbb581d761f84a863e09b`. À recolha, ainda não havia CI/E2E/status checks associados ao head do PR #796; não declarar validado.

Nenhuma alteração de produção, migration, SQL de escrita, grants/policies, secret, permissões, merge ou deploy foi executada. F-013 continua sem autorização para migration/DDL; F-010 sem autorização para alterar ruleset. Auditoria e preparação de release permanecem incompletas.


### Estado CI — PR #796 — 2026-12-30 22:13 UTC

- Dependency Review #360: success.
- CI #8589: in progress; install dependencies passou, Lint em execução, restantes steps pendentes.
- Não existe ainda workflow Isolated authenticated E2E associado ao head consultado.
- Vercel Deployments status check: success (apenas check de integração/deployment; não prova produção READY nem publicação do alias).
- PR permanece draft e não merged. F-007 permanece EM CORREÇÃO.


## Iteração de correção e investigação — 2026-12-30 22:16 UTC

- CI #8589 do PR #796 falhou no Lint: regra `react-hooks/error-boundaries` proíbe construir JSX dentro de try/catch. O log foi consultado; falha localizada em `app/page.tsx` na renderização de `PlatformMaintenancePage`.
- Correção aplicada na mesma branch: o try/catch agora apenas lê estado e atribui variáveis; JSX é construído fora do bloco. QA reforçado para impedir JSX dentro do try/catch. Novo head `a22ba56efb9a1e09ab7ef5aaf30c3d152536c618`. Aguardar nova CI; ainda sem resultado para o novo head.
- F-013 read-only: definição da função confirma `SECURITY INVOKER`, owner `postgres`, `search_path=public`, e apenas UPDATE em `public.shops` usando `NEW`. Trigger é `AFTER INSERT OR UPDATE` em `public.barbershops`, não DELETE. Authenticated tem privilégio UPDATE na tabela shops; anon não. Policies de shops restringem UPDATE a owner/admin do tenant e exigem MFA. A hipótese anterior sobre eliminação de Auth não é sustentada por este trigger.
- F-013 permanece aberto para revisão da semântica de RLS/trigger e teste de comportamento; não há evidência suficiente para propor SECURITY DEFINER como correção. Nenhuma migration/DDL foi criada ou aplicada.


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

 
## Execução read-only — continuação de 2026-12-30

- HEAD de `main` confirmado: `2743698353c07042589977b78dcdbd9c51ec0f6d`.
- **F-002 reavaliado à luz da documentação oficial atual da Supabase.** Os grants PUBLIC/anon/authenticated observados em `net` são comportamento padrão da extensão/Supabase e não demonstram por si só exposição de dados. A Supabase documenta que `net` não é exposto pela Data API por defeito, que `anon` e `authenticated` são NOLOGIN e que os grants são propriedade de `supabase_admin`; revogações executadas como `postgres` não têm efeito. O worker está configurado com `pg_net.username=postgres`; os cinco cron jobs conhecidos também executam como postgres. A configuração versionada expõe apenas `public` e `graphql_public`. A configuração efetiva da Data API em produção não pôde ser consultada diretamente. **Não propor nem executar REVOKE/GRANT**: a correção passa por manter `net` fora dos schemas expostos e limitar logins de base de dados a roles confiáveis. F-002 fica em investigação de risco residual, sem exploração demonstrada; esta avaliação substitui a severidade alta condicional registada na recolha anterior.
- **Novo F-014 — possível bypass do requisito MFA no RPC do Horário Especial.** `public.set_special_hour_requests_enabled(uuid,boolean)` é SECURITY DEFINER, owner postgres, EXECUTE para authenticated, e apenas valida auth.uid(), pertença ao tenant e role owner/admin. Não chama `private.current_session_meets_mfa_assurance()`. Como postgres tem BYPASSRLS, a operação contorna a policy restritiva MFA de `barbershops`. Advisor Supabase assinala a função. Classificação provisória Média; falta teste runtime com utilizador que tenha fator MFA verificado e sessão AAL1/AAL2.
- **F-003 atualizado:** `main` contém 442 ficheiros SQL; o ledger live tem 451 entradas. 274 versões correspondem exatamente ao timestamp do ficheiro; 167 entradas têm nome correspondente mas versão diferente; 11 entradas não têm ficheiro com o mesmo nome. Um ficheiro local aparenta corresponder a uma entrada live com nome histórico diferente. Esta contagem é um mapa de reconciliação, não prova de 11 migrations perdidas; comparar conteúdo e proveniência individualmente. Sem repair ou DDL.
- **F-010:** ruleset ativo 17378179 para a branch default contém apenas regras `deletion` e `non_fast_forward`. Não exige PR, aprovação ou checks obrigatórios. A leitura da proteção clássica continua bloqueada por HTTP 403; não excluir regras fora do ruleset consultado.
- **F-007 / PR #796:** continua draft/open, head `4cd04485e56655821fcbbf5a4ff7366dfe26bd1e`, base SHA `1dd21d2156324abe3c56f3fadcc508acdecfb765`, enquanto main avançou para `2743698353c07042589977b78dcdbd9c51ec0f6d`. CI #8594, CodeQL e Dependency Review passaram; Supabase Preview foi skipped e não foi identificada execução E2E autenticada. PR ficou desatualizado face à main; não rebasear nem fazer merge sem autorização.
- Nenhuma migration, SQL de escrita, DDL, alteração de ACL/grants/policies, secret, ruleset, merge ou deploy foi executado. Auditoria permanece incompleta.

 
## Continuação — 2026-12-30 (reconciliação e PR #799)

- HEAD main confirmado: `87128fcef4d4c8816496c3f3f7128262abf00046`.
- **F-003, comparação refinada:** 442 ficheiros de migrations em main e 451 entradas no ledger live. 274 versões correspondem exatamente ao timestamp do ficheiro; 167 entradas têm o mesmo nome lógico mas versão diferente; 10 entradas não têm ficheiro com o mesmo nome lógico nem timestamp local. Este mapa corrige a contagem preliminar anterior e não equivale a 10 migrations perdidas.
- As duas migrations live de 20261109 (manual booking / phone normalization) têm conteúdo funcional absorvido pela sequência rastreada atual: `20261109123000_manual_booking_auto_confirmation.sql` e, posteriormente, `20261206203000_enterprise_location_booking_foundation.sql`, cuja versão de `create_booking_atomic` usa normalização de dígitos `[^0-9]`, também presente na função live. A correspondência de histórico/versão permanece divergente.
- As entradas live `20261228000234`, `20261228000535`, `20261228001409` e `20261228001739` têm resultado final representado pela migration rastreada `20261228025702_reconcile_production_rpc_hardening.sql`: search_path vazio nas funções reconciliadas, limite de seats em convites Enterprise e sincronização de profissionais na aceitação de convites. Isto é convergência do estado final, não recuperação dos ficheiros históricos originais.
- As entradas pg_net `20261228002231` e `20261228002247` não devem ser reintroduzidas: a reavaliação F-002 documenta que os grants pertencem ao plano de gestão `supabase_admin` e que revogações por postgres não são uma correção válida. Preservar os registos históricos como divergência.
- As migrations live `20261228024214` e `20261228024239` continuam sem equivalente exato em main. A main contém policies tenant canónicas para professionals/services (`20260812170000_database_rls_canonicalization.sql`) e guards RESTRICTIVE por permissões de módulo (`20261203170000_harden_storage_and_module_write_permissions.sql`), além do guard MFA (`20261202211956_enforce_mfa_assurance_for_authenticated_rls.sql`). Em produção estão presentes as permissive policies tenant antigas com nomes `Permitir ...`, combinadas com os guards RESTRICTIVE. A proteção restritiva está confirmada; a equivalência semântica exata dos modelos permissivos não está provada. F-003 fica aberto para comparar helpers, condições e resultados práticos antes de qualquer reconciliação.
- **F-007 / PR #799:** nova branch `security/remediation-2026-12-30-main-87128-f007` criada diretamente do SHA main acima. PR draft #799: https://github.com/martimfm1/silentra-for-barbers/pull/799; head `5c14f6fcd48d08803b8a2b1719a30ad6bc60e8d5`. CodeQL, Dependency Review, Analyze JS/TS e Analyze Actions passaram; Essential CI permanecia IN_PROGRESS na última leitura. Supabase Preview foi SKIPPED. Sem merge/deploy. PR #796 permanece obsoleto e não foi reutilizado.
- Vercel deployment main `dpl_2P14MZ9DqQjWTnXazzVNgNp1VPug` ficou READY para SHA `87128f...` e tem alias `barbers.silentra.me`. É a main atual, não inclui o PR #799, portanto não fecha F-007.
- Nenhuma migration, DDL, SQL de escrita, grants/policies, secret, ruleset, merge ou deploy foi executado nesta iteração.


## Execução adicional — 2026-12-30 (PR #799 / F-003 / F-002)

A branch de auditoria foi relida antes desta continuação. Main continua em 87128fcef4d4c8816496c3f3f7128262abf00046; a baseline documental continua em beace75afa9b11adeb5402f3a6d31b2c7c4c463e.

- PR draft #799: o primeiro Essential CI falhou num contrato QA desatualizado, não na correção F-007. O serviço de definições usa a view tenant-scoped barbershop_dashboard_settings, não a tabela base barbershops. O contrato foi atualizado para verificar a view, a seleção explícita de colunas, o isolamento por utilizador/tenant, MFA e permissões.
- Novo head do PR: dd3c0aab1fde34d85b927b3ecff8b61f43b6211d. No último estado consultado, Essential CI continuava em execução no build de produção; setup, instalação e lint passaram. CodeQL, Dependency Review, Analyze JS/TS e Analyze Actions passaram. Supabase Preview foi skipped porque preview branches estão desativadas.
- F-003: nova leitura read-only confirmou que o helper live antigo e a implementação rastreada atual obtêm o tenant através de users.id = auth.uid(); users.id é chave primária. As permissive tenant policies live de services/professionals coexistem com guards RESTRICTIVE de permissões de módulo e MFA. A equivalência funcional é suportada ao nível do predicado, mas a divergência histórica, o helper current_barbershop_id() com search_path=public na cadeia e a ausência de teste descartável completo mantêm o finding aberto.
- F-002: current_setting('pgrst.db_schemas', true) e current_setting('pgrst.db_extra_search_path', true) devolveram NULL nesta sessão; isto não confirma a configuração efetiva da Data API. Não executar REVOKE/GRANT sobre pg_net.
- Produção Vercel continua READY no SHA main 87128f..., com alias barbers.silentra.me. Não inclui o PR #799. O smoke HTTP independente não foi confirmado.
- Sem merge, deploy, migration, SQL de escrita, DDL/DML, grants/policies, secrets ou alterações de ruleset. Auditoria e release não concluídas.


## Resultado final do CI — PR #799 — 2026-12-30

- Essential CI no head dd3c0aab1fde34d85b927b3ecff8b61f43b6211d terminou SUCCESS. Build production, lint, contratos design/UX/acessibilidade, API/segurança, regressões de produto/billing/Admin e smoke local passaram.
- A auditoria API verificou 293 route handlers; a auditoria estática de segurança verificou 1472 ficheiros; os 169 contratos de produto e 43 checks de pagamentos manuais passaram.
- Smoke no servidor Next local da CI verificou 17/17 rotas. A homepage, login, planos, páginas públicas e health passaram; rotas de dashboard redirecionaram para login. O endpoint /api/health/database devolveu 503 com URL/chave Supabase placeholders da CI, pelo que isto não valida conectividade à base de dados real nem produção.
- O build CI emitiu avisos Sentry sem auth token, indicando que esta execução não criou release nem enviou source maps. Isto não prova o estado da configuração Sentry no deployment de produção; F-009 permanece em aberto.
- CodeQL, Dependency Review, Analyze JS/TS e Analyze Actions SUCCESS. Supabase Preview SKIPPED.
- PR #799 continua open/draft/unmerged. Sem merge, deploy, migration, SQL de escrita, DDL, grants/policies, secrets ou alteração de ruleset. F-007 permanece EM VALIDAÇÃO até smoke/runtime independente de produção e integração autorizada.


## Evidência adicional de runtime e workload — 2026-12-30

- Sentry, projeto silentra-for-barbers: zero issues unresolved com level:error nos últimos 7 dias. Quatro grupos de erro no total foram encontrados e todos estão resolved.
- O erro de checkout SILENTRA-FOR-BARBERS-S ocorreu duas vezes às 03:36 UTC em 30-12-2026, depois do release 6571051d4b35036bc5c77b4551fca518b60d332f. A causa foi chamar applyPromotionCode sem a sessão permitir códigos; o UI antigo não ocultava o campo. O commit 9ba953c46d073032652c61da27955b9367ecdb0d, às 03:42:59 UTC, introduziu a ocultação do controlo quando a sessão não permite promoções. O código atual confirma o estado vindo da sessão Stripe; o issue está resolvido.
- Outros issues resolvidos: insertBefore em /agendadovictor (uma ocorrência em 28-12); hydration na homepage (seis ocorrências, última em 24-12); downtime monitor (uma ocorrência em 24-12). Sem prova de recorrência atual.
- Vercel get_runtime_errors não encontrou erros nas últimas 24h; get_runtime_logs também não encontrou logs error/fatal nos últimos 30m. A retenção de runtime logs do plano Hobby não permite consultar mais de uma hora de logs individuais.
- Logs Supabase das últimas 24h: nenhuma resposta 5xx nas fontes edge_logs, postgrest_logs, auth_logs e storage_logs; nenhuma mensagem com "error" nas fontes postgres_logs, workflow_run_logs, auth_logs, storage_logs e postgrest_logs. Âmbito limitado às fontes consultadas.
- F-005: pg_stat_statements foi reiniciado em 2026-12-15 00:51 UTC. Contadores desde então incluem global maintenance scheduler 22.966 chamadas (média 11,20 ms), expiry MB WAY 4.596 (47,61 ms), automatic booking completion 2.298 (50,61 ms), e get_platform_admin_reports 59 (462,59 ms). Os crons observados executam a cada 1m, 5m e 10m, respetivamente. Counters não são uma amostra isolada de uma hora e não justificam isoladamente alterações a índices.
- Auditoria permanece aberta: os findings de indexação precisam de plans/workload por tabela, e F-006 precisa de observação contínua de performance/latência e validação runtime mais ampla.


## Estado atualizado — main, produção, PRs e cobertura FK — 2026-12-31

### Main e produção
- Main atual: `1485d4a81eb9646d74bf601390069236affa52b9` (merge do PR #798, separação dos fluxos de autenticação customer/professional).
- Deployment Vercel `dpl_5eTiozmVftPZpSG1P4ZnyQHtuAbB`: READY, target production, commit `1485d4a...`, alias `barbers.silentra.me` associado.
- Smoke HTTP real através do domínio de produção: `/` 200 HTML; `/login` 200 HTML; `/api/health` 200 JSON healthy; `/api/health/database` 200 JSON healthy.
- O build de produção confirmou source maps upload com sucesso no Sentry para Node.js e Edge.
- O smoke confirma disponibilidade básica da homepage, login e ligação de saúde à DB, mas não simula uma falha inesperada do control plane de manutenção; F-007 não fecha apenas com esta verificação.

### Pull requests de segurança
- PR #799 (F-007), branch head `cb7980beac76b7fe2685d0616c2ac2cda01517e1`, base main `1485d4a...`, open/draft/unmerged/mergeable. Rebase/transplante preservou as novas asserções de RLS da main e acrescentou a correção fail-open e contratos. CodeQL, Dependency Review, Analyze Actions e Analyze JS/TS success; Essential CI em curso na última consulta; Supabase Preview skipped.
- PR #800 (F-008), head `4ff88094be5271ecca7cac6fba27e906ca71346d`, base `1485d4a...`, open/draft/unmerged/mergeable. Essential CI, CodeQL, Dependency Review e Analyze Actions/JS-TS success; Supabase Preview skipped. Workflow E2E autenticado em Supabase local descartável: stack arrancou, todas as migrations aplicadas e pgTAP passou; build da app em curso. O teste de duplicados de perfil ainda não foi executado no último estado consultado.
- PRs não integrados; sem deploy manual ou alterações à DB live.

### F-005 — recontagem de cobertura de índices FK
Consulta read-only por leading columns dos índices nas 447 foreign keys públicas:
- 233 FKs sem índice com prefixo esquerdo estritamente igual à ordem das colunas FK.
- 224 FKs sem índice cujo conjunto das leading key columns cobre todas as colunas FK em qualquer ordem.
- 107 tabelas têm pelo menos uma FK sem cobertura por este critério.
- Maior tabela nesse conjunto: 496 kB; nenhuma >1 MB e nenhuma com >10.000 linhas estimadas. Não há base para adicionar índices em massa; manter análise por query plan e crescimento.
- Os números diferem do inventário anterior de 228 devido ao critério/estado da consulta; não misturar contagens sem metodologia. Nenhum índice foi criado/removido.


## Revalidação final dos PRs — 2026-12-31

- PR #799, head cb7980beac76b7fe2685d0616c2ac2cda01517e1: todos os checks obrigatórios observados concluíram SUCCESS — Essential CI, CodeQL, Dependency Review, Analyze Actions e Analyze JS/TS. Supabase Preview foi SKIPPED por configuração de branches Preview desativada. PR open/draft/unmerged/mergeable.
- PR #800, head 4ff88094be5271ecca7cac6fba27e906ca71346d: Essential CI, CodeQL, Dependency Review, Analyze Actions e Analyze JS/TS SUCCESS; Supabase Preview SKIPPED. Isolated authenticated E2E continua IN_PROGRESS. Supabase local arrancou, todas as migrations aplicadas e pgTAP passou; build da aplicação contra a DB local permanece IN_PROGRESS. O percurso browser e o caso duplicate-profile não foram executados ainda.


## F-005 — plano de consulta e índice de logs — 2026-12-31

A função `get_platform_admin_reports(30)` tem 59 chamadas acumuladas e média de 462,59 ms. A função faz contagens agregadas em várias tabelas; entre as fontes observadas, `platform_api_logs` é a única claramente maior (28 MB, ~75.565 linhas estimadas). As tabelas adjacentes do relatório observadas estão abaixo de 1 MB.

Planos read-only:
- Contagem por `created_at >= v_start`: Index Scan em `platform_api_logs_created_at_idx`, custo estimado total 1366,01.
- Contagem de 5xx com `created_at >= v_start AND status_code >= 500`: Index Only Scan em `platform_api_logs_status_created_at_idx`, custo estimado total 8,78.
- Índice `platform_api_logs_route_created_at_idx` (7.776 kB) apresenta `idx_scan=0` na leitura atual. Não remover com base nesta única observação; confirmar janela de reset, outras workloads e utilização externa antes de qualquer proposta.
- `platform_api_logs_pkey` também mostra zero scans no contador consultado, reforçando que contadores isolados não são motivo para DROP.
- Sem CREATE/DROP INDEX, EXPLAIN ANALYZE ou escrita em produção.


## F-013 — cadeia de trigger confirmada em produção — 2026-12-31

A leitura do catálogo live confirmou a sequência:
1. `public.barbershops.created_by` referencia `auth.users(id)` com `ON DELETE SET NULL`.
2. Eliminar a identidade Auth provoca um UPDATE à linha `public.barbershops` para limpar `created_by`.
3. O trigger live `trigger_sync_barbershop_details` é `AFTER INSERT OR UPDATE` em `public.barbershops`; não é um trigger direto em `auth.users`.
4. O trigger chama `public.sync_barbershop_details_to_shops()`, que faz UPDATE a `public.shops` com os campos do novo registo.
5. A função é propriedade de postgres mas `SECURITY INVOKER=false` (não SECURITY DEFINER), com search_path public. `public.shops` tem RLS enabled, e o role `supabase_auth_admin` não tem UPDATE em `public.shops` nem em `public.barbershops`.
6. Os dois erros Auth 500 já documentados referem permission denied on table shops, SQLSTATE 42501.

A cadeia explica o erro sem executar DELETE. A correção proposta continua DDL/migration e está bloqueada pela autorização explícita; nenhuma alteração feita.


## Resultado E2E F-008 e diagnóstico de cleanup — 2026-12-31

### PR #800 / execução E2E inicial
- Workflow `52866149393`, job `163659792639`, terminou SUCCESS; stack Supabase local descartada com sucesso.
- Journeys de onboarding/convites/booking/tenant isolation, MFA TOTP AAL1/AAL2/PostgREST e Silentra Admin passaram.
- O log confirma explicitamente: `PASS Duplicate profile emails return an explicit ambiguous state and HTTP 409 without provisioning or selecting either profile.`
- `PLATFORM_ADMIN_E2E_RESULT` contém 18 cenários aprovados, incluindo duplicate-profile; limpeza do tenant sintético por verified purge foi concluída.
- Separadamente, no fim de `booking-tenant-isolation.mjs`, surgiu uma única mensagem `E2E cleanup failed for synthetic Auth user (Database error deleting user)`. Não há label/código no log antigo e não é possível determinar qual das sete identidades sintéticas falhou. Não atribuir ao F-013 sem evidência; a stack local foi parada e descartada.

### Diagnóstico do aviso
- PR #800 avançou para head `b8548fd79f383f16e536401e788e1175fb111f51`, adicionando mapa id→etiqueta sintética e logging do label + code/status/name + mensagem, sem registar UUID ou email.
- PR permanece open/draft/unmerged/mergeable, base main `1485d4a...`.
- Nova execução `52867877399` está IN_PROGRESS na inicialização da Supabase descartável; instalação/configuração passaram, o passo Start disposable local Supabase continua em curso. Logs ainda não disponíveis.
- Check runs do novo head: CodeQL SUCCESS, Analyze JS/TS SUCCESS, Analyze Actions SUCCESS, Dependency Review SUCCESS; Essential CI e isolated E2E IN_PROGRESS; Supabase Preview SKIPPED.

### Supabase Advisor
- Security Advisor severity warning: um único finding, `authenticated_security_definer_function_executable`, correspondente a `public.set_special_hour_requests_enabled(uuid,boolean)` (F-014).
- Performance Advisor warning: zero findings.
- Health Advisor warning: zero findings.
- Isto confirma a localização do F-014, não a sua correção. Sem DDL ou ACL changes.


## Execução — 2026-12-31 10:48 UTC

A revisão voltou a começar pela baseline documental e foi executada contra os refs atuais. HEAD de `main`: `cc6d4fbc31cd7057fc10cfb107b01cc796864a1a`. HEAD documental antes desta atualização: `7a97a01ac157e0f87e60512612213f0cf9712875`.

- Vercel: deployment de produção `dpl_5S9vF8Wkf5DNrwfTqTDqJmhdGVsn` READY, para o SHA atual de main, com alias `barbers.silentra.me`.
- Supabase: projeto ACTIVE_HEALTHY, PostgreSQL 17.12.0.002. Consulta SQL read-only observou 176 tabelas públicas com RLS, roles `anon`/`authenticated` sem LOGIN e um único SECURITY DEFINER público executável por authenticated: `set_special_hour_requests_enabled` (F-014). Advisor mantém um warning de segurança F-014; 106 tabelas RLS-sem-policy são notices informativos; 233 FKs sem índice de cobertura são notices de performance.
- Logs Supabase 24h: 0 respostas 5xx nas fontes edge, PostgREST, Auth e Storage consultadas.
- PR #799 / F-007: Essential CI #8635 SUCCESS; PR continua draft/open/unmerged e baseado em main anterior. Não há validação de falha do control plane em produção.
- PR #800 / F-008: Isolated authenticated E2E #3441 SUCCESS; migrations locais, pgTAP, build, browser journeys, MFA e 18 cenários Silentra Admin passaram. O log ainda regista falha de cleanup Auth da identidade sintética `customer-portal` (HTTP 500 genérico); a stack local foi destruída. Causa não atribuída e não associada a F-013.
- Novo F-015: workflow agendado Support Email Retry Cron falhou porque `CRON_SECRET` chegou vazio ao job; o worker nem chegou a ser chamado. Não foi lido nem alterado qualquer secret. F-015 permanece bloqueado até configuração/validação autorizada.
- F-002, F-003, F-005, F-006, F-009, F-010, F-013 e F-014 continuam pendentes nos termos dos findings.

Nenhuma migration, SQL de escrita, DDL, alteração de grants/policies, secret/configuração, ruleset, merge ou deploy foi executado. A auditoria permanece incompleta.


## Execução — 2027-01-01 10:49 UTC

Nova revisão iniciada pela leitura dos cinco documentos obrigatórios desta branch. Foram consultados o estado atual do GitHub, o deployment de produção Vercel, o projeto Supabase e documentação oficial atual. Nenhuma correção, alteração de código, secret, configuração, permissionamento, migration, merge ou deploy foi executado.

- Último commit observado no histórico de main: `8e39ab26375d4a5769ca969c17950eee8f8894a5` (01/01/2027 01:39:46 UTC); CI push associado SUCCESS.
- Deployment Vercel de produção atual READY, mas no commit `ab5085edab777537dd28006d80c04b91735eca5b`, anterior ao HEAD observado de main. F-012 reaberto como ABERTO: existe novamente divergência main/produção. Não foi feito deploy.
- F-015: nova execução agendada do Support Email Retry Cron, run `53084963700`, job `164383115821`, terminou SUCCESS em 01/01/2027 03:54 UTC. O worker devolveu resposta JSON `ok:true`, sem erros; nenhum valor de secret foi consultado. F-015 passa a RESOLVIDO após a validação de execução agendada em produção, mantendo observação operacional.
- Supabase ACTIVE_HEALTHY, PostgreSQL 17.12.0.002. 178 tabelas públicas com RLS. Os roles anon/authenticated continuam NOLOGIN. pg_net 0.20.4 está em extensions. A única função SECURITY DEFINER pública com EXECUTE para authenticated continua `set_special_hour_requests_enabled`, com `search_path=public`; Security Advisor apresenta um warning correspondente e 108 notices informativos RLS-sem-policy.
- Histórico Supabase: 456 migrations. Não foi feita comparação integral por conteúdo/checksum com os ficheiros da main; F-003 continua ABERTO.
- `supabase/config.toml` da main expõe apenas `public` e `graphql_public`; isto é evidência da configuração versionada, não confirmação da configuração efetiva PostgREST em produção. F-002 continua EM INVESTIGAÇÃO.
- F-014 permanece ABERTO e confirmado. F-005/F-006 e áreas críticas por verificar mantêm-se sem conclusão adicional.
- A documentação Supabase atual sobre pg_net afirma que o schema não é exposto pela Data API por omissão e que anon/authenticated são NOLOGIN; isto reduz o risco condicional, mas não substitui a confirmação da configuração efetiva do projeto.

Estado global: auditoria NÃO concluída.

### Adenda de verificação de secrets — 2027-01-01 10:52 UTC

A leitura de metadados Vercel foi feita com `decrypt=false`; nenhum valor de secret foi lido ou exposto. F-009 continua confirmado: `SENTRY_AUTH_TOKEN` está como tipo encrypted, mas a metadata de segurança ainda assinala `readable-secret`, para Production e Preview. Mantém-se bloqueado para autorização de rotação/configuração. `CRON_SECRET` em Vercel aparece como sensitive/secret, sem securityIssues, para Production e Preview; a execução agendada GitHub Actions bem-sucedida confirma que o workflow conseguiu invocar o worker.

## Execução — 2027-01-02 10:11 UTC

Releitura integral dos cinco documentos autoritativos concluída antes das verificações. Main atual confirmado em `ff5429b5e336acc762ed692234560128b01f8ffd`; o commit inclui o PR #832 e foi criado em 2027-01-02 10:09:03 UTC. O deployment Vercel production READY continua no SHA `7d8ad315e4ca873a5b7bc0655254806ac657a1a7`, seis commits atrás de main. CI #8816 e E2E isolado #3577 do SHA atual estavam `in_progress`; não foram considerados aprovados.

Supabase ACTIVE_HEALTHY, PostgreSQL 17.12.0.002. Security Advisor: 1 warning `authenticated_security_definer_function_executable` (F-014) e 109 notices informativos `rls_enabled_no_policy`. Query read-only: 179 tabelas públicas com RLS, 109 sem policies. Ledger: 462 migrations, última versão `20270102100000`; main contém 453 ficheiros SQL de migrations. F-003 mantém diferença de nove registos, sem inferir quais estão ausentes/renomeados sem reconciliação por conteúdo.

F-013: catálogo live confirma que as quatro funções de sincronização barbershop→shops passaram a SECURITY DEFINER, `search_path=public, pg_temp`, sem EXECUTE para authenticated/anon/supabase_auth_admin. Isto corresponde à alteração corretiva já registada no ledger, mas falta validação independente do fluxo real de eliminação; estado atualizado para RESOLVIDO — A VALIDAR, não RESOLVIDO.

F-009 revalidado por metadados Vercel com decrypt=false: `SENTRY_AUTH_TOKEN` continua `encrypted` com `readable-secret` em Production/Preview; `CRON_SECRET` continua sensitive/secret sem warnings. Nenhum valor foi consultado. F-012 mantém-se ABERTO: deployment está seis commits atrás de main. O ruleset/API de branch indica proteção clássica desativada e checks enforcement off (F-010).

Revisão estática limitada das novas rotas de email: endpoint de publicação exige `requirePlatformAdmin` e same-origin no POST; endpoint de email de contacto valida utilizador, role owner/admin, body limitado e atualiza apenas a barbearia do perfil. Não foram executados testes runtime/CSRF nem chamadas de publicação ao Resend. Não foi criado branch de código porque não houve trabalho de correção autorizado; apenas a branch documental foi atualizada.

Nenhuma migration, SQL de escrita, DDL, grants/policies, secret, configuração, deploy, merge ou alteração de permissões foi executada. Auditoria permanece incompleta.
