# Twilio Notifications — estado e operação

## Estado atual

A integração Twilio está preparada, mas **desativada por defeito**. Não são feitos pedidos à API Twilio enquanto `SILENTRA_TWILIO_NOTIFICATIONS_ENABLED` não estiver explicitamente definido como `true`.

Não configurar este valor na Vercel enquanto a conta Twilio não tiver saldo e a integração não tiver passado pelos testes de homologação. O saldo mínimo/top-up não é gerido nem recarregado pela aplicação.

## Variáveis de ambiente (server-only)

- `SILENTRA_TWILIO_NOTIFICATIONS_ENABLED=false` — kill switch global. Tem de ser `true` para permitir envios.
- `TWILIO_ACCOUNT_SID` — SID da conta Twilio.
- `TWILIO_AUTH_TOKEN` — token privado da conta Twilio.
- `TWILIO_SMS_MESSAGING_SERVICE_SID` — Messaging Service para SMS (preferido).
- `TWILIO_SMS_FROM` — remetente SMS alternativo quando não existe Messaging Service.
- `TWILIO_WHATSAPP_FROM` — remetente WhatsApp central no formato E.164.
- `TWILIO_CREDENTIALS_ENCRYPTION_KEY` — chave de 32 bytes (hexadecimal ou Base64) para cifrar credenciais de subcontas.
- `TWILIO_STATUS_CALLBACK_URL` — URL pública opcional do callback de estados.
- `TWILIO_WHATSAPP_TEMPLATE_<EVENT>_PT` e `_EN` — 12 Content SIDs Utility aprovados, seis eventos em português e inglês. Os remetentes próprios guardam as variantes de idioma por barbearia.

Nunca usar prefixo `NEXT_PUBLIC_` nestas variáveis. Não guardar Auth Tokens em texto simples nem em logs.

## Canais e modelo híbrido

- O remetente central é a opção predefinida para as barbearias sem integração própria.
- Um remetente próprio pode ser resolvido a partir do registo por barbearia depois de a ligação estar validada. A credencial fica cifrada com AES-256-GCM e os Content SIDs Utility ficam associados à WABA/subconta de cada barbearia; o registo e a resolução server-side estão preparados. O Embedded Signup/Tech Provider e o fluxo de ativação da ligação ainda não estão implementados.
- A ligação de números próprios via Embedded Signup/Tech Provider ainda requer onboarding e aprovação da Meta/Twilio; não é ativada por esta base.
- Os templates WhatsApp devem ser templates Utility aprovados e identificados por Content SID. O idioma PT/EN é escolhido pelo idioma configurado na barbearia e guardado com a mensagem para garantir que eventuais SMS fallback/callbacks posteriores mantêm o mesmo idioma. Todos os 12 templates devem usar a mesma ordem de variáveis: `{{1}}` nome do cliente, `{{2}}` serviço, `{{3}}` profissional, `{{4}}` data, `{{5}}` hora, `{{6}}` nome da barbearia e `{{7}}` morada. Os templates de pedido devem dizer explicitamente que ainda aguardam confirmação. Não enviar texto livre fora da janela de atendimento.

## Plafond SMS

- Free e Enterprise: sem acesso a SMS nem a pacotes adicionais.
- Pro: 100 segmentos incluídos por mês, com renovação em cada aniversário mensal do início do período da subscrição/atribuição Pro; o plafond incluído não acumula.
- Créditos comprados: acumulam e são consumidos depois do plafond incluído.
- Cada segmento consome um crédito. O backend deve calcular segmentos antes de enviar.
- `grant_notification_sms_credits` é exclusivo de `service_role`; só conceder créditos depois de confirmar manualmente o pagamento do pacote.
- Quando não houver saldo, o fallback SMS deve ser ignorado; WhatsApp/email/Push continuam independentes.

Os preços e tamanhos dos pacotes adicionais ainda não estão codificados como catálogo, para não transformar estimativas comerciais numa tarifa de produção sem validação.

## Remetentes e callbacks

