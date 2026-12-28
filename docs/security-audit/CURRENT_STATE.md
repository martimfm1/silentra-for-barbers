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
