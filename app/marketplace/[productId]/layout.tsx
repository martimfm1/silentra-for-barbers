import type { Metadata } from 'next';
import { cache } from 'react';
import { JsonLd } from '@/components/seo/json-ld';
import { breadcrumbs } from '@/lib/seo/json-ld';
import { clipDescription, entityMetadata } from '@/lib/seo/metadata';
import { getPublicProduct } from '@/lib/seo/public-data';
import { absoluteUrl } from '@/lib/seo/site';

type Props = {
  children: React.ReactNode;
  params: Promise<{ productId: string }>;
};

const loadProduct = cache(async (id: string) => {
  try {
    return await getPublicProduct(id);
  } catch {
    console.error('[PRODUCT_METADATA_LOOKUP_FAILED]');
    return null;
  }
});

export async function generateMetadata({
  params,
}: Omit<Props, 'children'>): Promise<Metadata> {
  const { productId } = await params;
  const product = await loadProduct(productId);
  if (!product) {
    return {
      title: { absolute: 'Produto indisponível | Silentra' },
      alternates: { canonical: null },
      robots: { index: false, follow: true },
    };
  }
  return entityMetadata({
    path: `/marketplace/${product.id}`,
    title: `${product.name} | ${product.shopName}`,
    description: clipDescription(
      product.description ||
        `${product.name}, à venda na ${product.shopName}. Vê o preço e a disponibilidade e encomenda online.`,
    ),
  });
}

export default async function ProductLayout({ children, params }: Props) {
  const { productId } = await params;
  const product = await loadProduct(productId);
  if (!product) return children;

  const url = absoluteUrl(`/marketplace/${product.id}`);
  return (
    <>
      <JsonLd
        graph={[
          {
            '@type': 'Product',
            '@id': `${url}#product`,
            name: product.name,
            url,
            ...(product.description
              ? { description: product.description }
              : {}),
            ...(product.category ? { category: product.category } : {}),
            ...(product.imageUrl ? { image: [product.imageUrl] } : {}),
            offers: {
              '@type': 'Offer',
              url,
              price: product.price.toFixed(2),
              priceCurrency: 'EUR',
              availability: product.inStock
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock',
              seller: { '@type': 'HairSalon', name: product.shopName },
            },
          },
          breadcrumbs([
            { name: 'Produtos', path: '/marketplace' },
            { name: product.name, path: `/marketplace/${product.id}` },
          ]),
        ]}
      />
      {children}
    </>
  );
}
