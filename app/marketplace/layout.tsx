import type { Metadata } from 'next';
import { getPublicProducts } from '@/lib/seo/public-data';
import { entityMetadata } from '@/lib/seo/metadata';

/** An empty shop is not a useful search result: index it once it has products. */
export async function generateMetadata(): Promise<Metadata> {
  let hasProducts = false;
  try {
    hasProducts = (await getPublicProducts()).length > 0;
  } catch {
    console.error('[MARKETPLACE_METADATA_LOOKUP_FAILED]');
  }
  return entityMetadata({
    path: '/marketplace',
    title: 'Produtos para barba e cabelo | Silentra',
    description:
      'Produtos de barba e cabelo vendidos por barbearias em Portugal. Vê preços e disponibilidade e encomenda diretamente à barbearia.',
    index: hasProducts,
  });
}

export default function MarketplaceLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
