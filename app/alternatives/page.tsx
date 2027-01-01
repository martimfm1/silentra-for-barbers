import { pageMetadata } from '@/lib/seo/metadata';
import { AlternativesHub } from '@/components/alternatives/alternatives-hub';

export const metadata = pageMetadata('/alternatives');

export default function AlternativesPage() {
  return <AlternativesHub />;
}
