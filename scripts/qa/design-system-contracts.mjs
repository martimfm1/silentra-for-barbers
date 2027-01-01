import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const design = read('app/silentra-design-system.css');
const globalCss = read('app/globals.css');
const card = read('components/ui/card.tsx');
const button = read('components/ui/button.tsx');
const dialog = read('components/ui/dialog.tsx');
const sheet = read('components/ui/sheet.tsx');
const drawer = read('components/ui/drawer.tsx');
const menuIcon = read('components/MenuIcon.tsx');
const agenda = read('app/dashboard/agenda/page.tsx');
const waitlist = read('app/dashboard/espera/page.tsx');
const directory = read('app/barbershops/(directory)/page.tsx');
const marketplace = read('app/marketplace/page.tsx');
const layout = read('app/layout.tsx');
const home = read('app/page.tsx');
const dashboardContent = read('app/dashboard/dashboard-content.tsx');
const professionalsCard = read('app/dashboard/_components/cards/ProfessionalsListCard.tsx');
const dashboardTeam = read('app/dashboard/equipa/page.tsx');
const dashboardServices = read('app/dashboard/servicos/page.tsx');
const dashboardBilling = read('app/dashboard/billing/page.tsx');
const dashboardTopBar = read('app/dashboard/_components/DashboardTopBar.tsx');
const marketingHome = read('components/hero/localized-homepage.tsx');
const plansPage = read('app/plans/page.tsx');
const enterprisePage = read('app/enterprise/enterprise-landing.tsx');
const marketplacePage = read('app/marketplace/page.tsx');
const settingsPage = read('app/dashboard/settings/settings-page.tsx');
const onboarding = read('app/onboarding/page.tsx');
const enterpriseOnboarding = read('app/dashboard/enterprise/onboarding/page.tsx');
const softwareLanding = read('app/software-gestao-barbearia/page.tsx');
const installPage = read('app/instalar/page.tsx');
const directorySearchDesktop = read('app/barbershops/components/search-filter-bar.tsx');
const directorySearchMobile = read('app/barbershops/components/mobile-search-filter-bar.tsx');
const directoryLocation = read('components/location/location-request.tsx');
const directoryMap = read('app/barbershops/components/map-preview.tsx');
const directoryShopCard = read('app/barbershops/components/shop-card.tsx');
const pwaInstallDialog = read('components/pwa-install-button.tsx');
const emailConfirmationError = read('app/email-confirmation-error/page.tsx');
const forgotPasswordPage = read('app/forgot-password/page.tsx');
const confirmEmailPage = read('app/confirm-email/page.tsx');
const loginPage = read('app/login/page.tsx');
const registrationRoute = read('app/registo/page.tsx');
const publicNavbar = read('components/public-site-navbar.tsx');
const checkoutRoute = read('app/checkout/page.tsx');
const manualCheckoutRoute = read('app/checkout/manual/page.tsx');
const checkoutSuccessPage = read('app/checkout/success/page.tsx');
const checkoutErrorPage = read('app/checkout/error/page.tsx');
const manualCheckoutForm = read('components/billing/manual-checkout.tsx');
const stripeCheckoutForm = read('components/billing/custom-checkout.tsx');
const marketplaceProductPage = read('app/marketplace/[productId]/page.tsx');
const publicBarbershopPage = read('app/barbershops/[slug]/public-barbershop-page-final.tsx');
const publicReviewsPage = read('app/barbershops/[slug]/reviews/public-reviews-page.tsx');
const publicReviewForm = read('app/barbershops/[slug]/review/ReviewForm.tsx');
const loyaltyStore = read('app/barbershops/[slug]/loyalty/loyalty-store.tsx');
const proBookingPage = read('app/barbershops/[slug]/pro-booking-page.tsx');
const posOverview = read('app/dashboard/pos/overview/page.tsx');
const posProducts = read('app/dashboard/pos/produtos/page.tsx');
const posInventory = read('app/dashboard/pos/inventario/page.tsx');
const posOrders = read('app/dashboard/pos/pedidos/page.tsx');
const posTransfers = read('app/dashboard/pos/transfers/page.tsx');
const posShop = read('app/dashboard/pos/loja/page.tsx');
const posMain = read('app/dashboard/pos/page.tsx');
const crmPage = read('app/dashboard/crm/page.tsx');
const crmClientPage = read('app/dashboard/crm/[clientId]/page.tsx');
const notificationsPage = read('app/dashboard/notificacoes/page.tsx');
const dashboardReviewsPage = read('app/dashboard/reviews/page.tsx');
const websiteSettingsPage = read('app/dashboard/website/page.tsx');
const dashboardToolsPage = read('app/dashboard/ferramentas/page.tsx');
const dashboardLoyaltyPage = read('app/dashboard/loyalty/page.tsx');
const clientsPage = read('app/dashboard/clientes/page.tsx');
const servicesPage = read('app/dashboard/servicos/page.tsx');
const teamInviteAcceptPage = read('app/dashboard/settings/team-access/accept/page.tsx');
const qrCodePage = read('app/dashboard/qr-code/page.tsx');
const dashboardHomePage = read('app/dashboard/page.tsx');
const dashboardTeamPage = read('app/dashboard/equipa/page.tsx');
const publicCheckinPage = read('app/check-in/[token]/page.tsx');
const emailConfirmedPage = read('app/email-confirmed/page.tsx');
const platformStatusPage = read('app/status/page.tsx');
const publicSalesPage = read('app/barbershops/[slug]/vendas/page.tsx');
const publicLoyaltyLandingPage = read('app/barbershops/[slug]/loyalty/page.tsx');
const adminCommandCenter = read('app/_silentra-admin/command-center.tsx');
const adminLegacyConsole = read('app/_silentra-admin/platform-admin-console.tsx');
const adminPlanCatalog = read('app/_silentra-admin/plan-catalog-admin.tsx');
const adminProvisioning = read('app/_silentra-admin/assisted-provisioning-admin.tsx');
const adminCommunications = read('app/_silentra-admin/communications-console.tsx');
const adminChangelog = read('app/_silentra-admin/changelog-console.tsx');
const adminHighRisk = read('app/_silentra-admin/high-risk-console.tsx');
const adminReports = read('app/_silentra-admin/reports-page.tsx');
const adminSupport = read('app/_silentra-admin/support-inbox.tsx');
const adminEnterprisePricing = read('app/silentra-admin/enterprise-pricing/console.tsx');
const adminEnterpriseContracts = read('app/silentra-admin/enterprise/contracts-console.tsx');
const adminLoyalty = read('app/silentra-admin/loyalty/points-console.tsx');
const adminMaintenance = read('app/silentra-admin/manutencao/maintenance-admin.tsx');
const adminWebsites = read('app/silentra-admin/websites/custom-websites-admin.tsx');
const customerBookingPreferences = read('components/customer-portal/booking-preferences.tsx');
const customerCommunicationPreferences = read('components/customer-portal/communication-preferences.tsx');
const customerExperiencePanel = read('components/customer-portal/customer-experience-panel.tsx');
const customerHubPanel = read('components/customer-portal/customer-hub-panel.tsx');
const customerLoyaltySummary = read('components/customer-portal/loyalty-summary.tsx');
const customerBookingsPage = read('components/customer-portal/my-bookings-page.tsx');
const enterpriseCommissionsPage = read('app/dashboard/enterprise/commissions/page.tsx');
const enterpriseDashboardPage = read('app/dashboard/enterprise/page.tsx');
const enterpriseQuotesPage = read('app/dashboard/enterprise/quotes/page.tsx');
const waitingListPage = read('app/dashboard/espera/page.tsx');
const loyaltyValidationPage = read('app/dashboard/loyalty/validate/page.tsx');
const languageSwitcher = read('components/LanguageSwitcher.tsx');
const sharedEmptyState = read('components/dashboard/EmptyState.tsx');
const posLayout = read('app/dashboard/pos/layout.tsx');
const waitlistDeclinePage = read('app/waitlist/decline/page.tsx');
const agendaCancellationPolicyPanel = read('components/dashboard/agenda-cancellation-policy-panel.tsx');

