-- Seed an unpublished product-update draft for Advanced Team Scheduling.
-- Publication remains a deliberate editorial action in Silentra Admin → Changelog.
begin;

insert into public.platform_changelog_entries (
  slug, title_pt, title_en, excerpt_pt, excerpt_en,
  content_pt, content_en, category, status, featured
) values (
  'gestao-de-servicos-por-profissional',
  'Gestão de serviços por profissional',
  'Service assignments per professional',
  'As barbearias podem definir que serviços cada profissional está habilitado a executar, mantendo a configuração flexível para equipas sem restrições.',
  'Barbershops can define which services each professional can perform, while keeping unrestricted teams fully compatible.',
  'A gestão de equipa passa a permitir atribuir serviços a cada profissional. Quando a barbearia ativa esta configuração, a agenda e o motor de marcações validam a compatibilidade entre o serviço e o profissional escolhido. Os profissionais sem restrições continuam a aceitar todos os serviços ativos. A configuração é opcional e pode ser revertida a qualquer momento. Esta atualização será publicada após revisão editorial.',
  'Team management now supports assigning services to each professional. When a barbershop enables this configuration, the calendar and booking engine validate that the selected professional can perform the chosen service. Professionals without restrictions continue to accept all active services. The setting is optional and can be reverted at any time. This update will be published after editorial review.',
  'feature',
  'draft',
  false
) on conflict (slug) do update
set title_pt = excluded.title_pt,
    title_en = excluded.title_en,
    excerpt_pt = excluded.excerpt_pt,
    excerpt_en = excluded.excerpt_en,
    content_pt = excluded.content_pt,
    content_en = excluded.content_en,
    category = excluded.category,
    status = 'draft',
    updated_at = now();

commit;
