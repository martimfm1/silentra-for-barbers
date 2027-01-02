# Plano de correção e validação

**Baseline:** 2026-12-28  
**Estado:** planeamento; nenhuma correção de produção autorizada por este documento.

## Princípios

- Começar sempre na `main` atual e criar uma branch nova por conjunto coerente de alterações.
- Não fazer cherry-pick ou reutilizar branches antigas como base.
- Rever o código atual antes de alterar qualquer implementação.
- Separar correções de código, migrations e alterações de configuração.
- Nunca aplicar SQL/migrations/grants/policies em produção sem autorização explícita e específica.
- Não fazer merge ou deploy sem autorização explícita.
- Exigir CI verde e testes funcionais de segurança antes de propor merge.
- Validar comportamento real, não apenas estrutura estática.

## Sequência proposta

### Fase 1 — Revalidar baseline
1. Confirmar SHA de `main`.
2. Recolher novamente grants, RLS, funções e pg_net em modo read-only.
3. Reconciliar migrations por versão, nome e conteúdo.
4. Reexecutar contratos de segurança, pgTAP e E2E relevantes.
5. Atualizar [FINDINGS.md](./FINDINGS.md) e [EVIDENCE.md](./EVIDENCE.md).

**Critério de saída:** todos os findings com evidência atual e severidade justificada.

### Fase 2 — Corrigir leitura pública de serviços (F-001)
1. Reproduzir o erro anon em ambiente seguro.
2. Desenhar helper/view mínima que valide shop público/ativo, serviço ativo e localização elegível para booking.
3. Evitar grants amplos de SELECT em locations/location_services.
4. Rever SECURITY DEFINER, search_path, owner, EXECUTE e exposição RPC, se aplicável.
5. Testar anon, authenticated e owner, incluindo shops privados/inativos e tenants cruzados.

**Critério de saída:** booking público funcional sem acesso indevido a serviços/localizações privadas.

### Fase 3 — Corrigir privilégios pg_net (F-002)
1. Confirmar schemas expostos pela Data API e consumidores legítimos.
2. Confirmar o owner da extensão e default privileges aplicáveis.
3. Preparar migration posterior à reinstalação que revogue USAGE/EXECUTE excessivos.
4. Preservar explicitamente os roles de sistema/consumidores legítimos necessários.
5. Testar que anon/authenticated não invocam funções HTTP e que jobs autorizados continuam a funcionar.

**Critério de saída:** privilégios mínimos persistentes após instalação/upgrade e consumidores legítimos operacionais.

### Fase 4 — Reconciliar migrations (F-003)
1. Exportar inventário read-only do histórico de produção.
2. Comparar versão, nome, checksum/conteúdo e ficheiros da main.
3. Identificar duplicados, renomeações e migrations executadas manualmente.
4. Criar plano de reconciliação sem reescrever histórico aplicado.
5. Validar numa cópia/branch de preview antes de qualquer operação de produção.

**Critério de saída:** divergências explicadas e plano reproduzível, sem migrations destrutivas ou ambiguidades.

### Fase 5 — Reparar contratos de testes (F-004)
1. Reproduzir falhas na main atual.
2. Atualizar assertions para inspecionar implementação real e wrappers públicos.
3. Acrescentar testes comportamentais por role/tenant.
4. Exigir pgTAP, CI e E2E relevantes verdes.

**Critério de saída:** testes refletem arquitetura real e detetam regressões de autorização.

### Fase 6 — Performance (F-005/F-006)
1. Recolher workload e planos de execução atuais.
2. Priorizar endpoints com volume e 5xx.
3. Propor índices com benefício demonstrado e custo estimado.
4. Não remover índices apenas por estarem marcados como unused.
5. Validar latência, erros e regressões após alterações em ambiente seguro.

**Critério de saída:** melhoria medida sem regressões de integridade ou performance.

### Fase 7 — Áreas ainda não verificadas
Executar campanhas separadas para Storage, Auth/MFA, IDOR/rotas, webhooks/billing, backups/PITR, GitHub security e observabilidade. Cada campanha deve criar evidência específica antes de emitir conclusões.

## Gates para produção

Nenhuma ação em produção é permitida apenas por constar neste plano. Para cada alteração, obter autorização específica que identifique:
- migration/configuração/ação exata;
- ambiente de destino;
- impacto esperado e plano de rollback;
- testes realizados e resultado;
- janela/condições de execução.

## Critérios finais de conclusão

A auditoria só pode ser encerrada quando:
- todos os findings confirmados estiverem resolvidos ou formalmente aceites;
- áreas críticas não verificadas tiverem sido testadas ou explicitamente registadas como bloqueadas;
- migrations e grants estiverem reconciliados;
- CI, testes de autorização e fluxos E2E relevantes passarem;
- produção estiver a executar a versão validada;
- existir evidência pós-deploy e plano de rollback documentado.


## Prioridades após revalidação — 2026-12-28

1. **F-001:** corrigir a leitura pública de serviços com helper/view mínima e privilégios restritos; testar anon e isolamento de shops/localizações privadas. A implementação ainda não foi autorizada.
2. **F-002:** obter configuração efetiva de schemas expostos e mapear consumidores legítimos de pg_net; só depois preparar hardening pós-reinstalação e default privileges. A alteração em produção continua bloqueada.
3. **F-003:** gerar inventário completo dos ficheiros de migration da main atual e compará-lo com as 427 entradas de produção por versão, nome e checksum/conteúdo; resolver divergências de versões duplicadas sem reescrever histórico aplicado.
4. **F-004:** reproduzir na main atual as falhas pgTAP vistas em PR #730 e o erro de replay visto em PR #729, distinguindo regressão de branch de falha real da main. Não usar essas branches como base de implementação.
5. **F-005/F-006:** atualizar workload, métricas e planos de execução antes de qualquer proposta de índice ou otimização.
6. Continuar campanhas independentes para Storage, Auth/MFA, IDOR/rotas, webhooks/billing, backups/PITR e GitHub security settings.

**Estado dos PRs antigos:** #729 e #730 estão baseados num SHA anterior ao HEAD atual de main. Não os reutilizar nem fazer merge como parte desta campanha sem nova revisão completa e autorização explícita.


## Atualização — 2026-12-28 10:12 UTC

- **F-001:** continua confirmado estruturalmente. Corrigir apenas com helper/view mínima e privilégio cuidadosamente delimitado; testar anon e isolamento por tenant/localização. Não conceder SELECT amplo em locations/location_services.
- **F-002:** não executar REVOKE genérico em net. A KB Supabase indica que pg_net é owned por supabase_admin e os grants não são revogáveis pelo role postgres. Obter confirmação da configuração Data API efetiva via Management API e mapear consumidores. Se net não estiver exposto e os roles forem NOLOGIN, manter como default de plataforma/documentar; não tentar alterar privilégios sem mecanismo suportado.
- **F-003:** obter inventário completo de migrations e checksums da main e comparar com 427 registos de produção. Resolver divergências com plano explícito; não reescrever histórico.
- **F-004:** RESOLVIDO na main atual com CI/E2E e 102 testes pgTAP aprovados.
- **F-005:** manter sem alterações até análise de workload, EXPLAIN/BUFFERS e constraints; advisor count não é razão suficiente para criar/remover índices.
- **F-006:** investigar 42703 em booking-data e correlação de 5xx com traces; recolher novas métricas p95/p99 e separar erro de schema de timeouts upstream.
- **F-007:** investigar 521/522 do proxy de manutenção; validar fallback e resiliência do middleware. Sem alteração em produção sem autorização.
- **Storage:** validar em ambiente isolado operações upload/download/list/delete para cada bucket e tenant. Confirmar que fotos de referência privadas nunca geram URLs públicas e que signed URLs expiram; confirmar política de retenção e remoção após revogação de consentimento.
- **Auth/MFA:** recolher configuração global do Auth (TOTP/WebAuthn, AAL, leaked password protection, rate limits, confirmation settings) e validar refresh/revoke/logout. As policies MFA existentes não substituem a auditoria da configuração global.

