import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default function StatusPage() {
  redirect('https://status.silentra.me');
}
