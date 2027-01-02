import { createRequire } from 'node:module';
import { withSentryConfig } from '@sentry/nextjs/config';

type WebpackConfig = {
  module?: {
    exprContextCritical?: boolean;
    rules?: unknown[];
  };
  optimization?: {
    splitChunks?: false | Record<string, unknown>;
  };
};

// Set by `pnpm cf:build`. Workers parses the whole server bundle before the
// first request and rejects a deploy when that takes more than one second.
const isCloudflareBuild = process.env.SILENTRA_BUILD_TARGET === 'cloudflare';

// Every Sentry package shares one client through a global keyed by version, so
// routes can report through the small core that @sentry/nextjs itself uses.
function resolveSentryCore() {
  const fromProject = createRequire(`${process.cwd()}/package.json`);
  return createRequire(fromProject.resolve('@sentry/nextjs')).resolve(
    '@sentry/core',
  );
}

/**
 * Public booking pages are framed only by the same-origin Enterprise embed wrapper.
 * External websites must use the integration route, which applies a per-origin CSP.
 * Document middleware emits a per-request nonce CSP and authenticated pages deny
 * framing; static X-Frame-Options remains for legacy browser coverage.
 */
// Document CSP is generated per request by middleware.ts so its nonce and
// script-src policy survive on Cloudflare as well as the Node.js runtime.
// Static headers retain X-Frame-Options for legacy browser coverage.
const noFrameHeaders = [
  {
    key: 'X-Frame-Options',
    value: 'DENY',
  },
];