### F-007 — resiliência do lookup de manutenção

Rever a fronteira de erro entre `proxy.ts`, `lib/internal/platform-maintenance.ts` e `app/page.tsx`. A proposta de correção de código deverá garantir que uma indisponibilidade temporária da tabela/endpoint de manutenção não derruba a homepage quando o estado de manutenção não pode ser consultado. Testar com falha simulada de rede/522, sem usar produção. A alteração de código ainda não foi autorizada nesta execução.

## Correções em curso — 2026-12-28

### PR draft #731

Branch nova derivada do HEAD atual de main, sem reutilizar branches antigas: `security/remediate-public-booking-and-maintenance-2026-12-28`.

- F-001: helper privado de visibilidade pública com SECURITY DEFINER e search_path vazio, EXECUTE apenas para anon; policy substituída para evitar subqueries anon em tabelas internas. pgTAP de 11 assertions.
- F-007: lookup de manutenção passa a falhar em modo fail-open, com cache de 3 segundos; contrato QA incluído na CI.
- Aguardar CI/E2E e revisão do SQL. PR permanece draft.
- Não aplicar migration em produção, não fazer merge e não fazer deploy sem autorização específica.

### Estado CI do PR #731 — recolha posterior

O GitHub Actions iniciou os dois workflows no head do PR #731:
- CI run 7926 — Essential CI: **in_progress**.
- Isolated authenticated E2E run 2970 — Authenticated flows against disposable local Supabase: **in_progress**.
Não existem conclusões finais ainda. F-001 e F-007 continuam EM CORREÇÃO, não resolvidos.


## Plano atualizado — revalidação 2026-12-28

### PR draft #734 — substitui a proposta antiga para F-001/F-007
Branch nova derivada do HEAD atual de main 68820b1d599c24d704455b2e38166daf30776ef0: security/audit-remediation-2026-12-28-1428.
PR: https://github.com/martimfm1/silentra-for-barbers/pull/734.
Head após correção TS dos testes: dfeba07113c300ff851536f1fcbee41b3a142941.

- **F-001:** migration proposta usa grants SELECT por coluna em locations e location_services e policies RLS anon que só mostram localizações públicas/ativas e ligações de serviços ativas. Não introduz SECURITY DEFINER. PgTAP 16 assertions. Requer CI/E2E, revisão SQL independente e, após autorização específica, aplicação controlada em produção e teste runtime anon.
- **F-007:** timeout AbortSignal de 2,5s, fallback unavailable/fail-open, cache 3s e log de códigos não sensíveis. Requer CI/E2E e teste de runtime após deploy autorizado.
- **F-008:** lookup de email passa a obter até 2 profiles; estado ambíguo impede provisionamento e POST devolve 409. Requer CI/E2E e revisão manual dos dados duplicados. Limpeza de duplicados requer autorização de escrita de dados.
- CI #7948 falhou em dois erros TypeScript do teste novo; corrigidos no commit dfeba071. CI #7949 e E2E #2993 estavam a correr na última recolha. Não fazer merge/deploy.

### Ações bloqueadas por autorização específica

1. **F-001 / produção:** aplicar a migration de grants/policies. Impacto: leitura anon limitada às colunas de localização e atribuição necessárias; poderá restaurar booking público. Risco: policy incorreta pode ocultar localizações ou expor campos indevidos; rollback: migration inversa que remova as duas policies, revogue os grants column-level e restaure exatamente as grants/policies anteriores, após snapshot do estado. Não aplicar até validar em base descartável e obter autorização.
2. **F-009 / Vercel/Sentry:** alterar SENTRY_AUTH_TOKEN para Secret write-only e validar scope mínimo; considerar rotação coordenada no Sentry e Vercel. Impacto: token deixa de ser legível por membros com acesso à configuração. Risco: upload de source maps falhar se token/token scope errado. Rollback: reintroduzir o token anterior apenas de forma segura, preferencialmente com novo token de menor scope; nunca recuperar um valor oculto por API.
3. **F-003 / migration history:** não reescrever supabase_migrations.schema_migrations, não criar/aplicar migrations de reparação e não alinhar nomes à força antes de reconciliar cada versão com o SQL aplicado em produção.
4. **F-008 / users.email:** não deduplicar perfis, alterar auth identities ou consolidar tenants sem identificar cada grupo, preparar plano de preservação e obter autorização explícita de escrita.
5. **F-010 / GitHub:** obter acesso read-only de administração para confirmar legacy branch protection; qualquer alteração de ruleset/required reviews/status checks requer autorização.

### Ordem da próxima iteração
1. Concluir CI #7949, E2E #2993 e rever qualquer falha; só aceitar checks verdes.
2. Rever manualmente a migration de F-001, incluindo policy scope e teste anon no Postgres descartável.
3. Revalidar F-008 no E2E isolado e garantir que os casos duplicados nunca escolhem profile arbitrariamente.
4. Resolver a proveniência F-003 por versão e conteúdo, sem importar código de branches antigas.
5. Rever F-009 com scope mínimo e autorização para alteração/rotação do segredo.
6. Completar Auth/MFA live settings, session revocation, IDOR/BOLA, webhooks/replay, storage cross-tenant, backup/PITR, cron/outbox, code scanning/Dependabot/secret scanning e branch protection.
7. Atualizar novamente os cinco MD e manter auditoria aberta enquanto existirem findings não verificados/bloqueados.

**Não autorizado/não executado:** migrations, DDL/DML de produção, grants/policies, env vars/secrets, alterações de permissões, merges e deployments.


## Atualização de validação — 2026-12-28

- CI #7950 passou integralmente.
- E2E #2994: migrations aplicadas na Supabase local descartável e pgTAP passou. O build da aplicação ainda estava em execução; só depois serão conhecidos os resultados Playwright de onboarding, booking, isolamento multi-tenant, TOTP/AAL1/AAL2 e Silentra Admin.
- Não fechar F-001/F-007/F-008 até E2E completo e validação runtime no ambiente aplicável.
- A revisão de grants confirmou que a migration só amplia para anon as colunas estritamente necessárias; authenticated e service_role mantêm os grants diretos atuais. Os percursos Enterprise consultam com service_role. Nenhuma view public bypass encontrada.
- Não alterar os default ACL do role gerido supabase_admin: são platform-managed, não controláveis pelas migrations normais; tabelas atuais pertencem a postgres e os defaults desse role estão restringidos para client roles.
- Monitorizar os 3 registos failed antigos de moneyflow_sync_outbox; não limpar sem confirmar a intenção e autorização de alteração de dados.
- Auth/MFA de produção e backups/PITR continuam por verificar porque a API de gestão não devolve essa configuração; obter acesso read-only ao dashboard/API adequada.


