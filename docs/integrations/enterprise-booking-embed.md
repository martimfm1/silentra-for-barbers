# Integração de marcações Silentra — Enterprise

Estado: registo de integrações, configuração no dashboard, wrapper iframe por chave pública e loader versionado estão implementados. A aparência é guardada no registo, mas a aplicação visual completa e a validação E2E/staging continuam pendentes. Não ativar em produção antes de CI, E2E e staging.

## Decisão de arquitetura

A integração recomendada é um **iframe cross-origin carregado por um pequeno loader JavaScript**. O website da barbearia mantém o seu domínio, conteúdo, SEO e frontend. A Silentra controla a experiência de marcação, disponibilidade, validação e persistência.

| Opção | Decisão | Motivo |
| --- | --- | --- |
| Widget JavaScript que reimplementa o formulário | Não | Duplica lógica e cria divergência de disponibilidade. |
| Loader + iframe isolado | **Escolhida para v1** | Isola CSS/JS e permite atualizar a experiência sem alterações ao website. |
| API pública de reservas | Adiada | Ainda não existe contrato público versionado estável; as rotas atuais são internas. |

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
  "appearance": { "mode": "auto", "accentColor": "#10b981", "borderRadius": "16px" }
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
<script async src="https://barbers.silentra.me/embed/v1.js"
  data-integration="PUBLIC_KEY"
  data-target="#silentra-booking"></script>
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
<script async src="https://barbers.silentra.me/embed/v1.js"
  data-integration="PUBLIC_KEY"
  data-target="#silentra-booking"
  data-height="860"></script>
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
