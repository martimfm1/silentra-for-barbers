# Registo cumulativo de findings

**Baseline:** 2026-12-28  
**Nota:** os findings abaixo refletem observações recolhidas no ciclo de auditoria de 28/12/2026. Antes de implementar qualquer correção, confirmar que continuam presentes na `main` e no ambiente relevante.

## F-001 — Política de leitura pública de serviços

- **Severidade:** Média
- **Estado:** ABERTO
- **Confiança:** Confirmado quanto à falha de leitura; risco de exposição adicional é preventivo/latente.
- **Área:** Supabase / RLS / booking público

### Observação
A policy `services_public_booking_read` consulta `locations` e `location_services`, mas o role `anon` não tem SELECT nessas tabelas. Uma consulta direta de serviços como `anon` falhou com SQLSTATE 42501 (permissão negada em `public.locations`). A policy também não replica explicitamente todas as condições de visibilidade pública e estado ativo presentes na política de leitura pública de shops.

### Impacto
A leitura pública de serviços pode falhar para visitantes anónimos. A condição incompleta representa também risco latente caso existam serviços associados a shops privados/inativos ou se os dados mudarem. No snapshot observado, os serviços devolvidos pertenciam a shops atualmente públicos e ativos; não foi demonstrada exposição atual de serviços privados.

### Próximo passo
Revalidar a policy e o comportamento real de booking anónimo. Desenhar uma solução que valide shop público/ativo, serviço ativo e visibilidade da localização sem conceder SELECT amplo em tabelas internas.

---

## F-002 — Grants excessivos na extensão pg_net

- **Severidade:** Alta
- **Estado:** ABERTO
- **Confiança:** Confirmado quanto aos grants; exposição/abuso via API não verificados.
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
- **Estado:** EM INVESTIGAÇÃO
- **Confiança:** Falhas de teste observadas; causa funcional ainda precisa de validação na main.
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