## Atualização de validação e F-011 — 2026-12-28

- E2E #2994 passou integralmente nos 30 cenários de browser, MFA AAL1/AAL2, Silentra Admin e pgTAP. Não considerar isto validação de produção.
- O cleanup do E2E teve uma mensagem não fatal ao eliminar uma identidade Auth sintética, apesar de a purga da barbearia passar; a base local foi destruída. Manter a observação para revisão futura, sem alterar FKs ou dados de produção por causa deste resultado.
- F-011: mascarar a chave aleatória RATE_LIMIT_SECRET do E2E antes da exportação a GITHUB_ENV. O patch já está no SHA ffcd57c626eacec6cf5edc6985ccbbfe85f88012; CI #7952/E2E #2996 devem confirmar a máscara no log.
- PR #734 continua draft, sem merge ou deploy de produção.
- F-001/F-007/F-008 mantêm-se EM CORREÇÃO; aprovação dos testes em ambiente descartável não substitui aplicação autorizada e validação runtime em produção.


### Estado de validação do commit mais recente — 2026-12-28 ~15:03 UTC

- CodeQL e análise Actions/JS-TS do SHA `ffcd57c626eacec6cf5edc6985ccbbfe85f88012` passaram.
- CI #7952: lint passou; build ainda em curso.
- E2E #2996: migrations e pgTAP passaram; build local ainda em curso. Depois deverão correr os browser/E2E. Confirmar no log a máscara de `RATE_LIMIT_SECRET` antes de marcar F-011 resolvido.
- Sem deployment Preview, merge ou alteração de produção.


## Plano atualizado — 2026-12-29 10:50 UTC

### Concluído nesta iteração
- **F-001:** migration 20261229000100 presente em produção; leitura anon de services validada em transação read-only (7 resultados, sem 42501). Marcar RESOLVIDO para a falha original. Limitação: locations sem registos, sem validação do caminho positivo de localização elegível.
- **F-011:** masking no workflow e logs E2E sem valor não mascarado; RESOLVIDO.
- **F-004:** CI/E2E atuais #8134/#3149 passaram.

### Ações prioritárias
1. **F-012 — confirmar release e deployment:** produção Vercel está no SHA fc6e60290024fc694e05e5988a19c3b0786f28f8; main está em 28e7902353cb076d221abf81188e816bd08e6072. Confirmar intenção de release, revisar deployment checks e só avançar após autorização explícita de deploy. Impacto potencial: F-007/F-008 ainda não ativos no deployment observado. Rollback: redeploy/alias para deployment READY anterior após validar regressões; não executar sem autorização.
2. **F-007 — produção:** patch está em main e CI/E2E passaram. Após autorização de deploy, testar falha/timeout do upstream de manutenção num ambiente seguro e confirmar homepage normal, cache curto e ausência de leak em logs.
3. **F-008 — produção e dados:** patch de ambiguidade está em main e CI/E2E passaram. Após deploy autorizado, testar GET/POST com perfis sintéticos duplicados em ambiente descartável/preview; não deduplicar dados reais sem autorização. Revalidar agregação de duplicados sem expor emails/IDs.
4. **F-009 — segredo Sentry:** obter autorização específica para alterar SENTRY_AUTH_TOKEN para Secret write-only e coordenar rotação de menor privilégio entre Sentry e Vercel. Validar upload de source maps e rollback seguro. Nenhum valor deve ser extraído.
5. **F-003 — migrations:** contar ficheiros SQL atuais de main e reconciliar 442 versões de produção por versão e conteúdo/checksum. Não reescrever histórico nem executar migration de reparação.
6. **F-002 — pg_net:** confirmar Data API schemas efetivos e ACL de cada uma das 12 funções net; não revogar grants sem prova de exploração e autorização.
7. **F-010 — GitHub:** obter acesso read-only para branch protection legacy, required reviews e status checks.
8. **Áreas críticas:** completar Storage cross-tenant, Auth/MFA live settings, session refresh/revocation, webhooks/replay, cron/outbox, backups/PITR e correlação de erros de runtime.

### Restrições mantidas
Não foram executadas migrations, SQL de escrita, DDL/DML, alterações de grants/policies, criação/remoção de índices, alterações de secrets/configuração/permissões, deploys ou merges. Nenhuma finding foi removida do histórico.


## Atualização do plano — 2026-12-29 11:10 UTC

1. Aguardar o deployment `dpl_FrGD28BjC3P2Tnw9UTL9b6ByZCwP` terminar; se falhar, recolher logs completos e corrigir numa branch nova criada a partir do HEAD atual de main, sem reutilizar branches antigas.
2. Se READY, confirmar alias `barbers.silentra.me`, executar smoke tests de homepage, login, booking público e endpoints de manutenção/provisionamento; só então atualizar F-012 e F-007/F-008 com evidência pós-deploy.
3. Rever o aviso não fatal do script de instalação `@tsparticles/engine@4.4.0` (`w.detector is not a function`); não alterar dependências sem reproduzir e validar causa.
4. F-003: completar reconciliação integral das 442 migrations de produção contra ficheiros da main por versão, nome e checksum/conteúdo. Não reescrever histórico nem executar reparações.
5. F-009: obter autorização específica para alterar `SENTRY_AUTH_TOKEN` para Secret write-only e coordenar rotação de menor privilégio; validar source maps e rollback.
6. F-002/F-005/F-006/F-010 e áreas críticas por verificar continuam pendentes de evidência ou acesso read-only adequado.
7. Não declarar auditoria concluída enquanto existirem findings abertos/bloqueados ou áreas críticas não verificadas.


## Plano de trabalho — atualização 2026-12-29 11:55 UTC

1. Aguardar CI #8156, E2E #3170 e deployment `dpl_BVkvXk62eq2CFVECYZnBqTeTJyw7` do SHA `1fe55b...`. Se falhar, corrigir numa branch nova a partir do HEAD main vigente e repetir os testes.
2. Quando READY, confirmar alias `barbers.silentra.me` e executar smoke/runtime com acesso HTTP válido; só então atualizar F-012 e validar F-007/F-008 em ambiente aplicável.
3. Warning `@tsparticles/engine@4.4.0`: não alterar dependências; a instalação CI passou e o build anterior concluiu READY. Se voltar a aparecer, obter log integral e reproduzir com a mesma versão de pnpm/node antes de mudar a dependência.
4. F-003: obter árvore/lista completa dos ficheiros `supabase/migrations` do HEAD atual e comparar os 442 registos de produção por versão, nome e conteúdo. Não reescrever histórico nem aplicar reparações.
5. F-009: permanece bloqueado; requer autorização específica para alterar `SENTRY_AUTH_TOKEN` para Secret write-only e coordenar rotação no Sentry/Vercel. Não extrair valor.
6. F-002: validar schemas Data API e consumidores reais de pg_net; não alterar grants sem prova e autorização específica.
7. F-005/F-006: recolher workload, EXPLAIN/BUFFERS, métricas e traces atuais; não criar/remover índices sem evidência.
8. F-010: obter acesso read-only administrativo ao GitHub para validar branch protection completa; não alterar rulesets sem autorização.
9. Completar Auth/MFA live settings, session revocation, Storage cross-tenant, webhooks/replay, cron/outbox e backups/PITR.
10. Não declarar auditoria concluída enquanto houver findings abertos/bloqueados ou áreas críticas não verificadas.


