# Changelog

## Enterprise multi-location security audit — 2026-12-12

- A API de alteração de marcações por staff valida agora a associação ativa à localização da marcação, em vez de depender apenas da permissão de agenda da organização.
### Legacy location administration authorization — 2026-12-12

- Aplicado o mesmo controlo de acesso por unidade ao endpoint legado `/api/barbershops/[barbershopId]/locations`, incluindo leitura, edição, criação e arquivo.
- Membros só consultam unidades associadas e só editam unidades ativas às quais pertencem; operações estruturais permanecem reservadas ao proprietário.
- Impedida a edição operacional de unidades arquivadas por membros, preservando o acesso histórico sem reabrir permissões de gestão.
- Adicionados contratos de regressão para impedir que o endpoint legado contorne a autorização aplicada na API Enterprise.

- Corrigido o cálculo de permissões de localização para ignorar memberships inativas e validar o tenant da associação.
- Limitada a leitura e edição de localizações às unidades atribuídas ao membro; criação, arquivo e alteração da unidade predefinida ficam reservados ao proprietário.
- Reforçadas as políticas RLS de `locations` e `location_members` para exigir permissão na unidade.
- Corrigidos contratos de QA da disponibilidade por localização e as verificações E2E dos cabeçalhos CSP de embeds.
- Adicionado o relatório `docs/enterprise/multi-location-audit.md`, com cobertura, decisões e riscos de validação pendentes.

## Unreleased — 2026-08-15

### Billing trial notice

- Adicionado um aviso dedicado no `/dashboard/billing` para novos utilizadores elegíveis para os 14 dias grátis do Barbers Pro.
- A elegibilidade do aviso é resolvida server-side através de `/api/stripe/trial-eligibility`, usando a mesma regra aplicada ao checkout.
- O aviso desaparece automaticamente para contas que já possuem histórico de subscrição.
- O CTA do aviso encaminha para `/plans` sem duplicar a lógica de checkout no portal de faturação.

### Checkout promotion code UX

- Removido o campo de Promotion Code dos `PricingCard` para manter a página de preços limpa.
- Os códigos promocionais passam a ser introduzidos no checkout da Stripe, através do campo nativo de Promotion Codes.
