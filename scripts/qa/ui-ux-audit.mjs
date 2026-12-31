import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';

const read = (path) => readFile(path, 'utf8');

async function collectDashboardPages(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const filePath = directory + '/' + entry.name;
      if (entry.isDirectory()) return collectDashboardPages(filePath);
      return entry.isFile() && /^page\.(tsx|jsx)$/.test(entry.name)
        ? [filePath]
        : [];
    }),
  );
  return nested.flat();
}
async function collectDashboardUiFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const filePath = directory + '/' + entry.name;
      if (entry.isDirectory()) return collectDashboardUiFiles(filePath);
      return entry.isFile() && /\.(tsx|jsx)$/.test(entry.name)
        ? [filePath]
        : [];
    }),
  );
  return nested.flat();
}
const [
  agendaLayoutSettings,
  publicProfileSettingsCard,
  publicProfileRoute,
  publicProfileApi,
  dashboardCustomization,
  shopCard,
  shopMapper,
] = await Promise.all([
  read('app/dashboard/settings/agenda-view-settings.tsx'),
  read(
    'app/dashboard/settings/public-profile/public-profile-settings-card.tsx',
  ),
  read('app/dashboard/settings/public-profile/page.tsx'),
  read('app/api/barbershops/public-profile/route.ts'),
  read('app/dashboard/_components/DashboardCustomization.tsx'),
  read('app/barbershops/components/shop-card.tsx'),
  read('lib/marketplace/shop-mappers.ts'),
]);

const [
  dashboardConfirmProvider,
  overviewPage,
  clientsListCard,
  servicesListCard,
  automationPage,
  marketingWorkspace,
  settingsPage,
  shopsDirectoryRoute,
  barbershopConfigService,
  agendaCancellationPolicy,
  globalBookingDialog,
] = await Promise.all([
  read('components/dashboard/dashboard-confirm-provider.tsx'),
  read('app/dashboard/page.tsx'),
  read('app/dashboard/_components/cards/ClientsListCard.tsx'),
  read('app/dashboard/_components/cards/ServicesListCard.tsx'),
  read('app/dashboard/automations/page.tsx'),
  read('app/dashboard/marketing/marketing-workspace.tsx'),
  read('app/dashboard/settings/settings-page.tsx'),
  read('app/api/shops/route.ts'),
  read('app/dashboard/_services/barbershop.service.ts'),
  read('components/dashboard/agenda-cancellation-policy-panel.tsx'),
  read('app/dashboard/_components/DashboardCreateBookingDialog.tsx'),
]);
const settingsPushNotifications = await read(
  'components/dashboard/settings-push-notifications-panel.tsx',
);
const [bookingDrawerAccessibility, agendaCalendarAccessibility, dashboardAppointmentsTable] = await Promise.all([
  read('app/barbershops/components/booking-drawer-canonical.tsx'),
  read('app/dashboard/agenda/agenda-calendar-view.tsx'),
  read('app/dashboard/_components/AppointmentsTable.tsx'),
]);
const routeSkeleton = await read('components/ui/route-skeleton.tsx');
const [managementPageHeader, billingPage] = await Promise.all([
  read('app/dashboard/_components/shared/ManagementPageHeader.tsx'),
  read('app/dashboard/billing/page.tsx'),
]);
const dashboardRoutePaths = await collectDashboardPages('app/dashboard');
const dashboardUiPaths = await collectDashboardUiFiles('app/dashboard');
const dashboardUiSources = await Promise.all(
  dashboardUiPaths
    .filter((file) => file !== 'app/dashboard/dashboard-content.tsx')
    .map((file) => read(file)),
);
const weeklyScheduleSettings = await read(
  'components/dashboard/weekly-schedule-settings.tsx',
);
const accountSecurityComponent = await read(
  'components/account/account-security-settings.tsx',
);

const confirmationTargets = await Promise.all(
  [
    'app/dashboard/pos/page.tsx',
    'app/dashboard/pos/loja/page.tsx',
    'app/dashboard/loyalty/page.tsx',
    'app/dashboard/pos/pedidos/page.tsx',
    'app/dashboard/pos/produtos/page.tsx',
    'app/dashboard/_components/team/TeamMembersManager.tsx',
    'components/dashboard/loyalty/earning-rules-card.tsx',
    'components/billing/BillingHub.tsx',
  ].map((file) => read(file)),
);

const [
  navbar,
  publicNavbar,
  sidebar,
  globalCss,
  responsiveCss,
  dashboardShell,
  topBar,
  button,
  supportService,
  emailMigration,
  agendaPage,
  appointmentMobileCard,
  appointmentsTable,
  appointmentActions,
  bodyScrollLock,
] = await Promise.all([
  read('components/site-navbar.tsx'),
  read('components/public-site-navbar.tsx'),
  read('app/dashboard/_components/DashboardSidebar.tsx'),
  read('app/globals.css'),
  read('app/silentra-responsive.css'),
  read('app/dashboard/dashboard-content.tsx'),
  read('app/dashboard/_components/DashboardTopBar.tsx'),
  read('components/ui/button.tsx'),
  read('services/support/support-chat.service.ts'),
  read('supabase/migrations/20261017122241_support_notify_every_message.sql'),
  read('app/dashboard/agenda/page.tsx'),
  read('components/dashboard/appointment-mobile-card.tsx'),
  read('components/dashboard/appointments-table.tsx'),
  read('components/dashboard/appointment-actions.tsx'),
  read('lib/ui/body-scroll-lock.ts'),
]);