## Plan update — 2026-12-29T12:14:09.190Z

1. **OTP E2E mismatch:** implemented in PR #756 by setting local Supabase email OTP length to 8 and asserting exactly 8 digits. Await CI #8159 and isolated E2E #3173; only then consider the finding validated.
2. **Sentry trace consent warning:** implemented in PR #756 by opting into static trace lifecycle and adapting span redaction to static span JSON. Await TypeScript/build/tests, then confirm production runtime no longer emits the ignored-`beforeSendTransaction` warning and that transactions without analytics consent are dropped.
3. **Maintenance lookup timeouts:** keep fallback intact. Correlate Vercel request IDs/timing with Supabase edge logs; the inspected Supabase endpoint has p95 origin latency 139.5 ms and no non-2xx, so investigate intermittent network/connection path before changing timeout/cache semantics.
4. **F-002:** verify actual deployed Data API exposed schemas and identify any legitimate pg_net consumers. Only then propose least-privilege grant changes for explicit approval.
5. **F-003:** obtain the complete migration file tree from current main and compare every applied version/name/checksum against Supabase's 442 rows. Do not infer parity from counts.
6. **F-005:** identify high-impact production queries and obtain workload-specific EXPLAIN (ANALYZE, BUFFERS); do not bulk-create/drop indexes based on INFO advisories.
7. **F-006:** continue Vercel/Sentry correlation and inspect longer time windows; zero unresolved Sentry issues in 7d is supporting evidence, not proof of no runtime errors.
8. **F-009:** user authorized rotation. Remaining capability blocker: Sentry connector cannot create auth tokens, and the Vercel variable is integration-managed with secret rotation unsupported. Create a least-scope Sentry token in Sentry UI (`project:releases` + `org:read` for Sentry CLI source-map/release upload), replace the integration-owned value with a manually managed Sensitive env var through Vercel UI, then validate source-map upload and revoke the old token if revocable. Never paste the token into chat.
9. **F-010:** obtain administrative read-only branch protection/ruleset evidence; do not change rules without explicit authorization.
10. **F-012:** PR #756 must pass all checks, then receive explicit merge/deploy approval; post-deploy smoke and runtime verification are required.

No destructive or permission-changing database operation is part of this iteration.


## Follow-up — 2026-12-29 12:20 UTC

1. PR #756 CI is green. Wait for E2E #3173 application build and authenticated onboarding/invite/booking/tenant isolation, MFA AAL1/AAL2 and Admin provisioning journeys. Do not merge before all pass.
2. F-003 requires a migration provenance recovery: identify the SQL source and origin commit/branch for 12 production migration-history entries absent from current main; reconcile 165 version/name remaps and five duplicated names. Obtain SQL checksums from source control or archived migration artifacts. No production migration repair/application until the drift is explained and separately authorized.
3. F-010 requires an owner/admin read-only GitHub session or permission that can read branch protection/rulesets. Current connector receives 403; do not infer protections are absent.
4. F-009 remains operationally blocked despite user authorization: current Vercel integration-owned environment variable cannot be converted or rotated through available integration APIs; Sentry connector cannot create auth tokens. Complete through supported Sentry/Vercel UI without exposing the token in chat.


## Privilege follow-up — 2026-12-29 12:24 UTC

- Do not change the 105 RLS/no-policy tables: anon/authenticated have no table privileges, so default deny is already effective.
- F-002: verify live PostgREST exposed schemas through Supabase project configuration. If `net` is not exposed and no non-postgres consumers exist, prepare a narrowly scoped revoke of PUBLIC USAGE on `net` and PUBLIC EXECUTE on the HTTP functions, preserving the postgres-owned cron jobs. Do not execute until the exact statements and impact are reviewed and separately approved.


## Follow-up — 2026-12-29 12:50 UTC

1. **PR #758:** acompanhar CI #8171 e E2E #3176 no novo head. Só depois de todos os jobs passarem fazer revisão final do diff e solicitar aprovação de merge/deploy. Não promover PR #756, que está stale.
2. **F-013:** obter autorização específica para criar uma migration que converta `public.sync_barbershop_details_to_shops()` para SECURITY DEFINER com `search_path = ''` e nomes totalmente qualificados. Testar primeiro em DB descartável com Auth user ligado a `barbershops.created_by`; confirmar que a sincronização em `shops` funciona e que Auth delete termina sem conceder grants ao role Auth. Aplicar a produção apenas com autorização explícita de aplicação.
3. **F-006:** investigar os 152 Auth Admin `user_not_found` lookups e a query de candidatos em `app/api/silentra-admin/high-risk/route.ts`; correlacionar com perfis sem identidade Auth sem expor PII. Continuar a recolher EXPLAIN/BUFFERS e métricas end-to-end antes de qualquer alteração de índices.
4. **F-002/F-003/F-009/F-010:** manter bloqueios anteriores. Não revogar privilégios pg_net, reparar/aplicar migrations, alterar secrets ou branch protection sem as autorizações e capacidades descritas nos respetivos findings.
5. **F-012:** produção está READY, mas PR #758 não está publicado. O delta atual main/produção é apenas um script de QA; confirmar deployment pós-merge e runtime smoke quando autorizado.


## Addendum 2026-12-29 13:27 UTC — plano atualizado
1. **PR #758:** integrado na main (`842b885`), CI/E2E verdes. Confirmar deployment Vercel e smoke test live antes de fechar findings relacionados com runtime.
2. **PR #760:** aguardar CI/E2E; se verdes, revisão final e merge. É a correção prioritária para login password/browser session.
3. **PR #761:** aguardar CI/E2E; se verdes, merge e voltar a medir logs Auth para confirmar redução de `user_not_found`. F-006 continua aberto até evidência.
4. **PR #762:** Dependency Review passou; aguardar CI. Se verde, merge. Reutiliza GitHub default CodeQL e evita configuração avançada concorrente.
5. **PR #748:** manter sem merge até revisão integral das migrations e aprovação específica para rollout DDL; não aplicar nada na produção.
6. **PR #759:** corrigir/alinhar contrato QA de pagamento manual e remover dependência de configuração Stripe anual antes de considerar merge.
7. **F-013 / F-002 / F-003:** pedir aprovação específica antes de qualquer migration, DDL, grant, revogação ou migration repair em produção.
8. **F-009:** rotação manual do token via UI Sentry/Vercel; nunca expor o valor do secret.
9. **F-010:** verificar branch rules/protection através de owner/admin com acesso suficiente; não inferir ausência de proteção a partir do 403.


## Addendum 2026-12-29 13:32 UTC — plano atualizado após #762
1. **PR #764:** aguardar CI, E2E e Dependency Review; se todos verdes, revisão final e merge. É a correção prioritária para login password/browser session.
2. **PR #765:** aguardar CI, E2E e Dependency Review; se verdes, merge e voltar a medir logs Auth para confirmar redução de `user_not_found`. F-006 permanece aberto até evidência.
3. **PR #748:** manter draft até revisão integral das migrations e autorização específica para rollout DDL; não aplicar na produção.
4. **PR #759:** manter draft até corrigir contrato QA de pagamento manual e remover/alinha a dependência de configuração Stripe anual com o fluxo de pagamento manual.
5. **F-013 / F-002 / F-003:** pedir aprovação específica antes de qualquer migration, DDL, grant, revogação ou migration repair em produção.
6. **F-009:** rotação manual do token via UI Sentry/Vercel; nunca expor o valor do secret.
7. **F-010:** verificar branch rules/protection através de owner/admin com acesso suficiente; não inferir ausência de proteção a partir do 403.
8. **Deploy:** confirmar deployment Vercel do HEAD `a7e1c0c` e smoke test live antes de encerrar findings de runtime.


