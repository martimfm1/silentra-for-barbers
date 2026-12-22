'use client';

import ProBookingPage from '@/app/barbershops/[slug]/pro-booking-page';
import type { PublicProfileRecord } from '@/lib/barbershops/public-profile';

type AgendaService = {
  id: string;
  name: string;
  price: number;
  duration: number;
};

type AgendaShop = {
  opening_time: string | null;
  closing_time: string | null;
  closed_days: string | null;
  time_limit_cancellation_hours: number | null;
  minimum_booking_notice_minutes: number | null;
};

export default function AgendaDoVictorPage({
  profile,
  shop,
  services,
  bookingDefaults = null,
}: {
  profile: Omit<PublicProfileRecord, 'owner_user_id'>;
  shop: AgendaShop;
  services: AgendaService[];
  bookingDefaults?: {
    serviceId: string;
    serviceIds?: string[];
    professionalId: string | null;
  } | null;
}) {
  return (
    <div className="agenda-do-victor-light">
      <style jsx global>{`

/* The dedicated Victor booking page intentionally keeps its original light identity. */
.agenda-do-victor-light,
.agenda-do-victor-light main {
  background: #fff !important;
  color: #18181b !important;
}
.agenda-do-victor-light main [class*="text-white"],
.agenda-do-victor-light main [class*="text-zinc-"] {
  color: #27272a !important;
}
.agenda-do-victor-light main [class*="border-white"] {
  border-color: #e4e4e7 !important;
}
.agenda-do-victor-light main [class*="bg-white/"] {
  background-color: #f8fafc !important;
}
.agenda-do-victor-light main [class*="bg-zinc-900"],
.agenda-do-victor-light main [class*="bg-[#09090b]"],
.agenda-do-victor-light main [class*="bg-[#101013]"],
.agenda-do-victor-light main [class*="bg-[#141417]"] {
  background-color: #fff !important;
}
.agenda-do-victor-light main [class*="shadow-"] {
  --tw-shadow-color: rgb(24 24 27 / 0.06);
}
.agenda-do-victor-light main [class*="text-white/"] {
  color: #71717a !important;
}
.agenda-do-victor-light main [class*="bg-black/"] {
  background-color: rgb(255 255 255 / 0.18) !important;
}
`}</style>
    <ProBookingPage
      profile={profile}
      bookingDefaults={bookingDefaults}
      services={services}
      openingTime={shop.opening_time}
      closingTime={shop.closing_time}
      closedDays={shop.closed_days}
      cancellationWindowHours={shop.time_limit_cancellation_hours ?? 24}
      minimumBookingNoticeMinutes={shop.minimum_booking_notice_minutes ?? 0}
      hideClosedDays
      requireBirthDate={false}
      agendaHeroLayout
    />
    </div>
  );
}