- As credenciais de subcontas ficam cifradas com AES-256-GCM usando `TWILIO_CREDENTIALS_ENCRYPTION_KEY` (32 bytes, hexadecimal ou Base64).
- A tabela `notification_senders` não é acessível por browser roles; o adaptador resolve o sender ativo por barbearia e usa o número central como predefinição.
- As mensagens são registadas sem guardar o telefone do destinatário nem o conteúdo.
- O callback de estado usa `TWILIO_STATUS_CALLBACK_URL` (ou a origem pública da aplicação) e valida `X-Twilio-Signature` com o Auth Token da conta correspondente.
- O estado `accepted` não significa entregue; o callback atualiza para `sent`, `delivered`, `read`, `undelivered` ou `failed`.
- O dispatcher só envia quando existe um registo de aceitação da versão actual da Política de Reservas na auditoria da própria marcação; marcações antigas ou sem aceitação explícita ficam bloqueadas. A versão aceite fica guardada em cada mensagem para validar eventuais callbacks/fallbacks posteriores.
- O dispatcher está ligado aos pedidos/confirmações de marcação, lembretes 24h/2h, cancelamentos e reagendamentos. Seleciona o template PT/EN pelo idioma da barbearia e mantém esse idioma guardado para callbacks/fallbacks posteriores. Os lembretes WhatsApp não dependem de existir email na marcação. Todos os eventos continuam sem enviar enquanto a flag global estiver desligada.

## Segurança e operação

- A integração deve ser chamada apenas no servidor.
- Validar números E.164 e usar templates aprovados.
- Nunca registar número de telefone, corpo, ContentVariables, Auth Token ou resposta completa da Twilio.
- Tratar erros de rede como resultado desconhecido: a Twilio pode ter aceite a mensagem antes de a ligação falhar.
- Usar chaves de idempotência estáveis por evento/canal. Os callbacks finais de WhatsApp reservam o fallback SMS uma única vez.
- Confirmar a entrega final através de callbacks de estado antes de apresentar o estado como entregue.
- Os transportes SMS legados não fazem chamadas Twilio; todo o envio transacional tem de passar pelo dispatcher que verifica plano, segmento, plafond e ledger.
- A feature flag fica desligada até haver saldo, remetentes verificados, templates aprovados e testes em ambiente controlado.

## Pré-validação no Centro de Controlo

A consola Silentra Admin inclui uma verificação de prontidão Twilio na secção **Incidentes e diagnóstico**. A verificação:

- Confirma a presença/formato das variáveis de ambiente necessárias, sem revelar os respetivos valores.
- Confirma que as cinco tabelas da migration estão acessíveis pela service role.
- Confirma que o callback está em HTTPS e aponta para `/api/webhooks/twilio/status`.
- Não faz chamadas à API Twilio, não envia mensagens e não verifica saldo nem aprovação externa dos templates.

## Ativação de produção — checklist de uma só vez

1. Na conta Twilio, adicionar saldo e validar a conta/remetentes para SMS e WhatsApp. Se usares Messaging Service, adicionar pelo menos um número SMS elegível ao respetivo Sender Pool; se usares `TWILIO_SMS_FROM`, confirmar que o número pertence à mesma conta/subconta usada nas credenciais.
2. Configurar na Vercel `TWILIO_ACCOUNT_SID` e `TWILIO_AUTH_TOKEN`.
3. Criar os 12 templates Utility (seis eventos × PT/EN) na WABA correcta, obter aprovação da Meta e configurar os Content SIDs. Só enviar templates no estado `Approved`; manter a mesma ordem dos placeholders `{{1}}` a `{{7}}` em PT e EN.
4. Configurar `TWILIO_WHATSAPP_FROM`.
5. Configurar `TWILIO_SMS_MESSAGING_SERVICE_SID` ou `TWILIO_SMS_FROM`.
6. Configurar `TWILIO_STATUS_CALLBACK_URL=https://barbers.silentra.me/api/webhooks/twilio/status`.
7. Gerar e guardar `TWILIO_CREDENTIALS_ENCRYPTION_KEY` (32 bytes) para futuras ligações próprias.
8. Aplicar a migration `20261230030000_twilio_notifications_foundation.sql` na base de dados de produção.
9. Confirmar que o diagnóstico Twilio está pronto e fazer um envio controlado para números internos.
10. Só depois alterar `SILENTRA_TWILIO_NOTIFICATIONS_ENABLED=true` e promover o deploy correspondente.

A aplicação não consegue garantir saldo, aprovação dos números, aprovação dos templates Utility ou a validade comercial da conta sem uma verificação no painel/na API do fornecedor. Estas verificações externas são obrigatórias antes do primeiro envio.

Os preços/tamanhos dos pacotes SMS adicionais e o Embedded Signup/Tech Provider para self-service de remetentes próprios continuam fora desta primeira ativação; a conta central já pode suportar o arranque sem esses módulos.