## Addendum 2026-12-29 13:45 UTC — plano pós-merge
1. Acompanhar deployment `dpl_GHVVEQyphG8qTLQEzyH9wgGxNqgg` até READY; validar health/login/MFA e fluxos Admin em preview/production antes de considerar F-006 ou o login resolvidos em runtime.
2. Após publicação, comparar logs Auth `user_not_found` com baseline e validar que o high-risk search não faz lookups com IDs órfãos.
3. PR #748 mantém-se draft até revisão integral das migrations e autorização explícita de rollout DDL.
4. PR #759 mantém-se draft: a promoção anual com Stripe não está alinhada com o fluxo de pagamentos manuais pretendido.
5. F-013/F-002/F-003 permanecem bloqueados até autorização específica para migration/DDL/grants/reconciliação de histórico na DB live.
6. F-009: rotação manual do token via UI Sentry/Vercel. F-010: confirmar branch protection com owner/admin que tenha acesso suficiente.


## Plano atualizado — 2026-12-30 10:49 UTC

1. **F-010 (prioridade alta de governance):** preparar proposta de ruleset para exigir pull request, pelo menos uma aprovação e checks CI/Vercel obrigatórios, com bypass restrito. Impacto: bloqueia push direto e merge sem validação; risco operacional: pode bloquear hotfixes/automação se checks forem mal escolhidos. Testar primeiro em ruleset de teste/preview; rollback: desativar/reverter o ruleset após aprovação. Não alterar sem autorização específica.
2. **F-013:** migration proposta para SECURITY DEFINER com `search_path = ''` e referências qualificadas; validar em Supabase descartável (delete Auth com FK SET NULL, trigger, sincronização shops e ausência de privilégios adicionais). Só aplicar em produção após autorização explícita. Rollback deve restaurar a função anterior, também testado em DB descartável.
3. **F-012:** deployment está alinhado com main e READY; executar smoke independente de homepage, maintenance endpoint, login e booking público quando DNS/HTTP estiver acessível. Não fazer novo deploy.
4. **F-003:** reconciliar 442 migrations live com a árvore de migrations do HEAD atual, versão/nome/checksum e proveniência; não reparar histórico nem aplicar migrations.
5. **F-002:** obter configuração efetiva de schemas PostgREST e inventário de consumidores de pg_net; avaliar revogação mínima de PUBLIC USAGE/EXECUTE sem interromper jobs postgres. Exige autorização específica.
6. **F-009:** concluir rotação/armazenamento Sensitive de SENTRY_AUTH_TOKEN pela UI suportada; nunca partilhar o valor. Validar upload de source maps e revogação do token antigo.
7. **F-005/F-006 e áreas críticas:** recolher workload/EXPLAIN, logs correlacionados, Auth/MFA, Storage cross-tenant, webhooks/replay, cron/outbox, backups/PITR. Ausência de dados não equivale a segurança.
8. Manter auditoria aberta enquanto existirem findings ABERTO/EM INVESTIGAÇÃO/BLOQUEADO/NÃO VERIFICADO ou validação pós-deploy pendente.

Sem alterações de produção, código, permissões ou secrets nesta iteração.
undefined

## Follow-up de validação — 2026-12-30 13:57 UTC

- Vercel Production deployment `dpl_BKSa41vX6zAdRzkGUCiytfdGsfjb` confirmado READY, branch `main`, SHA `d9bd0319129515bb2b909bc1881f30f3fb9a044e`; alias `barbers.silentra.me` associado. F-012 pode ser considerado resolvido quanto ao alinhamento SHA/deployment, mantendo smoke HTTP independente como limitação.
- Vercel runtime errors: nenhuma ocorrência agregada na janela de 24h consultada. Isto não prova ausência de falhas fora da janela nem valida por si só F-006/F-007/F-008.
- PR #792: Dependency Review passou; CI #52764407762 continua IN_PROGRESS no step Lint; build, QA, API/security, regressões e smoke ainda pendentes. Não marcar F-007 resolvido.
- O PR #792 continua draft e não foi merged/deployed. Nenhuma escrita em produção, alteração de permissions, secrets, migrations ou grants.


## Plano atualizado — 2026-12-30 22:12 UTC

1. **F-007 / PR #796:** aguardar CI, QA `qa:public-booking-maintenance`, E2E relevante e revisão do diff. Se falhar, obter os logs exatos, corrigir na mesma branch apenas se continuar baseada no HEAD esperado; caso a main avance, criar nova branch a partir do novo HEAD. Não fazer merge/deploy sem autorização. Após publicação autorizada, validar homepage e manutenção com smoke/runtime antes de fechar.
2. **PR #792:** está obsoleto relativamente à main atual e a CI #8498 falhou no Lint. Não integrar; #796 é a proposta atual.
3. **F-013:** continuar apenas investigação read-only. Não criar migration, executar DDL ou alterar produção enquanto não existir autorização específica nova.
4. **F-010:** preparar proposta documentada de ruleset, mas não alterar proteção/required checks/approvals sem autorização específica.
5. **F-009:** rotação de token permanece via UI Sentry/Vercel com gestão segura; nunca obter ou registar valores de secrets.
6. **F-003/F-002/F-005:** continuar inventário e análise read-only. Não reparar migration history, revogar grants nem criar/remover índices sem plano validado e autorização específica.
7. **F-006 e áreas críticas:** recolher evidência runtime atual, Storage cross-tenant, Auth/MFA/session revocation, webhooks/replay, cron/outbox e backups/PITR.
8. Manter a auditoria aberta e o release bloqueado enquanto existirem findings não verificados, em correção, bloqueados ou validação pós-deploy pendente.


### Gate de validação — PR #796 — 2026-12-30 22:13 UTC

Aguardar conclusão de CI #8589, especialmente lint, build, QA, API/security, regressões e smoke. Dependency Review #360 passou. Confirmar se o workflow E2E isolado é disparado para este PR; se não for, executar/obter validação E2E relevante antes de pedir aprovação. Não promover o PR enquanto os gates estiverem pendentes.


## Plano revisto — 2026-12-30 22:16 UTC

1. **PR #796:** corrigir falha Lint observada no CI #8589 (JSX dentro de try/catch). A correção foi aplicada no head `a22ba56efb9a1e09ab7ef5aaf30c3d152536c618`; aguardar nova CI completa e E2E antes de considerar merge.
2. **F-013:** suspender proposta SECURITY DEFINER. Confirmar caller paths de INSERT/UPDATE em barbershops, contexto de role/RLS/MFA, existência de shops row e eventuais FK/trigger adjacentes; procurar evidência runtime correlacionada. Só propor migration se existir falha reproduzível e privilégio mínimo demonstrado. A autorização anterior para migration continua recusada.
3. **F-010/F-009/F-002/F-003:** manter limites de autorização descritos; nenhuma alteração de ruleset, secrets, grants ou migration history.
4. Manter release não pronto até CI/E2E/smoke e findings críticos verificados.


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

 
## Plano de remediação revisto — 2026-12-30 (continuação)

