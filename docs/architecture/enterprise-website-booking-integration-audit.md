# Auditoria — integração de marcações em websites externos

Data: 12-12-2026  
Repositório: `martimfm1/silentra-for-barbers`  
Branch de trabalho: `enterprise/booking-website-integrations`

## Resumo executivo

A arquitetura já suporta marcações públicas por organização e contexto de localização. A página pública existente é reutilizável como base funcional, mas não existia um registo de integrações externas, loader, rota iframe dedicada ou contrato público de integração. O entitlement de landing pages Enterprise não equivale a embed externo.

A escolha de menor risco é **loader JavaScript + iframe cross-origin**. O formulário e a lógica continuam alojados na Silentra; o site do cliente apenas fornece o contentor. Não se recomenda reimplementar o formulário com JavaScript no domínio do cliente nem publicar já uma API genérica de escrita.

## Auditoria do estado encontrado

| Área                 | Estado observado                                                                                        | Consequência                                                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Página pública       | `/barbershops/{slug}` e fluxo Pro/Enterprise com drawer de marcação                                     | Reutilizar o fluxo, sem duplicar UX/validação.                                                                              |
| Dados de marcação    | `GET /api/shops/{shopId}/booking-data`                                                                  | Já aceita `locationId` e filtra catálogo/profissionais segundo as regras da localização.                                    |
| Slots                | `GET /api/shops/{shopId}/slots`                                                                         | A rota antiga não inclui o mesmo contexto completo de localização/serviço; não deve ser promovida como API pública externa. |
| Criação              | `POST /api/bookings`                                                                                    | Já valida localização no tenant, serviço/profissional e usa RPC atómica específica para localização.                        |
| Multi-localização    | `locations`, `location_booking_settings`, `location_booking_services`, `location_booking_professionals` | Base para limitar localizações e catálogo por integração.                                                                   |
| Segurança de framing | `middleware.ts` permite páginas públicas de barbearia e bloqueia páginas privadas                            | É uma base, mas não aplica ainda allowlist por integração.                                                                  |
| CSP estática         | `next.config.ts` deixa as páginas públicas sem `frame-ancestors` restritivo                             | Tem de ser substituída por política dinâmica na rota de embed, sem abrir o resto do site.                                   |
| Integrações          | Não existia `booking_integrations` nem loader público                                                   | Nova fundação necessária.                                                                                                   |
| API externa          | Não existe API versionada de booking para terceiros                                                     | Adiar até extrair o Booking Engine partilhado.                                                                              |

## Decisão

1. **V1: iframe cross-origin** com loader pequeno, modo inline e modal.
2. **Não** publicar um widget que copie o formulário, nem expor Supabase/PostgREST.
3. **Não** transformar as rotas internas atuais numa API pública sem versionamento e contrato.
4. Preservar a página pública atual como fallback e canal de reservas independente.

## Segurança definida

- Registo associado a `barbershop_id` e `shop_id`, com FK composta para impedir associação cruzada.
- Identificador público aleatório não é considerado segredo nem autorização.
- Origens HTTPS exatas, sem wildcards, path, query ou fragmento.
- IDs de localização validados no servidor contra a organização da sessão.
- RLS ativado e acesso direto revogado para `public`, `anon`, `authenticated` e `service_role`; apenas permissões explícitas de serviço são concedidas.
- Gestão exclusiva de Enterprise através de sessão e permissão `team`.
- Não há credenciais service-role no browser.
- Antes de ativar o iframe, ainda é obrigatório validar Origin em cada pedido público, emitir CORS específico, CSP `frame-ancestors` dinâmico, rate limits por IP/tenant/integração e validar o protocolo `postMessage`.

## Implementado nesta branch

- Migration para `public.booking_integrations`, com isolamento RLS, origem allowlist, localizações permitidas, aparência e estado.
- API autenticada `GET/POST/PATCH /api/enterprise/booking-integrations`.
- Validação de plano Enterprise, permissão, origem HTTPS, configuração visual e pertença de localizações.
- FK composta entre organização e perfil público.
- QA contratual inicial e script registado no `package.json`.
- Documentação de developers e guia de segurança/decisão.
- Entrada no changelog.

## Progresso da segunda fase

- Implementados `GET /embed/booking/{publicKey}` e loader `public/embed/v1.js`.
- O endpoint resolve a integração ativa, aplica rate limit por IP/integração e define CSP `frame-ancestors` com origens HTTPS exatas.
- O iframe usa a página pública existente em modo de marcação; a chave de integração é validada nos endpoints de catálogo e criação de reservas.
- As localizações são filtradas no catálogo e revalidadas na escrita da reserva.
- O proxy deixa a rota embed usar a CSP dinâmica própria.

## Ainda não pronto para produção

1. UI de gestão em definições Enterprise.
2. Aplicação integral de tema/cor configurados à experiência do booking drawer.
3. Testes E2E reais de origem autorizada/rejeitada, integração desativada, localização cruzada, acessibilidade e mobile.
4. Verificação da CSP efetiva em browsers reais.
5. Execução da migration e QA contra staging com schema real.

Não ativar em produção antes destes gates. A API pública de terceiros continua adiada.

## Testes

Foi adicionado um teste estático de contratos para o registo e respetivas regras. Não foi possível executar `pnpm typecheck`, lint, build ou E2E neste ambiente GitHub remoto; a aprovação do PR deve aguardar execução desses comandos num ambiente com dependências e variáveis de teste. A migration também não foi aplicada a qualquer projeto Supabase.
