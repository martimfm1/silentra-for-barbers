# Integração de marcações Silentra — Enterprise

Estado: registo Enterprise, configuração básica, wrapper iframe com CSP dinâmica, loader v1 e eventos de ciclo de vida estão implementados. A aplicação integral do tema no booking drawer, idempotência da escrita, painel de eventos/erros e validação E2E em browsers reais continuam como gates de produção.

## Decisão de arquitetura

A integração recomendada é um **iframe cross-origin carregado por um pequeno loader JavaScript**. O website da barbearia mantém o seu domínio, conteúdo, SEO e frontend. A Silentra controla a experiência de marcação, disponibilidade, validação e persistência.

| Opção                                           | Decisão               | Motivo                                                                              |
| ----------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------- |
| Widget JavaScript que reimplementa o formulário | Não                   | Duplica lógica e cria divergência de disponibilidade.                               |
| Loader + iframe isolado                         | **Escolhida para v1** | Isola CSS/JS e permite atualizar a experiência sem alterações ao website.           |
| API pública de reservas                         | Adiada                | Ainda não existe contrato público versionado estável; as rotas atuais são internas. |

## Registo Enterprise

Endpoints: `GET/POST/PATCH /api/enterprise/booking-integrations`.

- Requer sessão de membro, permissão `team` e plano `enterprise`.
- `barbershop_id` é sempre derivado da sessão no servidor.
- O perfil `shops` é resolvido no servidor; nunca aceitar `shop_id` ou `organization_id` do browser.
- Origens são HTTPS exatas (scheme + host + port). Não são aceites wildcards, paths, query strings, credenciais ou HTTP.
- Até 20 origens e 100 localizações por integração.
- IDs de localização são validados contra `parent_barbershop_id` e estado ativo.
- `public_key` é um identificador público, não um segredo nem uma autorização.
- `active=false` desativa a integração sem apagar a configuração.

### Exemplo de criação

```http
POST /api/enterprise/booking-integrations
Content-Type: application/json
```

```json
{
  "name": "Website principal",
  "origins": ["https://barbearia.example"],
  "locationIds": [],
  "appearance": {
    "mode": "auto",
    "accentColor": "#10b981",
    "borderRadius": "16px"
  }
}
```

Uma lista vazia de localizações permite selecionar as localizações públicas ativas. Uma lista preenchida restringe a integração às localizações selecionadas.

## Segurança do runtime do embed — gates obrigatórios

1. Resolver `public_key` para integração ativa e validar o header `Origin` por igualdade exata.
2. Emitir `Access-Control-Allow-Origin` apenas para a origem validada; nunca `*` com credenciais.
3. O documento iframe usa CSP `frame-ancestors` com as origens registadas. Páginas autenticadas continuam bloqueadas.
4. `postMessage` valida `event.origin` e `event.source`, com protocolo versionado. Só resize, ready, close e resultado não sensível; nunca PII, tokens ou dados de staff.
5. O iframe não aceita `organization_id` como autoridade. Organização e shop vêm do registo ativo.
6. Rate limits por IP, organização e integração, com falha fechada se o limitador estiver indisponível.
7. Validar localização, serviço, profissional, horário e origem no servidor. A RPC atómica é a última barreira contra concorrência.
8. Não colocar tokens de cliente, chaves Supabase ou service role em snippets.
9. Relaxar `frame-ancestors` apenas na rota pública do embed.
10. Iframe responsivo, teclado acessível, reduced motion e independente do CSS hospedeiro.

## Snippet de instalação

```html
<div id="silentra-booking"></div>
<script
  async
  src="https://barbers.silentra.me/embed/v1.js"
  data-integration="PUBLIC_KEY"
  data-target="#silentra-booking"
></script>
```

Na configuração Enterprise, cria a integração, define as origens HTTPS e as localizações permitidas e copia o snippet gerado pelo dashboard. A rota pública e o loader usam a chave pública da integração; essa chave identifica a configuração, mas não substitui a validação de origem.

## Testes antes do lançamento

