import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const read = (file) => readFile(file, 'utf8');
const sourceExtensions = ['.tsx', '.ts', '.jsx', '.js'];

async function collectSourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const filePath = path.join(directory, entry.name);
      if (entry.isDirectory()) return collectSourceFiles(filePath);
      return entry.isFile() &&
        sourceExtensions.some((suffix) => entry.name.endsWith(suffix))
        ? [filePath]
        : [];
    }),
  );
  return nested.flat();
}

const [packageJson, layout, globalCss, motionTokens, starfield, spotlight] =
  await Promise.all([
    read('package.json').then(JSON.parse),
    read('app/layout.tsx'),
    read('app/globals.css'),
    read('lib/motion/tokens.ts'),
    read('components/ui/starfield.tsx'),
    read('components/ui/spotlight-new.tsx'),
  ]);

assert.ok(
  packageJson.dependencies.motion,
  'The Motion package must remain installed.',
);
assert.equal(
  packageJson.dependencies['framer-motion'],
  undefined,
  'framer-motion must not remain a direct dependency.',
);

const sourceRoots = ['app', 'components', 'hooks', 'lib'];
const sourceFiles = (
  await Promise.all(sourceRoots.map(collectSourceFiles))
).flat();
const legacyImports = (
  await Promise.all(
    sourceFiles.map(async (file) => ({
      file,
      source: await read(file),
    })),
  )
)
  .filter(
    ({ source }) =>
      source.includes("from 'framer-motion'") ||
      source.includes('from "framer-motion"'),
  )
  .map(({ file }) => file);

assert.deepEqual(
  legacyImports,
  [],
  'Use motion/react as the sole public React motion entry point.',
);
assert.ok(
  layout.includes("import { MotionConfig } from 'motion/react';"),
  'The root layout must import MotionConfig from motion/react.',
);
assert.equal(
  layout.split('<MotionConfig').length - 1,
  1,
  'The root layout must expose exactly one shared MotionConfig provider.',
);
assert.ok(!layout.includes('FramerMotionConfig'));
assert.ok(!layout.includes('MotionReactConfig'));
assert.ok(layout.includes('reducedMotion="user"'));

for (const [token, milliseconds] of [
  ['small', 100],
  ['enter', 300],
  ['exit', 200],
  ['screen', 400],
]) {
  const cssName = `--motion-duration-${token}`;
  assert.ok(
    motionTokens.includes(`${token}: ${milliseconds},`),
    `The JavaScript "${token}" motion token must be ${milliseconds}ms.`,
  );
  assert.ok(
    globalCss.includes(`${cssName}: ${milliseconds}ms;`),
    `The CSS token "${cssName}" must match the JavaScript motion duration.`,
  );
}

assert.ok(globalCss.includes('@media (prefers-reduced-motion: reduce)'));
assert.ok(starfield.includes('REDUCED_MOTION_QUERY'));
assert.ok(starfield.includes('aria-hidden="true"'));
assert.ok(starfield.includes("motionQuery.addEventListener('change'"));
assert.ok(starfield.includes('motionQuery.removeEventListener'));
assert.ok(starfield.includes("document.addEventListener('visibilitychange'"));
assert.ok(
  starfield.includes("document.removeEventListener('visibilitychange'"),
);
assert.ok(
  starfield.includes(
    'if (shouldAnimate) animationId = requestAnimationFrame(animate);',
  ),
);
assert.ok(
  starfield.includes('renderFrame(false)'),
  'The starfield must render a static frame when motion is reduced.',
);
assert.ok(spotlight.includes("import { useReducedMotion } from '@/hooks/use-reduced-motion';"));
assert.ok(spotlight.includes('const reducedMotion = useReducedMotion();'));
assert.ok(spotlight.includes('initial={reducedMotion ? false : { opacity: 0 }}'));
assert.equal(
  (spotlight.match(/animate=\{\s*reducedMotion\s*\?\s*\{ x: 0 \}/g) ?? []).length,
  2,
  'Both spotlight layers must render at a static x-position when motion is reduced.',
);
assert.equal(
  (spotlight.match(/transition=\{\s*reducedMotion\s*\?\s*\{ duration: 0 \}/g) ?? []).length,
  3,
  'Spotlight entrance and ambient transitions must be disabled when motion is reduced.',
);
const reducedMotionHook = await read('hooks/use-reduced-motion.ts');
assert.ok(reducedMotionHook.includes('useSyncExternalStore'));
assert.ok(reducedMotionHook.includes("mediaQuery.addEventListener('change'"));
assert.ok(
  reducedMotionHook.includes("mediaQuery.removeEventListener('change'"),
);

const animeHookPaths = [
  'hooks/use-anime-scope.ts',
  'hooks/use-anime-width.ts',
  'hooks/use-anime-height.ts',
  'hooks/use-anime-enter.ts',
  'hooks/use-anime-pulse.ts',
];
const animeHookSources = await Promise.all(animeHookPaths.map(read));
for (const source of animeHookSources) {
  assert.ok(source.includes("from 'animejs'"));
  assert.ok(source.includes("from '@/hooks/use-reduced-motion'"));
  assert.ok(source.includes('const reducedMotion = useReducedMotion()'));
  assert.ok(
    source.includes('reducedMotion'),
    'Anime.js hooks must respond to the live reduced-motion preference.',
  );
  assert.ok(
    source.includes('}, ['),
    'Anime.js effects must rerun and revert when reduced-motion preference changes.',
  );
}

console.log(
  `Motion system contracts passed: one motion/react API, one root configuration, shared timing tokens and reduced-motion support across ${sourceFiles.length} source modules.`,
);
