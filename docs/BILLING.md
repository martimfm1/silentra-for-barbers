# Billing

## Providers

O Silentra for Barbers suporta **Manual** e **Stripe**.

O provider é uma propriedade da subscrição e não deve ser inferido apenas pelo modo global atual.

## Manual billing

```text
Barbearia
   │
   ▼
Pedido de subscrição
   │
   ▼
Admin revê pedido
   │
   ├── envia link de pagamento
   └── confirma pagamento
          │
          ▼
Subscrição ativa
```

O preço e período aplicáveis ao pedido devem ficar snapshotados no momento da criação. Alterar preços configurados posteriormente não deve alterar pedidos existentes.

### Períodos mensal e anual

- A faturação mensal cobre um mês após a confirmação do pagamento.
- A faturação anual é paga antecipadamente e cobre 12 meses após a confirmação do pagamento.
- No modo manual não existe cobrança nem renovação automática. A renovação exige um novo pedido e confirmação manual do pagamento.
- Os preços anuais podem ser definidos com `MANUAL_PRICE_PRO_YEARLY_EUR`, `MANUAL_PRICE_TEAM_YEARLY_EUR` e `MANUAL_PRICE_ENTERPRISE_YEARLY_EUR`. Quando não estão definidos, o valor anual é calculado como 12 vezes o preço mensal efetivamente resolvido para esse plano, sem desconto anual automático.
- O intervalo, o valor e o período de validade ficam registados no pedido. A confirmação ativa um mês ou um ano, conforme o intervalo selecionado.

## Stripe

```text
Cliente → Backend → Stripe Checkout → Webhook → Backend → Subscrição
```

O cliente não deve conseguir escolher arbitrariamente um Stripe Price ID para obter acesso a outro plano. A seleção deve ser resolvida e verificada no backend.

## Webhooks

Webhooks Stripe devem validar assinatura, identificar o evento, verificar a subscrição/provider, processar de forma idempotente e nunca confiar em dados do browser.

## Mudança de modo

Manual → Stripe:

- novas subscrições seguem Stripe;
- subscrições Manual existentes continuam Manual.

Stripe → Manual:

- novas subscrições seguem Manual;
- subscrições Stripe existentes continuam Stripe.

Não existe migração automática entre providers.

## Variáveis

Ver [.env.example](../.env.example) para Stripe, manual pricing, payment host allowlist e Customer Portal.

Nunca guardar secrets no repositório.
