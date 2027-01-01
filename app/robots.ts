import { MetadataRoute } from 'next';

const SITE_URL = 'https://barbers.silentra.me';

// Only the publicly published marketing, directory, profile and landing-page
// content is eligible for discovery. Robots rules are crawl preferences, not
// authorization; private routes remain protected by server-side auth/RLS.
const PRIVATE_PATHS = [
  '/api',
  '/dashboard',
  '/silentra-admin',
  '/_silentra-admin',
  '/login',
  '/registo',
  '/forgot-password',
  '/reset-password',
  '/confirm-email',
  '/email-confirmed',
  '/email-confirmation-error',
  '/onboarding',
  '/checkout',
  '/my-bookings',
  '/mensagens',
  '/marketplace/track',
  '/barbershops/*/review/claim',
];

const AI_SEARCH_AGENTS = [
  // Search/indexing agents
  'Claude-SearchBot',
  'OAI-SearchBot',
  'PerplexityBot',
  // User-directed fetchers used when someone asks an assistant to open a page
  'Claude-User',
  'ChatGPT-User',
  'Perplexity-User',
  // Google user-directed agents (may ignore robots.txt by design)
  'Google-Agent',
  'Google-GeminiNotebook',
];

/**
 * Silentra's own marketing pages. Barbershop profiles, websites, reviews and
 * the directory are deliberately absent: that content belongs to the shops.
 */
const MARKETING_PATHS = [
  '/$',
  '/software-gestao-barbearia',
  '/agenda-online-barbearia',
  '/marcacoes-online-barbearia',
  '/plans',
  '/enterprise',
  '/alternatives',
  '/guias',
  '/help',
  '/security',
  '/llms.txt',
  '/llms-full.txt',
];

// Gemini (training and grounding) and ChatGPT training may use the marketing
// pages and nothing else. Google Search does not depend on Google-Extended.
const AI_MARKETING_ONLY_AGENTS = ['Google-Extended', 'GPTBot'];

const AI_TRAINING_AGENTS = ['ClaudeBot'];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: PRIVATE_PATHS,
      },
      {
        userAgent: AI_SEARCH_AGENTS,
        allow: ['/', '/llms.txt', '/sitemap.xml'],
        disallow: PRIVATE_PATHS,
      },
      {
        // The longest matching rule wins, so these paths override the block.
        userAgent: AI_MARKETING_ONLY_AGENTS,
        allow: MARKETING_PATHS,
        disallow: '/',
      },
      {
        userAgent: AI_TRAINING_AGENTS,
        disallow: '/',
      },
      {
        // Emerging AIPREF policy token: express a default no-training preference
        // in addition to vendor-specific crawler rules. This is an Internet-Draft,
        // not yet a universally adopted standard.
        userAgent: '__usage_ai-training',
        disallow: '/',
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
