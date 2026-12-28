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
