begin;

insert into public.platform_changelog_entries (
  slug, title_pt, title_en, excerpt_pt, excerpt_en, content_pt, content_en,
  category, status, featured, published_at
) values (
  'booking-integrations-on-existing-websites',
  'Integrações de marcações em websites existentes',
  'Booking integrations for existing websites',
  'As barbearias Enterprise podem integrar o sistema de marcações Silentra nos seus próprios websites, sem terem de reconstruir a sua presença online.',
  'Enterprise barbershops can embed Silentra booking into their existing websites without rebuilding their online presence.',
  'A Silentra Enterprise passa a disponibilizar uma forma de integrar o sistema de marcações em websites que já pertencem à barbearia. Através de um widget incorporável, os clientes podem consultar disponibilidade e marcar diretamente no website habitual do negócio.\n\nA equipa continua a gerir serviços, profissionais, horários e marcações na Silentra. Cada integração permite definir os domínios autorizados e limitar as localizações disponíveis, mantendo as regras de acesso e a separação entre negócios.',
  'Silentra Enterprise now provides a way to integrate its booking experience into a barbershop website that already exists. With an embeddable widget, customers can check availability and book directly on the business website they already use.\n\nThe team continues to manage services, professionals, schedules and appointments in Silentra. Each integration can define allowed domains and restrict available locations while preserving access controls and tenant separation.',
  'feature',
  'published',
  true,
  now()
)
on conflict (slug) do update set
  title_pt = excluded.title_pt,
  title_en = excluded.title_en,
  excerpt_pt = excluded.excerpt_pt,
  excerpt_en = excluded.excerpt_en,
  content_pt = excluded.content_pt,
  content_en = excluded.content_en,
  category = excluded.category,
  status = 'published',
  featured = true,
  published_at = coalesce(public.platform_changelog_entries.published_at, excluded.published_at),
  updated_at = now();

commit;
