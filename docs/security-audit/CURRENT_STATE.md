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
