'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { useLanguage } from '@/context/LanguageContext';
import { DEFAULT_BARBERSHOP_BANNER } from '@/lib/barbershops/default-media';
import type { PublicProfileRecord } from '@/lib/barbershops/public-profile';
import type { MarketplaceShop } from '@/types/marketplace/shops';

const BookingDrawer = dynamic(
  () =>
    import('@/app/barbershops/components/booking-drawer').then(
      (module) => module.BookingDrawer,
    ),
  { ssr: false },
);

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(
  /\/$/,
  '',
);

export type ProBookingService = {
  id: string;
  name: string;
  price: number;
  duration: number;
};

export type ProBookingPageProps = {
  profile: Omit<PublicProfileRecord, 'owner_user_id'>;
  bookingOffer?: {
    serviceId: string;
    date: string;
    time: string;
    professionalId: string | null;
  } | null;
  bookingDefaults?: {
    serviceId: string;
    serviceIds?: string[];
    professionalId: string | null;
  } | null;
  integrationKey?: string | null;
  services: ProBookingService[];
  openingTime: string | null;
  closingTime: string | null;
  closedDays?: string | null;
  hideClosedDays?: boolean;
  requireBirthDate?: boolean;
  cancellationWindowHours?: number;
  minimumBookingNoticeMinutes?: number;
  preselectedLocationId?: string | null;
  /** Render only the booking flow inside the same-origin Enterprise integration wrapper. */
  embedMode?: boolean;
  embedAppearance?: {
    mode: 'light' | 'dark' | 'auto';
    accentColor: string;
    borderRadius: string;
  };
  /** Desktop split hero used by the dedicated Agenda do Victor page. */
  agendaHeroLayout?: boolean;
};

function getCoverUrl(
  value: string | null,
  barbershopId: string,
): string | null {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  const clean = value.replace(/^\/+/, '');
  const objectPath = clean.startsWith('banner/')
    ? clean
    : `banner/${barbershopId}/${clean}`;
  return SUPABASE_URL
    ? `${SUPABASE_URL}/storage/v1/object/public/${objectPath}`
    : null;
}