- Origem permitida aceite; origem desconhecida, HTTP, wildcard, subdomínio parecido e porta diferente rejeitados.
- Integração desativada não carrega.
- Localização de outra organização rejeitada no registo e na marcação.
- Serviço/profissional fora das atribuições rejeitado.
- Tentativas de enumerar IDs de outras organizações não devolvem dados.
- Rate limit por IP/organização/integração, payload limitado e respostas sem PII.
- Concorrência no mesmo slot não cria dupla marcação.
- Teclado, leitor de ecrã, zoom, mobile e reduced motion.
- Regressão dos fluxos Free/Pro e da página pública atual.

## API pública futura

A versão pública deverá ser `/api/public/booking/v1/...`, com schemas explícitos e apenas catálogo/disponibilidade necessários. Escritas de reservas só depois de centralizar o Booking Engine. Não expor PostgREST nem reutilizar rotas privadas.

## Snippet e configuração

```html
<div id="silentra-booking"></div>
<script
  async
  src="https://barbers.silentra.me/embed/v1.js"
  data-integration="PUBLIC_KEY"
  data-target="#silentra-booking"
  data-height="860"
></script>
```

A chave pública identifica a configuração; não concede permissões de leitura às tabelas. A allowlist CSP limita os websites que podem enquadrar o endpoint embed. A página pública de marcações continua acessível pelo seu URL habitual. O seu CSP permite framing apenas same-origin; websites externos devem usar `/embed/booking/{publicKey}`, que aplica a allowlist por integração.

## Dashboard setup

1. Abre Dashboard → Definições → Integrações em websites (plano Enterprise).
2. Dá um nome à integração e introduz as origens HTTPS exatas do website, incluindo cada variante usada (por exemplo, domínio com e sem `www`).
3. Opcionalmente seleciona as localizações permitidas. Se não selecionares nenhuma, todas as localizações ativas ficam disponíveis.
4. Cria a integração e copia o snippet. Cola-o no HTML do website no local onde queres apresentar a agenda.
5. Se o website usar uma Content Security Policy própria, permite `https://barbers.silentra.me` em `script-src` e `frame-src`.
6. Para suspender temporariamente a integração, usa Desativar no dashboard. A rota embed deixa de ser servida.

A interface atual permite criar, copiar o snippet e ativar/desativar. A edição posterior dos domínios, localizações e aparência está disponível na API de gestão, mas ainda não na UI. A personalização visual guardada será aplicada numa fase seguinte.

## Marcação com vários serviços

O drawer público e o embed Enterprise permitem selecionar até 10 serviços na mesma marcação. O cliente escolhe um profissional que esteja atribuído a todos os serviços; a disponibilidade é calculada para a duração combinada. A Silentra guarda uma única marcação na agenda e uma lista ordenada de serviços com snapshots de preço e duração.

Na rota de criação v1, envia `service` (primeiro serviço selecionado, para compatibilidade) e `serviceIds` (lista ordenada de IDs, incluindo o primeiro). O preço e o pré-pagamento são calculados no servidor; não envies totais calculados pelo browser como fonte de verdade. A lista de espera continua a aceitar um único serviço.

## Loader v1 — modos e eventos

O loader suporta dois modos:

- **Inline** (predefinido): monta a agenda no elemento indicado por `data-target`.
- **Modal**: abre uma janela acessível acionada por botão; suporta Escape e botão de fecho.

Exemplo inline:

```html
<div id="booking"></div>
<script
  async
  src="https://barbers.silentra.me/embed/v1.js"
  data-integration="PUBLIC_KEY"
  data-target="#booking"
></script>
```

Exemplo modal:

```html
<div id="booking-modal"></div>
<script
  async
  src="https://barbers.silentra.me/embed/v1.js"
  data-integration="PUBLIC_KEY"
  data-target="#booking-modal"
  data-mode="modal"
  data-label="Marcar agora"
></script>
```

Eventos DOM emitidos no elemento alvo:

- `silentra:ready`: iframe pronto; `event.detail.version` identifica a versão do protocolo.
- `silentra:resize`: reservado para evolução do protocolo; a altura é aplicada internamente pelo loader.
- `silentra:booking-completed`: reserva concluída; `event.detail.slug` identifica o perfil público, sem dados pessoais.
- `silentra:error`: falha técnica com código não sensível, por exemplo `embed_timeout` ou `iframe_load_failed`.