1. **F-002 — não executar REVOKE/GRANT.** A documentação atual da Supabase esclarece que os grants de pg_net são geridos pela plataforma, que os objetos pertencem a supabase_admin, que REVOKE como postgres não tem efeito e que remover PUBLIC das tabelas quebra o worker/jobs que executam como postgres. Manter `net` fora da lista de schemas expostos na Data API; confirmar essa configuração efetiva no Dashboard/Management API antes de fechar o finding. Confirmar também que só roles de serviço confiáveis têm LOGIN. Não criar migration nem insistir em hardening ACL não suportado.
2. **F-014 — testar e corrigir a garantia MFA do RPC de Special Hours.** Adicionar teste específico com utilizador owner/admin que tenha fator MFA verificado: sessão AAL1 deve falhar; AAL2 deve passar. Confirmar também isolamento tenant e comportamento quando não existe fator verificado. Correção candidata: transformar `set_special_hour_requests_enabled` em SECURITY INVOKER e deixar UPDATE passar pelas policies tenant+MFA existentes; alternativamente aplicar explicitamente o helper MFA no corpo, com search_path vazio e referências totalmente qualificadas. Preferir o modelo que preserve least privilege e não introduza nova elevação. Validar em Supabase descartável; não aplicar em produção sem autorização de migration.
3. **F-003 — reconciliar migration history por conteúdo.** Para os 11 registos sem slug correspondente e os 167 casos de versão divergente, comparar `statements`, conteúdo SQL de main e Git history; separar renomeações/timestamps alterados, registos históricos e conteúdo efetivamente ausente. Não executar `migration repair`, `db push`, DDL ou escrita no ledger durante a auditoria.
4. **F-010 — governança GitHub.** O ruleset atual só impede deletion e non-fast-forward. Preparar proposta para PR obrigatório, uma aprovação e checks CI obrigatórios (lint/build/security/E2E relevantes), bypass mínimo e caminho de emergência documentado. Confirmar a branch protection clássica com owner/admin. Não alterar ruleset/proteções sem autorização específica.
5. **F-007 / PR #796.** O PR está baseado num SHA anterior ao HEAD main atual e não tem E2E autenticado associado. Não rebasear/mergear o PR antigo. Se a correção continuar necessária após comparar o diff com main, criar nova branch diretamente do HEAD `2743698353c07042589977b78dcdbd9c51ec0f6d`, repetir CI e executar E2E autenticado. Manter F-007 em validação até runtime independente.
6. Manter F-013, F-009, F-005, F-006, Storage, Auth/session revocation, webhooks/replay, cron/outbox e backups/PITR nos estados pendentes já registados. Nenhuma destas limitações é resolvida por CI verde.
7. Nenhum merge, deploy, migration, SQL de escrita, alteração de ACL/policies/grants, secret ou ruleset nesta iteração. Manter auditoria e release não concluídos.

 
## Plano revisto — 2026-12-30 (main 87128f)

1. **F-007 / PR #799:** manter draft. A correção de fail-open está em branch nova baseada no HEAD 87128f. Aguardar Essential CI; CodeQL, Dependency Review e Analyze JS/TS/Actions passaram. Supabase Preview skipped. Rever diff e concluir CI antes de qualquer pedido de aprovação. Não fazer merge/deploy. O deployment atual da main está READY com alias barbers.silentra.me, mas não contém a correção.
2. **F-014 — Horário Especial/MFA:** não converter simplesmente para SECURITY INVOKER: authenticated não tem SELECT/UPDATE na tabela barbershops. Preparar migration candidata que mantém SECURITY DEFINER e as validações tenant/owner-admin, chama explicitamente `private.current_session_meets_mfa_assurance()` e usa search_path vazio. Testar AAL1 bloqueado quando factor verificado, AAL2 permitido, sem fator MFA compatível com o helper atual, tenant errado e papel errado. Não aplicar migration ou DDL sem autorização específica.
3. **F-003 — histórico:** preservar 451 registos live/442 ficheiros main; 274 exatos, 167 nome/versão divergentes, 10 sem slug/versão correspondentes. Não efetuar repair. Para o par 24214/24239, comparar helper tenant, políticas permissivas e guards restritivos em base descartável antes de concluir equivalência. Os guards RESTRICTIVE estão presentes tanto na migration rastreada quanto em produção. Não introduzir retroativamente os dois ficheiros sem plano de rollout e aprovação.
4. **F-002:** não executar REVOKE/GRANT nem mexer no pg_net; confirmar por configuração efetiva do projeto que `net` não está exposto via Data API. Os roles cliente continuam NOLOGIN e os consumidores pg_net usam postgres.
5. **F-010/F-009:** ruleset/proteção e rotação Sentry continuam bloqueados por autorização/acesso; não alterar.
6. Manter Storage, Auth/session revocation, webhooks/replay, cron/outbox, backups/PITR e runtime (F-006/F-008/F-013) pendentes até evidência integral.
7. Nenhuma migration, SQL de escrita, DDL, grant/policy, secret, ruleset, merge ou deploy nesta iteração. Auditoria/release não certificados.


## Plano atualizado — 2026-12-30 (continuação)

1. **F-007 / PR #799:** aguardar conclusão da Essential CI no head dd3c0aab1fde34d85b927b3ecff8b61f43b6211d. A falha anterior era uma asserção desatualizada sobre o dashboard settings service; o contrato agora valida a view tenant-scoped, o filtro tenant/user, MFA e grants. Confirmar que o passo API/security passa após o build. Depois exigir runtime smoke adequado sem merge/deploy. Manter o PR draft e não integrar/publicar.
2. **F-003:** manter reconciliação histórica aberta. O helper live e o helper de tenant da fonte rastreada selecionam users.barbershop_id por id=auth.uid() e users.id é PK; guards RESTRICTIVE de módulo e MFA confirmados live. Investigar apenas a diferença residual search_path=public no helper rastreado e validar comportamento de todas as operações/roles em DB descartável quando existir ambiente e autorização apropriados. Não executar repair nem alterações live.
3. **F-002:** obter confirmação da configuração PostgREST efetiva via Dashboard/Management API (a sessão SQL não expôs os parâmetros pgrst.db_schemas/pgrst.db_extra_search_path). Preservar net fora de schemas Data API; não tentar REVOKE/GRANT nem recriar extensão.
4. **F-014:** preparar a especificação de migration e matriz de testes MFA, mas não escrever/aplicar DDL sem autorização específica. A correção deve manter tenant + owner/admin e adicionar chamada explícita ao helper MFA, usar search_path vazio e testar AAL1/AAL2/sem fator/tenant e role incorretos.
5. Manter F-009, F-010, F-013, F-005, F-006, F-008, Storage, session revocation, webhooks/replay, cron/outbox e backups/PITR nos estados atuais. Não aceder a secrets, não mudar ruleset e não executar DDL proibido.
6. Nenhuma operação de produção, merge ou deploy autorizada nesta continuação. Auditoria e release mantêm-se abertas.


## Plano após CI verde — 2026-12-30

