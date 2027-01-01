import { pageMetadata } from '@/lib/seo/metadata';
import { LegalCentrePage } from '@/components/legal/legal-centre-page';

export const metadata = pageMetadata('/legal');

export default function LegalPage() {
  return <LegalCentrePage />;
}
