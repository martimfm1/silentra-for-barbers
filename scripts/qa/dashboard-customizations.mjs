import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [
  dashboard,
  settingsPage,
  editor,
  api,
  migration,
  locationPanel,
  mobileNavigationSettings,
  navigationCatalog,
  mobileSidebar,
] = await Promise.all([
  readFile('app/dashboard/page.tsx', 'utf8'),
  readFile('app/dashboard/settings/settings-page.tsx', 'utf8'),
  readFile('app/dashboard/_components/DashboardCustomization.tsx', 'utf8'),
  readFile('app/api/dashboard/customizations/route.ts', 'utf8'),
  readFile(
    'supabase/migrations/20261030120137_dashboard_customizations.sql',
    'utf8',
  ),
  readFile('components/dashboard/settings-location-panel.tsx', 'utf8'),
  readFile('app/dashboard/settings/mobile-navigation-settings.tsx', 'utf8'),
  readFile('app/dashboard/_components/dashboard-navigation.ts', 'utf8'),
  readFile('app/dashboard/_components/DashboardSidebar.tsx', 'utf8'),
]);

// Dashboard renders only the selected shortcuts and independently toggleable sections.
assert.match(dashboard, /useDashboardCustomization/);
assert.match(dashboard, /customization\.config\.shortcuts/);
assert.match(dashboard, /customization\.config\.sections\.quickActions/);
assert.match(dashboard, /customization\.config\.sections\.metrics/);
assert.match(
  dashboard,
  /customization\.config\.visibleMetrics\.includes\(metric\.key\)/,
);
assert.match(dashboard, /visibleMetrics\.length > 0/);
assert.match(dashboard, /customization\.config\.sections\.activityChart/);
assert.match(
  dashboard,
  /customization\.config\.sections\.upcomingAppointments/,
);
assert.match(dashboard, /StatusBadge status=\{appointment\.status\}/);
assert.match(dashboard, /appointment\.professionals\?\.name/);
assert.match(dashboard, /appointment\.users\?\.style_notes\?\.trim\(\)/);
assert.match(dashboard, /dashboard\.upcomingAppointmentNotes/);
assert.match(dashboard, /--dashboard-accent/);
assert.doesNotMatch(dashboard, /DashboardCustomizationDialog/);
assert.match(settingsPage, /<DashboardCustomizationDialog/);
for (const id of [
  'new-booking',
  'clients',
  'services',
  'team',
  'analytics',
  'loyalty',
  'qr-code',
  'automations',
  'sales',
  'website',
  'support',
]) {
  assert.ok(dashboard.includes(`id: '${id}'`), `Missing shortcut ${id}`);
}

// Presets have stable UUIDs, are isolated per user + tenant, and use a validated config.
assert.match(migration, /id uuid primary key default gen_random_uuid\(\)/);
assert.match(
  migration,
  /barbershop_id uuid not null references public\.barbershops/,
);
assert.match(migration, /user_id uuid not null references public\.users/);
assert.match(migration, /enable row level security/i);
assert.match(
  migration,
  /grant select, insert, update, delete on public\.barbershop_dashboard_customizations to authenticated/i,
);
assert.match(
  migration,
  /grant all on public\.barbershop_dashboard_customizations to service_role/i,
);
assert.match(migration, /where is_active = true/i);
assert.match(
  migration,
  /on conflict \(barbershop_id, user_id, \(lower\(name\)\)\) do nothing/i,
);

