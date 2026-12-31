import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (file) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

const page = read('app/my-bookings/page.tsx');
const component = read('components/customer-portal/my-bookings-page.tsx');
const bookingDrawer = read('app/barbershops/components/booking-drawer-canonical.tsx');
const navigation = read('components/customer-portal/customer-bookings-navigation.tsx');
const home = read('components/customer-portal/customer-home-panel.tsx');
const navigationGate = read('components/customer-portal/customer-portal-navigation-gate.tsx');
const sessionRoute = read('app/api/customer-portal/session/route.ts');
const portalShell = read('components/customer-portal/customer-portal-page.tsx');
const appointmentPage = read('app/my-bookings/appointments/page.tsx');
const pointsPage = read('app/my-bookings/points/page.tsx');
const accountPage = read('app/my-bookings/account/page.tsx');
const styles = read('components/customer-portal/my-bookings-page.module.css');
const pt = read('app/locales/pt.ts');
const en = read('app/locales/en.ts');
const appointmentsRoute = read('app/api/customer-portal/appointments/route.ts');
const portalSecurity = read('lib/customer-booking-portal.ts');
const requestCodeRoute = read('app/api/customer-portal/request-code/route.ts');
const verifyCodeRoute = read('app/api/customer-portal/verify-code/route.ts');
const otpInput = read('components/ui/otp-input.tsx');

const requiredKeys = [
  'pageTitle',
  'pageDescription',
  'newBooking',
  'bookingSummary',
  'summaryTotal',
  'summaryCompleted',
  'summaryCancelled',
  'nextAppointment',
  'bookingListTitle',
  'upcoming',
  'past',
  'noUpcomingTitle',
  'noPastTitle',
  'dateAndTime',
  'durationAndBarber',
  'viewDetails',
  'changeAppointment',
  'detailsTitle',
  'confirmCancel',
  'status',
  'statusDescription',
  'verificationDescription',
  'sendCode',
  'confirmEmail',
  'rescheduleSuccess',
  'rescheduleFailed',
  'closeReschedule',
];

function getCustomerBookingsSection(source, locale) {
  const match = source.match(
    /customerBookings:\s*\{([\s\S]*?)\n  \},\n\} as const;/,
  );
  assert.ok(match, 'Missing customerBookings translation section in ' + locale);
  return match[1];
}

for (const locale of [
  { name: 'pt', source: getCustomerBookingsSection(pt, 'pt') },
  { name: 'en', source: getCustomerBookingsSection(en, 'en') },
]) {
  for (const key of requiredKeys) {
    assert.ok(
      new RegExp('(?:^|\\n)\\s*' + key + '\\s*:').test(locale.source),
      'Missing customerBookings.' + key + ' translation in ' + locale.name,
    );
  }
}