// Navigation correctness: catch the old English slugs that silently led to 404s.
assert.match(navbar, /href: '\/dashboard\/clientes'/);
assert.match(sidebar, /href: '\/dashboard\/equipa'/);
assert.doesNotMatch(navbar, /href: '\/dashboard\/clients'/);
assert.doesNotMatch(navbar, /href: '\/dashboard\/team'/);
for (const route of [
  'app/dashboard/page.tsx',
  'app/dashboard/agenda/page.tsx',
  'app/dashboard/clientes/page.tsx',
  'app/dashboard/servicos/page.tsx',
  'app/dashboard/equipa/page.tsx',
  'app/dashboard/settings/page.tsx',
  'app/dashboard/suporte/page.tsx',
]) {
  await access(route);
}

// Navigation density, fixed bottom placement and the More sheet must stay consistent.
assert.match(
  sidebar,
  /const primaryItems:[\s\S]*?href: '\/dashboard'[\s\S]*?href: '\/dashboard\/agenda'[\s\S]*?href: '\/dashboard\/analytics'/,
  'Dock order must be Home, Agenda and Reports around the central create action.',
);
assert.match(sidebar, /mobileNavigationSlots\.map\(/);
assert.doesNotMatch(sidebar, /href="\/dashboard\/agenda\?create=1"/);
assert.match(
  sidebar,
  /window\.dispatchEvent\(new Event\('silentra:open-create-booking'\)\)/,
);
assert.match(dashboardShell, /DashboardCreateBookingDialog/);
assert.match(
  globalBookingDialog,
  /window\.addEventListener\(OPEN_CREATE_EVENT/,
);
assert.match(
  globalBookingDialog,
  /useAppointments\(barbershopId, refreshBookingData\)/,
);
assert.match(
  globalBookingDialog,
  /<Dialog open=\{open\} onOpenChange=\{handleOpenChange\}>/,
);
assert.doesNotMatch(
  globalBookingDialog,
  /pathname\.startsWith\('\/dashboard\/agenda'\)/,
);
assert.match(globalBookingDialog, /silentra:appointments-updated/);
assert.match(sidebar, /mobileNavigationRightItem \?\s*\(/);
assert.match(sidebar, /silentra:open-create-booking/);
assert.match(sidebar, /const navigationGroups = \[/);
assert.match(sidebar, /titlePt: 'Gestão',\s*titleEn: 'Management'/);
assert.match(
  sidebar,
  /titlePt: 'Relacionamento',\s*titleEn: 'Customer relationships'/,
);
assert.match(sidebar, /titlePt: 'Crescimento',\s*titleEn: 'Business growth'/);
assert.match(sidebar, /navigationGroups\.flatMap\(\(group\) => group\.items\)/);
assert.match(sidebar, /navigationGroups\.map\(\(group\) =>/);
assert.match(sidebar, /group\.items\.map\(renderItem\)/);
assert.match(agendaPage, /silentra:appointments-updated/);
assert.match(
  agendaPage,
  /window\.dispatchEvent\(new Event\('silentra:open-create-booking'\)\)/,
);
assert.doesNotMatch(
  agendaPage,
  /window\.addEventListener\('silentra:open-create-booking'/,
);
assert.match(agendaPage, /searchParams\.get\('create'\) === '1'/);
assert.doesNotMatch(
  agendaPage,
  /<AgendaViewSettings|<AgendaCancellationPolicyPanel/,
);
assert.match(sidebar, /const teamItems: SidebarItem\[\]/);
assert.match(sidebar, /const automationItems: SidebarItem\[\]/);
assert.doesNotMatch(
  sidebar,
  /communicationItems|dashboard\/mensagens|dashboard\/marketing/,
);
assert.match(sidebar, /const customerExperienceItems: SidebarItem\[\]/);
assert.match(sidebar, /const businessGrowthItems: SidebarItem\[\]/);
assert.doesNotMatch(
  sidebar,
  /const toolsItems: SidebarItem\[\]|Ferramentas e crescimento|Tools & growth/,
);
assert.match(sidebar, /const secondaryItems: SidebarItem\[\]/);
assert.match(
  sidebar,
  /className="fixed[^\"]*bottom-\[calc\(0\.75rem\+env\(safe-area-inset-bottom\)\)\][^\"]*"/,
);
assert.ok(sidebar.includes("width: isCompact ? '100vw'"));
assert.ok(sidebar.includes('backgroundColor: isCompact'));
assert.ok(sidebar.includes('borderRadius: isCompact'));
assert.ok(sidebar.includes('padding: isCompact'));
assert.ok(sidebar.includes('SILENTRA_MOTION.duration.screen / 1000'));
assert.ok(sidebar.includes('AnimatePresence mode="popLayout"'));
assert.ok(sidebar.includes('flex w-full items-center justify-between px-3'));
assert.match(sidebar, /active:scale-\[0\.96\]/);
assert.match(sidebar, /aria-expanded=\{moreOpen\}/);
assert.match(sidebar, /aria-controls="dashboard-more-panel"/);
assert.doesNotMatch(sidebar, /aria-modal="true"/);
assert.match(sidebar, /AnimatePresence/);
assert.match(sidebar, /motion\.div/);
assert.match(sidebar, /TooltipProvider/);
assert.match(sidebar, /TooltipTrigger asChild/);
assert.match(sidebar, /TooltipContent/);
assert.match(sidebar, /side="top"/);
assert.doesNotMatch(
  sidebar,
  /lg:absolute lg:bottom-\[calc\(100%\+0\.85rem\)\]/,
);
assert.match(sidebar, /prefersReducedMotion/);
assert.match(sidebar, /env\(safe-area-inset-bottom\)/);
const mobileDashboardShellRule =
  responsiveCss.match(
    /Mobile dashboard must behave[\s\S]*?\.silentra-dashboard-shell\s*\{([^}]*)\}/,
  )?.[1] ?? '';
assert.ok(mobileDashboardShellRule, 'Mobile dashboard shell rule must exist');
assert.match(mobileDashboardShellRule, /overflow-x:\s*clip/);
assert.doesNotMatch(
  mobileDashboardShellRule,
  /contain:\s*(?:paint|layout|strict|content)/,
  'Mobile dashboard shell must not establish a containing block for the fixed dock',
);
assert.match(sidebar, /handlePointerDown/);
assert.match(sidebar, /event\.key === 'Escape'/);
assert.match(sidebar, /scrollThreshold = 44/);
assert.match(sidebar, /directionTolerance = 7/);
assert.match(sidebar, /window\.requestAnimationFrame/);
assert.match(
  sidebar,
  /document\.addEventListener\(\s*'scroll',\s*handleScroll,\s*\{\s*passive:\s*true,\s*capture:\s*true,?\s*\}\s*\)/,
);
assert.match(sidebar, /setIsCompact\(false\)/);
assert.match(sidebar, /moreTriggerRef\.current\?\.focus\(\)/);
assert.match(sidebar, /moreItems\.some\(isActive\)/);
assert.match(sidebar, /localizeNavLabel\(item\.label, locale\)/);
// Desktop navigation uses a dedicated fixed sidebar; mobile retains the bottom dock.
assert.match(sidebar, /hidden flex-col[\s\S]*?lg:flex/);
assert.match(sidebar, /isSidebarCollapsed \? 'w-20' : 'w-64'/);
assert.match(sidebar, /silentra:dashboard-sidebar-collapsed/);
assert.match(sidebar, /--dashboard-sidebar-width/);
assert.match(sidebar, /PanelLeftClose/);
assert.match(sidebar, /PanelLeftOpen/);
assert.match(sidebar, /aria-expanded=\{!isSidebarCollapsed\}/);
assert.match(sidebar, /aria-controls="dashboard-sidebar-sections"/);
assert.match(sidebar, /aria-label=\{label\}/);
assert.match(sidebar, /Navegação principal da dashboard/);
assert.match(sidebar, /Criar marcação/);
assert.match(sidebar, /primaryItems\.slice\(0, 2\)\.map\(renderItem\)/);
assert.match(sidebar, /navigationGroups\.map\(\(group\) =>/);
assert.match(sidebar, /moreNavigationGroups\.map\(\(group\) =>/);
assert.equal(
  (sidebar.match(/navigationGroups\.map\(\(group\) =>/g) ?? []).length,
  1,
);
assert.match(sidebar, /'Visão geral': 'Overview'/);
assert.match(sidebar, /secondaryItems\.map\(renderItem\)/);
assert.match(sidebar, /lg:hidden/);
assert.match(dashboardShell, /lg:pl-\[var\(--dashboard-sidebar-width,16rem\)\]/);
assert.match(
  dashboardShell,
  /const isAgendaPage = pathname === '\/dashboard\/agenda'/,
);
assert.match(dashboardShell, /dashboard-agenda-content/);
assert.match(
  dashboardShell,
  /dashboard-content\.dashboard-agenda-content #dashboard-main-content\.dashboard-agenda-main/,
);

assert.match(
  dashboardShell,
  /dashboard-agenda-main,[\s\S]*?dashboard-page\.dashboard-agenda-page[\s\S]*?padding:\s*0 !important/,
  'The agenda shells must remove all general padding at every breakpoint.',
);
assert.match(agendaPage, /dashboard-agenda-page/);
const agendaContentWrapper = agendaPage.match(
  /<div className="relative z-10 mx-auto w-full max-w-\[100rem\]([^"]*)">/,
);
assert.ok(
  agendaContentWrapper,
  'The agenda content wrapper must remain full width.',
);
assert.doesNotMatch(
  agendaContentWrapper[1],
  /\b(?:p|px|py|pt|pb|pl|pr)-/,
  'The agenda content wrapper must not add general padding.',
);

assert.match(topBar, /lg:left-\[var\(--dashboard-sidebar-width,16rem\)\]/);
for (const segment of [
  'espera',
  'ferramentas',
  'marketing',
  'comunicacao',
  'mensagens',
  'birthdays',
  'points',
  'validate',
  'loja',
  'overview',
  'pedidos',
  'produtos',
]) {
  assert.ok(
    topBar.includes(`${segment}: { pt:`),
    `Missing dashboard route label: ${segment}`,
  );
}

// Shared management headers must not duplicate the overview navigation already in the top bar.
assert.doesNotMatch(
  managementPageHeader,
  /Voltar ao painel|ArrowLeft|next\/link/,
);
assert.match(managementPageHeader, /actions \? \(/);
assert.match(billingPage, /ManagementPageHeader/);
assert.match(billingPage, /billingPage\.settings/);

// Route loading states are status containers, not landmarks. The auth content
// owns the single main landmark, avoiding a main nested inside the loading main.
assert.match(routeSkeleton, /<div\s+role="status"\s+aria-busy="true"/);
assert.match(routeSkeleton, /function Auth\(\)[\s\S]*?<main\b/);
assert.doesNotMatch(
  routeSkeleton.slice(routeSkeleton.indexOf('export function RouteSkeleton()')),
  /<main\b[\s\S]*?<main\b/,
  'Route skeletons must not nest a second main landmark around auth content.',
);

// DashboardContent owns the only main landmark. Route pages and their UI modules must not nest another one.
assert.ok(
  dashboardRoutePaths.length >= 30,
  'Expected all dashboard routes to be covered.',
);
assert.ok(
  dashboardUiPaths.length >= 80,
  'Expected a full dashboard UI source audit.',
);
for (const source of dashboardUiSources) {
  assert.doesNotMatch(
    source,
    /<main\b/,
    'Dashboard UI modules must use the shared main landmark.',
  );
}
// Shared-header pages must not add another fixed top offset inside the dashboard content.
for (const file of [
  'app/dashboard/clientes/page.tsx',
  'app/dashboard/servicos/page.tsx',
  'app/dashboard/equipa/page.tsx',
  'app/dashboard/qr-code/page.tsx',
  'app/dashboard/billing/page.tsx',
]) {
  const source = await read(file);
  assert.doesNotMatch(source, /pt-16|pt-24|mt-8/);
}

// Settings stay on one page: no category switcher, modal editor, or shortcut step.
assert.doesNotMatch(
  settingsPage,
  /const sectionGroups|navigationGroups|setSection|activeDialog|SettingsDialog/,
);
assert.doesNotMatch(
  settingsPage,
  /<Dialog|<DialogContent|<DialogFooter|closeSettingsDialog/,
);
// Current Settings workspace intentionally uses a compact accessible side index.
assert.match(settingsPage, /<aside className="settings-form-sidebar/);
assert.match(settingsPage, /aria-label=\{locale === 'en' \? 'Settings navigation' : 'Navegação das definições'\}/);
assert.match(settingsPage, /setActiveSettingsTab\(item\.id as typeof activeSettingsTab\)/);
assert.doesNotMatch(
  settingsPage,
  /settingsPage\.navigation|settingsPage\.section/,
);
assert.doesNotMatch(settingsPage, /onClick=\{\(\) => go\(/);
assert.doesNotMatch(
  settingsPage,
  /settingsPage\.overviewTitle|completedSetupSteps|role="progressbar"/,
);
for (const category of ['business', 'location', 'hours', 'rules']) {
  const categorySource =
    category === 'hours' ? weeklyScheduleSettings : settingsPage;
  assert.match(
    categorySource,
    new RegExp(`<section id="settings-${category}"`),
    `Settings ${category} form must be visible inline`,
  );
}
assert.match(
  settingsPage,
  /<WeeklyScheduleSettings\s+barbershopId=\{barbershopId!\}\s+locale=\{locale\}\s*\/>/,
);
assert.match(settingsPage, /settingsPage\.rulesDialogDescription/);
assert.match(settingsPage, /data-settings-category/);
const accountSecurityMarker = "t('settingsPage.accountSecurity')";
const accountSecurityDetailsStart = settingsPage.lastIndexOf(
  '<details',
  settingsPage.indexOf(accountSecurityMarker),
);
function matchingDetailsEnd(source, start) {
  const tokens = /<\/?details\b[^>]*>/gi;
  tokens.lastIndex = start;
  let depth = 0;
  let match;
  while ((match = tokens.exec(source))) {
    if (match[0].startsWith('</')) depth -= 1;
    else depth += 1;
    if (depth === 0) return match.index;
  }
  return -1;
}
const accountSecurityDetailsEnd = matchingDetailsEnd(
  settingsPage,
  accountSecurityDetailsStart,
);
assert.ok(
  accountSecurityDetailsStart >= 0 &&
    accountSecurityDetailsEnd > accountSecurityDetailsStart,
);
const accountSecurityAccordion = settingsPage.slice(
  accountSecurityDetailsStart,
  accountSecurityDetailsEnd,
);
assert.ok(
  accountSecurityAccordion.includes('id="settings-account"'),
  'Current session must stay inside Account and security.',
);
assert.ok(
  accountSecurityAccordion.includes('id="settings-danger"'),
  'Permanent barbershop deletion must stay inside Account and security.',
);
assert.ok(
  settingsPage.includes('id="settings-billing"') &&
    settingsPage.indexOf('id="settings-billing"') < accountSecurityDetailsStart,
  'Billing settings must remain in their own navigation category, outside Account and security.',
);
assert.match(settingsPage, /activeSettingsTab === 'billing'/);
assert.match(billingPage, /ManagementPageHeader/);
assert.match(billingPage, /BillingHub/);
assert.match(billingPage, /billingPage\.billingLabel/);
for (const sectionId of [
  'settings-account',
  'settings-danger',
]) {
  const sectionIndex = settingsPage.indexOf(`id="${sectionId}"`);
  const nestedDetailsStart = settingsPage.lastIndexOf('<details', sectionIndex);
  assert.ok(
    nestedDetailsStart > accountSecurityDetailsStart,
    sectionId + ' must be inside its own account accordion.',
  );
  assert.ok(
    nestedDetailsStart < accountSecurityDetailsEnd,
    sectionId + ' accordion must remain inside Account and security.',
  );
}
for (const sectionId of [
  'settings-auth-email',
  'settings-auth-password',
  'settings-auth-mfa',
]) {
  assert.ok(
    new RegExp(`<details\\s+id="${sectionId}"`).test(accountSecurityComponent),
    sectionId + ' must be an account accordion.',
  );
}
assert.match(
  accountSecurityComponent,
  /<ChevronDown[\s\S]{0,160}className="[^"]*group-open:rotate-180/,
);
assert.match(settingsPage, /locale === 'en' \? '6 areas' : '6 áreas'/);
assert.ok(
  settingsPage.includes('window.location.hash.slice(1)'),
  'Settings hash links must open the containing category.',
);
assert.ok(
  settingsPage.includes('let ancestor: HTMLElement | null = target;') &&
    settingsPage.includes('ancestor instanceof HTMLDetailsElement') &&
    settingsPage.includes('ancestor = ancestor.parentElement'),
  'Settings deep links must open nested account accordions.',
);
assert.ok(
  settingsPage.includes('const target = document.getElementById(targetId);') &&
    settingsPage.includes('if (ancestor instanceof HTMLDetailsElement) ancestor.open = true;') &&
    settingsPage.includes('target.scrollIntoView('),
  'Settings deep links must open nested details and scroll to the requested control.',
);
function findMatchingDetailsClose(source, startIndex) {
  if (startIndex < 0) return -1;
  const tags = /<details\b[^>]*>|<\/details>/g;
  tags.lastIndex = startIndex;
  let depth = 0;
  let match;
  while ((match = tags.exec(source)) !== null) {
    if (match[0].startsWith('</')) {
      depth -= 1;
      if (depth === 0) return match.index;
    } else {
      depth += 1;
    }
  }
  return -1;
}

const informationCategoryId = settingsPage.indexOf(
  'id="settings-business-category"',
);
const informationAccordionStart = settingsPage.lastIndexOf(
  '<details',
  informationCategoryId,
);
const informationAccordionEnd = findMatchingDetailsClose(
  settingsPage,
  informationAccordionStart,
);
const appearanceCategoryId = settingsPage.indexOf(
  'id="settings-appearance-category"',
);
const appearanceAccordionStart = settingsPage.lastIndexOf(
  '<details',
  appearanceCategoryId,
);
const appearanceAccordionEnd = findMatchingDetailsClose(
  settingsPage,
  appearanceAccordionStart,
);
assert.ok(
  informationAccordionStart >= 0 &&
    informationAccordionEnd > informationAccordionStart,
  'Information category must be a valid top-level accordion.',
);
assert.ok(
  appearanceAccordionStart > informationAccordionEnd,
  'Appearance must be a separate top-level category after Information.',
);
assert.ok(
  appearanceAccordionEnd > appearanceAccordionStart,
  'Appearance accordion must have a closing details element.',
);
const appearanceAccordion = settingsPage.slice(
  appearanceAccordionStart,
  appearanceAccordionEnd,
);
assert.ok(
  appearanceAccordion.includes('id="settings-appearance-category"') &&
    appearanceAccordion.includes('data-settings-category') &&
    appearanceAccordion.includes('settings-v2-panel'),
  'Appearance must remain a top-level category using the shared settings panel.',
);
assert.match(appearanceAccordion, /id="settings-appearance"/);
assert.doesNotMatch(
  settingsPage,
  /data-settings-subcategory|settings-subaccordion/,
);
assert.ok(
  appearanceAccordion.includes('Barbershop identity') &&
    appearanceAccordion.includes('Identidade da barbearia'),
);
assert.ok(
  appearanceAccordion.includes('Dashboard customization') &&
    appearanceAccordion.includes('Personalização da dashboard'),
);
assert.ok(
  appearanceAccordion.includes('Agenda layout') &&
    appearanceAccordion.includes('Layout da agenda'),
);
assert.ok(
  appearanceAccordion.includes(
    'rounded-2xl border border-white/[.08] bg-[#191919]',
  ),
  'Appearance sections must share the refreshed surface treatment.',
);
assert.ok(
  appearanceAccordion.includes(
    'lg:grid-cols-[minmax(0,1.4fr)_minmax(15rem,.75fr)]',
  ),
  'Brand preview and image controls must align on wider screens.',
);
assert.ok(
  appearanceAccordion.includes('Perfil público') &&
    appearanceAccordion.includes('Public profile'),
  'Brand preview must remain localised.',
);
assert.match(
  settingsPage,
  /<AgendaViewSettings[\s\S]{0,240}view=\{agendaView\}[\s\S]{0,160}onChange=\{setAgendaView\}[\s\S]{0,180}detailMode=\{calendarDetailMode\}[\s\S]{0,180}onDetailModeChange=\{setCalendarDetailMode\}/,
  'Agenda layout preferences must retain the selected view and detail-mode controls.',
);
assert.ok(settingsPage.includes('calendarDetailModeDirty'));
assert.match(settingsPage, /settings-accordion-content/);
assert.match(
  dashboardShell,
  /\.settings-accordion\[open\][\s\S]*?var\(--dashboard-accent/,
  'The active Settings category must use the dashboard customization color.',
);
assert.doesNotMatch(dashboardShell, /settings-subaccordion/);
assert.match(
  dashboardShell,
  /settings-accordion\[open\] > summary > span > span:first-child[\s\S]*?color: var\(--dashboard-accent/,
  'The active Settings category title must use the dashboard customization color.',
);
assert.match(
  dashboardShell,
  /settings-accordion-content \[data-slot="card"\][\s\S]*?padding: 0 !important/,
  'Cards inside settings accordions must be visually flattened.',
);
assert.ok(
  settingsPage.includes('settings-account-security'),
  'Account and security must use its dedicated visual treatment.',
);
assert.ok(
  settingsPage.includes('account-security-panel--danger'),
  'The destructive action must be visually separated.',
);
assert.ok(
  settingsPage.includes('account-security-count'),
  'Account and security must show its compact section count.',
);
assert.match(
  dashboardShell,
  /\.settings-accordion > summary::before[\s\S]*?var\(--dashboard-accent/,
  'Account and security must inherit the shared restrained accent rail.',
);
assert.match(
  dashboardShell,
  /\.settings-account-security-panel--danger[\s\S]*?rgb\(244 63 94/,
  'The destructive panel must use a distinct danger treatment.',
);
assert.doesNotMatch(
  publicProfileSettingsCard,
  /rounded-2xl border border-white\/10 bg-white\/\[0\.025\] p-4 sm:p-5/,
  'Public profile sections must sit directly in the accordion content.',
);
assert.match(publicProfileSettingsCard, /border-t border-white\/\[.08\] pt-4/);
assert.doesNotMatch(
  settingsPushNotifications,
  /<Card\b|<CardContent\b|ui\/card/,
);
assert.match(settingsPushNotifications, /className="w-full min-w-0"/);
assert.match(settingsPage, /<DashboardCustomizationDialog/);
assert.match(settingsPage, /<PublicProfileSettingsCard/);
assert.ok(
  settingsPage.includes('directoryVisible={config.is_public_in_directory}'),
);
assert.doesNotMatch(
  settingsPage,
  /handleDirectoryVisibilityChange|directorySaving/,
);
assert.ok(settingsPage.includes('onDirectoryVisibilityChange={(visible) =>'));
assert.ok(settingsPage.includes('set({ is_public_in_directory: visible })'));
assert.match(
  settingsPage,
  /barbershopService\.updateConfig\(\s*barbershopId,\s*payload,?\s*\)/,
  'Settings must save the full configuration through the shared barbershop update service.',
);
assert.ok(settingsPage.includes("fetch('/api/barbershops/public-profile'"));
assert.ok(settingsPage.includes('customization.save('));
assert.ok(settingsPage.includes('saveAgendaViewPreference(agendaView)'));
assert.ok(barbershopConfigService.includes("field: 'is_public_in_directory'"));
assert.ok(
  publicProfileSettingsCard.includes(
    'Esta opção é guardada automaticamente.',
  ),
);
assert.ok(
  dashboardCustomization.includes('Changes are saved automatically.'),
);
assert.match(shopCard, /publicPageEnabled && \(/);
assert.match(shopCard, /disabled=\{!publicPageEnabled\}/);
assert.match(shopMapper, /public_profile_enabled: shop\.publicProfileEnabled/);
assert.match(shopsDirectoryRoute, /public_profile_enabled, barbershops!inner/);
assert.match(
  shopMapper,
  /publicProfileEnabled: record\.public_profile_enabled/,
);
assert.ok(shopsDirectoryRoute.includes('barbershops!inner'));
assert.ok(
  shopsDirectoryRoute.includes(
    ".eq('barbershops.is_public_in_directory', true)",
  ),
);
assert.ok(
  shopsDirectoryRoute.includes('relation?.is_public_in_directory !== true'),
);
assert.ok(
  shopsDirectoryRoute.includes("'Cache-Control': 'no-store, max-age=0'"),
);
assert.ok(!settingsPage.includes('href="/dashboard/settings/public-profile"'));
assert.ok(
  settingsPage.indexOf('id="settings-location"') >
    settingsPage.indexOf("'Information' : 'Informações'"),
  'Location settings must be nested under Information.',
);
assert.ok(
  appearanceAccordionStart > informationAccordionEnd,
  'Appearance settings must stay separate from Information.',
);
assert.match(agendaLayoutSettings, /aria-pressed=\{view === 'lines'\}/);
assert.match(agendaLayoutSettings, /aria-pressed=\{view === 'calendar'\}/);
assert.match(agendaLayoutSettings, /onClick=\{\(\) => onChange\('lines'\)\}/);
assert.match(
  agendaLayoutSettings,
  /onClick=\{\(\) => onChange\('calendar'\)\}/,
);
assert.match(publicProfileSettingsCard, /Visibilidade no diretório/);
assert.match(publicProfileSettingsCard, /directoryVisible/);
assert.match(publicProfileSettingsCard, /public_profile_enabled/);
assert.match(publicProfileSettingsCard, /publicProfileEnabled/);
assert.match(publicProfileSettingsCard, /publicPageVisibility/);
assert.match(publicProfileApi, /'publicProfileEnabled'/);
assert.match(
  publicProfileApi,
  /updates\.public_profile_enabled = body\.publicProfileEnabled/,
);
assert.ok(
  publicProfileSettingsCard.includes(
    'Esta opção é guardada automaticamente.',
  ),
);
assert.ok(
  publicProfileRoute.includes("redirect('/dashboard/settings#public-profile')"),
);
assert.match(settingsPage, /time_limit_cancellation_hours/);
assert.match(
  settingsPage,
  /value=\{\s*String\(\s*config\.time_limit_cancellation_hours,?\s*\)\s*\}/,
  'Cancellation notice must remain bound to the saved barbershop setting.',
);
assert.match(agendaCancellationPolicy, /time_limit_cancellation_hours/);
assert.match(agendaCancellationPolicy, /Cancellation policy/);
assert.ok(
  settingsPage.includes('const INPUT_CLASS =') &&
    settingsPage.includes(
      "'box-border block min-h-11 w-full min-w-0 max-w-full",
    ),
  'Settings input class must remain mobile-safe',
);
assert.match(settingsPage, /async function saveAll\(\)/);
assert.match(settingsPage, /autosaveAttemptRef/);
assert.match(settingsPage, /saveAllRef\.current\(\)/);
assert.doesNotMatch(settingsPage, /Save changes|Guardar alterações|fixed inset-x-0 bottom-0 z-40/);
assert.match(settingsPage, /setLocale\(savedConfig\.default_language\)/);
assert.match(settingsPage, /canManualMbway/);
assert.match(settingsPage, /automationAllowed/);
assert.doesNotMatch(settingsPage, /<select\b/);
assert.match(settingsPage, /<SelectTrigger/);
assert.match(settingsPage, /<SelectContent/);

// Public and authenticated navigation share one responsive visual shell.
assert.match(navbar, /<PublicSiteNavbar/);
assert.match(navbar, /const guestLinks = useMemo<NavLink\[\]>/);
assert.match(navbar, /href: '\/software-gestao-barbearia'/);
assert.match(publicNavbar, /className="hidden min-w-0 items-center gap-1 min-\[1360px\]:flex"/);
assert.match(publicNavbar, /min-\[1360px\]:hidden/);
assert.match(publicNavbar, /\(min-width: 1360px\)/);
assert.match(publicNavbar, /account\.roleLabel/);
assert.match(publicNavbar, /onLogout/);
assert.match(publicNavbar, /PwaInstallButton/);
assert.match(publicNavbar, /site-navigation-overlay/);
assert.match(publicNavbar, /group\.items\.map\(\(item, index\)/);
assert.match(sidebar, /href: '\/dashboard\/automations'/);
assert.doesNotMatch(sidebar, /href: '\/dashboard\/mensagens\/birthdays'/);
assert.doesNotMatch(sidebar, /href: '\/dashboard\/settings\/public-profile'/);
assert.doesNotMatch(sidebar, /label: 'Aniversários'/);
assert.match(automationPage, /MarketingWorkspace initialView="automation"/);
assert.match(marketingWorkspace, /createBirthdayAutomation/);
assert.match(marketingWorkspace, /Ativar automação/);
assert.match(marketingWorkspace, /Automações de clientes/);
assert.match(marketingWorkspace, /triggerType: 'birthday'/);

// Dialogs for mutations and forms are shared, accessible and not browser-native.
assert.match(dashboardShell, /DashboardConfirmProvider/);
assert.match(dashboardConfirmProvider, /AlertDialog/);
assert.match(dashboardConfirmProvider, /aria|AlertDialogTitle/);
assert.match(clientsListCard, /<Dialog open=\{showAddClientForm\}/);
assert.match(servicesListCard, /<Dialog open=\{showAddServiceForm\}/);
assert.match(overviewPage, /role="group"/);
assert.match(overviewPage, /dynamicChartData\.map\(\(point\) =>/);
assert.match(overviewPage, /<ul className="sr-only">/);
assert.match(overviewPage, /grid h-full min-w-0 grid-cols-7/);
assert.match(overviewPage, /maxBookings/);
assert.doesNotMatch(overviewPage, /maxRevenue/);
assert.match(overviewPage, /point.bookings > 0/);
assert.match(overviewPage, /bookingAxisTicks/);
assert.doesNotMatch(overviewPage, /Eixo [XY] ·|[XY] axis ·/);
assert.match(overviewPage, /aria-label=/);
assert.doesNotMatch(overviewPage, /dashboard.chartLegend/);
for (const source of confirmationTargets) {
  assert.match(source, /useDashboardConfirm/);
  assert.doesNotMatch(source, /window\.confirm/);
}

// Settings stay consolidated into one inline page with a single save flow.
for (const category of ['business', 'location', 'hours', 'rules']) {
  const categorySource =
    category === 'hours' ? weeklyScheduleSettings : settingsPage;
  assert.match(
    categorySource,
    new RegExp(`<section id="settings-${category}"`),
    `Settings ${category} form must remain visible inline`,
  );
}
assert.match(
  settingsPage,
  /<WeeklyScheduleSettings\s+barbershopId=\{barbershopId!\}\s+locale=\{locale\}\s*\/>/,
);
assert.match(settingsPage, /settingsPage\.rulesDialogDescription/);
assert.match(agendaCancellationPolicy, /time_limit_cancellation_hours/);
assert.match(agendaCancellationPolicy, /Cancellation policy/);
assert.ok(
  settingsPage.includes('const INPUT_CLASS =') &&
    settingsPage.includes(
      "'box-border block min-h-11 w-full min-w-0 max-w-full",
    ),
  'Settings input class must remain mobile-safe',
);
assert.match(settingsPage, /async function saveAll\(\)/);
assert.match(settingsPage, /saveAllRef\.current = async \(\) =>/);
assert.doesNotMatch(
  settingsPage,
  /<Dialog|activeDialog|closeSettingsDialog|role="progressbar"|completedSetupSteps/,
);
assert.doesNotMatch(settingsPage, /<select\b/);
assert.match(settingsPage, /<SelectTrigger/);
assert.match(settingsPage, /<SelectContent/);

// Preserve native browser zoom controls for users who need magnification.
assert.doesNotMatch(dashboardShell, /maximum-scale/);
assert.doesNotMatch(dashboardShell, /user-scalable/);
assert.doesNotMatch(dashboardShell, /event\.touches\.length > 1/);
assert.doesNotMatch(dashboardShell, /event\.ctrlKey \|\| event\.metaKey/);
assert.doesNotMatch(dashboardShell, /previousViewportContent/);

// Core accessibility regressions: keyboard focus, landmarks, target sizes and motion.
assert.match(publicNavbar, /keepFocusInside/);
assert.match(publicNavbar, /aria-controls="site-navigation-overlay"/);
assert.match(publicNavbar, /lockBodyScroll\(\)/);
assert.match(
  publicNavbar,
  /min-h-0 w-full flex flex-1 flex-col overflow-y-auto overscroll-contain touch-pan-y/,
);
assert.doesNotMatch(sidebar, /lockBodyScroll\(\)/);
assert.match(bodyScrollLock, /body\.style\.position = 'fixed'/);
assert.match(bodyScrollLock, /root\.style\.overscrollBehavior = 'none'/);
assert.match(bodyScrollLock, /window\.scrollTo\(0, scrollY\)/);
assert.match(agendaPage, /Gerir marcações/);
assert.match(
  agendaPage,
  /grid gap-3 px-3 py-3 sm:grid-cols-2 sm:px-4 xl:hidden/,
);
assert.match(agendaPage, /className="hidden xl:block"/);
assert.match(agendaPage, /locale=\{locale\}/);
assert.match(appointmentMobileCard, /date\.toLocaleDateString\(languageTag/);
assert.match(
  appointmentMobileCard,
  /AppointmentActions[\s\S]*?locale=\{locale\}/,
);
assert.match(appointmentsTable, /min-w-\[900px\]/);
assert.match(appointmentsTable, /locale=\{locale\}/);
assert.match(appointmentsTable, /export function ManagementAppointmentsTable/);
assert.match(dashboardAppointmentsTable, /export function DashboardAppointmentsTable/);
assert.match(agendaPage, /ManagementAppointmentsTable/);
assert.doesNotMatch(bookingDrawerAccessibility, /text-\[(?:7|8|9)px\]/, 'Booking availability details must remain at least 10px.');
assert.doesNotMatch(agendaCalendarAccessibility, /text-\[(?:7|8|9)px\]/, 'Agenda calendar details must remain at least 10px.');
assert.match(appointmentActions, /locale = 'pt'/);
assert.match(appointmentActions, /View details/);
assert.match(dashboardShell, /href="#dashboard-main-content"/);
assert.match(dashboardShell, /id="dashboard-main-content"/);
assert.match(dashboardShell, /isSettingsPage \? 'pt-0' : 'pt-16'/);
assert.match(topBar, /aria-current="page"/);
assert.doesNotMatch(topBar, /setInterval/);
assert.match(globalCss, /:focus-visible/);
assert.match(globalCss, /\.skip-link/);
assert.match(globalCss, /@media \(prefers-reduced-motion: reduce\)/);
assert.match(globalCss, /overflow-wrap: anywhere/);
assert.match(button, /min-h-11/);

// Every new support message gets a queue entry and read state cannot suppress email.
assert.match(emailMigration, /Every message has a unique outbox entry/i);
assert.match(
  emailMigration,
  /insert into public\.support_email_notifications/i,
);
assert.doesNotMatch(
  emailMigration,
  /v_unread_count|if\s+v_unread_count\s*=\s*0/i,
);
assert.doesNotMatch(supportService, /if \(messageResult\.data\.read_at\)/);

console.log('UI/UX and accessibility contract audit passed.');
