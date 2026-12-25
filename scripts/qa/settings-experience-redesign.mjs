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
  appIcon,
  teamAccess,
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
  read('app/dashboard/settings/app-icon/settings.tsx'),
  read('app/dashboard/settings/team-access/page.tsx'),
]);

// The single settings hub retains the existing staged-save and persistence paths.
for (const token of [
  'barbershopService.getConfig',
  'barbershopService.updateConfig',
  'async function saveAll()',
  'setSaving(true)',
  "toast.success(t('settingsPage.saved'))",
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

// The new workspace navigation exposes all eight groups and advanced routes, with responsive
// desktop/mobile layouts, real anchors and keyboard-visible focus.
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
  assert.ok(
    settings.includes(`id: '${id}'`),
    `Missing settings navigation target: ${id}`,
  );
  assert.ok(
    settings.includes(`id="${id}"`),
    `Missing settings category: ${id}`,
  );
}
assert.match(settings, /aria-label=\{\s*locale === 'en'\s*\?\s*'Settings navigation'/);
assert.match(
  settings,
  /aria-current=\{\s*activeSettingsSection\s*===\s*item\.id\s*\?\s*'location'/,
);
assert.match(settings, /lg:grid-cols-\[15rem_minmax\(0,1fr\)\]/);
assert.match(settings, /grid-cols-2 gap-2 rounded-2xl[\s\S]*?sm:grid-cols-4/);
assert.match(settings, /focus-visible:ring-2 focus-visible:ring-emerald-400/);
assert.match(settings, /target\.open = true/);
assert.match(settings, /prefers-reduced-motion: reduce/);
assert.match(settings, /motion-reduce:transition-none/);
assert.match(settings, /settings-v2-nav/);
assert.match(settings, /settings-v2-panel/);
assert.match(settings, /\/dashboard\/settings\/app-icon/);
assert.match(settings, /\/dashboard\/settings\/team-access/);
assert.match(settings, /\/dashboard\/settings\/data-export/);
assert.match(settings, /new IntersectionObserver/);
assert.match(search, /normalizeSearchText|normalizeText|removeDiacritics/);
assert.match(settings, /SettingsSearch/);
assert.match(search, /size-11 -translate-y-1\/2/);
assert.match(search, /max-h-\[min\(60dvh,32rem\)\]/);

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
