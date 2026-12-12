# Changelog

## Unreleased — 2026-12-12

### Retenção e comunicação pós-marcação

- Reforçado o consentimento promocional nas automações legadas de marcação e nos follow-ups de clientes inativos: sem consentimento ativo por email e barbearia, o envio é bloqueado.
- Adicionada uma ligação assinada de cancelamento de subscrição aos emails destas automações.
- Limitados os follow-ups de inatividade a um envio por cliente/barbearia em 30 dias, mesmo quando existem várias regras ativas.
- Documentada a auditoria do histórico, repetição de marcações, lembretes, push, fidelização, fiabilidade e custos em `docs/audits/customer-retention-communication.md`.
- Reforçada a QA de comunicação para cobrir os dois caminhos de automação legados e as respetivas guardas de consentimento.

### Enterprise website booking integrations

- Adicionada a fundação server-side para registar integrações de marcação em websites externos, exclusiva do plano Enterprise.
- Adicionado runtime iframe com CSP `frame-ancestors` por allowlist HTTPS, rate limiting por integração/IP e loader JavaScript versionado.
- O catálogo e a criação de reservas verificam a integração no servidor e respeitam a lista de localizações permitidas.
- Gestão autenticada limitada a Owner/Admin; RLS e FK composta mantêm o isolamento entre organizações.
- A configuração de tema é guardada, mas a aplicação visual completa e a interface de gestão continuam pendentes.
- A integração continua em validação; não ativar em produção antes de CI, testes E2E e staging.

## Unreleased — 2026-08-15

### Billing trial notice

- Adicionado um aviso dedicado no `/dashboard/billing` para novos utilizadores elegíveis para os 14 dias grátis do Barbers Pro.
- A elegibilidade do aviso é resolvida server-side através de `/api/stripe/trial-eligibility`, usando a mesma regra aplicada ao checkout.
- O aviso desaparece automaticamente para contas que já possuem histórico de subscrição.
- O CTA do aviso encaminha para `/plans` sem duplicar a lógica de checkout no portal de faturação.

### Checkout promotion code UX

- Removido o campo de Promotion Code dos `PricingCard` para manter a página de preços limpa.
- Os códigos promocionais passam a ser introduzidos no checkout da Stripe, através do campo nativo de Promotion Codes.
