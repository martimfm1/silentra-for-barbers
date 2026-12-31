import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Área do cliente | Silentra',
  appleWebApp: {
    capable: true,
    title: 'Silentra',
    statusBarStyle: 'black-translucent',
  },
  description:
    'Gere as tuas marcações, pontos e preferências nas barbearias através da Silentra.',
  robots: { index: false, follow: false },
  manifest: '/customer.webmanifest',
};

export default function MyBookingsLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
