-- Prepare a public product update for the platform-wide UI/UX work.
-- Keep it unpublished until the Phase 1 visual review and final validation are complete.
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
  'platform-ui-ux-navigation-refresh',
  'Uma experiência Silentra mais simples e consistente',
  'A simpler, more consistent Silentra experience',
  'A interface da Silentra está a ser renovada para tornar a gestão diária mais clara, consistente e confortável em todos os dispositivos.',
  'The Silentra interface is being refreshed to make everyday management clearer, more consistent and more comfortable across devices.',
  'A experiência visual da Silentra está a ser uniformizada entre a dashboard, as definições, o CRM, o POS, o portal de clientes e as páginas públicas. A nova linguagem visual dá prioridade a superfícies charcoal, ações emerald, melhor hierarquia de informação e texto secundário mais legível.\n\nA navegação e os fluxos de autenticação também estão a ser afinados para dispositivos móveis e desktop. O acesso profissional passa a surgir num único local no menu mobile e as páginas de início de sessão e criação de conta reservam espaço para a navegação fixa.\n\nForam revistos os estados de carregamento, erro e ausência de dados, bem como detalhes de acessibilidade como foco visível, navegação por teclado e áreas de toque. Os temas selecionáveis das marcações, os códigos QR e os websites personalizados das barbearias mantêm os seus contextos visuais próprios.\n\nEsta atualização permanece em rascunho até a revisão visual e a validação final da Fase 1 estarem concluídas.',
  'Silentra is receiving a consistent visual refresh across the dashboard, settings, CRM, POS, customer portal and public pages. The updated visual language prioritizes charcoal surfaces, emerald actions, clearer information hierarchy and more readable secondary text.\n\nNavigation and authentication flows are also being refined for mobile and desktop. Professional access now appears in one place in the mobile menu, while sign-in and registration pages reserve space for the fixed navigation.\n\nLoading, error and empty states have been reviewed alongside accessibility details such as visible focus, keyboard navigation and touch targets. Selectable booking themes, QR codes and custom barbershop websites retain their own visual contexts.\n\nThis update remains a draft until the Phase 1 visual review and final validation are complete.',
  'improvement',
  'draft',
  false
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
  featured = false,
  published_at = null,
  scheduled_at = null,
  updated_at = now();

commit;
