import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(path, 'utf8');
const [
  migration,
  latestPlatformUiChangelog,
  integrationChangelog,
  publicFeed,
  publicDetail,
  publicApi,
  adminApi,
  adminItemApi,
  githubImport,
  cron,
  notifier,
  adminConsole,
  editor,
  sitemap,
  vercel,
  journal,
  loading,
  error,
  articleContent,
  articleShare,
  articleLoading,
  articleError,
  githubImportService,
  autoImportCron,
  cronDocs,
  agents,
  pullRequestTemplate,
] = await Promise.all([
  read('supabase/migrations/20261212090000_public_platform_changelog.sql'),
  read(
    'supabase/migrations/20261225201000_platform_ui_ux_refresh_changelog_draft.sql',
  ),
  read(
    'supabase/migrations/20261212120000_enterprise_booking_integrations_changelog.sql',
  ),
  read('app/changelog/page.tsx'),
  read('app/changelog/[slug]/page.tsx'),
  read('app/api/changelog/route.ts'),
  read('app/api/silentra-admin/changelog/route.ts'),
  read('app/api/silentra-admin/changelog/[id]/route.ts'),
  read('app/api/silentra-admin/changelog/github-import/route.ts'),
  read('app/api/cron/publish-changelog/route.ts'),
  read('services/changelog/publish-notifications.ts'),
  read('app/_silentra-admin/platform-admin-console.tsx'),
  read('app/_silentra-admin/changelog-console.tsx'),
  read('app/sitemap.ts'),
  read('vercel.json'),
  read('app/changelog/changelog-journal.tsx'),
  read('app/changelog/loading.tsx'),
  read('app/changelog/error.tsx'),
  read('app/changelog/[slug]/article-content.tsx'),
  read('app/changelog/[slug]/article-share.tsx'),
  read('app/changelog/[slug]/loading.tsx'),
  read('app/changelog/[slug]/error.tsx'),
  read('services/changelog/github-import.ts'),
  read('app/api/cron/import-changelog/route.ts'),
  read('docs/CRON.md'),
  read('AGENTS.md'),
  read('.github/PULL_REQUEST_TEMPLATE.md'),
]);

assert.match(
  migration,
  /create table if not exists public\.platform_changelog_entries/,
);
assert.match(migration, /enable row level security/);
assert.match(migration, /revoke all .* from anon, authenticated/);
assert.match(migration, /grant all .* to service_role/);
for (const status of ['draft', 'scheduled', 'published', 'archived'])
  assert.ok(migration.includes("'" + status + "'"));
for (const category of [
  'feature',
  'improvement',
  'fix',
  'security',
  'announcement',
])
  assert.ok(migration.includes("'" + category + "'"));