export default function ProBookingPage({
  profile,
  bookingOffer = null,
  bookingDefaults = null,
  integrationKey = null,
  services,
  openingTime,
  closingTime,
  closedDays,
  requireBirthDate = true,
  cancellationWindowHours = 24,
  minimumBookingNoticeMinutes = 0,
  preselectedLocationId = null,
  embedMode = false,
  embedAppearance,
  hideClosedDays = false,
  agendaHeroLayout = true,
}: ProBookingPageProps) {
  const { t, locale } = useLanguage();
  const [pageTheme, setPageTheme] = useState<'light' | 'dark'>('light');
  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem(
        `silentra:pro-booking-theme:${profile.slug}`,
      );
      if (savedTheme === 'light' || savedTheme === 'dark')
        setPageTheme(savedTheme);
    } catch {
      // Theme selection remains usable when browser storage is unavailable.
    }
  }, [profile.slug]);
  const changePageTheme = (nextTheme: 'light' | 'dark') => {
    setPageTheme(nextTheme);
    try {
      window.localStorage.setItem(
        `silentra:pro-booking-theme:${profile.slug}`,
        nextTheme,
      );
    } catch {
      // The selected theme still applies for the current page session.
    }
  };
  const [integrationToken, setIntegrationToken] = useState<string | null>(null);
  const [embedSessionReady, setEmbedSessionReady] = useState(!embedMode);
  useEffect(() => {
    if (!embedMode) {
      setEmbedSessionReady(true);
      return;
    }
    const handleSession = (event: MessageEvent) => {
      if (
        event.origin !== window.location.origin ||
        event.source !== window.parent ||
        !event.data ||
        event.data.type !== 'silentra:session' ||
        typeof event.data.token !== 'string' ||
        event.data.token.length > 2048
      )
        return;
      setIntegrationToken(event.data.token);
      setEmbedSessionReady(true);
      window.parent.postMessage(
        { type: 'silentra:session-ready' },
        window.location.origin,
      );
    };
    window.addEventListener('message', handleSession);
    window.parent.postMessage(
      { type: 'silentra:child-ready' },
      window.location.origin,
    );
    return () => window.removeEventListener('message', handleSession);
  }, [embedMode]);
  useEffect(() => {
    if (!embedMode || !embedAppearance) return;
    const root = document.documentElement;
    const applyTheme = (dark: boolean) => root.classList.toggle('dark', dark);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const hadDarkClass = root.classList.contains('dark');
    const update = () =>
      applyTheme(
        embedAppearance.mode === 'dark' ||
          (embedAppearance.mode === 'auto' && media.matches),
      );
    root.style.colorScheme =
      embedAppearance.mode === 'auto' ? 'light dark' : embedAppearance.mode;
    root.style.accentColor = embedAppearance.accentColor;
    const rgb = embedAppearance.accentColor
      .match(/[0-9a-f]{2}/gi)
      ?.map((part) => parseInt(part, 16) / 255) ?? [0.06, 0.62, 0.42];
    const linear = rgb.map((channel) =>
      channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
    );
    const luminance =
      0.2126 * (linear[0] ?? 0) +
      0.7152 * (linear[1] ?? 0) +
      0.0722 * (linear[2] ?? 0);
    const foreground = luminance > 0.48 ? '#111827' : '#ffffff';
    root.style.setProperty('--primary', embedAppearance.accentColor);
    root.style.setProperty('--accent', embedAppearance.accentColor);
    root.style.setProperty('--primary-foreground', foreground);
    root.style.setProperty('--accent-foreground', foreground);
    root.style.setProperty('--radius', embedAppearance.borderRadius);
    update();
    if (embedAppearance.mode === 'auto')
      media.addEventListener('change', update);
    return () => {
      media.removeEventListener('change', update);
      root.classList.toggle('dark', hadDarkClass);
      root.style.removeProperty('accent-color');
      root.style.removeProperty('--primary');
      root.style.removeProperty('--accent');
      root.style.removeProperty('--primary-foreground');
      root.style.removeProperty('--accent-foreground');
      root.style.removeProperty('--radius');
      root.style.removeProperty('color-scheme');
    };
  }, [embedMode, embedAppearance]);
  const [activeBookingOffer, setActiveBookingOffer] = useState(bookingOffer);
  const [activeBookingProfessionalId, setActiveBookingProfessionalId] =
    useState<string | null>(bookingDefaults?.professionalId ?? null);
  const [bookingOpen, setBookingOpen] = useState(
    Boolean(
      embedMode || bookingOffer || bookingDefaults || preselectedLocationId,
    ),
  );
  const [bookingCompleted, setBookingCompleted] = useState(false);
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(
    bookingOffer?.serviceId ?? bookingDefaults?.serviceId ?? null,
  );
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(
    bookingDefaults?.serviceIds?.length
      ? bookingDefaults.serviceIds.slice(0, 10)
      : bookingDefaults?.serviceId
        ? [bookingDefaults.serviceId]
        : [],
  );
  const barbershopId = profile.barbershop_id || profile.id;
  // Keep this page on the exact object uploaded by Dashboard > Settings > Appearance.
  // Do not use shops.cover_url here: the settings uploader writes to this canonical path.
  const settingsBannerUrl = SUPABASE_URL
    ? `${SUPABASE_URL}/storage/v1/object/public/banner/${barbershopId}/banner.webp`
    : null;
  const cover =
    settingsBannerUrl ||
    getCoverUrl(profile.cover_url, barbershopId) ||
    DEFAULT_BARBERSHOP_BANNER;
  const bookingShop: MarketplaceShop = {
    id: profile.id,
    barbershop_id: barbershopId,
    plan: profile.plan,
    reviewsCount: 0,
    closing_time: closingTime || '',
    opening_time: openingTime || '',
    closed_days: closedDays ?? null,
    name: profile.name,
    slug: profile.slug,
    address: profile.address || undefined,
    city: profile.city || '',
    distanceKm: 0,
    hours: '',
    price: String(services[0]?.price ?? 0),
    rating: 0,
    reviews: '0',
    nextSlot: '',
    tags: profile.tags ?? [],
  };
  const currency = new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    style: 'currency',
    currency: 'EUR',
  });

  const openBooking = (serviceId: string) => {
    setActiveBookingOffer(null);
    setActiveBookingProfessionalId(null);
    setSelectedServiceId(serviceId);
    setSelectedServiceIds([serviceId]);
    setBookingOpen(true);
  };

  if (embedMode) {
    return (
      <main className="min-h-dvh overflow-x-hidden bg-transparent text-foreground">
        <BookingDrawer
          shop={bookingShop}
          isOpen={bookingOpen && embedSessionReady}
          onClose={() => setBookingOpen(false)}
          selectedServiceId={selectedServiceId}
          selectedServiceIds={selectedServiceIds}
          selectedDate={activeBookingOffer?.date}
          selectedTime={activeBookingOffer?.time}
          selectedProfessionalId={
            activeBookingOffer?.professionalId ?? activeBookingProfessionalId
          }
          preselectedLocationId={preselectedLocationId}
          integrationKey={integrationKey}
          integrationToken={integrationToken}
          appearance="agenda"
          colorScheme="light"
          hideClosedDays={hideClosedDays}
          requireBirthDate={requireBirthDate}
          cancellationWindowHours={cancellationWindowHours}
          minimumBookingNoticeMinutes={minimumBookingNoticeMinutes}
          onSuccess={() => {
            setBookingOpen(false);
            setBookingCompleted(true);
            try {
              if (window.parent !== window) {
                window.parent.postMessage(
                  { type: 'silentra:booking-completed', slug: profile.slug },
                  window.location.origin,
                );
              }
            } catch {
              // A direct visit or invalid referrer must not break booking completion.
            }
          }}
        />
        {bookingCompleted ? (
          <div
            className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center px-6 text-center"
            role="status"
            aria-live="polite"
          >
            <h1 className="text-2xl font-semibold">
              {locale === 'en' ? 'Booking confirmed' : 'Marcação concluída'}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {locale === 'en'
                ? 'You can safely close this window.'
                : 'Já podes fechar esta janela.'}
            </p>
          </div>
        ) : null}
        {!bookingOpen && !bookingCompleted ? (
          <div className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center px-6 text-center">
            <p className="text-sm text-muted-foreground">
              {locale === 'en'
                ? 'The booking panel is closed.'
                : 'O painel de marcações está fechado.'}
            </p>
            <button
              type="button"
              className="mt-4 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground"
              onClick={() => setBookingOpen(true)}
            >
              {locale === 'en' ? 'Open booking' : 'Abrir marcação'}
            </button>
          </div>
        ) : null}
      </main>
    );
  }

  return (
    <main
      data-pro-booking-theme={agendaHeroLayout ? pageTheme : undefined}
      className={
        agendaHeroLayout
          ? pageTheme === 'light'
            ? 'relative silentra-page-shell min-h-screen overflow-x-clip bg-[#f7f7f5] text-[#171717]'
            : 'relative silentra-page-shell min-h-screen overflow-x-clip bg-[#09090b] text-zinc-50'
          : 'relative silentra-page-shell min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100'
      }
    >
      <style jsx global>{`
        [data-pro-booking-theme='light'] {
          color-scheme: light;
          background-color: #f7f7f5 !important;
          color: #18181b !important;
        }
        [data-pro-booking-theme='light'] .pro-booking-card {
          background: #ffffff !important;
          border-color: #deded8 !important;
          color: #18181b !important;
        }
        [data-pro-booking-theme='light'] .pro-booking-card [class*='border-white'],
        [data-pro-booking-theme='light'] .pro-booking-card [class*='border-[#ededeb]'],
        [data-pro-booking-theme='light'] .pro-booking-card [class*='border-[#e8e7e2]'] {
          border-color: #deded8 !important;
        }
        [data-pro-booking-theme='light'] .pro-booking-card [class*='bg-white/'] {
          background-color: #f4f4f2 !important;
        }
        [data-pro-booking-theme='light'] .pro-booking-card .text-white,
        [data-pro-booking-theme='light'] .pro-booking-card [class*='text-white/'],
        [data-pro-booking-theme='light'] .pro-booking-card .text-zinc-50,
        [data-pro-booking-theme='light'] .pro-booking-card .text-zinc-100,
        [data-pro-booking-theme='light'] .pro-booking-card .text-zinc-200,
        [data-pro-booking-theme='light'] .pro-booking-card [class*='text-[#222]'],
        [data-pro-booking-theme='light'] .pro-booking-card [class*='text-[#171717]'] {
          color: #18181b !important;
        }
        [data-pro-booking-theme='light'] .pro-booking-card .text-emerald-300 {
          color: #047857 !important;
        }
        [data-pro-booking-theme='light'] .pro-booking-card .text-zinc-300,
        [data-pro-booking-theme='light'] .pro-booking-card .text-zinc-400,
        [data-pro-booking-theme='light'] .pro-booking-card .text-zinc-500,
        [data-pro-booking-theme='light'] .pro-booking-card [class*='text-[#777'],
        [data-pro-booking-theme='light'] .pro-booking-card [class*='text-[#8585'],
        [data-pro-booking-theme='light'] .pro-booking-card [class*='text-[#8a8a'],
        [data-pro-booking-theme='light'] .pro-booking-card [class*='text-[#9696'] {
          color: #52525b !important;
        }
        [data-pro-booking-theme='light'] .pro-booking-card button {
          background: #18181b !important;
          color: #ffffff !important;
          border-color: #18181b !important;
        }
        [data-pro-booking-theme='light'] .pro-booking-card button[class] {
          color: #ffffff !important;
        }
        [data-pro-booking-theme='light'] .pro-booking-card button:hover {
          background: #303036 !important;
        }

        [data-pro-booking-theme='dark'] {
          color-scheme: dark;
          background-color: #09090b !important;
          color: #f4f4f5 !important;
        }
        [data-pro-booking-theme='dark'] .pro-booking-card {
          background: #111114 !important;
          border-color: #35353d !important;
          color: #f4f4f5 !important;
        }
        [data-pro-booking-theme='dark'] .pro-booking-card [class*='border-white'],
        [data-pro-booking-theme='dark'] .pro-booking-card [class*='border-[#ededeb]'],
        [data-pro-booking-theme='dark'] .pro-booking-card [class*='border-[#e8e7e2]'] {
          border-color: #35353d !important;
        }
        [data-pro-booking-theme='dark'] .pro-booking-card [class*='bg-white'] {
          background-color: #1c1c22 !important;
        }
        [data-pro-booking-theme='dark'] .pro-booking-card .text-white,
        [data-pro-booking-theme='dark'] .pro-booking-card .text-zinc-50,
        [data-pro-booking-theme='dark'] .pro-booking-card .text-zinc-100,
        [data-pro-booking-theme='dark'] .pro-booking-card .text-zinc-200,
        [data-pro-booking-theme='dark'] .pro-booking-card [class*='text-[#222]'],
        [data-pro-booking-theme='dark'] .pro-booking-card [class*='text-[#171717]'],
        [data-pro-booking-theme='dark'] .pro-booking-card [class*='text-[#555]'] {
          color: #f4f4f5 !important;
        }
        [data-pro-booking-theme='dark'] .pro-booking-card .text-emerald-300 {
          color: #6ee7b7 !important;
        }
        [data-pro-booking-theme='dark'] .pro-booking-card .text-zinc-300,
        [data-pro-booking-theme='dark'] .pro-booking-card .text-zinc-400,
        [data-pro-booking-theme='dark'] .pro-booking-card .text-zinc-500,
        [data-pro-booking-theme='dark'] .pro-booking-card [class*='text-[#777'],
        [data-pro-booking-theme='dark'] .pro-booking-card [class*='text-[#8585'],
        [data-pro-booking-theme='dark'] .pro-booking-card [class*='text-[#8a8a'],
        [data-pro-booking-theme='dark'] .pro-booking-card [class*='text-[#9696'] {
          color: #a1a1aa !important;
        }
        [data-pro-booking-theme='dark'] .pro-booking-card button {
          background: #f4f4f5 !important;
          color: #18181b !important;
          border-color: #f4f4f5 !important;
        }
        [data-pro-booking-theme='dark'] .pro-booking-card button[class] {
          color: #18181b !important;
        }
        [data-pro-booking-theme='dark'] .pro-booking-card button:hover {
          background: #d4d4d8 !important;
        }
      `}</style>
      {agendaHeroLayout ? (
        <>
          {/* Desktop: full-screen split layout inspired by the OG image. */}
          <section className="relative isolate hidden min-h-dvh items-center overflow-hidden px-4 py-8 sm:px-7 sm:py-12 lg:flex lg:px-10 lg:py-14">
            <div
              className="absolute inset-0 -z-20 bg-cover bg-center"
              style={{ backgroundImage: 'url("' + cover + '")' }}
              aria-hidden="true"
            />
            <div
              className="absolute inset-0 -z-10 bg-[linear-gradient(105deg,rgba(0,0,0,.84)_0%,rgba(0,0,0,.72)_48%,rgba(0,0,0,.82)_100%)]"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_18%_48%,rgba(255,255,255,.10),transparent_42%)]"
              aria-hidden="true"
            />

            <div className="mx-auto grid w-full max-w-[1440px] grid-cols-[minmax(0,.88fr)_minmax(520px,1.12fr)] items-center gap-12 py-6 xl:gap-16">
              <div className="flex min-w-0 flex-col items-start text-left">
                <h1 className="max-w-3xl break-words text-[clamp(2.75rem,6.4vw,6.5rem)] font-semibold leading-[.98] tracking-[-.055em] text-white [text-wrap:balance] drop-shadow-[0_8px_35px_rgba(0,0,0,.45)]">
                  {profile.name}
                </h1>
                <p className="mt-6 max-w-xl text-base leading-7 text-white/75 xl:text-lg xl:leading-8">
                  {locale === 'en'
                    ? 'Choose your service and book the time that works for you.'
                    : 'Escolhe o serviço e reserva o horário que te convém.'}
                </p>
                <div className="mt-10 hidden items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.34em] text-white/45 xl:flex">
                  <span>Powered by</span>
                  <span className="text-xs tracking-[0.28em] text-white/80">
                    SILENTRA
                  </span>
                </div>
              </div>

              <section
                aria-labelledby="agenda-service-heading"
                className="pro-booking-card w-full min-w-0 overflow-hidden rounded-[26px] border border-white/10 bg-[#101013]/90 p-4 shadow-[0_32px_100px_rgba(0,0,0,.48)] backdrop-blur-2xl sm:rounded-[30px] sm:p-6 lg:p-7"
              >
                <header className="mb-5 border-b border-white/10 pb-5 sm:mb-6 sm:pb-6">
                  <h2
                    id="agenda-service-heading"
                    className="text-2xl font-semibold tracking-tight text-white sm:text-3xl"
                  >
                    {locale === 'en'
                      ? 'Choose your service'
                      : 'Escolhe o teu serviço'}
                  </h2>
                  <p className="mt-2 max-w-xl text-sm leading-6 text-white/55">
                    {locale === 'en'
                      ? 'Select a service to continue and reserve your appointment.'
                      : 'Seleciona um serviço para continuares e reservares o teu horário.'}
                  </p>
                </header>

                {services.length > 0 ? (
                  <div className="space-y-2.5 sm:space-y-3">
                    {services.map((service) => (
                      <article
                        key={service.id}
                        className="flex min-w-0 flex-col gap-4 rounded-2xl border border-white/[0.075] bg-white/[0.035] px-4 py-4 transition-colors duration-200 hover:border-white/[0.15] hover:bg-white/[0.055] sm:flex-row sm:items-center sm:justify-between sm:gap-5 sm:px-5"
                      >
                        <div className="min-w-0 flex-1">
                          <h3 className="break-words text-base font-semibold leading-6 text-white sm:text-lg">
                            {service.name}
                          </h3>
                          <p className="mt-1 text-xs text-white/45 sm:text-sm">
                            {t('proBookingPage.duration', {
                              minutes: service.duration,
                            })}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end sm:gap-5">
                          <p className="text-base font-semibold tabular-nums text-white sm:text-lg">
                            {currency.format(service.price)}
                          </p>
                          <button
                            type="button"
                            onClick={() => openBooking(service.id)}
                            className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-white px-5 text-xs font-semibold text-[#111114] shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#101013] sm:min-w-28"
                          >
                            {t('proBookingPage.choose')}
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-2xl border border-white/10 bg-white/[0.025] px-4 py-8 text-center text-sm text-white/55">
                    {t('proBookingPage.noServices')}
                  </p>
                )}

                <footer className="mt-5 flex flex-col gap-3 border-t border-white/10 pt-5 text-center text-[11px] text-white/40 sm:mt-6 sm:flex-row sm:items-center sm:justify-between sm:text-left">
                  <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 sm:justify-start">
                    <Link
                      href="/booking-terms"
                      className="underline decoration-white/25 underline-offset-4 transition hover:text-white/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      {locale === 'en'
                        ? 'Booking policy'
                        : 'Política de reservas'}
                    </Link>
                    <Link
                      href="/privacy"
                      className="underline decoration-white/25 underline-offset-4 transition hover:text-white/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      {locale === 'en'
                        ? 'Privacy policy'
                        : 'Política de privacidade'}
                    </Link>
                  </div>
                  <span className="font-semibold tracking-[0.24em] text-white/60">
                    SILENTRA
                  </span>
                </footer>
              </section>
            </div>
          </section>

          {/* Mobile/tablet: restore the previous centered banner and light service card. */}
          <section
            className="relative flex min-h-[250px] items-center justify-center bg-[#d8d8d2] bg-cover bg-center px-5 py-12 text-center sm:min-h-[330px] sm:pb-16 lg:hidden"
            style={{
              backgroundImage:
                'linear-gradient(90deg,rgba(0,0,0,.48),rgba(0,0,0,.16)),url("' +
                cover +
                '")',
            }}
          >
            <div className="mx-auto w-full max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/75">
                {t('proBookingPage.eyebrow')}
              </p>
              <h1 className="mt-3 max-w-2xl break-words text-3xl font-semibold tracking-tight text-white drop-shadow sm:text-5xl">
                {profile.name}
              </h1>
            </div>
          </section>

          <section className="relative z-10 mx-auto -mt-7 w-full max-w-3xl px-4 pb-16 sm:px-6 lg:hidden">
            <div className="pro-booking-card overflow-hidden rounded-sm bg-white shadow-[0_14px_50px_rgba(0,0,0,.08)]">
              <header className="border-b border-[#ededeb] px-5 py-7 sm:px-9 sm:py-8">
                <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#8a8a84]">
                  {t('proBookingPage.onlineBooking')}
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                  {t('proBookingPage.title')}
                </h2>
                <p className="mt-2 text-sm leading-6 text-[#777771]">
                  {t('proBookingPage.subtitle')}
                </p>
              </header>

              <div className="px-5 sm:px-9">
                <h3 className="py-5 text-xs font-semibold uppercase tracking-[0.14em] text-[#777771]">
                  {t('proBookingPage.services')}
                </h3>
                {services.length > 0 ? (
                  services.map((service, index) => (
                    <article
                      key={service.id}
                      className={`border-t border-[#ededeb] py-5 sm:py-6 ${index === services.length - 1 ? 'border-b' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <h4 className="break-words text-base font-semibold text-[#222] sm:text-lg">
                            {service.name}
                          </h4>
                          <p className="mt-1 text-sm text-[#85857f]">
                            {t('proBookingPage.duration', {
                              minutes: service.duration,
                            })}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-base font-semibold tabular-nums">
                            {currency.format(service.price)}
                          </p>
                          <button
                            type="button"
                            onClick={() => openBooking(service.id)}
                            className="mt-3 inline-flex min-h-10 items-center justify-center bg-[#171717] px-4 text-xs font-semibold text-white transition hover:bg-[#3b3b38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#171717]"
                          >
                            {t('proBookingPage.choose')}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))
                ) : (
                  <p className="border-y border-[#ededeb] py-8 text-sm text-[#777771]">
                    {t('proBookingPage.noServices')}
                  </p>
                )}
              </div>

              <footer className="px-5 py-6 text-center text-xs text-[#969690] sm:px-9">
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
                  <Link
                    href="/booking-terms"
                    className="underline underline-offset-4 hover:text-[#333]"
                  >
                    {locale === 'en'
                      ? 'Booking policy'
                      : 'Política de reservas'}
                  </Link>
                  <Link
                    href="/privacy"
                    className="underline underline-offset-4 hover:text-zinc-200"
                  >
                    {locale === 'en'
                      ? 'Privacy policy'
                      : 'Política de privacidade'}
                  </Link>
                </div>
                <p className="mt-3">
                  {t('proBookingPage.poweredBy')}{' '}
                  <span className="font-semibold tracking-wide text-[#555]">
                    SILENTRA
                  </span>
                </p>
              </footer>
            </div>
          </section>
        </>
      ) : (
        <>
          <section
            className="relative flex min-h-[250px] items-center justify-center bg-zinc-900 bg-cover bg-center px-5 py-12 text-center sm:min-h-[330px] sm:pb-16"
            style={{
              backgroundImage:
                'linear-gradient(90deg,rgba(0,0,0,.48),rgba(0,0,0,.16)),url("' +
                cover +
                '")',
            }}
          >
            <div className="mx-auto w-full max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-200">
                {t('proBookingPage.eyebrow')}
              </p>
              <h1 className="mt-3 max-w-2xl break-words text-3xl font-semibold tracking-tight text-white drop-shadow sm:text-5xl">
                {profile.name}
              </h1>
            </div>
          </section>

          <section className="relative z-10 mx-auto -mt-7 w-full max-w-3xl px-4 pb-16 sm:px-6">
            <div
              className={`pro-booking-card overflow-hidden ${pageTheme === 'light' ? 'rounded-sm border-0 bg-white shadow-[0_14px_50px_rgba(0,0,0,.08)]' : 'rounded-3xl border border-white/[0.08] bg-[#111113]/95 shadow-[0_24px_80px_rgba(0,0,0,.32)] backdrop-blur-2xl'}`}
            >
              <header className="border-b border-white/[0.08] px-5 py-7 sm:px-9 sm:py-8">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-300">
                  {t('proBookingPage.onlineBooking')}
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                  {t('proBookingPage.title')}
                </h2>
                <p className="mt-2 text-sm leading-6 text-zinc-400">
                  {t('proBookingPage.subtitle')}
                </p>
              </header>

              <div className="px-5 sm:px-9">
                <h3 className="py-5 text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
                  {t('proBookingPage.services')}
                </h3>
                {services.length > 0 ? (
                  services.map((service, index) => (
                    <article
                      key={service.id}
                      className={`border-t border-white/[0.08] py-5 sm:py-6 ${index === services.length - 1 ? 'border-b' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <h4 className="break-words text-base font-semibold text-zinc-100 sm:text-lg">
                            {service.name}
                          </h4>
                          <p className="mt-1 text-sm text-zinc-400">
                            {t('proBookingPage.duration', {
                              minutes: service.duration,
                            })}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-base font-semibold tabular-nums">
                            {currency.format(service.price)}
                          </p>
                          <button
                            type="button"
                            onClick={() => openBooking(service.id)}
                            className="mt-3 inline-flex min-h-10 items-center justify-center bg-[#171717] px-4 text-xs font-semibold text-white transition hover:bg-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-400"
                          >
                            {t('proBookingPage.choose')}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))
                ) : (
                  <p className="border-y border-white/[0.08] py-8 text-sm text-zinc-400">
                    {t('proBookingPage.noServices')}
                  </p>
                )}
              </div>

              <footer className="px-5 py-6 text-center text-xs text-zinc-500 sm:px-9">
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
                  <Link
                    href="/booking-terms"
                    className="underline underline-offset-4 hover:text-zinc-200"
                  >
                    {locale === 'en'
                      ? 'Booking policy'
                      : 'Política de reservas'}
                  </Link>
                  <Link
                    href="/privacy"
                    className="underline underline-offset-4 hover:text-zinc-200"
                  >
                    {locale === 'en'
                      ? 'Privacy policy'
                      : 'Política de privacidade'}
                  </Link>
                </div>
                <p className="mt-3">
                  {t('proBookingPage.poweredBy')}{' '}
                  <span className="font-semibold tracking-wide text-[#555]">
                    SILENTRA
                  </span>
                </p>
              </footer>
            </div>
          </section>
        </>
      )}

      {agendaHeroLayout ? (
        <div className="mx-auto flex w-full justify-center px-4 pb-8 pt-2">
          <div
            role="group"
            aria-label={
              locale === 'en' ? 'Page appearance' : 'Aparência da página'
            }
            className={`inline-flex items-center gap-0.5 rounded-full border p-0.5 shadow-sm transition-colors ${pageTheme === 'light' ? 'border-black/10 bg-white/80' : 'border-white/10 bg-zinc-900/80'}`}
          >
            <button
              type="button"
              aria-label={
                locale === 'en' ? 'Use light theme' : 'Usar tema claro'
              }
              aria-pressed={pageTheme === 'light'}
              onClick={() => changePageTheme('light')}
              className={`flex size-8 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 ${pageTheme === 'light' ? 'bg-zinc-900 text-white' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
            >
              <svg
                viewBox="0 0 24 24"
                className="size-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
              </svg>
            </button>
            <button
              type="button"
              aria-label={
                locale === 'en' ? 'Use dark theme' : 'Usar tema escuro'
              }
              aria-pressed={pageTheme === 'dark'}
              onClick={() => changePageTheme('dark')}
              className={`flex size-8 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 ${pageTheme === 'dark' ? 'bg-white text-zinc-900' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
            >
              <svg
                viewBox="0 0 24 24"
                className="size-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20.2 15.1A8.5 8.5 0 0 1 8.9 3.8 8.5 8.5 0 1 0 20.2 15.1Z" />
              </svg>
            </button>
          </div>
        </div>
      ) : null}
      <BookingDrawer
        shop={bookingShop}
        isOpen={bookingOpen && embedSessionReady}
        onClose={() => {
          setBookingOpen(false);
          setSelectedServiceId(null);
          setSelectedServiceIds([]);
          setActiveBookingOffer(null);
          setActiveBookingProfessionalId(null);
        }}
        selectedServiceId={selectedServiceId}
        selectedServiceIds={selectedServiceIds}
        selectedDate={activeBookingOffer?.date}
        selectedTime={activeBookingOffer?.time}
        selectedProfessionalId={
          activeBookingOffer?.professionalId ?? activeBookingProfessionalId
        }
        integrationKey={integrationKey}
        integrationToken={integrationToken}
        preselectedLocationId={preselectedLocationId}
        appearance={agendaHeroLayout ? 'agenda' : 'default'}
        colorScheme={agendaHeroLayout ? pageTheme : 'light'}
        hideClosedDays={hideClosedDays}
        requireBirthDate={requireBirthDate}
        cancellationWindowHours={cancellationWindowHours}
        minimumBookingNoticeMinutes={minimumBookingNoticeMinutes}
        onSuccess={() => {
          setBookingOpen(false);
          setActiveBookingOffer(null);
        }}
      />
    </main>
  );
}
