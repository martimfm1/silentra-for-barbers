'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useState, type CSSProperties } from 'react';

import { useLanguage } from '@/context/LanguageContext';
import { DEFAULT_BARBERSHOP_BANNER } from '@/lib/barbershops/default-media';
import type { PublicProfileRecord } from '@/lib/barbershops/public-profile';
import type { MarketplaceShop } from '@/types/marketplace/shops';
import {
  PlatformMoonIcon,
  PlatformSunIcon,
} from '@/components/ui/platform-icons';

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

/** The customer picks light or dark; both keep the same layout and contrast. */
const BOOKING_THEME = {
  light: {
    '--pb-canvas': '#FFFFFF',
    '--pb-text': '#101010',
    '--pb-muted': '#5C5C5C',
    '--pb-line': '#D4D4D4',
    '--pb-action': '#101010',
    '--pb-action-text': '#FFFFFF',
  },
  dark: {
    '--pb-canvas': '#101010',
    '--pb-text': '#F5F5F5',
    '--pb-muted': '#A3A3A3',
    '--pb-line': '#333333',
    '--pb-action': '#36E6A0',
    '--pb-action-text': '#101010',
  },
} as const;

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
            className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center px-6"
            role="status"
            aria-live="polite"
          >
            <h1 className="text-3xl font-semibold tracking-[-0.04em]">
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
          <div className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center px-6">
            <p className="text-sm text-muted-foreground">
              {locale === 'en'
                ? 'The booking panel is closed.'
                : 'O painel de marcações está fechado.'}
            </p>
            <button
              type="button"
              className="mt-4 rounded-md bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground"
              onClick={() => setBookingOpen(true)}
            >
              {locale === 'en' ? 'Open booking' : 'Abrir marcação'}
            </button>
          </div>
        ) : null}
      </main>
    );
  }

  const theme = agendaHeroLayout ? pageTheme : 'dark';
  const isEnglish = locale === 'en';
  const themeButton = (active: boolean) =>
    `flex size-11 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--pb-text)] ${
      active
        ? 'bg-[var(--pb-text)] text-[var(--pb-canvas)]'
        : 'text-[var(--pb-muted)] hover:text-[var(--pb-text)]'
    }`;
  const footerLink =
    'inline-flex min-h-11 items-center rounded-sm underline decoration-[var(--pb-line)] underline-offset-4 outline-none transition-colors hover:text-[var(--pb-text)] focus-visible:ring-2 focus-visible:ring-[var(--pb-text)]';

  return (
    <main
      data-pro-booking-theme={theme}
      style={{ ...BOOKING_THEME[theme], colorScheme: theme } as CSSProperties}
      className="relative isolate min-h-dvh overflow-x-clip bg-[var(--pb-canvas)] text-[var(--pb-text)] antialiased"
    >
      {/* The shop's own photo: behind the name on a phone, behind everything on a wide screen. */}
      <div
        className="absolute inset-x-0 top-0 -z-10 h-[21rem] bg-[#191919] sm:h-[26rem] lg:h-full"
        aria-hidden="true"
      >
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: 'url("' + cover + '")' }}
        />
        <div className="absolute inset-0 bg-[rgba(0,0,0,.62)]" />
      </div>

      <div className="mx-auto grid w-full max-w-[90rem] lg:min-h-dvh lg:grid-cols-[minmax(0,.9fr)_minmax(30rem,1.1fr)] lg:items-center lg:gap-16 lg:px-10 lg:py-10">
        <header className="flex h-[19rem] flex-col justify-end px-5 pb-12 text-white sm:h-[24rem] sm:px-8 lg:h-auto lg:p-0">
          <h1 className="text-balance break-words text-[clamp(2.5rem,7vw,6rem)] font-semibold leading-[1] tracking-[-0.055em]">
            {profile.name}
          </h1>
          <p className="mt-5 max-w-lg text-lg leading-relaxed text-[#DADADA]">
            {isEnglish
              ? 'Choose your service and book the time that works for you.'
              : 'Escolhe o serviço e reserva o horário que te convém.'}
          </p>
        </header>

        <section
          aria-labelledby="agenda-service-heading"
          className="min-w-0 rounded-t-3xl bg-[var(--pb-canvas)] px-5 pb-8 pt-8 sm:px-8 lg:rounded-3xl lg:p-10"
        >
          <h2
            id="agenda-service-heading"
            className="text-[1.75rem] font-semibold leading-tight tracking-[-0.045em] sm:text-4xl"
          >
            {isEnglish ? 'Choose your service' : 'Escolhe o teu serviço'}
          </h2>

          {services.length > 0 ? (
            <ul
              className="mt-6 divide-y divide-[var(--pb-line)] border-y border-[var(--pb-line)]"
              aria-label={t('proBookingPage.services')}
            >
              {services.map((service) => (
                <li
                  key={service.id}
                  className="flex items-center justify-between gap-5 py-5"
                >
                  <div className="min-w-0 flex-1">
                    <h3 className="break-words text-lg font-semibold leading-snug tracking-[-0.025em] sm:text-xl">
                      {service.name}
                    </h3>
                    <p className="mt-0.5 text-base tabular-nums text-[var(--pb-muted)]">
                      {currency.format(service.price)},{' '}
                      {t('proBookingPage.duration', {
                        minutes: service.duration,
                      })}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openBooking(service.id)}
                    aria-label={`${t('proBookingPage.choose')}: ${service.name}`}
                    className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] bg-[var(--pb-action)] px-5 text-base font-semibold text-[var(--pb-action-text)] outline-none transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-[var(--pb-text)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--pb-canvas)]"
                  >
                    {t('proBookingPage.choose')}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 border-t border-[var(--pb-line)] pt-6 text-base text-[var(--pb-muted)]">
              {t('proBookingPage.noServices')}
            </p>
          )}

          <footer className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-[var(--pb-muted)]">
            <Link href="/booking-terms" className={footerLink}>
              {isEnglish ? 'Booking policy' : 'Política de reservas'}
            </Link>
            <Link href="/privacy" className={footerLink}>
              {isEnglish ? 'Privacy policy' : 'Política de privacidade'}
            </Link>
            <Link href="/" className={footerLink}>
              {t('proBookingPage.poweredBy')} Silentra
            </Link>
            {agendaHeroLayout ? (
              <div
                role="group"
                aria-label={
                  isEnglish ? 'Page appearance' : 'Aparência da página'
                }
                className="-mr-1 ml-auto flex items-center"
              >
                <button
                  type="button"
                  aria-label={isEnglish ? 'Use light theme' : 'Usar tema claro'}
                  aria-pressed={pageTheme === 'light'}
                  onClick={() => changePageTheme('light')}
                  className={themeButton(pageTheme === 'light')}
                >
                  <PlatformSunIcon className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={isEnglish ? 'Use dark theme' : 'Usar tema escuro'}
                  aria-pressed={pageTheme === 'dark'}
                  onClick={() => changePageTheme('dark')}
                  className={themeButton(pageTheme === 'dark')}
                >
                  <PlatformMoonIcon className="size-4" />
                </button>
              </div>
            ) : null}
          </footer>
        </section>
      </div>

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
