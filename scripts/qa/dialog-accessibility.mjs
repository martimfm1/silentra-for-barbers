import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(path, 'utf8');

const [
  dialogHook,
  loyaltyStore,
  customerBookings,
  marketingWorkspace,
  cookieManager,
  publicNavbar,
  dashboardSidebar,
] = await Promise.all([
  read('hooks/useAccessibleDialog.ts'),
  read('app/barbershops/[slug]/loyalty/loyalty-store.tsx'),
  read('components/customer-portal/my-bookings-page.tsx'),
  read('app/dashboard/marketing/marketing-workspace.tsx'),
  read('components/privacy/cookie-consent-manager.tsx'),
  read('components/public-site-navbar.tsx'),
  read('app/dashboard/_components/DashboardSidebar.tsx'),
]);

assert.match(dialogHook, /FOCUSABLE_SELECTOR/);
assert.match(dialogHook, /lockBodyScroll\(\)/);
assert.match(
  dialogHook,
  /window\.requestAnimationFrame\(focusInitialElement\)/,
);
assert.match(dialogHook, /data-dialog-initial-focus/);
assert.match(dialogHook, /event\.key === 'Escape'/);
assert.match(dialogHook, /event\.key !== 'Tab'/);
assert.match(dialogHook, /event\.shiftKey/);
assert.match(
  dialogHook,
  /document\.addEventListener\('keydown', handleKeyDown, true\)/,
);
assert.match(
  dialogHook,
  /document\.removeEventListener\('keydown', handleKeyDown, true\)/,
);
assert.match(dialogHook, /getClientRects\(\)\.length > 0/);
assert.match(dialogHook, /aria-hidden/);
assert.match(dialogHook, /previouslyFocused\?\.isConnected/);
assert.match(dialogHook, /restoreFocusRef\?\.current/);
assert.match(dialogHook, /unlockBodyScroll\(\)/);

assert.equal(
  (loyaltyStore.match(/useAccessibleDialog\(/g) ?? []).length,
  2,
  'Both voucher display and reward confirmation dialogs must use the shared behaviour.',
);
assert.match(
  loyaltyStore,
  /ref=\{activeRedemptionDialogRef\}[\s\S]*?tabIndex=\{-1\}[\s\S]*?role="dialog"[\s\S]*?aria-labelledby="loyalty-active-voucher-title"/,
);
assert.match(
  loyaltyStore,
  /ref=\{selectedRewardDialogRef\}[\s\S]*?tabIndex=\{-1\}[\s\S]*?role="dialog"[\s\S]*?aria-labelledby="loyalty-reward-confirmation-title"/,
);
assert.match(loyaltyStore, /id="loyalty-active-voucher-title"/);
assert.match(loyaltyStore, /id="loyalty-reward-confirmation-title"/);

assert.equal(
  (customerBookings.match(/useAccessibleDialog\(/g) ?? []).length,
  1,
  'The custom appointment-details dialog must use the shared focus behaviour; rescheduling uses the accessible Drawer primitive.',
);
assert.match(
  customerBookings,
  /ref=\{detailsDialogRef\}[\s\S]*?role="dialog"[\s\S]*?aria-labelledby="customer-appointment-details"/,
);
assert.match(customerBookings, /<Drawer\s+open=\{Boolean\(reschedule\)\}/);
assert.match(
  customerBookings,
  /<DrawerContent[\s\S]*?<DrawerTitle[\s\S]*?id="customer-reschedule-title"/,
);
assert.match(
  customerBookings,
  /<DrawerDescription[\s\S]*?id="customer-reschedule-description"/,
);
assert.match(
  customerBookings,
  /ref=\{bookingsHeadingRef\}[\s\S]*?tabIndex=\{-1\}/,
);

assert.equal(
  (marketingWorkspace.match(/useAccessibleDialog\(/g) ?? []).length,
  2,
  'Campaign details and delete confirmation dialogs must use the shared behaviour.',
);
assert.match(
  marketingWorkspace,
  /ref=\{detailsDialogRef\}[\s\S]*?role="dialog"[\s\S]*?aria-labelledby="campaign-details-title"/,
);
assert.match(
  marketingWorkspace,
  /ref=\{deleteDialogRef\}[\s\S]*?role="dialog"[\s\S]*?aria-labelledby="delete-campaign-title"/,
);

assert.equal(
  (cookieManager.match(/useAccessibleDialog\(/g) ?? []).length,
  1,
  'Cookie preferences must use the shared behaviour.',
);
assert.match(
  cookieManager,
  /ref=\{preferencesDialogRef\}[\s\S]*?role="dialog"[\s\S]*?aria-labelledby="cookie-preferences-title"/,
);
assert.match(cookieManager, /ref=\{configureButtonRef\}/);
assert.match(cookieManager, /restoreFocusRef: configureButtonRef/);

assert.match(publicNavbar, /keepFocusInside/);
assert.match(publicNavbar, /event\.key === 'Escape'/);
assert.match(publicNavbar, /showModal\(\)/);
assert.match(publicNavbar, /onCancel=\{\(event\) =>/);
assert.match(publicNavbar, /closeButton\.current\?\.focus\(\)/);
assert.match(publicNavbar, /trigger\.current\?\.focus\(\)/);
assert.match(
  dashboardSidebar,
  /const handleKeyDown = \(event: KeyboardEvent\)/,
);
assert.match(dashboardSidebar, /event\.key === 'Escape'/);
assert.match(dashboardSidebar, /moreTriggerRef\.current\?\.focus\(\)/);
assert.match(dashboardSidebar, /handlePointerDown/);
assert.match(dashboardSidebar, /aria-expanded=\{moreOpen\}/);
assert.doesNotMatch(dashboardSidebar, /aria-modal="true"/);

console.log(
  '[DIALOG_ACCESSIBILITY_QA] Custom modal dialogs retain contained keyboard focus and scroll locking; the floating dashboard navigation remains non-modal, supports Escape and outside dismissal, and exposes expanded state.',
);
