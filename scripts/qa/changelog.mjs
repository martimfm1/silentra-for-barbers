import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(path, 'utf8');
const [migration, publicFeed, publicDetail, publicApi, adminApi, adminItemApi, githubImport, cron, notifier, adminConsole, editor, sitemap, vercel, packageJson, prTemplate, prPolicy] = await Promise.all([
  read('supabase/migrations/20261212090000_public_platform_changelog.sql'),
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
  read('package.json'),
  read('.github/PULL_REQUEST_TEMPLATE.md'),
  read('scripts/qa/changelog-pr-policy.mjs'),
]);

assert.match(migration, /create table if not exists public\.platform_changelog_entries/);
assert.match(migration, /enable row level security/);
assert.match(migration, /revoke all .* from anon, authenticated/);
assert.match(migration, /grant all .* to service_role/);
for (const status of ['draft', 'scheduled', 'published', 'archived']) assert.ok(migration.includes(`'${status}'`));
for (const category of ['feature', 'improvement', 'fix', 'security', 'announcement']) assert.ok(migration.includes(`'${category}'`));

for (const source of [publicFeed, publicDetail, publicApi]) {
  assert.match(source, /\.eq\('status', 'published'\)/);
  assert.match(source, /\.lte\('published_at'/);
}
assert.match(publicFeed, /title_en/);
assert.match(publicFeed, /excerpt_en/);
assert.match(publicDetail, /content_en/);
assert.match(publicFeed, /cookies\(\)/);
assert.match(publicDetail, /cookies\(\)/);

assert.match(adminApi, /requirePlatformAdmin\(\)/);
assert.match(adminApi, /assertSameOrigin\(request\)/);
assert.match(adminItemApi, /requirePlatformAdmin\(\)/);
assert.match(adminItemApi, /assertSameOrigin\(request\)/);
assert.match(adminItemApi, /status === 'published' && current\.status !== 'published'/);
assert.match(githubImport, /requirePlatformAdmin\(\)/);
assert.match(githubImport, /assertSameOrigin\(request\)/);
assert.match(githubImport, /status: 'draft'/);
assert.match(githubImport, /ignoreDuplicates: true/);
assert.doesNotMatch(githubImport, /OPENAI_API_KEY|SILENTRA_CHANGELOG_AI_MODEL|api\\.openai\\.com/);
assert.doesNotMatch(githubImport, /OPENAI_API_KEY|SILENTRA_CHANGELOG_AI_MODEL|api\\.openai\\.com/);
assert.doesNotMatch(githubImport, /status: 'published'/);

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
assert.match(editor, /Nenhum commit é publicado automaticamente/);
assert.match(sitemap, /\/changelog/);
assert.match(vercel, /\/api\/cron\/publish-changelog/);
assert.match(packageJson, /qa:changelog/);
assert.match(packageJson, /qa:changelog-pr-policy/);
assert.match(prTemplate, /Changelog obrigatório/);
assert.match(prTemplate, /alteração significativa para barbeiros\\/clientes/);
assert.match(prPolicy, /GITHUB_EVENT_PATH/);
assert.match(prPolicy, /Select exactly one Changelog declaration/);

console.log('[CHANGELOG_QA] public feed, editorial admin, GitHub draft import, scheduled publishing, RLS and barber announcements verified.');
