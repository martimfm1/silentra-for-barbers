import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (file) => readFile(file, 'utf8');
const [
  settings,
  primitives,
  switchComponent,
  mobileNavigation,
  search,
  integrations,
  locations,
  exportPanel,
  publicProfile,
  enterpriseLanding,
  accountSecurity,
  amenitiesPanel,
  locationPanel,
  automaticBookingPanel,
  cancellationPolicyPanel,
  appIcon,
  teamAccess,
  weeklySchedule,
] = await Promise.all([
  read('app/dashboard/settings/settings-page.tsx'),
  read('app/dashboard/settings/_components/settings-primitives.tsx'),
  read('components/ui/switch.tsx'),
  read('app/dashboard/settings/mobile-navigation-settings.tsx'),
  read('app/dashboard/settings/settings-search.tsx'),
  read('app/dashboard/settings/booking-integrations/page.tsx'),
  read('app/dashboard/settings/locations/page.tsx'),
  read('app/dashboard/settings/data-export/DataExportPanel.tsx'),
  read(
    'app/dashboard/settings/public-profile/public-profile-settings-card.tsx',
  ),
  read('app/dashboard/settings/enterprise-landing-page-settings-card.tsx'),
  read('components/account/account-security-settings.tsx'),
  read('components/dashboard/settings-amenities-panel.tsx'),
  read('components/dashboard/settings-location-panel.tsx'),
  read('components/dashboard/settings-automatic-booking-panel.tsx'),
  read('components/dashboard/settings-cancellation-policy-panel.tsx'),
  read('app/dashboard/settings/app-icon/settings.tsx'),
  read('app/dashboard/settings/team-access/page.tsx'),
  read('components/dashboard/weekly-schedule-settings.tsx'),
]);

// The single settings hub persists edits automatically through its debounced save path.
for (const token of [
  'barbershopService.getConfig',
  'barbershopService.updateConfig',
  'async function saveAll()',
  'setSaving(true)',
  'autosaveAttemptRef',
  'saveAllRef.current()',
  'toast.error(',
  'useFeatureAccess',
  "hasFeature('multi_location')",
  "plan === 'enterprise'",
  'AccountSecuritySettings',
  'HCaptchaWidget',
  'requestBarbershopDeletionCode',
  'confirmBarbershopDeletion',
  '/api/barbershops/public-profile',
  '/api/dashboard/customizations',
  'processAndUploadImage',
]) {
  assert.ok(
    settings.includes(token),
    `Settings business flow missing: ${token}`,
  );
}

for (const [label, source] of [
  ['weekly schedule', weeklySchedule],
  ['amenities', amenitiesPanel],
  ['automatic booking', automaticBookingPanel],
  ['location', locationPanel],
]) {
  assert.ok(source.includes('autosaveAttemptRef'), `${label} settings must autosave`);
}

assert.ok(locations.includes('autosaveAttemptRef'));
assert.ok(teamAccess.includes('onSaveRef.current'));
assert.ok(integrations.includes('saveConfigurationRef.current'));
assert.ok(!locations.includes('Guardar disponibilidade'));
assert.ok(!teamAccess.includes('Guardar acesso'));
assert.ok(!integrations.includes('Save website setup'));

// The Settings Form 1 workspace layout uses five real tabs while preserving the original settings targets.
for (const id of [
  'settings-business-category',
  'settings-appearance-category',
  'settings-hours',
  'settings-rules-category',
  'settings-periodic-reports',
  'public-profile',
  'settings-notifications-category',
  'settings-account-category',
]) {
  assert.ok(settings.includes(`id="${id}"`), `Missing settings category: ${id}`);
}
for (const tab of ['workspace', 'billing', 'notifications', 'security', 'advanced']) {
  assert.ok(settings.includes(`id: '${tab}'`), `Missing settings tab: ${tab}`);
  assert.ok(settings.includes(`activeSettingsTab !== '${tab}'`) || settings.includes(`activeSettingsTab === '${tab}'`), `Missing tab content mapping: ${tab}`);
}
assert.ok(settings.includes('settings-form-sidebar'));
assert.ok(settings.includes("aria-current={activeSettingsTab === item.id ? 'page' : undefined}"));
assert.ok(settings.includes('lg:grid-cols-[15rem_minmax(0,1fr)]'));
assert.ok(settings.includes('grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1'));
assert.ok(settings.includes('autosaveAttemptRef'));
assert.ok(!settings.includes('Guardar alterações'));
assert.ok(!settings.includes('window.location.reload()'));
assert.ok(settings.includes('SettingsSearch onNavigate={handleSettingsSearchNavigate}'));
assert.ok(settings.includes('window.location.hash.slice(1)'));
assert.ok(settings.includes('if (loading || planLoading) return;'));
assert.ok(settings.includes('window.requestAnimationFrame'));
assert.ok(search.includes('onNavigate?.(entry.id)'));
assert.ok(settings.includes('/dashboard/settings/app-icon'));
assert.ok(settings.includes('/dashboard/settings/team-access'));
assert.ok(settings.includes('/dashboard/settings/data-export'));
assert.ok(search.includes('normalizeSearchText'));
assert.ok(search.includes('max-h-[min(60dvh,32rem)]'));

