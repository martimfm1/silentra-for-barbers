# Cron e workers agendados

## Princípio

Tarefas frequentes que alteram dados da aplicação devem correr no Supabase/Postgres sempre que a operação puder ser executada por uma função SQL. Isto evita dependência das limitações de frequência do Vercel Cron e reduz latência de rede.

## Campanhas de marketing e aniversários

O worker de marketing é executado pelo **Supabase Cron** a cada 5 minutos através do job `silentra-marketing`. A migration `20261122140747_schedule_marketing_cron.sql` agenda o endpoint `/api/cron/marketing` e reutiliza o URL e segredo HMAC já existentes no Supabase Vault:

- `silentra_booking_outbox_url` — URL base do worker de automações de marcações; a migration deriva o endpoint de marketing.
- `silentra_booking_outbox_cron_secret` — segredo HMAC partilhado com `BOOKING_OUTBOX_CRON_SECRET` (ou `CRON_SECRET`) no ambiente de produção.

O segredo nunca é incluído no pedido HTTP: o Supabase assina o timestamp com HMAC-SHA256 e o endpoint valida a assinatura e uma janela máxima de cinco minutos. O job processa campanhas de aniversário, campanhas agendadas e destinatários em fila. O workflow `.github/workflows/marketing-cron.yml` fica disponível apenas para execução manual de emergência.

A execução regista contagens de campanhas, destinatários enviados/falhados e duração nos logs `[MARKETING_CRON]`. A configuração da mensagem é gerida em `/api/messages/birthdays`; não existe uma rota independente `/api/cron/birthdays`. A migration `20261022161843_reconcile_legacy_birthday_campaigns.sql` recupera configurações antigas ativas sem substituir campanhas existentes.

## Conclusão automática de marcações

A função canónica é:

```sql
public.process_automatic_booking_completion()
```

Ela marca como `completed` as marcações `scheduled` cuja hora final já passou e cuja barbearia tem `auto_complete_bookings = true`.

O scheduler é Supabase Cron (`pg_cron`) e corre a cada 10 minutos através do job:

```text
silentra-booking-completion
```

A configuração está em:

```text
supabase/migrations/20260827180000_schedule_booking_completion_with_pg_cron.sql
```

## Fila de automações de marcações concluídas

O trigger `appointments_enqueue_booking_completed_automation` cria um evento idempotente em `booking_automation_outbox` sempre que uma marcação muda para `completed`. O worker `/api/cron/booking-automation-outbox` reclama lotes com `FOR UPDATE SKIP LOCKED`, tenta novamente com atraso exponencial e recupera leases abandonadas. O endpoint aceita `BOOKING_OUTBOX_CRON_SECRET` (preferencial) ou `CRON_SECRET`.

O agendamento de alta frequência deve ser feito pelo Supabase Cron através de `pg_net`, com URL e segredo HMAC guardados no Vault; não adicionar um cron horário ao Vercel Hobby. O pedido HTTP tem timeout de 15 segundos para tolerar arranques a frio do Vercel.

## Lembretes automáticos de marcações

As definições de marcações permitem ativar o lembrete automático **24 horas antes** e, opcionalmente, um segundo lembrete **2 horas antes** (apenas quando o primeiro está ativo). Ambos estão disponíveis nos planos Pro e Enterprise. O trigger `appointments_sync_reminder` coloca na fila apenas marcações `scheduled` elegíveis. O worker `/api/cron/appointment-reminders` envia emails localizados (PT/EN) através do Brevo; o Push para clientes é adicional e depende das subscrições ativas.

A fila `appointment_reminder_outbox` é idempotente por marcação e instante agendado, cancela lembretes pendentes quando a marcação é cancelada ou reagendada, usa `FOR UPDATE SKIP LOCKED`, recupera leases abandonadas e aplica novas tentativas com atraso exponencial. Cada tentativa de comunicação transacional também fica registada na timeline da marcação como `appointment.notification_delivery`, com um evento separado por canal (email/Push), estado técnico e contagens, sem destinatários, conteúdo ou respostas sensíveis do fornecedor. O estado `accepted` significa que o fornecedor aceitou o pedido; não confirma a entrega final no dispositivo ou caixa de entrada. Push sem configuração ou sem subscrição ativa é registado como tal e não como falha de email. Cada email usa o UUID estável do evento como chave de idempotência da API transacional Brevo. O fornecedor rejeita um pedido repetido com a mesma chave durante 30 minutos; a aplicação trata essa resposta como entrega previamente aceite e conclui o evento. A proteção do fornecedor tem uma janela limitada a 30 minutos, pelo que uma indisponibilidade prolongada da base de dados que ultrapasse essa janela ainda requer reconciliação operacional. Após a aceitação do email, o evento é concluído antes da tentativa de Push, evitando que uma falha de Push provoque o reenvio do email. O Supabase Cron verifica a fila a cada 10 minutos, mas só invoca a Vercel quando existe um evento `pending` disponível ou uma lease `processing` abandonada há mais de 15 minutos. Sem trabalho elegível, não existe pedido HTTP nem invocação Vercel.