for (const source of [publicFeed, publicDetail, publicApi]) {
  assert.match(source, /\.eq\('status', 'published'\)/);
  assert.match(source, /\.lte\('published_at'/);
}
assert.match(publicFeed, /title_en/);
assert.match(publicFeed, /excerpt_en/);
assert.match(publicDetail, /content_en/);
assert.match(publicFeed, /cookies\(\)/);
assert.match(publicDetail, /cookies\(\)/);

assert.match(publicDetail, /generateMetadata/);
assert.match(publicDetail, /SiteNavbar/);
assert.match(publicDetail, /type: 'article'/);
assert.match(publicDetail, /entityMetadata\(\{/);
assert.match(publicDetail, /'@type': 'Article'/);
assert.match(publicDetail, /BreadcrumbList/);
assert.match(publicDetail, /ChangelogArticleShare/);
assert.match(publicDetail, /ChangelogArticleContent/);
assert.match(publicDetail, /previousResult/);
assert.match(publicDetail, /nextResult/);
assert.match(publicDetail, /notFound\(\)/);
assert.match(publicDetail, /slug\.gt\./);
assert.match(publicDetail, /slug\.lt\./);
assert.match(articleContent, /KNOWN_HEADINGS/);
assert.match(articleContent, /type: 'callout'/);
assert.match(articleContent, /type: 'list'/);
assert.match(articleContent, /type: 'quote'/);
assert.match(articleContent, /renderInlineMarkdown/);
assert.match(articleContent, /compact = false/);
assert.match(journal, /ChangelogArticleContent/);
assert.match(journal, /compact/);
assert.doesNotMatch(articleContent, /dangerouslySetInnerHTML/);
assert.match(articleShare, /navigator\.share/);
assert.match(articleShare, /navigator\.clipboard/);
assert.match(articleShare, /execCommand\('copy'\)/);
assert.match(articleShare, /aria-live="polite"/);
assert.match(articleLoading, /animate-pulse/);
assert.match(articleError, /onClick=\{reset\}/);

assert.match(publicApi, /\.range\(\s*offset,\s*offset \+ limit - 1,?\s*\)/);
assert.match(publicApi, /\.or\(/);
assert.match(publicApi, /\.gte\('published_at'/);
assert.match(publicApi, /count: count \?\? 0/);
assert.match(journal, /buildFeedUrl/);
assert.match(journal, /PAGE_SIZE = 8/);
assert.match(journal, /aria-live="polite"/);
assert.match(journal, /role="status"/);
assert.match(journal, /<details/);
assert.match(journal, /Carregar mais atualizações/);
assert.match(journal, /motion-reduce:/);
assert.match(journal, /availableYears.length > 1/);
assert.match(loading, /animate-pulse/);
assert.match(error, /onClick=\{reset\}/);

assert.match(adminApi, /requirePlatformAdmin\(\)/);
assert.match(adminApi, /assertSameOrigin\(request\)/);
assert.match(adminItemApi, /requirePlatformAdmin\(\)/);
assert.match(adminItemApi, /assertSameOrigin\(request\)/);
assert.match(
  adminItemApi,
  /status === 'published' && current\.status !== 'published'/,
);
assert.match(githubImport, /requirePlatformAdmin\(\)/);
assert.match(githubImport, /assertSameOrigin\(request\)/);
assert.match(githubImport, /importMergedPullRequestChangelogDrafts/);
assert.match(githubImportService, /pulls\?state=closed/);
assert.match(githubImportService, /merged_at/);
assert.match(githubImportService, /merge_commit_sha/);
assert.match(githubImportService, /status: 'draft'/);
assert.match(githubImportService, /ignoreDuplicates: true/);
assert.match(githubImportService, /changelog:skip/);
assert.match(githubImportService, /HEADER_PATTERN/);
assert.doesNotMatch(githubImportService, /status: 'published'/);
assert.match(
  autoImportCron,
  /hasValidCronSecret\(request, process\.env\.CRON_SECRET\)/,
);
assert.match(autoImportCron, /importMergedPullRequestChangelogDrafts/);
assert.match(cronDocs, /01:10 UTC/);
assert.match(agents, /Changelog público obrigatório/);
assert.match(pullRequestTemplate, /Changelog público/);

assert.match(cron, /hasValidCronSecret\(request, process\.env\.CRON_SECRET\)/);
assert.match(cron, /\.eq\('status', 'scheduled'\)/);
assert.match(cron, /\.lte\('scheduled_at', now\)/);
assert.match(notifier, /\.neq\('role', 'client'\)/);
assert.match(notifier, /platform\.announcement/);
assert.match(notifier, /CHANGELOG_ANNOUNCEMENT_RECIPIENT_LIMIT/);

assert.match(adminConsole, /id: 'changelog'/);
assert.match(adminConsole, /<ChangelogConsole \/>/);
assert.match(editor, /Importar do GitHub/);
assert.match(editor, /Publicar agora/);
assert.match(editor, /Guardar rascunho/);
assert.match(editor, /Agendar/);
assert.match(editor, /Arquivar/);
assert.match(editor, /Nenhum\s+commit é publicado automaticamente/);
assert.match(sitemap, /seoPages\.map/);

assert.match(sitemap, /\.from\('platform_changelog_entries'\)/);
assert.match(sitemap, /\.eq\('status', 'published'\)/);
assert.match(sitemap, /changelog\/\$\{encodeURIComponent\(slug\)\}/);
assert.match(articleLoading, /cookies\(\)/);
assert.match(articleError, /document\.cookie/);

assert.match(vercel, /\/api\/cron\/publish-changelog/);
assert.match(vercel, /\/api\/cron\/import-changelog/);
assert.match(latestPlatformUiChangelog, /'platform-ui-ux-navigation-refresh'/);
assert.match(latestPlatformUiChangelog, /'draft'/);
assert.match(latestPlatformUiChangelog, /on conflict \(slug\) do nothing/iu);
assert.doesNotMatch(latestPlatformUiChangelog, /status = 'draft'/);
assert.match(
  latestPlatformUiChangelog,
  /Esta atualização permanece em rascunho/,
);
assert.match(integrationChangelog, /'feature',\s*'published'/);
assert.match(integrationChangelog, /booking-integrations-on-existing-websites/);
assert.match(
  integrationChangelog,
  /Integrações de marcações em websites existentes/,
);

console.log(
  '[CHANGELOG_QA] public feed, article SEO and structured data, sharing, editorial content blocks, adjacent navigation, loading/error states, journal UX, RLS and publishing verified.',
);