// APIs do not render nonce-bearing HTML, so keep a static frame-ancestors
// directive for them while document routes receive the full dynamic CSP.
const noFrameApiHeaders = [
  {
    key: 'Content-Security-Policy',
    value: "frame-ancestors 'none';",
  },
  ...noFrameHeaders,
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Development origins are intentionally disabled in production builds.
  allowedDevOrigins:
    process.env.NODE_ENV === 'development'
      ? ['192.168.56.1', 'localhost:3000', '192.168.1.6']
      : [],
  poweredByHeader: false,
  // PostHog ingestion endpoints require trailing slashes; preserve them through the proxy.
  skipTrailingSlashRedirect: true,
  // Run TypeScript as a separate process before Next.js (see the build script).
  // This avoids overlapping the checker with webpack on Vercel's memory-limited builder.
  typescript: {
    ignoreBuildErrors: true,
  },
  // Sharp uses native binaries; keep it external to the Next.js server bundle.
  serverExternalPackages: ['sharp'],
  experimental: {
    // Compile server, edge and client in separate processes. Next.js turns this off when a
    // custom webpack function exists, and the 8 GB Vercel builder then runs out of memory.
    webpackBuildWorker: true,
    webpackMemoryOptimizations: true,
    optimizePackageImports: ['lucide-react', '@tabler/icons-react', 'date-fns'],
  },
  images: {
    // AVIF reduces bytes on the wire; WebP remains the broadly supported fallback.
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
      },
    ],
  },
  async redirects() {
    return [
      {
        source: '/status',
        destination: 'https://status.silentra.me',
        permanent: false,
      },
      {
        source: '/alternativas',
        destination: '/alternatives',
        permanent: true,
      },
      {
        source: '/alternativas/:competitor',
        destination: '/alternatives/:competitor',
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      // First-party PostHog reverse proxy: keep browser events and replay assets reliable
      // while the server-side SDK uses the US ingestion host directly.
      {
        source: '/_ph/static/:path*',
        destination: 'https://eu-assets.i.posthog.com/static/:path*',
      },
      {
        source: '/_ph/:path*',
        destination: 'https://eu.i.posthog.com/:path*',
      },
      // Next.js treats app folders starting with '_' as private folders and
      // excludes them from the route tree. Keep the intentionally obscure
      // public URL while routing internally to normal route segments.
      {
        source: '/_silentra-admin',
        destination: '/silentra-admin',
      },
      {
        source: '/_silentra-admin/:path*',
        destination: '/silentra-admin/:path*',
      },
      {
        source: '/api/_silentra-admin/:path*',
        destination: '/api/silentra-admin/:path*',
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/login/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          ...noFrameHeaders,
        ],
      },
      {
        source: '/forgot-password/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          ...noFrameHeaders,
        ],
      },
      {
        source: '/reset-password/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          ...noFrameHeaders,
        ],
      },
      {
        source: '/registo/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          ...noFrameHeaders,
        ],
      },
      {
        source: '/confirm-email/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          ...noFrameHeaders,
        ],
      },
      {
        source: '/email-confirmed/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          ...noFrameHeaders,
        ],
      },
      {
        source: '/email-confirmation-error/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          ...noFrameHeaders,
        ],
      },
      {
        source: '/my-bookings/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          ...noFrameHeaders,
        ],
      },
      {
        source: '/onboarding/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          ...noFrameHeaders,
        ],
      },
      {
        source: '/checkout/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          ...noFrameHeaders,
        ],
      },
      {
        source: '/dashboard/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          ...noFrameHeaders,
        ],
      },
      {
        source: '/mensagens/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          ...noFrameHeaders,
        ],
      },
      {
        // Token-assisted review claims are public-link actions, not search content.
        source: '/barbershops/:slug/review/claim',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          { key: 'Cache-Control', value: 'no-store, max-age=0' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          ...noFrameHeaders,
        ],
      },
      {
        source: '/silentra-admin/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          { key: 'Cache-Control', value: 'no-store, max-age=0' },
          ...noFrameHeaders,
        ],
      },
      {
        source: '/_silentra-admin/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          { key: 'Cache-Control', value: 'no-store, max-age=0' },
          ...noFrameHeaders,
        ],
      },
      {
        source: '/api/silentra-admin/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          { key: 'Cache-Control', value: 'no-store, max-age=0' },
          ...noFrameApiHeaders,
        ],
      },
      {
        source: '/api/_silentra-admin/:path*',
        headers: [...noFrameHeaders],
      },
      {
        // API responses are not public search documents. Keep this header even
        // when a crawler ignores robots.txt or discovers an endpoint through a link.
        source: '/api/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          ...noFrameApiHeaders,
        ],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // CSP is owned by middleware.ts for documents and by the embed route for partner iframes.
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(), geolocation=(self)',
          },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains; preload',
          },
        ],
      },
      {
        // Tracking links grant access to private order data; unlike the public
        // product catalogue, this route must not be framed or cached.
        source: '/marketplace/track/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
          { key: 'Cache-Control', value: 'no-store, max-age=0' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          ...noFrameHeaders,
        ],
      },
    ];
  },
  webpack: (config: WebpackConfig, { isServer }: { isServer: boolean }) => {
    if (isServer) {
      config.module ??= {};
      config.module.exprContextCritical = false;

      const splitChunks = config.optimization?.splitChunks;
      if (isCloudflareBuild && splitChunks) {
        // Share every module used by two or more routes. By default webpack
        // copies small ones into each route, which only costs disk on Node.js.
        splitChunks.minSize = 0;
        splitChunks.maxInitialRequests = Infinity;
        splitChunks.maxAsyncRequests = Infinity;
      }

      if (isCloudflareBuild) {
        // instrumentation.ts initialises the full SDK once. Everything else only
        // captures, and would otherwise bundle the whole SDK again per layer.
        config.module.rules ??= [];
        config.module.rules.push({
          issuerLayer: { not: ['instrument'] },
          resolve: { alias: { '@sentry/nextjs$': resolveSentryCore() } },
        });
      }
    }
    return config;
  },
};

export default withSentryConfig(nextConfig, {
  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/sourcemaps/uploading/bundler-plugin-options/

  org: 'silentra',

  project: 'silentra-for-barbers',

  authToken: process.env.SENTRY_AUTH_TOKEN,

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // Route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  tunnelRoute: '/monitoring',

  webpack: {
    // Enables automatic instrumentation of Vercel Cron Monitors. (Does not yet work with App Router route handlers.)
    // See the following for more information:
    // https://docs.sentry.io/product/crons/
    // https://vercel.com/docs/cron-jobs
    automaticVercelMonitors: !isCloudflareBuild,

    // These wrappers pull a copy of the SDK into every route. On Workers,
    // `onRequestError` in instrumentation.ts still reports request errors.
    autoInstrumentServerFunctions: !isCloudflareBuild,
    autoInstrumentMiddleware: !isCloudflareBuild,
    autoInstrumentAppDirectory: !isCloudflareBuild,

    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
    },
  },
});
