import type { Metadata } from 'next';
import ConfirmSpecialHourBooking from './ConfirmSpecialHourBooking';

export const metadata: Metadata = {
  title: 'Confirmar marcação | Silentra for Barbers',
  robots: { index: false, follow: false },
};

export default function ConfirmSpecialHourPage() {
  return <ConfirmSpecialHourBooking />;
}