1. **F-007 / PR #799:** CI verde no head dd3c0aab1fde34d85b927b3ecff8b61f43b6211d. O smoke da pipeline validou 17/17 rotas no servidor local, mas usou URL/chave Supabase placeholder e recebeu 503 em /api/health/database. Não equivale a runtime real nem smoke de produção. Manter F-007 em validação até confirmar comportamento fail-open com prova runtime independente e obter autorização para integrar/publicar.
2. **F-009:** build CI sem SENTRY_AUTH_TOKEN não cria release nem envia source maps; isso não prova ausência no ambiente de produção. Continuar bloqueado para rotação/inspeção de secrets até autorização específica; não imprimir nem consultar valores.
3. **Restantes findings:** manter F-003, F-002 e F-014 abertos conforme evidência acima; F-010 bloqueado, F-013 sem DDL, F-005/F-006/F-008 e áreas críticas por verificar.
4. Não fazer merge, deploy, migrations, SQL de escrita, DDL, ACL/policy/grant, secrets ou alterações de ruleset sem autorização específica. Auditoria/release não certificados.


## Próximos passos — F-006 / F-005 — 2026-12-30

1. **F-006:** manter observação de Sentry e Vercel; o issue de promoção foi corrigido no código após duas ocorrências e os outros grupos identificados estão resolved. Confirmar source maps numa build/release autorizada e testar a homepage e /agendadovictor em browsers/dispositivos representativos; logs Vercel Hobby individuais só retêm uma hora.
2. **F-005:** recolher EXPLAIN (preferencialmente sem executar workloads pesados em produção) e planos reais para os statements críticos, relacionar com os 228 FKs sem índice de cobertura, tamanho de tabelas, seletividade e uso de índices desde o reset de 15-12. Separar índices a adicionar de índices não usados; nunca remover por contagem agregada isolada.
3. Sem CREATE/DROP INDEX nem migrations em produção; quaisquer alterações de schema requerem autorização específica e plano de rollback.


## Plano de validação após o smoke de produção — 2026-12-31

1. **F-007 / PR #799:** obter resultado final da Essential CI no head `cb7980beac76b7fe2685d0616c2ac2cda01517e1` (base main `1485d4a...`). Confirmar que os contratos de RLS novos da main e o fail-open passam em conjunto. Manter draft e sem merge até autorização. O smoke de produção 200 normal não substitui simulação controlada da falha inesperada.
2. **F-008 / PR #800:** deixar a pipeline isolada concluir build e percursos autenticados. Confirmar no log a asserção de duplicate profiles, HTTP 409, nenhuma barbearia criada e cleanup da identidade/profile sintético. Se falhar, corrigir apenas o fixture descartável; não alterar dados live.
3. **F-012:** deployment main atual READY e smoke de quatro rotas 200; continuar monitorização de erros e testes de fluxos funcionais sem operações de escrita.
4. **F-005:** usar as métricas 233 strict-leading/224 any-order uncovered FKs e tamanhos reduzidos para priorizar monitorização, não indexação em massa. Obter EXPLAIN dos statements com média elevada e acompanhar crescimento/volume; qualquer índice requer migration/DDL autorizada.
5. **F-002:** continua pendente confirmação do schema PostgREST efetivo via Management API/Dashboard; current_setting SQL devolveu NULL. Não alterar pg_net ACLs/extensão.
6. **Restantes findings:** manter F-003 e F-014 abertos; F-009 rotação de secret bloqueada, apesar do upload de source maps do build; F-010 ruleset sem alterações; F-013 sem DDL. Auditoria/release não certificadas.
7. Nenhum merge, deploy manual, escrita SQL, migration, DDL, ACL/policy/grant, secret ou ruleset foi alterado nesta execução.


## Plano de fecho dos PRs — 2026-12-31

1. **F-007:** PR #799 tem Essential CI, CodeQL, Dependency Review e Analyze Actions/JS-TS todos SUCCESS; Supabase Preview skipped. Manter draft até decisão de integração; o comportamento de exceção inesperada do control plane não foi reproduzido em produção. Não fazer merge sem autorização.
2. **F-008:** PR #800 tem CI essencial e análise estática verdes. A E2E descartável passou migrations e pgTAP; falta build, arranque da app e jornadas autenticadas, incluindo o cenário PROFILE_LOOKUP_AMBIGUOUS. Inspecionar logs e cleanup antes de fechar.
3. **Produção:** main 1485d4a... READY; homepage, login e health geral/DB 200. Monitorizar erros, sem alterar config.
4. **Auditoria:** F-002, F-003 e F-014 continuam abertos. F-005 sem alteração de índices. F-009/010/013 continuam bloqueados pelos limites documentados.


## F-005 — decisão após EXPLAIN — 2026-12-31

O relatório administrativo tem média 462,59 ms, mas as duas consultas de `platform_api_logs` identificadas já usam índices adequados: `created_at` usa Index Scan; o filtro 5xx usa Index Only Scan. O índice `route, created_at` tem 0 scans observados, mas não remover sem confirmar período de contagem, workload real e propósito. Não executar CREATE/DROP INDEX; recolher perfis de execução em condições representativas e rever crescimento antes de propor schema changes.


## F-013 — plano de remediação bloqueado — 2026-12-31

A causa está confirmada por catálogo + Auth logs: FK ON DELETE SET NULL atualiza barbershops, o trigger AFTER UPDATE tenta UPDATE em shops através de função SECURITY INVOKER, e supabase_auth_admin não tem UPDATE nessa tabela com RLS ativo. A correção candidata continua:
- alterar apenas a função trigger para SECURITY DEFINER;
- definir `search_path=''` e qualificar todos os objetos;
- manter sem grants adicionais para supabase_auth_admin;
- validar em Supabase local descartável o delete com created_by associado, sincronização de shops, ausência de efeitos laterais e preservação do registo barbershop.
Sem autorização específica, não criar nem aplicar migration/DDL; não testar delete em produção.


## Plano após E2E completo F-008 — 2026-12-31

1. **F-008:** o primeiro E2E descartável confirmou duplicate profile GET ambiguous + POST 409 sem provisioning; os 18 cenários Silentra Admin passaram. Manter a correção no PR #800 até decisão de integração/autorização.
2. **Cleanup warning separado:** primeira execução de booking-tenant-isolation teve uma falha Auth delete genérica para uma identidade sintética. A instrumentação nova regista label + error code/status/name sem UUID/email. Esperar o segundo run `52867877399`; se repetir, identificar label e inspecionar apenas as relações sintéticas no contexto descartável. Não inferir F-013.
3. **F-014:** Security Advisor atual confirma apenas o warning SECURITY DEFINER para `set_special_hour_requests_enabled`; performance/health sem warnings. Continuar bloqueado até autorização específica para DDL/MFA gate.
4. **Restantes limites:** sem merge, deploy, DDL, secrets, grants/policies, ruleset ou writes live. F-013 continua sem migration autorizada.


## Atualização — 2026-12-31 10:48 UTC