// Approved brand palette and system typography are the sole foundation.
for (const token of [
  '--color-primary: #36E6A0',
  '--color-accent: #FF895D',
  '--color-light: #9AF2C7',
  '--color-dark: #174B37',
  '--bg-canvas: #101010',
  '--bg-surface: #191919',
  '--text-primary: #F5F5F5',
  '--text-secondary: #A3A3A3',
]) {
  assert.ok(globalCss.includes(token), `Missing approved brand token: ${token}`);
}
assert.ok(globalCss.includes('background-color: var(--bg-canvas);'));
assert.ok(globalCss.includes('--spacing: 0.25rem;'), 'Tailwind spacing utilities must use a 4 pt base unit.');
for (const [token, value] of [
  ['--space-1', '0.25rem'],
  ['--space-2', '0.5rem'],
  ['--space-3', '0.75rem'],
  ['--space-4', '1rem'],
  ['--space-5', '1.25rem'],
  ['--space-6', '1.5rem'],
  ['--space-8', '2rem'],
  ['--space-10', '2.5rem'],
  ['--space-12', '3rem'],
  ['--space-16', '4rem'],
]) {
  assert.ok(
    globalCss.includes(token + ': ' + value + ';'),
    `Missing 4/8 pt spacing token: ${token}`,
  );
}