// Server validates session, tenant, role, CSRF origin, preset ownership and allowed fields.
assert.match(api, /getCurrentUser\(request\)/);
assert.match(api, /profile\.barbershop_id/);
assert.match(api, /client', 'customer/);
assert.match(api, /assertSameOrigin\(request\)/);
assert.match(api, /SHORTCUT_IDS/);
assert.match(api, /SECTION_IDS/);
assert.match(api, /COLOR_PATTERN/);
assert.match(api, /METRIC_IDS/);
assert.match(api, /MOBILE_NAVIGATION_IDS/);
assert.match(api, /MAX_DASHBOARD_MOBILE_NAVIGATION_ITEMS/);
assert.match(editor, /mobileNavigation/);
assert.match(navigationCatalog, /Painel Enterprise/);
assert.match(navigationCatalog, /DEFAULT_DASHBOARD_MOBILE_NAVIGATION/);
assert.match(mobileNavigationSettings, /MAX_DASHBOARD_MOBILE_NAVIGATION_ITEMS/);
assert.match(mobileNavigationSettings, /mobileNavigationReset/);
assert.match(settingsPage, /<MobileNavigationSettings/);
assert.match(mobileSidebar, /useDashboardCustomization/);
assert.match(mobileSidebar, /mobileNavigationSlots/);
assert.match(mobileSidebar, /morePrimaryItems/);
assert.match(api, /visibleMetrics/);
assert.match(api, /\.eq\('barbershop_id', context\.barbershopId\)/);
assert.match(api, /\.eq\('user_id', context\.user\.id\)/);
assert.match(api, /Podes guardar até 10 personalizações/);
assert.match(api, /Mantém pelo menos uma personalização/);
assert.match(editor, /useDashboardCustomization/);
assert.match(
  editor,
  /Changes stay pending until you press Save at the top of Settings/,
);
assert.match(
  settingsPage,
  /const \[loadError, setLoadError\] = useState<string \| null>\(null\)/,
);
assert.match(settingsPage, /if \(c\.error \|\| !c\.data\)/);
assert.match(settingsPage, /finally \{[\s\S]*?setLoading\(false\)/);
assert.match(settingsPage, /loadError && !initial && !loading && !planLoading/);
assert.match(
  settingsPage,
  /const isInitialLoad = loadedBarbershopIdRef\.current !== barbershopId/,
);
assert.match(settingsPage, /loadedBarbershopIdRef\.current === barbershopId/);
assert.match(settingsPage, /loadingBarbershopIdRef\.current === barbershopId/);
assert.match(settingsPage, /loadRequestIdRef\.current/);
assert.match(settingsPage, /requestId !== loadRequestIdRef\.current/);
assert.match(settingsPage, /if \(isInitialLoad\) setLoading\(true\)/);
assert.match(settingsPage, /if \(isInitialLoad\) setLoading\(false\)/);
assert.match(settingsPage, /loadError && initial/);
assert.match(
  settingsPage,
  /A configuração anteriormente carregada continua visível/,
);
assert.match(settingsPage, /role="alert"/);
assert.match(settingsPage, /onClick=\{\(\) => void load\(true\)\}/);
assert.match(settingsPage, /t\('common\.retry'\)/);
assert.match(
  locationPanel,
  /const \[loadError, setLoadError\] = useState<string \| null>\(null\)/,
);
assert.match(
  locationPanel,
  /lastSuccessfulBarbershopIdRef\.current !== barbershopId/,
);
assert.match(locationPanel, /if \(result\.error \|\| !result\.data\)/);
assert.match(locationPanel, /catch \(error: unknown\)/);
assert.match(locationPanel, /finally \{/);
assert.match(
  locationPanel,
  /hasCurrentBarbershopLoadError && !isCurrentBarbershopLoaded/,
);
assert.match(
  locationPanel,
  /hasCurrentBarbershopLoadError && isCurrentBarbershopLoaded/,
);
assert.match(
  locationPanel,
  /const \[loadErrorBarbershopId, setLoadErrorBarbershopId\] = useState</,
);
assert.match(locationPanel, /loadErrorBarbershopId === barbershopId/);
assert.match(locationPanel, /setLoadErrorBarbershopId\(barbershopId\)/);
assert.match(locationPanel, /setLoadErrorBarbershopId\(null\)/);
assert.match(locationPanel, /hasCurrentBarbershopLoadError/);
assert.match(locationPanel, /setRetryKey\(\(key\) => key \+ 1\)/);
assert.match(locationPanel, /loadedBarbershopId === barbershopId/);
assert.match(locationPanel, /setAddress\(''\)/);
assert.match(settingsPage, /customization\.create\(/);
assert.match(settingsPage, /customization\.save\(/);
assert.match(settingsPage, /activate: true/);
assert.match(editor, /Cor dos detalhes/);
assert.match(editor, /Estatísticas da overview/);
assert.match(editor, /visibleMetrics/);
assert.match(editor, /DashboardCustomizationProvider/);
assert.match(editor, /Move up/);
assert.match(editor, /Move down/);
assert.match(editor, /__new__/);

const dashboardLayout = await readFile(
  'app/dashboard/dashboard-content.tsx',
  'utf8',
);
const sidebar = await readFile(
  'app/dashboard/_components/DashboardSidebar.tsx',
  'utf8',
);
const globalStyles = await readFile('app/globals.css', 'utf8');

assert.match(dashboardLayout, /DashboardCustomizationProvider/);
assert.match(dashboardLayout, /data-dashboard-theme/);
assert.match(dashboardLayout, /--dashboard-accent/);
assert.match(globalStyles, /body\[data-dashboard-theme='true'\]/);
assert.match(globalStyles, /dashboard-dock-item/);
assert.match(sidebar, /dashboard-dock-item/);
assert.match(sidebar, /MoreHorizontal/);

assert.match(dashboard, /const dashboardRequestIdRef = useRef\(0\)/);
assert.match(dashboard, /dashboardDataBarbershopId !== barbershopId/);
assert.match(dashboard, /requestId !== dashboardRequestIdRef\.current/);
assert.match(dashboard, /setDashboardDataBarbershopId\(currentBarbershopId\)/);
assert.match(dashboard, /setDashboardLoadError\(true\)/);
assert.match(dashboard, /setHasLoadedDashboardData\(true\)/);
assert.match(dashboard, /setHasLoadedAppointments\(true\)/);
assert.match(dashboard, /role="alert"/);
assert.match(dashboard, /onClick=\{\(\) => void fetchInitialData\(\)\}/);
assert.match(dashboard, /setAppointments\(\[\]\)/);
assert.match(dashboard, /!hasLoadedAppointments/);
assert.match(dashboard, /hasLoadedDashboardData/);
assert.match(dashboard, /Array\.isArray\(appointmentsResult\.value\.data\)/);
assert.match(dashboard, /Array\.isArray\(servicesResult\.value\.data\)/);
assert.match(dashboard, /Array\.isArray\(professionalsResult\.value\.data\)/);
assert.match(dashboard, /Array\.isArray\(clientsResult\.value\.data\)/);
console.log(
  '[DASHBOARD_OVERVIEW_RECOVERY_QA] Overview reads are tenant-scoped, response arrays are validated, retry errors are persistent, and unconfirmed appointment/metric data is not presented as an empty state.',
);

console.log('Dashboard customization contracts passed.');
