-- Prepare the public release note for Enterprise Pricing.
-- Keep it as a draft until the complete feature set is deployed and verified.
begin;

insert into public.platform_changelog_entries (
  slug,
  title_pt,
  title_en,
  excerpt_pt,
  excerpt_en,
  content_pt,
  content_en,
  category,
  status,
  featured
) values (
  'gestao-comercial-enterprise',
  'Nova gestão comercial Enterprise',
  'A new Enterprise commercial management experience',
  'A Silentra passa a reunir preços personalizados, propostas comerciais e gestão de contratos Enterprise num fluxo integrado.',
  'Silentra brings custom pricing, commercial proposals and Enterprise contract management together in one integrated workflow.',
  'A gestão comercial Enterprise foi preparada para acompanhar organizações com diferentes dimensões, localizações e equipas. O novo motor de preços permite configurar componentes, quantidades, periodicidades, descontos e regras comerciais por organização. As propostas podem ser construídas com valores calculados no servidor, revistas por versões e partilhadas através de uma página privada. Na Silentra Admin, a equipa pode acompanhar propostas, converter propostas aceites em contratos e gerir recursos contratados, adendas, renovações, faturas, pagamentos e ajustes através de um processo manual auditável. O website Enterprise e o portal comercial dão às organizações uma forma mais clara de conhecer e acompanhar as respetivas condições. A publicação desta atualização fica pendente da validação e disponibilização de todas as funcionalidades em produção.',
  'Enterprise commercial management is being prepared for organizations with different sizes, locations and teams. The new pricing engine supports organization-specific components, quantities, billing periods, discounts and commercial rules. Proposals can be built with server-calculated prices, reviewed through immutable versions and shared through a private page. In Silentra Admin, the team can track proposals, convert accepted proposals into contracts and manage contracted resources, amendments, renewals, invoices, payments and adjustments through an auditable manual workflow. The Enterprise website and commercial portal give organizations a clearer way to understand and follow their commercial terms. Publication of this update remains pending until all features have been validated and made available in production.',
  'feature',
  'draft',
  true
)
on conflict (slug) do update
set
  title_pt = excluded.title_pt,
  title_en = excluded.title_en,
  excerpt_pt = excluded.excerpt_pt,
  excerpt_en = excluded.excerpt_en,
  content_pt = excluded.content_pt,
  content_en = excluded.content_en,
  category = excluded.category,
  status = 'draft',
  featured = true,
  updated_at = now();

commit;
