import { headers } from 'next/headers';
import type { JsonLdNode } from '@/lib/seo/json-ld';

/** Structured data, with the page's CSP nonce. */
export async function JsonLd({ graph }: { graph: readonly JsonLdNode[] }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <script
      type="application/ld+json"
      nonce={nonce}
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({
          '@context': 'https://schema.org',
          '@graph': graph,
        }).replace(/</g, '\\u003c'),
      }}
    />
  );
}
