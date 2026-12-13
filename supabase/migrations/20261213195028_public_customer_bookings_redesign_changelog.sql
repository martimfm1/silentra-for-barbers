-- Publish the customer bookings portal redesign in the public product journal.
begin;

insert into public.platform_changelog_entries (
  slug, title_pt, title_en, excerpt_pt, excerpt_en, content_pt, content_en,
  category, status, featured, published_at,
  source_commit_sha, source_commit_url, source_commit_message
) values (
  'portal-as-minhas-marcacoes-renovado',
  'As tuas marcações, com uma nova experiência',
  'A refreshed experience for your bookings',
  'O portal «As minhas marcações» foi renovado para tornar mais simples consultar as próximas visitas, acompanhar o histórico e gerir cada reserva.',
  'The My Bookings portal has been refreshed to make it easier to review upcoming visits, explore booking history and manage each appointment.',
  concat(
    'O portal «As minhas marcações» recebeu uma renovação completa, com uma apresentação mais clara das próximas visitas e do histórico. O resumo permite perceber rapidamente o total de marcações, quantas foram concluídas ou canceladas e qual é a próxima visita.',
    chr(10), chr(10),
    'As marcações estão organizadas entre próximas e anteriores. Cada reserva apresenta o seu estado e os detalhes essenciais, para encontrares a informação de que precisas sem passos desnecessários.',
    chr(10), chr(10),
    'Quando uma alteração é necessária, podes consultar os detalhes, cancelar uma marcação elegível ou iniciar um reagendamento guiado: escolhe o profissional, o serviço, o dia e um dos horários disponíveis. A experiência foi afinada para telemóveis e computadores e está disponível em português e inglês.'
  ),
  concat(
    'The My Bookings portal has been fully refreshed, with a clearer view of upcoming visits and booking history. A summary makes it easy to see the total number of bookings, how many were completed or cancelled, and the next appointment.',
    chr(10), chr(10),
    'Bookings are organised into upcoming and previous visits. Each appointment presents its status and essential details, so customers can find the information they need without unnecessary steps.',
    chr(10), chr(10),
    'When a change is needed, customers can review the booking details, cancel an eligible appointment or follow a guided rescheduling flow: choose a professional, service, day and available time. The experience has been refined for mobile and desktop and is available in Portuguese and English.'
  ),
  'improvement',
  'published',
  false,
  now(),
  '1477c96708ccf1132b8848a229cdaa221f219251',
  'https://github.com/martimfm1/silentra-for-barbers/commit/1477c96708ccf1132b8848a229cdaa221f219251',
  'Redesign premium do portal de marcações do cliente'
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
  featured = excluded.featured,
  published_at = coalesce(public.platform_changelog_entries.published_at, excluded.published_at),
  source_commit_sha = excluded.source_commit_sha,
  source_commit_url = excluded.source_commit_url,
  source_commit_message = excluded.source_commit_message,
  updated_at = now();

commit;
