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
