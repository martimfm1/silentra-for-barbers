import { permanentRedirect } from 'next/navigation';

export default function LegacyAlternativesPage() {
  permanentRedirect('/alternatives');
}
