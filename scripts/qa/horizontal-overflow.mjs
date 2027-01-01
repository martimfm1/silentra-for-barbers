import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const read = (file) => readFile(file, 'utf8');

async function collectPages(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) return collectPages(fullPath);
      return entry.isFile() && /^page\.(tsx|jsx)$/.test(entry.name)
        ? [fullPath]
        : [];
    }),
  );
  return nested.flat();
}

const [
  rootLayout,
  responsiveCss,
  globalsCss,
  packageJson,
  workflow,
  resetPasswordPage,
  onboardingPage,
  dashboardContent,
  dashboardTransition,
] = await Promise.all([
  read('app/layout.tsx'),
  read('app/silentra-responsive.css'),
  read('app/globals.css'),
  read('package.json').then((contents) => JSON.parse(contents)),
  read('.github/workflows/ci.yml'),
  read('app/reset-password/page.tsx'),
  read('app/onboarding/page.tsx'),
  read('app/dashboard/dashboard-content.tsx'),
  read('components/dashboard/dashboard-page-transition.tsx'),
]);

// The responsive guard must be imported by the root App Router layout so it
// applies to every public, authenticated and administrative route.
assert.match(rootLayout, /import ['"]\.\/silentra-responsive\.css['"]/);
assert.match(rootLayout, /<ClientShell>\{children\}<\/ClientShell>/);

// Root viewport protection is a safety net; inner sizing rules prevent the
// actual flex/grid/table/dialog children from forcing their parents wider.
assert.match(
  responsiveCss,
  /html,\s*body\s*\{[\s\S]*?inline-size:\s*100%;[\s\S]*?overflow-x:\s*clip;/,
);
assert.match(
  responsiveCss,
  /:where\(\.flex, \.grid, \[class\*='flex-'\], \[class\*='grid-'\]\) > \*\s*\{\s*min-inline-size:\s*0;/,
);
assert.match(responsiveCss, /\.silentra-page-content/);
assert.match(responsiveCss, /\.silentra-dashboard-main/);
assert.match(responsiveCss, /\[data-slot='dialog-content'\]/);
assert.match(responsiveCss, /\[data-slot='table-container'\]/);
assert.match(responsiveCss, /overflow-wrap:\s*anywhere/);
assert.match(responsiveCss, /@media \(max-width: 767px\)/);
assert.match(responsiveCss, /table-layout:\s*fixed/);
assert.match(responsiveCss, /overflow-x:\s*clip/);
assert.match(
  responsiveCss,
  /body:has\(\.silentra-dashboard-shell\)[\s\S]*?overflow-x:\s*clip/,
);
assert.doesNotMatch(
  responsiveCss,
  /body:has\(\.silentra-dashboard-shell\)[\s\S]*?overflow-x:\s*hidden/,
  'Dashboard body must clip horizontal overflow without creating a hidden scroll container',
);
assert.match(
  responsiveCss,
  /html:has\(\.silentra-dashboard-shell\)[\s\S]*?overflow-x:\s*clip !important/,
);
assert.match(
  responsiveCss,
  /nav\[aria-label='Navegação rápida do painel'\][\s\S]*?position:\s*fixed !important/,
  'Dashboard quick navigation must remain viewport-fixed',
);
assert.match(responsiveCss, /\.silentra-dashboard-shell \[class~='w-screen'\]/);
assert.match(
  responsiveCss,
  /\.dashboard-transition-panel[\s\S]*?transform:\s*none !important/,
);
assert.match(
  responsiveCss,
  /\.dashboard-transition-panel[\s\S]*?filter:\s*none !important/,
  'Large page-wide blur filters must be disabled on mobile route transitions.',
);
assert.match(globalsCss, /\.dashboard-page/);

// Full-screen auth/onboarding layouts must track the visible mobile viewport.
const accountShell = await readFile('components/auth/account-shell.tsx', 'utf8');
assert.ok(resetPasswordPage.includes('<AccountShell'));
assert.ok(!resetPasswordPage.includes('min-h-screen'));
assert.ok(accountShell.includes('min-h-dvh'));
assert.ok(!accountShell.includes('min-h-screen'));
assert.ok(onboardingPage.includes('min-h-dvh'));
assert.ok(!onboardingPage.includes('min-h-screen'));

// Guard cannot silently fall out of the standard quality command or CI.
assert.equal(
  packageJson.scripts['qa:overflow'],
  'node scripts/qa/horizontal-overflow.mjs',
);
assert.match(packageJson.scripts.qa, /pnpm qa:overflow/);
const designUxWorkflowStep = workflow.match(
  /- name: Design, UX and accessibility contracts\s+run:\s*\|([\s\S]*?)(?=\n\s+- name:|$)/,
);
assert.ok(
  designUxWorkflowStep,
  'The CI must keep a dedicated Design, UX and accessibility contracts step.',
);
assert.match(
  designUxWorkflowStep[1],
  /^\s+pnpm qa:overflow\s*$/m,
  'The Design/UX CI step must run the horizontal-overflow contract.',
);

const pages = await collectPages('app');
assert.ok(
  pages.length >= 50,
  `Expected broad App Router coverage, found only ${pages.length} pages.`,
);
console.log(
  `Horizontal-overflow contract passed: global guard covers all ${pages.length} App Router pages.`,
);

// Dashboard must preserve native browser zoom and have an explicit full-width
// layout contract through the animated route wrapper.
assert.doesNotMatch(
  dashboardContent,
  /maximum-scale\s*=\s*['"]?1|user-scalable\s*=\s*['"]?no/,
  'Dashboard must not disable browser zoom or pinch gestures.',
);
assert.match(dashboardTransition, /grid w-full min-w-0/);
assert.match(
  dashboardTransition,
  /dashboard-transition-panel[^"]*w-full min-w-0/,
);
assert.match(
  responsiveCss,
  /dashboard-content > div[\s\S]*?inline-size:\s*100%/,
);
assert.match(responsiveCss, /min-height:\s*2\.75rem/);
