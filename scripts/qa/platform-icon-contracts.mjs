import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const icons = read('components/ui/platform-icons.tsx');
const globalCss = read('app/globals.css');
const menu = read('components/MenuIcon.tsx');
const navbar = read('components/public-site-navbar.tsx');
const maintenance = read('components/platform-maintenance-page.tsx');
const booking = read('app/barbershops/[slug]/pro-booking-page.tsx');
const map = read('app/barbershops/components/map-inner.tsx');
const topBar = read('app/dashboard/_components/DashboardTopBar.tsx');
const notificationBell = read('app/dashboard/_components/DashboardNotificationBell.tsx');
const crm = read('app/dashboard/crm/[clientId]/page.tsx');

for (const name of [
  'PlatformHomeIcon',
  'PlatformBellIcon',
  'PlatformAccountIcon',
  'PlatformArrowRightIcon',
  'PlatformAlertTriangleIcon',
  'PlatformSunIcon',
  'PlatformMoonIcon',
  'PLATFORM_MAP_PIN_SVG',
]) {
  assert.ok(icons.includes(name), `Missing shared platform icon: ${name}`);
}

assert.ok(globalCss.includes('svg.lucide, svg.icon-tabler, svg[data-platform-icon]'));
assert.ok(globalCss.includes('stroke-width: 2 !important;'));
assert.ok(globalCss.includes('stroke-linecap: round !important;'));
assert.ok(globalCss.includes('stroke-linejoin: round !important;'));

assert.ok(menu.includes('<svg'));
assert.ok(menu.includes('data-icon-swap'));
assert.ok(menu.includes('data-platform-icon'));
assert.ok(menu.includes('platform-menu-icon__line'));
assert.ok(navbar.includes('<MenuIcon open={isOpen}'));
assert.ok(navbar.includes('<PlatformArrowRightIcon className="size-4" />'));
assert.doesNotMatch(navbar, /<svg[\s>]/);

assert.ok(maintenance.includes('<PlatformAlertTriangleIcon className="size-6" />'));
assert.doesNotMatch(maintenance, /<svg[\s>]/);

assert.ok(booking.includes('<PlatformSunIcon className="size-4" />'));
assert.ok(booking.includes('<PlatformMoonIcon className="size-4" />'));
assert.doesNotMatch(booking, /<svg[\s>]/);

assert.ok(map.includes('PLATFORM_MAP_PIN_SVG'));
assert.ok(map.includes('${PLATFORM_MAP_PIN_SVG}'));
assert.doesNotMatch(map, /<svg[\s>]/);

assert.ok(topBar.includes('<PlatformHomeIcon className="size-4" />'));
assert.ok(notificationBell.includes('<PlatformBellIcon className="size-[18px]" />'));
assert.ok(crm.includes('<PlatformAccountIcon className="h-5 w-5" />'));

console.log('Platform icon contracts passed.');