assert.ok(page.includes('CustomerPortalPage'));
assert.ok(page.includes('section=\"home\"'));
assert.ok(portalShell.includes('MyBookingsPage'));
assert.ok(appointmentPage.includes('section=\"appointments\"'));
assert.ok(pointsPage.includes('section=\"points\"'));
assert.ok(accountPage.includes('section=\"account\"'));
assert.ok(home.includes('onReportPayment'));
assert.ok(home.includes('Já efetuei o pagamento'));
assert.ok(navigationGate.includes("fetch('/api/customer-portal/session'"));
assert.ok(sessionRoute.includes('getPortalSession(request)'));
assert.match(sessionRoute, /export const GET = withApiObservability/);
assert.ok(
  component.includes(
    "import { useLanguage } from '@/context/LanguageContext';",
  ),
);
assert.ok(component.includes('customerBookings.'));
assert.ok(component.includes('CustomerBookingsNavigation'));
assert.ok(component.includes("section === 'home'"));
assert.ok(component.includes("section === 'appointments'"));
assert.ok(component.includes("section === 'points'"));
assert.ok(component.includes("section === 'account'"));
assert.ok(component.includes('customer-appointment-'));
assert.ok(component.includes('Já efetuei o pagamento'));
assert.ok(component.includes('initialAppointmentId'));
assert.ok(component.includes('id="customer-account"'));
assert.ok(component.includes('id="customer-loyalty"'));
assert.ok(component.includes('lg:pl-[var(--customer-sidebar-width,16rem)]'));
assert.ok(component.includes("sessionEmail ? 'pb-28 lg:pb-10' : 'pb-10'"));
assert.match(navigation, /fixed inset-y-16 left-0[\s\S]*?lg:flex/);
assert.match(navigation, /fixed[\s\S]*bottom-\[calc\(0\.75rem\+env\(safe-area-inset-bottom\)\)\][\s\S]*lg:hidden/);
assert.match(navigation, /silentra:customer-sidebar-collapsed/);
assert.match(navigation, /--customer-sidebar-width/);
assert.match(navigation, /PanelLeftClose/);
assert.match(navigation, /PanelLeftOpen/);
assert.match(navigation, /aria-expanded=\{!collapsed\}/);
assert.match(navigation, /aria-controls="customer-sidebar-sections"/);
assert.match(navigation, /grid-cols-5/);
assert.match(navigation, /dashboard-dock-item/);
assert.match(navigation, /bg-\[#09090b\]\/95/);
assert.match(navigation, /shadow-\[0_10px_34px_rgba\(0,0,0,0\.38\)\]/);
assert.doesNotMatch(navigation, /backdrop-blur-xl/);
assert.ok(navigation.includes("href: '/my-bookings/points'"));
assert.ok(navigation.includes("href: '/my-bookings/account'"));
assert.match(navigation, /if \(!authenticated\) return null/);

assert.ok(
  component.includes("import styles from './my-bookings-page.module.css';"),
);
assert.ok(component.includes("'customer-bookings-page ' + styles.root"));
assert.ok(bookingDrawer.includes('data-booking-theme={appearance}'));
assert.ok(bookingDrawer.includes('data-booking-color-scheme={colorScheme}'));
assert.ok(styles.includes('var(--primary)'));
assert.ok(styles.includes('var(--card)'));
assert.ok(styles.includes('prefers-reduced-motion'));
assert.ok(styles.includes('max-width: 640px'));
assert.ok(
  component.includes('const totalCount = upcoming.length + past.length;'),
);
assert.match(
  component,
  /past\.filter\(\s*\(item\) => item\.status === 'completed',?\s*\)/,
);
assert.match(
  component,
  /past\.filter\(\s*\(item\) => item\.status === 'cancelled',?\s*\)/,
);
assert.ok(
  component.includes(
    "item.status === 'scheduled' || item.status === 'pending'",
  ),
);
assert.ok(
  component.includes(
    'new Date(a.dateHour).getTime() - new Date(b.dateHour).getTime()',
  ),
);
assert.ok(component.includes('motion-safe:animate-pulse'));
assert.ok(component.includes('overflow-x-clip'));
assert.ok(component.includes('env(safe-area-inset-bottom)'));
assert.ok(component.includes('locale={locale}'));
assert.ok(component.includes('useAccessibleDialog'));
assert.ok(component.includes('DrawerContent'));
assert.ok(component.includes('xl:grid-cols-[minmax(0,1fr)_19rem]'));
assert.ok(component.includes('xl:sticky xl:top-6'));
assert.ok(component.includes("aria-label={copy('nextAppointment')}"));
assert.ok(component.includes('max-h-[min(92dvh,52rem)]'));
assert.ok(component.includes('sm:max-w-xl'));
assert.ok(component.includes('max-w-2xl'));
assert.ok(
  component.includes(
    'rounded-2xl border border-white/[0.065] bg-[#171719]',
  ),
);
assert.ok(component.includes('border-t border-white/[0.055] pt-3'));
assert.ok(component.includes('statusDescription(details.status, copy)'));

for (const endpoint of [
  '/api/customer-portal/appointments',
  '/api/customer-portal/request-code',
  '/api/customer-portal/verify-code',
  '/api/customer-portal/session',
  '/api/customer-portal/logout',
]) {
  assert.ok(
    component.includes(endpoint),
    'Missing customer portal endpoint: ' + endpoint,
  );
}

assert.ok(component.includes("sessionData.code === 'MFA_REQUIRED'"));
assert.ok(component.includes("method: 'DELETE'"));
assert.ok(component.includes("method: 'PATCH'"));
assert.ok(component.includes('customerReschedulesRemaining'));
assert.ok(component.includes("window.confirm(copy('confirmCancel'))"));
assert.ok(component.includes("aria-label={copy('closeDetails')}"));
assert.ok(component.includes("aria-label={copy('closeReschedule')}"));
assert.ok(!component.includes('aria-label="{copy('));
assert.ok(!component.includes("'{copy("));

assert.ok(appointmentsRoute.includes('getPortalSession(request)'));
assert.ok(appointmentsRoute.includes(".in('manual_email', session.emails)"));
assert.ok(appointmentsRoute.includes(".in('client_id', clientIds)"));
assert.ok(appointmentsRoute.includes('upcoming: withRebookingLinks(upcoming)'));
assert.ok(appointmentsRoute.includes('past: withRebookingLinks(past)'));
assert.ok(portalSecurity.includes('getPortalSession'));
assert.ok(requestCodeRoute.includes('const AUTH_OTP_PATTERN = /^\\d{8}$/;'));
assert.ok(verifyCodeRoute.includes('!/^\\d{8}$/.test(code)'));
assert.ok(component.includes('length={8}'));
assert.ok(component.includes('code.length !== 8'));
assert.ok(otpInput.includes('length = 6'));
assert.ok(otpInput.includes('pattern={`[0-9]{${length}}`}'));

console.log(
  'Customer bookings redesign, PT-PT/EN, OTP/MFA, data and action contracts passed.',
);
