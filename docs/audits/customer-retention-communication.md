# Auditoria de retenção e comunicação pós-marcação

**Data:** 12 de dezembro de 2026  
**Âmbito:** portal do cliente, ciclo de vida das marcações, notificações, automações, marketing, fidelização e custos operacionais.

## Resultado da auditoria

A plataforma já dispõe das peças principais e não precisa de um segundo portal nem de outro motor de notificações ou fidelização.

| Capacidade                   | Implementação encontrada                                                                        |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| Histórico de marcações       | `/my-bookings`, com separação entre próximas e anteriores                                       |
| Repetição de marcação        | URL de nova marcação pré-preenchida com serviço e barbeiro anteriores, quando ainda disponíveis |
| Reagendamento e cancelamento | Ações no portal, com validação server-side de disponibilidade, antecedência e limites           |
| Lembretes                    | Outbox transacional de 24 horas e opção de 2 horas                                              |
| Push do cliente              | Opt-in por dispositivo, associado ao email confirmado no portal                                 |
| Preferências promocionais    | Consentimento separado por barbearia e canal (email/SMS), com revogação                         |
| Fidelização                  | Programa existente de pontos, regras de acumulação, recompensas e resgates                      |
| Entregas                     | Histórico de atividade por marcação, tentativas e estados de email/push                         |

## Lacuna comprovada e correção

Foram identificados dois caminhos legados de automações promocionais que enviavam emails diretamente através do transporte transacional, sem verificar `marketing_contact_preferences`:

1. `lib/automations/dispatch-appointment.ts`: ações de email de regras ligadas à criação, conclusão e cancelamento de marcações.
2. `app/api/cron/automations/route.ts`: follow-ups de clientes inativos.

Isto contornava o controlo de consentimento já aplicado ao dispatcher de campanhas.

**Correção aplicada nesta branch:**

- Ambos os caminhos consultam agora `getConsentedMarketingEmails`, com âmbito da barbearia e email normalizado.
- A ausência de consentimento, ou a falha ao consultar preferências, bloqueia o envio (fail closed).
- Os emails incluem uma ligação de cancelamento de subscrição assinada e associada à barbearia/email.
- Follow-ups de inatividade ficam limitados a uma execução por cliente/barbearia em qualquer regra durante 30 dias, evitando que várias regras ou execuções frequentes repitam a mesma mensagem.
- A consulta de consentimento é limitada aos clientes realmente inativos com email, reduzindo leituras desnecessárias.
- As comunicações transacionais de confirmação, alteração, cancelamento e lembrete não foram ligadas ao consentimento promocional; mantêm o fluxo operacional existente.
- O pedido dedicado de avaliação pós-atendimento continua no fluxo próprio, separado das regras promocionais genéricas.

## Experiência do cliente e decisões

### Repetir uma marcação

A base existente é adequada: o histórico fornece um link para iniciar uma nova marcação com o serviço e, quando aplicável, o barbeiro anterior. O formulário público continua a ser o ponto de confirmação, pelo que a disponibilidade e os preços atuais são sempre revalidados. Não se deve copiar automaticamente uma data/hora antiga nem reservar um horário sem confirmação.

### Fidelização

Manter o programa de pontos/recompensas existente e a configuração por barbearia. Não introduzir streaks, pontos paralelos, descontos automáticos ou campanhas de reativação globais. Qualquer mensagem promocional associada à fidelização deve usar o consentimento do canal e respeitar a revogação.

### Clientes sem conta

O fluxo público continua sem exigir registo. O histórico autenticado por código enviado ao email é uma funcionalidade opcional. A repetição através de link público não deve exigir que o cliente crie uma conta.

### Preferências e contexto

- Preferências de email/SMS promocional são independentes das mensagens necessárias para executar uma marcação.
- Push é opt-in por dispositivo e pode ser desligado nas definições do browser/iOS.
- Não converter automaticamente o consentimento de cookies, email transacional ou fornecimento de telefone em consentimento de marketing.

## Fiabilidade, duplicações e cancelamentos

A infraestrutura existente usa uma outbox com chave única por marcação/horário, reserva atómica de eventos, recuperação de leases expiradas e limite de tentativas. O worker volta a verificar o estado e a data da marcação antes de enviar, evitando lembretes de marcações entretanto canceladas ou alteradas.

O email é registado antes do push best-effort. Isto evita reenviar o email quando apenas o push falha, mas significa que a falha de push fica registada e não é automaticamente repetida pelo worker de lembretes. Mantém-se esta escolha para evitar duplicações e tráfego adicional; uma futura repetição de push deverá ter uma fila própria e idempotência por endpoint.

## Desempenho e custos

- O cron de lembretes já corre a cada 10 minutos (144 verificações/dia), mas usa lotes limitados e só envia quando existem eventos elegíveis.
- Cada marcação Pro/Enterprise pode originar um lembrete de 24h e, se ativado pela barbearia, outro de 2h. Cada evento tenta um email e um envio push para as subscrições ativas.
- A opção de 2h vem desligada por omissão; não se adicionou nenhum cron ou fornecedor.
- A consulta de consentimentos das automações é feita em lotes de até 200 emails, através do helper existente.
- A alteração não cria tabelas, migrations, dependências ou chamadas de fornecedor adicionais para destinatários sem consentimento.
- O custo variável permanece essencialmente associado a emails efetivamente aceites e a operações push por subscrição ativa.

## Testes

Foi reforçado `scripts/qa/communication-growth.mjs` para verificar os dois caminhos legados, a consulta de consentimento, o bloqueio de destinatários sem autorização e a presença de ligação de cancelamento de subscrição.

A suite existente `qa:appointment-rescheduling`, `qa:barber-booking-email`, `qa:customer-pwa`, `qa:notification-center` e `qa:feature-workflows` cobre os contratos de histórico, reagendamento, cancelamento, lembretes, outbox, push e entrega.

**Limitação:** estes testes de contrato validam integração e guardas no código; não substituem testes de integração com Brevo, Supabase Cron ou dispositivos push reais. Não foi feito qualquer envio de teste a clientes.

## Fora do âmbito desta alteração

- Não alterar os prazos de lembrete nem ativar a opção de 2h por defeito.
- Não enviar campanhas, mensagens de reativação ou recompensas sem consentimento verificável.
- Não criar um segundo sistema de fidelização ou preferências.
- Não forçar a criação de conta para reservar ou repetir uma marcação.