O host pode subscrever os eventos com JavaScript:

```js
const booking = document.querySelector('#booking');
booking?.addEventListener('silentra:ready', () => {
  console.info('Silentra booking ready');
});
booking?.addEventListener('silentra:booking-completed', () => {
  window.dataLayer?.push({ event: 'silentra_booking_completed' });
});
booking?.addEventListener('silentra:error', (event) => {
  console.error('Silentra embed error:', event.detail?.code);
});
```

## Exemplo React

```tsx
import { useEffect, useRef } from 'react';

export function SilentraBooking({
  integrationKey,
}: {
  integrationKey: string;
}) {
  const target = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = target.current;
    if (!element) return;
    const script = document.createElement('script');
    script.src = 'https://barbers.silentra.me/embed/v1.js';
    script.async = true;
    script.dataset.integration = integrationKey;
    script.dataset.target = '#silentra-booking-react';
    element.appendChild(script);
    const onComplete = () => {
      // Atualiza apenas o estado da aplicação hospedeira.
    };
    element.addEventListener('silentra:booking-completed', onComplete);
    return () => {
      element.removeEventListener('silentra:booking-completed', onComplete);
      script.remove();
      element.replaceChildren();
    };
  }, [integrationKey]);

  return <div id="silentra-booking-react" ref={target} />;
}
```

## Troubleshooting

| Sintoma                 | Verificação                                                                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Integração indisponível | Confirma se está ativa e se o plano Enterprise continua elegível.                                                                   |
| Erro de origem          | Regista a origem HTTPS exata, incluindo porta e variante com/sem `www`.                                                             |
| Iframe não aparece      | Confirma `data-target`, CSP do website (`script-src` e `frame-src`) e bloqueadores de conteúdo.                                     |
| Altura cortada          | Atualiza para o loader v1 e confirma que o site não aplica `height` ou `overflow` ao iframe.                                        |
| Modal não abre          | Confirma `data-mode="modal"` e que o alvo existe quando o script é executado.                                                       |
| iOS Safari não conclui  | Testa sem bloqueadores, confirma cookies/privacidade e verifica que o domínio Silentra não está bloqueado por política de conteúdo. |

## Limites de lançamento

O loader/iframe não constitui ainda uma API pública genérica. A escrita continua a passar pelo fluxo de booking existente e respetiva RPC atómica. Não publicar credenciais de serviço nem expor endpoints internos como API para terceiros. A chave pública é um identificador de configuração e a allowlist/CSP é aplicada pelo servidor; nunca deve ser tratada como segredo.

## Idempotência de marcações

O loader oficial usa os endpoints v1 existentes e envia um `Idempotency-Key` UUID em cada submissão externa de marcação ou lista de espera. O cliente mantém a mesma chave quando repete exatamente o mesmo pedido após uma falha de rede ou reload do iframe; se os dados forem alterados, cria uma chave nova.

A API calcula uma impressão digital HMAC do pedido normalizado (sem guardar os dados pessoais no registo de idempotência). A RPC `create_booking_for_integration_idempotent_atomic` serializa pedidos concorrentes com um advisory transaction lock e grava a referência da marcação na mesma transação que cria a reserva. A lista de espera guarda a chave e a impressão digital na própria linha da entrada, protegidas por um índice único por integração, para recuperar o mesmo registo em retries concorrentes. Repetições com a mesma chave e os mesmos dados devolvem a marcação existente com HTTP 200 e `Idempotency-Replayed: true`; reutilizar a chave com dados diferentes devolve HTTP 409 / `IDEMPOTENCY_KEY_CONFLICT`. A mesma regra aplica-se às submissões da lista de espera.

A chave é scoped à integração e não é uma credencial. A reserva continua a ser criada pelas RPCs oficiais `create_booking_for_location_atomic` ou `create_booking_atomic`; não existe um motor de reservas paralelo.

## Atividade e auditoria

O dashboard permite consultar os últimos 50 eventos por integração. São registados eventos de marcação criada, repetição idempotente, falha de criação com código tipado, alterações/ativação da integração e rejeições de origem. O histórico não guarda nome, email, telefone, conteúdo do pedido nem a origem arbitrária que foi rejeitada. O acesso exige owner/admin da organização Enterprise.

