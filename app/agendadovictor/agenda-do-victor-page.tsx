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
        /* This dedicated booking page is intentionally light on every viewport. */
        .agenda-do-victor-light,
        .agenda-do-victor-light main {
          background: #fff !important;
          color: #18181b !important;
          color-scheme: light;
        }

        /* Keep the Agenda do Victor title readable over its photographic banner. */
        .agenda-do-victor-light main section h1 {
          color: #fff !important;
        }

        /* Remove the dark split-hero treatment and keep every surface white. */
        .agenda-do-victor-light main section,
        .agenda-do-victor-light main article,
        .agenda-do-victor-light main header,
        .agenda-do-victor-light main footer,
        .agenda-do-victor-light main [class*="bg-[#"],
        .agenda-do-victor-light main [class*="bg-zinc-900"],
        .agenda-do-victor-light main [class*="bg-black/"],
        .agenda-do-victor-light main [class*="bg-white/"] {
          background-color: #fff !important;
          color: #18181b !important;
          border-color: #e4e4e7 !important;
        }

        .agenda-do-victor-light main [class*="bg-[linear-gradient"],
        .agenda-do-victor-light main [class*="bg-[radial-gradient"] {
          background-image: none !important;
        }

        .agenda-do-victor-light main [class*="text-white"],
        .agenda-do-victor-light main [class*="text-zinc-"] {
          color: #27272a !important;
        }

        .agenda-do-victor-light main [class*="text-emerald-"] {
          color: #047857 !important;
        }

        /* Service selection actions stay dark for clear contrast on every viewport. */
        .agenda-do-victor-light main button[class*="bg-[#171717"],
        .agenda-do-victor-light main button[class*="bg-emerald-300"] {
          background: #18181b !important;
          color: #fff !important;
          border-color: #18181b !important;
        }

        .agenda-do-victor-light main button[class*="bg-[#171717"]:hover,
        .agenda-do-victor-light main button[class*="bg-emerald-300"]:hover {
          background: #27272a !important;
          border-color: #27272a !important;
        }

        .agenda-do-victor-light main button[class*="bg-emerald-"]:not([class*="bg-emerald-300"]) {
          background: #10b981 !important;
          color: #052e25 !important;
          border-color: #10b981 !important;
        }

        .agenda-do-victor-light main [class*="shadow-"] {
          --tw-shadow-color: rgb(24 24 27 / 0.07);
          box-shadow: 0 12px 36px rgb(24 24 27 / 0.07) !important;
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