const sharedCardSurface = globalCss.match(/\[data-slot='card'\]\s*\{([^}]*)\}/)?.[1] ?? '';
assert.ok(sharedCardSurface.includes('background: var(--bg-surface);'));
assert.ok(!sharedCardSurface.includes('linear-gradient'));
assert.match(sharedCardSurface, /box-shadow:\s*none;/);
assert.ok(settingsPage.includes('bg-[#101010]'));
assert.ok(settingsPage.includes('bg-[#191919]'));
assert.ok(!/bg-\[#(?:090a0c|101114|111215)\]/.test(settingsPage));
assert.ok(!settingsPage.includes('shadow-[0_0_0_1px_rgba(110,231,183'));

assert.ok(!home.includes('backgroundImage:'), 'Homepage canvas must not add colored background glows');
assert.ok(dashboardContent.includes('background: var(--bg-surface) !important;'));
assert.doesNotMatch(dashboardContent, /background:\s*linear-gradient/);
assert.doesNotMatch(professionalsCard, /text-zinc-900|text-zinc-600|text-zinc-700|bg-white|border-zinc-200/);
for (const [name, source] of [['team', dashboardTeam], ['services', dashboardServices], ['billing', dashboardBilling], ['top bar', dashboardTopBar]]) {
  assert.doesNotMatch(source, /text-zinc-500|text-zinc-600/, `${name} still contains low-contrast secondary text`);
}
assert.doesNotMatch(marketingHome, /text-\[var\(--text-primary\)\]0/);
assert.ok(plansPage.includes('bg-[#101010]'));
for (const [name, source] of [['plans', plansPage], ['enterprise', enterprisePage], ['marketplace', marketplacePage]]) {
  assert.doesNotMatch(source, /text-zinc-500|text-zinc-600|text-zinc-700/, `${name} still contains low-contrast secondary text`);
}
assert.doesNotMatch(plansPage, /bg-emerald-300\/\[0\.035\]/);
assert.ok(softwareLanding.includes('bg-[#101010]'));
assert.ok(directory.includes('bg-[#171719]'));
for (const [name, source] of [
  ['software landing', softwareLanding],
  ['barbershop directory', directory],
  ['directory desktop filters', directorySearchDesktop],
  ['directory mobile filters', directorySearchMobile],
  ['directory location request', directoryLocation],
  ['directory map', directoryMap],
  ['directory shop card', directoryShopCard],
  ['install page', installPage],
  ['PWA install dialog', pwaInstallDialog],
]) {
  assert.doesNotMatch(
    source,
    /bg-white\/|bg-black\/|bg-zinc-950\/|glassmorphism|backdrop-blur|bg-gradient|radial-gradient/iu,
    `${name} must use solid charcoal surfaces outside semantic accent states`,
  );
}
assert.doesNotMatch(loginPage, /\]0|hover:bg-white/);
assert.doesNotMatch(forgotPasswordPage, /\]0/);
assert.doesNotMatch(confirmEmailPage, /\]0/);
assert.doesNotMatch(emailConfirmationError, /StarfieldBackground|glassmorphism|bg-white\b/);
assert.ok(emailConfirmationError.includes('href="/registo"'));
assert.doesNotMatch(emailConfirmationError, /href="\/register"/);
assert.ok(registrationRoute.includes("redirect('/login?tab=register')"));
assert.ok(publicNavbar.includes("navLinks.filter((item) => item.href !== '/login')"));
assert.ok(publicNavbar.includes("href=\"/login\""));
assert.match(loginPage, /pb-8 pt-28 sm:px-6 sm:pt-32[\s\S]*lg:pb-12 lg:pt-32/);
for (const [name, source] of [
  ['public barbershop profile', publicBarbershopPage],
  ['public reviews', publicReviewsPage],
  ['review form', publicReviewForm],
  ['loyalty store', loyaltyStore],
]) {
  // Functional dialog scrims remain dark; they are not content surfaces.
  const sourceWithoutModalScrims = source.replaceAll('bg-black/70', '').replaceAll('bg-black/80', '');
  assert.doesNotMatch(
    sourceWithoutModalScrims,
    new RegExp('glassmorphism|backdrop-blur|bg-zinc-950/|bg-zinc-900/|bg-white/|bg-black/|text-zinc-500|text-zinc-600|text-zinc-700', 'iu'),
    `${name} must use solid surfaces and readable secondary text`,
  );
}
assert.doesNotMatch(publicBarbershopPage, /glassmorphism|bg-white\/|bg-black\/|text-zinc-500|text-zinc-600/);
assert.doesNotMatch(publicReviewsPage, /glassmorphism|backdrop-blur|bg-white\/|text-zinc-500|text-zinc-600|text-zinc-700/);
assert.doesNotMatch(publicReviewForm, /bg-gradient|bg-black\//);
assert.doesNotMatch(loyaltyStore, /bg-gradient|glassmorphism|backdrop-blur/);
assert.doesNotMatch(dashboardHomePage, /glassmorphism/);
assert.doesNotMatch(dashboardHomePage, /bg-black\/10/);
assert.doesNotMatch(dashboardHomePage, /bg-zinc-50 px-5 py-3 text-sm font-semibold text-zinc-950/);
assert.ok(dashboardHomePage.includes('bg-[#36E6A0]'));
assert.doesNotMatch(dashboardTeamPage, /bg-zinc-950/);
assert.doesNotMatch(publicCheckinPage, /bg-zinc-950|bg-white\/|bg-black\/|text-zinc-500|glassmorphism|backdrop-blur/);
assert.doesNotMatch(emailConfirmedPage, /StarfieldBackground|glassmorphism|bg-white\b/);
assert.ok(platformStatusPage.includes("redirect('https://status.silentra.me')"), 'The legacy status route must redirect to the hosted Phare status page.');
assert.doesNotMatch(publicSalesPage, /bg-gradient|radial-gradient|glassmorphism|bg-zinc-950|bg-white\/|bg-white\b|text-zinc-500/);
assert.doesNotMatch(publicLoyaltyLandingPage, /bg-zinc-950|text-zinc-500/);

assert.ok(proBookingPage.includes("bg-white text-[#171717]"), 'The explicitly selectable light booking theme must remain available.');
assert.ok(proBookingPage.includes("bg-[#101010]"), 'The dark booking theme must use the charcoal canvas.');
assert.ok(proBookingPage.includes("background: #191919 !important;"));
assert.ok(proBookingPage.includes("background: #36e6a0 !important;"));
assert.doesNotMatch(proBookingPage, /backdrop-blur-2xl|bg-\[#242426\]|bg-\[#111113\]/);
for (const [name, source] of [
  ['POS overview', posOverview],
  ['POS products', posProducts],
  ['POS inventory', posInventory],
  ['POS orders', posOrders],
  ['POS transfers', posTransfers],
  ['POS store', posShop],
  ['POS main workspace', posMain],
]) {
  assert.doesNotMatch(
    source,
    /glassmorphism|backdrop-blur|bg-zinc-950|bg-zinc-900\/|bg-white\/|text-zinc-500|text-zinc-600|text-zinc-700/iu,
    `${name} must use charcoal surfaces and readable secondary text`,
  );
}

assert.ok(qrCodePage.includes('rounded-2xl bg-white p-4'), 'QR render canvas must remain white for scanners and print.');
assert.ok(qrCodePage.includes('rounded-2xl bg-white p-5'), 'Printable QR preview must remain white.');
for (const [name, source] of [
  ['customer booking preferences', customerBookingPreferences],
  ['customer communication preferences', customerCommunicationPreferences],
  ['customer experience', customerExperiencePanel],
  ['customer hub', customerHubPanel],
  ['customer loyalty summary', customerLoyaltySummary],
  ['customer bookings', customerBookingsPage],
]) {
  // A black translucent layer is allowed only as the functional modal scrim.
  const sourceWithoutModalScrim = source.replaceAll('bg-black/70', '').replaceAll('bg-black/80', '');
  assert.doesNotMatch(
    sourceWithoutModalScrim,
    /glassmorphism|backdrop-blur|bg-gradient|bg-zinc-950|bg-zinc-900\/|bg-white\/|bg-black\/|text-zinc-500|text-zinc-600|text-zinc-700/,
    `${name} must use solid surfaces and readable secondary text`,
  );
}


for (const [name, source] of [
  ['CRM', crmPage],
  ['CRM client detail', crmClientPage],
  ['notifications', notificationsPage],
  ['dashboard reviews', dashboardReviewsPage],
  ['website settings', websiteSettingsPage],
  ['dashboard tools', dashboardToolsPage],
  ['dashboard loyalty', dashboardLoyaltyPage],
  ['clients', clientsPage],
  ['services', servicesPage],
  ['team invitation acceptance', teamInviteAcceptPage],
  ['Enterprise commissions', enterpriseCommissionsPage],
  ['Enterprise dashboard', enterpriseDashboardPage],
  ['Enterprise quotes', enterpriseQuotesPage],
  ['waiting list', waitingListPage],
  ['loyalty validation', loyaltyValidationPage],
]) {
  assert.doesNotMatch(
    source,
    /glassmorphism|backdrop-blur|bg-zinc-950|bg-zinc-900\/|bg-white\/|text-zinc-500|text-zinc-600|text-zinc-700|bg-gradient/iu,
    `${name} must use the charcoal UI system and readable secondary text`,
  );
}




for (const [name, source] of [
  ['Stripe checkout', checkoutRoute],
  ['manual checkout route', manualCheckoutRoute],
  ['checkout success', checkoutSuccessPage],
  ['checkout error', checkoutErrorPage],
  ['manual checkout form', manualCheckoutForm],
  ['custom checkout form', stripeCheckoutForm],
  ['marketplace product page', marketplaceProductPage],
]) {
  assert.doesNotMatch(
    source,
    new RegExp('glassmorphism|backdrop-blur|bg-zinc-950|bg-zinc-900/|bg-white/|bg-black/|text-zinc-500|text-zinc-600|text-zinc-700', 'iu'),
    `${name} must use the charcoal UI system and readable secondary text`,
  );
}

assert.ok(!dashboardContent.includes('backdrop-filter: blur'), 'Dashboard surfaces must remain solid, not glassy');
assert.ok(globalCss.includes('-apple-system'));
assert.ok(globalCss.includes('BlinkMacSystemFont'));
assert.ok(!layout.includes('next/font/google'));
assert.ok(card.includes('bg-card'));
assert.ok(!card.includes('backdrop-blur'));
assert.ok(button.includes('text-[#101010]'));
assert.ok(design.includes('.silentra-glass'));
const raisedSurface = design.match(/:where\(\.silentra-gradient-panel, \[data-silentra-depth='raised'\]\)\s*\{([^}]*)\}/)?.[1] ?? '';
assert.match(raisedSurface, /background:\s*#191919;/);
assert.match(raisedSurface, /box-shadow:\s*none;/);
assert.doesNotMatch(marketplace, /radial-gradient|bg-gradient-to-br|backdrop-blur|shadow-2xl/);
assert.ok(onboarding.includes('bg-[#101010]'));
assert.ok(onboarding.includes('bg-[#191919]'));
assert.doesNotMatch(
  onboarding,
  /text-zinc-(?:500|600)/,
  'Secondary onboarding copy must use the accessible muted text token.',
);

assert.doesNotMatch(
  onboarding,
  /bg-zinc-50|text-zinc-950/,
  'Primary onboarding actions must use the Silentra emerald token.',
);
assert.doesNotMatch(
  onboarding,
  /min-h-(?:8|9|10)|h-(?:8|9|10) cursor-pointer/,
  'Onboarding interactive controls must keep the 44 px minimum target.',
);
assert.doesNotMatch(
  onboarding,
  /bg-\[#(?:09090b|141414)\]|bg-white\/|backdrop-blur|shadow-2xl/,
  'Initial onboarding must use solid neutral surfaces',
);
assert.ok(enterpriseOnboarding.includes('bg-[#191919]'));
assert.ok(enterpriseOnboarding.includes('role="progressbar"'));
assert.doesNotMatch(
  enterpriseOnboarding,
  /bg-\[#(?:111111|171717)\]|bg-white\/|backdrop-blur/,
  'Enterprise onboarding must use solid neutral surfaces',
);
const backdropFilterValues = [...design.matchAll(/(?:^|[;{}])\s*(?:-webkit-)?backdrop-filter\s*:\s*([^;]+);/g)]
  .map((match) => match[1].trim().replace(/\s*!important$/, ''));
assert.ok(
  backdropFilterValues.every((value) => value === 'none'),
  'Visual system must not rely on decorative glass blur',
);
assert.ok(design.includes("[data-slot='sheet-content']"));
assert.ok(design.includes("[data-slot='popover-content']"));


// 1–2: one concentric scale and translucent edges are shared by core primitives.
for (const token of [
  '--silentra-radius-control',
  '--silentra-radius-card',
  '--silentra-radius-panel',
  '--silentra-radius-dialog',
]) {
  assert.ok(design.includes(token), `Missing radius token: ${token}`);
}
assert.ok(design.includes('--silentra-border-soft: oklch('));
assert.ok(design.includes('--silentra-border-medium: oklch('));
for (const source of [card, button, dialog, sheet, drawer]) {
  assert.ok(
    source.includes('--silentra-radius-'),
    'A shared primitive is not using radius tokens',
  );
}
assert.ok(card.includes('rounded-[var(--silentra-radius-card)]'));
assert.ok(button.includes('rounded-[var(--silentra-radius-control)]'));
assert.ok(dialog.includes('rounded-[var(--silentra-radius-dialog)]'));
assert.ok(sheet.includes('--silentra-radius-panel'));
assert.ok(drawer.includes('--silentra-radius-dialog'));

// 3–4: the palette and gradients use OKLCH.
assert.ok(design.includes('--silentra-gradient-accent: linear-gradient('));
assert.ok(design.includes('--silentra-gradient-surface: linear-gradient('));
assert.ok(design.includes('oklch('));

// 5: optical type rendering is explicitly part of the shared layer.
assert.ok(design.includes('-webkit-text-stroke: 0.12px currentColor'));

// 6: fade masks are applied to real horizontally scrollable filter rails.
assert.ok(design.includes('.silentra-mask-fade-x'));
for (const source of [agenda, waitlist, directory, marketplace]) {
  assert.ok(
    source.includes('silentra-mask-fade-x'),
    'A filter rail is missing its fade mask',
  );
}

// 7: the live mobile menu icon uses the blur crossfade and keeps reduced-motion support.
assert.ok(menuIcon.includes('data-icon-swap'));
assert.ok(menuIcon.includes("data-state={open ? 'open' : 'closed'}"));
assert.ok(design.includes('@keyframes silentra-icon-open'));
assert.ok(design.includes('@keyframes silentra-icon-closed'));
assert.ok(design.includes("[data-icon-swap][data-state='open']"));
assert.ok(design.includes("[data-icon-swap][data-state='closed']"));
assert.ok(design.includes('@media (prefers-reduced-motion: reduce)'));

// 8: raised surfaces and floating layers have dark-mode depth tokens.
assert.ok(design.includes('--silentra-shadow-rest:'));
assert.ok(design.includes('--silentra-shadow-raised:'));
assert.ok(design.includes('--silentra-shadow-floating:'));
assert.ok(design.includes('.dark :where([data-slot='));
assert.ok(
  !design.includes('background: linear-gradient(155deg, oklch(0.22'),
  'Dark depth must not override explicit light-theme dialog surfaces',
);

// 9: page shells and overlays use dynamic viewport sizing and safe areas.
assert.ok(design.includes('min-height: 100dvh'));
assert.match(design.replace(/\s+/g, ' '), /max-height:\s*calc\(\s*100dvh/);
assert.ok(dialog.includes('100dvh'));
assert.ok(drawer.includes('100dvh'));

// 10: multiply blending is only enabled inside an explicitly light surface.
assert.ok(
  design.includes(
    ":where(.silentra-light-surface, [data-silentra-surface='light'])",
  ),
);
assert.ok(
  !/^\.silentra-blend-multiply,|^\[data-blend-mode='multiply'\]/m.test(design),
);

// Explicit duration utilities must not be globally collapsed into the 100ms micro-motion token.
assert.ok(globalCss.includes('--motion-duration-small: 100ms;'));
assert.doesNotMatch(
  globalCss,
  /\[class~='duration-150'\],\s*\[class~='duration-200'\]\s*\{[^}]*transition-duration:\s*var\(--motion-duration-small\)/,
  'Explicit 150ms and 200ms transitions must retain their declared timing.',
);

// Internal admin workspaces use the same solid charcoal surfaces and readable
// secondary text; the command-centre modal scrim is intentionally preserved.
const adminVisualSources = [
  ['admin command centre', adminCommandCenter],
  ['legacy admin workspace', adminLegacyConsole],
  ['admin plan catalogue', adminPlanCatalog],
  ['admin assisted provisioning', adminProvisioning],
  ['admin communications', adminCommunications],
  ['admin changelog', adminChangelog],
  ['admin high-risk tools', adminHighRisk],
  ['admin reports', adminReports],
  ['admin support inbox', adminSupport],
  ['admin Enterprise pricing', adminEnterprisePricing],
  ['admin Enterprise contracts', adminEnterpriseContracts],
  ['admin loyalty tools', adminLoyalty],
  ['admin maintenance', adminMaintenance],
  ['admin custom websites', adminWebsites],
];
for (const [name, source] of adminVisualSources) {
  const contentSurface = source.replaceAll(
    'bg-black/70 p-0 backdrop-blur-sm',
    '',
  );
  assert.doesNotMatch(
    contentSurface,
    /glassmorphism|backdrop-blur|bg-gradient-to-br from-(?:sky|emerald)-|bg-white\/|bg-black\/(?:10|15|20|25)|text-zinc-500|text-zinc-600|text-zinc-700/,
    `${name} must use solid charcoal content surfaces and accessible secondary text`,
  );
}


assert.doesNotMatch(
  dialog,
  /shadow-2xl/,
  'Dialog surfaces must use the restrained elevation system.',
);
assert.ok(dialog.includes('size-11'));
assert.doesNotMatch(
  drawer,
  /backdrop-blur-2xl|shadow-\[0_30px_100px/,
  'Drawer content must remain a solid charcoal surface without decorative blur or heavy shadow.',
);
assert.ok(drawer.includes('bg-[#191919]'));
assert.doesNotMatch(
  agendaCancellationPolicyPanel,
  /bg-white\/|text-zinc-500|text-zinc-600|min-h-10/,
  'Cancellation policy controls must use solid surfaces, readable text and 44 px targets.',
);
assert.ok(agendaCancellationPolicyPanel.includes('bg-[#191919]'));
assert.doesNotMatch(
  waitlistDeclinePage,
  /bg-\[#09090b\]|bg-white\/|shadow-2xl/,
  'Waitlist decline must use the shared solid charcoal page and card surfaces.',
);
assert.ok(waitlistDeclinePage.includes('bg-[#101010]'));
assert.ok(waitlistDeclinePage.includes('bg-[#191919]'));
assert.doesNotMatch(
  posLayout,
  /text-zinc-500|bg-white\/\[0\.09\]/,
  'POS navigation must use readable muted text and emerald active state.',
);
assert.ok(posLayout.includes('bg-emerald-400/10 text-emerald-300'));
assert.doesNotMatch(
  sharedEmptyState,
  /bg-white\/|bg-zinc-50|text-zinc-950|text-zinc-500/,
  'Reusable empty states must use solid surfaces, emerald CTAs and accessible copy.',
);
assert.doesNotMatch(
  languageSwitcher,
  /backdrop-blur|shadow-2xl|bg-zinc-950\/|text-zinc-500|text-zinc-600|min-h-10/,
  'Language switcher must use the shared surface and 44 px target system.',
);
assert.ok(languageSwitcher.includes('bg-[#191919]'));
assert.doesNotMatch(
  directory,
  /shadow-2xl|shadow-inner|min-h-(?:8|9|10)/,
  'Directory results and filter actions must use restrained elevation and 44 px targets.',
);

console.log('Silentra 10-point design-system contracts passed.');
