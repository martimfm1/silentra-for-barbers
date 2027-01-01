import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(path, 'utf8');
const [
  component,
  route,
  migration,
  dedupeMigration,
  sidebar,
  dashboard,
  notifications,
  publisher,
  preference,
  optInMigration,
] = await Promise.all([
  read('app/dashboard/_components/ChangelogDiscovery.tsx'),
  read('app/api/dashboard/changelog-preferences/route.ts'),
  read('supabase/migrations/20261213041111_user_changelog_preferences.sql'),
  read(
    'supabase/migrations/20261213041903_dedupe_product_update_notifications.sql',
  ),
  Promise.all([
    read('app/dashboard/_components/DashboardSidebar.tsx'),
    read('app/dashboard/_components/dashboard-plan-navigation.ts'),
  ]).then((files) => files.join('\n')),
  read('app/dashboard/page.tsx'),
  read('app/dashboard/_components/DashboardNotificationsProvider.tsx'),
  read('services/changelog/publish-notifications.ts'),
  read('app/dashboard/settings/changelog-dashboard-preference.tsx'),
  read('supabase/migrations/20261213053000_changelog_dashboard_opt_in.sql'),
]);

assert.match(component, /\/api\/changelog\?limit=3/);
assert.match(component, /preferences\.dashboardEnabled === true/);
assert.match(
  component,
  /if \(!preferenceReady \|\| !dashboardEnabled\) return null/,
);
assert.match(component, /Explorar novidades/);
assert.match(component, /O que há de novo\?/);
assert.match(component, /Ver todas as atualizações/);
assert.match(component, /CAMPAIGN_ID/);
assert.match(component, /aria-busy="true"/);
assert.match(component, /motion-reduce:animate-none/);
assert.match(component, /markAsRead/);
assert.match(component, /\/changelog\/\$\{encodeURIComponent\(entry\.slug\)\}/);
assert.match(route, /auth\.getUser\(\)/);
assert.match(route, /assertSameOrigin\(request\)/);
assert.match(route, /readJsonObject\(request/);
assert.match(route, /maxBytes: 1024/);
assert.match(route, /\.eq\('user_id', user\.id\)/);
assert.match(route, /dashboard_enabled/);
assert.match(route, /\.update\(update\)/);
assert.match(preference, /useState\(false\)/);
assert.match(preference, /dashboardEnabled: next/);
assert.match(preference, /Desativado por defeito/);
assert.match(
  optInMigration,
  /dashboard_enabled boolean not null default false/,
);
assert.match(migration, /enable row level security/);
assert.match(migration, /user_id = \(select auth\.uid\(\)\)/);
assert.match(migration, /with check \(user_id = \(select auth\.uid\(\)\)\)/);
assert.match(sidebar, /href: '\/changelog',\s*label: 'Novidades'/);
assert.match(sidebar, /hasUnreadChangelog/);
assert.match(dashboard, /<ChangelogDiscovery \/>/);
assert.match(notifications, /announcementKind === 'product_update'/);
assert.match(publisher, /announcementKind: 'product_update'/);
assert.match(publisher, /changelogSlug: entry\.slug/);
assert.match(publisher, /upsert\(batch, \{ ignoreDuplicates: true \}\)/);
assert.match(
  dedupeMigration,
  /dashboard_notifications_product_update_dedupe_idx/,
);

console.log(
  '[CHANGELOG_DISCOVERY_QA] dashboard discovery, user-scoped dismissal, navigation and per-user read state verified.',
);