1. **F-015 — Support Email Retry Cron:** não editar o workflow para contornar o problema nem gerar/rodar secret. Confirmar no GitHub Actions se existe secret `CRON_SECRET` disponível ao workflow de repositório e se o valor corresponde ao `CRON_SECRET` de produção, sem copiar/mostrar valores. Após configuração autorizada, executar `workflow_dispatch`, confirmar HTTP 200 e resultado do worker, e validar uma execução agendada subsequente. Até lá, manter finding BLOQUEADO À ESPERA DE AUTORIZAÇÃO/configuração.
2. **F-007 / PR #799:** Essential CI #8635 e Dependency Review passaram. PR permanece draft e está baseado em SHA anterior ao HEAD atual de main `cc6d4fbc31cd7057fc10cfb107b01cc796864a1a`. Não rebasear/mergear nem publicar sem autorização; se for retomado, criar campanha nova a partir da main atual e repetir CI. A correção não está validada contra falha real do control plane.
3. **F-008 / PR #800:** E2E #3441 passou, incluindo duplicate-profile 409, 18 cenários Admin, MFA AAL1/AAL2 e teardown. O log ainda contém falha de cleanup Auth da identidade sintética `customer-portal`, code 500. Investigar a causa apenas no ambiente descartável, preservando IDs/PII; não atribuir automaticamente a F-013. O PR está draft e baseado numa main anterior; não integrar sem autorização.
4. **F-014:** manter aberto. A função live continua SECURITY DEFINER, `search_path=public`, EXECUTE por authenticated e Advisor warning. Preparar matriz AAL1/AAL2/sem fator/tenant e role incorretos; qualquer migration/DDL exige autorização específica.
5. **F-002:** não executar REVOKE/GRANT nem recriar pg_net. Confirmar por via suportada a configuração efetiva de schemas expostos no Dashboard/Management API. A documentação Supabase atualizada a 2026-12-29 confirma que grants default de pg_net não expõem dados se net não estiver exposto e roles cliente forem NOLOGIN; a exposição específica deste projeto continua sem confirmação independente.
6. **F-003:** manter reconciliação de migrations por conteúdo/statement e validação funcional tenant em ambiente descartável. Sem migration repair, db push ou escrita no ledger.
7. **F-010:** preparar proposta de ruleset com PR obrigatório, aprovação e checks nomeados; não alterar ruleset/branch protection sem autorização.
8. **F-013:** manter a correção candidata sob análise e bloqueada para DDL. A falha de cleanup customer-portal em E2E local não prova a mesma causa.
9. **F-005/F-006/Storage/Auth/webhooks/queues/backups:** manter monitorização e validações pendentes. Não criar/remover índices, não alterar policies e não fazer writes.
10. Nenhum merge, deploy, migration, SQL de escrita, DDL, secret, grant/policy ou ruleset foi alterado nesta execução.


## Plano atualizado — 2027-01-01

1. **F-012 — deployment drift:** verificar se existe deployment de produção para o commit atual de main `8e39ab26375d4a5769ca969c17950eee8f8894a5`; confirmar READY, alias `barbers.silentra.me` e smoke de rotas. Não fazer deploy manual nem alterar Vercel sem autorização.
2. **F-015 — cron de suporte:** execução agendada posterior confirmou resposta `ok:true`; manter observação de runs e backlog. Não alterar secret/workflow. Não usar processed=0 como prova de entrega real de email.
3. **F-014 — MFA RPC:** manter correção candidata com MFA assurance explícito, `search_path=''` e testes AAL1/AAL2/sem fator/tenant e role incorretos. Não aplicar DDL/migration sem autorização.
4. **F-013 — Auth delete:** manter proposta SECURITY DEFINER restrita para trigger, search_path vazio e testes em Supabase descartável. Sem DDL live ou delete experimental em produção.
5. **F-003 — migrations:** 456 entradas live; fazer comparação completa por versão, nome e checksum/conteúdo contra os ficheiros de main. Não executar migration repair/db push nem alterar ledger.
6. **F-002 — pg_net:** config versionada exclui net e roles cliente são NOLOGIN; confirmar a configuração efetiva Data API por via suportada. Não executar REVOKE/GRANT ou recriar extensão.
7. **F-010/F-009:** branch protection/ruleset e SENTRY_AUTH_TOKEN permanecem sem alterações; qualquer mudança exige autorização e revisão administrativa.
8. Continuar a auditoria de Storage, Auth/session revocation, webhooks/replay, queues/outboxes/crons, backups/PITR, autorização de rotas/IDOR, source maps/log redaction e supply chain.

### F-009 — autorização necessária
O metadado Vercel atual continua a assinalar `SENTRY_AUTH_TOKEN` como `readable-secret`. A alteração exata proposta é mudar o tipo/visibilidade da variável para Secret write-only e avaliar a rotação do token Sentry caso a credencial tenha sido legível por utilizadores não autorizados. Impacto: reduz exposição da credencial e pode exigir atualizar o token no pipeline de upload de source maps. Risco: builds/release uploads podem falhar até a variável estar corretamente configurada. Testes: verificar metadata sem decrypt, executar build/release controlada e confirmar upload de source maps sem revelar o valor. Rollback: restaurar a configuração anterior apenas se necessário, mas preferir novo token com scope mínimo e rotação coordenada. **Nenhuma alteração executada; manter BLOQUEADO À ESPERA DE AUTORIZAÇÃO.**

## Plano revisto — 2027-01-02

1. **F-012 — deployment drift:** main `ff5429b5e336acc762ed692234560128b01f8ffd`; deployment production READY está em `7d8ad315e4ca873a5b7bc0655254806ac657a1a7`, seis commits atrás. Aguardar CI #8816 e E2E #3577; depois confirmar alias customizado e smoke HTTP. Não disparar deploy sem autorização.
2. **F-013 — Auth delete:** migration `20270101150000_align_api_and_member_access_rules.sql` já refletida no ledger live; catálogo confirma as quatro funções sync como SECURITY DEFINER, search_path fixado e sem EXECUTE por roles cliente/Auth admin. Estado RESOLVIDO — A VALIDAR. Executar teste isolado de eliminação Auth, FK SET NULL, trigger e integridade shops; sem deletes em produção.
3. **F-014 — MFA RPC:** permanece warning do Security Advisor. Preparar correção que verifica explicitamente assurance AAL2, mantém tenant + owner/admin, search_path seguro e EXECUTE restrito; matriz AAL1/AAL2/sem fator/tenant errado/role errado. Não aplicar DDL/migration sem autorização específica.
4. **F-003 — migration drift:** ledger 462/max `20270102100000`, main 453 ficheiros. Reconciliar nove entradas por versão, nome e conteúdo/checksum; não executar migration repair/db push nem alterar ledger.
5. **F-009 — Sentry token:** metadados ainda mostram `readable-secret`. Alterar tipo/visibilidade para Secret write-only e avaliar rotação/scope só após autorização específica; validar build/upload de source maps e plano de rollback. Não ler valores.
6. **F-010 — proteção GitHub:** API mostra proteção clássica desativada e checks enforcement off. Preparar regras PR obrigatório, uma aprovação e checks nomeados; alterar apenas com autorização.
7. **F-002:** confirmar configuração efetiva PostgREST por via suportada; não alterar grants/pg_net.
8. **Novas rotas de email:** adicionar testes runtime de owner/admin, tenant isolation, same-origin/CSRF e limites; a revisão estática não substitui testes. Publicação Resend deve continuar exclusiva a platform admin e não ser executada em auditoria.
9. Manter F-005/F-006/F-007/F-008 e áreas críticas de Storage, Auth/session revocation, webhooks/replay, queues/outboxes, cron, backups/PITR e supply chain nos estados registados até evidência suficiente.
10. Sem migrations, SQL de escrita, DDL, grants/policies, secrets, configuração, ruleset, merge ou deploy sem autorização explícita.