## Contrato de erros

| HTTP | Código                           | Significado                                                       |
| ---- | -------------------------------- | ----------------------------------------------------------------- |
| 400  | `IDEMPOTENCY_KEY_REQUIRED`       | Falta uma chave UUID para a submissão do embed.                   |
| 409  | `IDEMPOTENCY_KEY_CONFLICT`       | A chave já foi utilizada com dados diferentes.                    |
| 409  | `IDEMPOTENT_BOOKING_UNAVAILABLE` | A referência da marcação original já não está disponível.         |
| 409  | `WAITLIST_DUPLICATE`             | Já existe uma entrada ativa equivalente na lista de espera.       |
| 403  | `EMBED_SESSION_INVALID`          | A sessão assinada expirou ou não corresponde ao contexto interno. |
| 403  | `ENTERPRISE_PLAN_REQUIRED`       | A organização deixou de ter entitlement Enterprise ativo.         |
| 429  | `RATE_LIMITED`                   | Limite de utilização atingido; respeitar `Retry-After`.           |
| 503  | `IDEMPOTENCY_UNAVAILABLE`        | A configuração HMAC do servidor não está disponível.              |

Os endpoints legados `/api/bookings` e `/api/shops/{id}/booking-data` são internos e não devem ser chamados diretamente por websites externos. O contrato suportado para websites é o loader `/embed/v1.js` e os endpoints embed v1 documentados abaixo; não é uma API server-to-server.

## API pública de embed v1

A API v1 é uma interface de browser destinada à integração através do iframe/loader oficial. Não é uma API server-to-server nem aceita a chave pública como única autenticação. Todos os pedidos do booking incorporado têm de incluir o token de sessão assinado pelo wrapper:

```http
X-Silentra-Embed-Session: <short-lived-signed-token>
```

O token tem validade limitada, está associado à integração, ao perfil e a uma origem HTTPS autorizada, e é validado no servidor. As chamadas API executadas dentro do iframe também têm de corresponder à origem da própria aplicação Silentra; esta verificação é distinta da origem do website hospedeiro. O loader não o expõe à página hospedeira nem o coloca no URL. O wrapper só entrega o token à aplicação de booking depois de validar a origem do website hospedeiro e receber o sinal de hidratação da aplicação interna. A navegação interna usa `strict-origin-when-cross-origin`; como o token nunca está no URL, o referrer não transporta credenciais.

| Método | Endpoint                                                                | Função                                                                         |
| ------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| GET    | `/api/v1/booking-integrations/{publicKey}/availability?date=YYYY-MM-DD` | Disponibilidade, catálogo e localizações permitidas.                           |
| POST   | `/api/v1/booking-integrations/{publicKey}/bookings`                     | Cria uma reserva através do Booking Engine existente. Exige `Idempotency-Key`. |
| POST   | `/api/v1/booking-integrations/{publicKey}/waitlist`                     | Submete um pedido à lista de espera existente.                                 |

O endpoint de disponibilidade tem quota própria por integração/IP (120 pedidos por 10 minutos). A criação de reservas e a lista de espera mantêm também os respetivos limites e validações existentes. As respostas de erro da camada v1 incluem `success: false`, `code` e `error`; os erros do Booking Engine mantêm os respetivos códigos de domínio.

A página incorporada executa estes pedidos automaticamente. O website hospedeiro deve instalar o snippet oficial e ouvir os eventos DOM; não deve tentar obter, guardar ou transmitir o token de sessão. Os endpoints v1 não são uma credencial pública para chamadas server-to-server.

Erros v1 seguem o envelope `{ success: false, code, error }`. Os códigos de infraestrutura incluem `INVALID_REQUEST`, `EMBED_SESSION_INVALID`, `RESOURCE_NOT_FOUND`, `BOOKING_CONFLICT`, `RATE_LIMITED` e `SERVICE_UNAVAILABLE`; códigos de domínio mais específicos do Booking Engine são preservados.

O token de sessão é entregue e utilizado pelo contexto de booking incorporado; não deve ser copiado para código público do website hospedeiro, analytics ou logs.
