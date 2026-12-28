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
