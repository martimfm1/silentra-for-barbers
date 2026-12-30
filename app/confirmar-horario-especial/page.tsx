import type { Metadata } from 'next';
import ConfirmSpecialHourBooking from './ConfirmSpecialHourBooking';

export const metadata: Metadata = {
  title: 'Confirmar marcação | Silentra for Barbers',
  robots: { index: false, follow: false },
};

export default async function ConfirmSpecialHourPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token = '' } = await searchParams;
  return <ConfirmSpecialHourBooking token={token} />;
}