// Shared primitives and switches must remain touch-friendly and readable.
assert.match(primitives, /min-h-11/);
assert.match(primitives, /min-w-11/);
assert.match(primitives, /text-zinc-400/);
assert.match(switchComponent, /role="switch"/);
assert.match(switchComponent, /aria-checked=\{checked\}/);
assert.match(switchComponent, /width: 44, height: 24/);
assert.match(switchComponent, /const touchTargetHeight = 44/);
assert.match(switchComponent, /focus-visible:ring-2/);
assert.match(switchComponent, /disabled:/);
assert.match(mobileNavigation, /grid size-11/);
assert.match(mobileNavigation, /aria-label=/);
assert.match(mobileNavigation, /MAX_DASHBOARD_MOBILE_NAVIGATION_ITEMS/);
assert.match(mobileNavigation, /DEFAULT_DASHBOARD_MOBILE_NAVIGATION/);

// Every switch in the main hub must have a programmatic accessible name.
const switchTags = [...settings.matchAll(/<Switch\b([\s\S]*?)\/>/g)];
assert.ok(switchTags.length > 0, 'Expected existing settings switches.');
for (const [index, match] of switchTags.entries()) {
  assert.match(
    match[1],
    /aria-label=|aria-labelledby=/,
    `Switch ${index + 1} has no accessible name`,
  );
}

// Nested routes preserve their feature gates and use shared settings primitives.
assert.match(integrations, /useFeatureAccess/);
assert.match(integrations, /SettingsPageHeader/);
assert.match(integrations, /SettingsSection/);
assert.match(locations, /useFeatureAccess/);
assert.match(locations, /SettingsPageHeader/);
assert.match(locations, /SettingsToggleRow/);
assert.match(exportPanel, /SettingsPageHeader/);
assert.match(exportPanel, /SettingsSection/);
assert.match(exportPanel, /if \(!confirmed\)/);
assert.match(publicProfile, /onDraftChange/);
assert.match(enterpriseLanding, /onDraftChange/);
assert.match(accountSecurity, /requireCurrentPassword|current password/i);

// Settings surfaces must remain solid charcoal; glass and decorative gradients are not used here.
assert.match(primitives, /bg-\[#191919\]/);
assert.match(primitives, /bg-\[#151515\]/);
assert.match(primitives, /bg-\[#202020\]/);
for (const [name, source] of [
  ['amenities', amenitiesPanel],
  ['location', locationPanel],
]) {
  assert.doesNotMatch(source, /backdrop-blur|bg-gradient|bg-white\//iu, `${name} settings must use solid surfaces`);
  assert.match(source, /bg-\[#191919\]/, `${name} settings must use a charcoal surface`);
}
assert.match(amenitiesPanel, /bg-\[#36E6A0\]/);
assert.match(locationPanel, /bg-\[#36E6A0\]/);
assert.match(automaticBookingPanel, /bg-\[#191919\]/);
assert.match(automaticBookingPanel, /text-zinc-400/);
assert.doesNotMatch(automaticBookingPanel, /bg-white\//u);
assert.match(cancellationPolicyPanel, /min-h-11/);
assert.doesNotMatch(cancellationPolicyPanel, /bg-white\//u);
assert.match(cancellationPolicyPanel, /bg-emerald-400\/10/);
assert.doesNotMatch(accountSecurity, /bg-gradient-to-br|bg-white\//u);

assert.match(appIcon, /SettingsPageHeader/);
assert.match(appIcon, /SettingsSection/);
assert.match(appIcon, /aria-pressed=/);
assert.match(appIcon, /preference\?\.canChoose/);
assert.match(appIcon, /\/api\/pwa\/icon-preference/);
assert.match(teamAccess, /SettingsPageHeader/);
assert.match(teamAccess, /data\.canManageRoles/);
assert.match(teamAccess, /data\.canManageInvites/);
assert.match(teamAccess, /data\.canViewAudit/);
assert.match(teamAccess, /\/api\/enterprise\/team\/access/);
assert.match(teamAccess, /initialScope=\{scope\?\.scope_type/);
assert.match(teamAccess, /htmlFor=\"enterprise-invite-email\"/);
assert.match(teamAccess, /id=\"enterprise-invite-email\"/);
assert.match(teamAccess, /scope=\"row\"/);

// Nested settings screens use opaque charcoal surfaces outside selected status/accent states.
for (const [name, source] of [
  ['booking integrations', integrations],
  ['locations', locations],
  ['PWA identity', appIcon],
  ['team access', teamAccess],
  ['public profile editor', publicProfile],
  ['Enterprise website editor', enterpriseLanding],
  ['weekly schedule', weeklySchedule],
]) {
  assert.doesNotMatch(
    source,
    /bg-white\/|bg-black\/|bg-zinc-950\/|backdrop-blur|bg-gradient/iu,
    `${name} must not use translucent or decorative gradient surfaces`,
  );
}

// Destructive account actions still require password, CAPTCHA and email code.
assert.match(settings, /deleteCaptchaToken/);
assert.ok(settings.includes('!/^\\d{6}$/.test(deleteCode)'));
assert.match(settings, /autoComplete="current-password"/);
assert.match(settings, /AlertDialog/);

// No duplicate DOM IDs may be introduced by the navigation refactor.
const ids = [...settings.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
assert.equal(
  ids.length,
  new Set(ids).size,
  'Settings page contains duplicate static IDs.',
);

console.log('Settings experience redesign contracts passed.');