A migration de agendamento deriva o endpoint `/api/cron/appointment-reminders` a partir de `silentra_booking_outbox_url`; não é necessário guardar um segundo URL. O segredo do Vault `silentra_booking_outbox_cron_secret` tem de corresponder a `BOOKING_OUTBOX_CRON_SECRET` no ambiente de produção da Vercel. `CRON_SECRET` fica reservado ao worker de expiração de subscrições.

## Avisos de fim de subscrição

O endpoint `/api/cron/subscription-expiry-reminders` é verificado pelo Supabase Cron a cada cinco minutos, mas só é chamado quando existe trabalho elegível. A própria função SQL `expire_manual_subscriptions()` é executada dentro do Postgres; a Vercel só é chamada pelo Supabase quando essa função colocou avisos finais na fila, existem avisos `pending` disponíveis, leases abandonadas ou chegou a data local de um aviso de três/um dias. Os dois agendamentos diários equivalentes foram removidos do Vercel Cron; o segredo HMAC correspondente permanece no Supabase Vault e em `CRON_SECRET` no ambiente de produção.

O worker envia avisos por email **3 dias e 1 dia antes**, mais um aviso final no momento da expiração para subscrições manuais, usando o calendário de `Europe/Lisbon`:

- Subscrições pagas manuais ativas ou em período experimental: recebem os avisos de 3 dias, 1 dia e o aviso final de expiração.
- Subscrições Stripe: recebem os avisos de 3 e 1 dias apenas quando o cancelamento no fim do período já está agendado; subscrições com renovação automática não recebem alertas de fim.
- Subscrições com override de plano ou uma atribuição administrativa ativa são excluídas, porque o acesso não depende do fim da subscrição faturada.

A tabela `subscription_expiry_reminder_outbox` garante uma entrada por subscrição, data de fim e marco (3/1/0 dias), com reclamação concorrente, recuperação de leases abandonadas e novas tentativas em caso de falha. Os registos históricos de sete dias são preservados, mas já não são criados nem enviados. O envio é feito através do Brevo e o endpoint regista apenas contagens e identificadores operacionais, sem expor endereços de email nos logs. Não existe fallback Vercel agendado para este worker: a expiração manual e a decisão de acordar o worker são executadas pelo Supabase Cron, evitando invocações Vercel quando não há eventos.

## Importação automática do Changelog

O endpoint `/api/cron/import-changelog` é executado diariamente pelo Vercel Cron às **01:10 UTC** e requer o `CRON_SECRET` de produção. Reutiliza o `GITHUB_TOKEN` quando configurado; sem ele, usa a API pública do GitHub com a respetiva quota anónima.

O worker consulta os PRs fechados recentemente para `main`, considera apenas PRs realmente integrados e cria **um rascunho por PR** quando o título usa um tipo editorial reconhecido (`feat`, `fix`, `improve`, `perf`, `security` ou `announcement`) ou uma label compatível. PRs exclusivamente internos podem ser excluídos com `[changelog:skip]` no título ou com a label `changelog:skip`.

A importação é idempotente através do SHA do merge commit (`source_commit_sha`), não transforma commits individuais em artigos e nunca publica automaticamente. Os rascunhos ficam no Silentra Admin para revisão: completar título, resumo e conteúdo em PT-PT e EN, validar a categoria e retirar qualquer detalhe interno antes de publicar. A rotina manual **Importar do GitHub** usa o mesmo serviço e as mesmas regras.

## Vercel

`vercel.json` mantém apenas cron jobs diários compatíveis com Vercel Hobby. Não agendar `/api/cron/booking-lifecycle` de hora a hora em Vercel Hobby: o deploy de produção é rejeitado por essa frequência. O estado da conclusão automática é tratado pelo job `silentra-booking-completion` do Supabase a cada 10 minutos. A emissão das automações `booking_completed` pela rota HTTP ainda requer uma estratégia de execução compatível com o plano antes de ser considerada ativa em produção.

O endpoint `/api/cron/booking-completion` continua disponível para execução controlada/manual, mas não é o scheduler principal.

## Operação

Depois de aplicar as migrations:

```bash
supabase db push
```

No Supabase, confirmar em **Integrations → Cron** que `silentra-booking-completion` está ativo e consultar o histórico de execuções em caso de falha.

O Supabase Cron suporta jobs SQL e funções de base de dados e permite frequências inferiores a um dia, tornando-o adequado para este worker.
