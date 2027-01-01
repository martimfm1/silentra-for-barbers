import type { Metadata } from 'next';

const SITE_URL = 'https://barbers.silentra.me';
const SITE_NAME = 'Silentra for Barbers';
const OG_IMAGE = '/og/home.png';

// ── Shared base ──────────────────────────────────────────────────────────────

const base = {
  siteName: SITE_NAME,
  url: SITE_URL,
  locale: 'pt_PT',
  type: 'website',
  ogImage: {
    url: OG_IMAGE,
    width: 1200,
    height: 630,
    alt: 'Silentra for Barbers — Gestão e agendamento online para barbearias',
  },
} as const;

// ── Public / guest ────────────────────────────────────────────────────────────

export const guestMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),

  title: {
    default:
      'Software de Gestão e Agendamento para Barbearias | Silentra for Barbers',
    template: '%s | Silentra for Barbers',
  },

  description:
    'Software de gestão para barbearias em Portugal: agenda online, marcações sem conta do cliente, gestão de equipa e clientes, lembretes e fidelização. Começa grátis.',

  keywords: [
    'software de gestão para barbearias',
    'gestão de barbearia',
    'agendamento online barbearia',
    'programa para barbearia',
    'software para barbeiros em Portugal',
    'marcações online para barbearias',
    'Silentra for Barbers',
  ],

  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  publisher: SITE_NAME,

  verification: {
    ...(process.env.GOOGLE_SITE_VERIFICATION?.trim()
      ? { google: process.env.GOOGLE_SITE_VERIFICATION.trim() }
      : {}),
    ...(process.env.BING_SITE_VERIFICATION?.trim()
      ? {
          other: { 'msvalidate.01': process.env.BING_SITE_VERIFICATION.trim() },
        }
      : {}),
  },

  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
      'max-video-preview': -1,
    },
  },

  openGraph: {
    title:
      'Software de Gestão e Agendamento para Barbearias | Silentra for Barbers',
    description:
      'Agenda, marcações online e gestão da barbearia num único painel. Os clientes reservam pelo browser, sem conta nem aplicação.',
    siteName: base.siteName,
    locale: base.locale,
    type: 'website',
    images: [base.ogImage],
  },

  twitter: {
    card: 'summary_large_image',
    title: 'Software de Gestão para Barbearias | Silentra for Barbers',
    description:
      'Software para agenda, clientes, equipa e reservas online. Começa grátis com a Silentra for Barbers.',
    images: [OG_IMAGE],
  },

  icons: {
    icon: [
      { url: '/favicon.ico' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
  },

  manifest: '/api/pwa/manifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Silentra',
  },

  category: 'business',
};

// ── Authenticated dashboard ───────────────────────────────────────────────────
// Indexing blocked — dashboard pages are private and should never appear in SERPs.

export const authenticatedMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),

  title: {
    default: 'Dashboard — Silentra',
    template: '%s | Silentra',
  },

  description:
    'Gere agendamentos, clientes, serviços e estatísticas da tua barbearia.',

  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },

  openGraph: {
    title: 'Silentra — Dashboard de Gestão para Barbearias',
    description:
      'Acede ao teu painel para gerir marcações, equipa e receita da barbearia.',
    url: `${SITE_URL}/dashboard`,
    siteName: base.siteName,
    locale: base.locale,
    type: 'website',
    images: [base.ogImage],
  },

  twitter: {
    card: 'summary_large_image',
    title: 'Silentra — Dashboard de Gestão',
    description: 'Gere agendamentos, clientes e serviços da tua barbearia.',
    images: [OG_IMAGE],
  },

  icons: guestMetadata.icons,
  manifest: '/api/pwa/manifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Silentra',
  },
};

// ── Helper ────────────────────────────────────────────────────────────────────

export function metadataForAuth(isAuthenticated: boolean): Metadata {
  return isAuthenticated ? authenticatedMetadata : guestMetadata;
}
