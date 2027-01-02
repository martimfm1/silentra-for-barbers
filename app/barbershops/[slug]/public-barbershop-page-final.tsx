'use client';

import { formatDecimal } from '@/lib/format-decimal';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { Star } from 'lucide-react';
import {
  LightPanel,
  RuledSection,
  publicDark,
  publicH2,
  publicLink,
  publicOutline,
  publicPrimary,
} from '@/components/marketing/public-ui';
import { useLanguage } from '@/context/LanguageContext';
import type { BarbershopAmenities } from '@/lib/barbershops/amenities';
import type { BarbershopPublicDetails } from './services/public-barbershop.service';
import {
  normalizeWeeklySchedule,
  WEEKDAY_KEYS,
  type WeekdayKey,
} from '@/lib/scheduling/weekly-schedule';
import {
  DEFAULT_BARBERSHOP_AVATAR,
  DEFAULT_BARBERSHOP_BANNER,
} from '@/lib/barbershops/default-media';

const BookingDrawer = dynamic(
  () =>
    import('../components/booking-drawer').then(
      (module) => module.BookingDrawer,
    ),
  { ssr: false },
);
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(
  /\/$/,
  '',
);

type PublicData = BarbershopPublicDetails & { amenities?: BarbershopAmenities };

const DAY_LABELS: Record<WeekdayKey, { pt: string; en: string }> = {
  monday: { pt: 'Segunda-feira', en: 'Monday' },
  tuesday: { pt: 'Terça-feira', en: 'Tuesday' },
  wednesday: { pt: 'Quarta-feira', en: 'Wednesday' },
  thursday: { pt: 'Quinta-feira', en: 'Thursday' },
  friday: { pt: 'Sexta-feira', en: 'Friday' },
  saturday: { pt: 'Sábado', en: 'Saturday' },
  sunday: { pt: 'Domingo', en: 'Sunday' },
};

function formatPrice(value: number | string, locale: string) {
  return new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    style: 'currency',
    currency: 'EUR',
  }).format(Number(value) || 0);
}

function storageUrl(
  bucket: 'avatar' | 'banner',
  value: string | null | undefined,
  entityId: string | null | undefined,
) {
  if (!SUPABASE_URL) return null;
  if (value) {
    if (/^https?:\/\//.test(value)) return value;
    const clean = value.replace(/^\//, '');
    return clean.startsWith(`${bucket}/`)
      ? `${SUPABASE_URL}/storage/v1/object/public/${clean}`
      : `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${clean}`;
  }
  return entityId
    ? `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${entityId}/${bucket}.webp`
    : null;
}

function formatTime(value?: string | null) {
  return value ? value.slice(0, 5) : '--:--';
}

function amenityItems(amenities: BarbershopAmenities): string[] {
  const items: Array<string | false> = [
    amenities.wifi && 'Wi-Fi',
    amenities.wheelchair_accessible && 'Acesso para cadeira de rodas',
    amenities.accessible_entrance && 'Entrada acessível',
    amenities.accessible_toilet && 'WC acessível',
    amenities.kids_friendly && 'Adequado para crianças',
    amenities.waiting_area && 'Área de espera',
    amenities.restroom && 'Casa de banho',
    amenities.air_conditioning && 'Ar condicionado',
    amenities.card_payments && 'Pagamento por cartão',
    amenities.walk_ins && 'Atendimento sem marcação',
    amenities.coffee && 'Café',
    amenities.water && 'Água',
    amenities.pet_friendly && 'Aceita animais',
    amenities.appointment_required && 'Agendamento obrigatório',
    amenities.parking === 'free' && 'Estacionamento gratuito',
    amenities.parking !== 'none' &&
      amenities.parking !== 'free' &&
      'Estacionamento pago',
  ];
  return items.filter((item): item is string => Boolean(item));
}

export default function BarbershopPublicPageFinal({
  initialData,
  loyaltyEnabled = false,
  bookingOffer = null,
  bookingDefaults = null,
}: {
  slug: string;
  loyaltyEnabled?: boolean;
  initialData: BarbershopPublicDetails;
  bookingOffer?: {
    serviceId: string;
    date: string;
    time: string;
    professionalId: string | null;
  } | null;
  bookingDefaults?: {
    serviceId: string;
    professionalId: string | null;
  } | null;
}) {
  const shop = initialData as PublicData;
  const { locale } = useLanguage();
  const [activeBookingOffer, setActiveBookingOffer] = useState(bookingOffer);
  const [activeBookingProfessionalId, setActiveBookingProfessionalId] =
    useState<string | null>(bookingDefaults?.professionalId ?? null);
  const [bookingOpen, setBookingOpen] = useState(
    Boolean(bookingOffer || bookingDefaults),
  );
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(
    bookingOffer?.serviceId ?? bookingDefaults?.serviceId ?? null,
  );
  const [avatarImageError, setAvatarImageError] = useState(false);
  const [bannerImageError, setBannerImageError] = useState(false);

  const targetId = shop.barbershop_id || shop.id;
  const avatarUrl = storageUrl('avatar', shop.avatar_url, targetId);
  const bannerUrl = storageUrl('banner', shop.cover_url, targetId);
  const displayedAvatarUrl =
    avatarImageError || !avatarUrl ? DEFAULT_BARBERSHOP_AVATAR : avatarUrl;
  const displayedBannerUrl =
    bannerImageError || !bannerUrl ? DEFAULT_BARBERSHOP_BANNER : bannerUrl;
  const amenities = shop.amenities;
  const rating = Number(shop.rating ?? 0);

  const bookingShop = {
    id: shop.id,
    barbershop_id: targetId,
    plan: shop.plan,
    name: shop.name,
    slug: shop.slug,
    city: shop.city || '',
    address: shop.address || '',
    price: String(shop.price ?? 0),
    rating,
    reviewsCount: shop.reviewsCount,
    opening_time: shop.opening_time || '',
    closing_time: shop.closing_time || '',
    hours: `${formatTime(shop.opening_time)} - ${formatTime(shop.closing_time)}`,
    distanceKm: 0,
    reviews: String(shop.reviewsCount),
    nextSlot: '',
    tags: shop.tags || [],
  };

  const openBooking = (serviceId: string | null = null) => {
    setActiveBookingOffer(null);
    setActiveBookingProfessionalId(null);
    setSelectedServiceId(serviceId);
    setBookingOpen(true);
  };
  const isEnglish = locale === 'en';
  const weekly = normalizeWeeklySchedule(shop.weekly_schedule, shop);
  const address = [shop.address, shop.city].filter(Boolean).join(', ');

  return (
    <main className="min-h-dvh overflow-x-clip bg-[var(--bg-canvas)] pb-28 text-[var(--text-primary)] antialiased sm:pb-20">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 pt-5 sm:px-6 lg:px-8">
        <Link
          href="/barbershops"
          className={`${publicLink} inline-flex min-h-11 items-center`}
        >
          Voltar às barbearias
        </Link>
        {shop.landing_page_url && (
          <Link
            href={shop.landing_page_url}
            className={`${publicLink} inline-flex min-h-11 items-center`}
          >
            Ver website
          </Link>
        )}
      </div>

      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="relative mt-4 h-56 overflow-hidden rounded-3xl bg-[#191919] sm:h-80 lg:h-[26rem]">
          <Image
            src={displayedBannerUrl}
            alt={`Banner da ${shop.name}`}
            fill
            priority
            sizes="(max-width: 1280px) 100vw, 1280px"
            onError={() => setBannerImageError(true)}
            className="object-cover"
          />
        </div>

        <header className="mt-8 grid gap-8 lg:mt-10 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="min-w-0">
            <div className="flex items-center gap-4 sm:gap-6">
              <div className="relative size-16 shrink-0 overflow-hidden rounded-2xl bg-[#202020] sm:size-24">
                <Image
                  src={displayedAvatarUrl}
                  alt={`Logótipo de ${shop.name}`}
                  fill
                  sizes="96px"
                  onError={() => setAvatarImageError(true)}
                  className="object-cover"
                />
              </div>
              <h1 className="min-w-0 text-balance text-[clamp(2rem,6vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.055em] [overflow-wrap:anywhere]">
                {shop.name}
              </h1>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-1 text-base text-[var(--text-secondary)]">
              {address && <span>{address}</span>}
              {shop.phone && (
                <a
                  href={`tel:${shop.phone}`}
                  className={`${publicLink} inline-flex min-h-11 items-center`}
                >
                  {shop.phone}
                </a>
              )}
              {shop.reviewsCount > 0 && (
                <a
                  href="#avaliacoes"
                  className={`${publicLink} inline-flex min-h-11 items-center gap-1.5`}
                >
                  <Star className="size-4 fill-current" aria-hidden="true" />
                  {formatDecimal(rating, locale, 1)} ({shop.reviewsCount})
                </a>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => openBooking()}
            className={`${publicPrimary} hidden min-h-14 px-7 sm:inline-flex lg:mb-1`}
          >
            Agendar horário
          </button>
        </header>

        <LightPanel className="mt-10 sm:mt-14">
          <div className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:gap-16">
            <h2 id="services-heading" className={publicH2}>
              Serviços e preços
            </h2>
            {shop.services.length ? (
              <ul className="-my-5 divide-y divide-[#D4D4D4]">
                {shop.services.map((service) => (
                  <li
                    key={service.id}
                    className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-3 py-5 sm:grid-cols-[1fr_auto_auto]"
                  >
                    <div className="min-w-0">
                      <h3 className="text-xl font-semibold tracking-[-0.03em]">
                        {service.name}
                      </h3>
                      <p className="mt-0.5 text-base text-[#5C5C5C]">
                        {service.duration} min
                      </p>
                    </div>
                    <p className="text-2xl font-semibold tabular-nums tracking-[-0.04em]">
                      {formatPrice(service.price, locale)}
                    </p>
                    <button
                      type="button"
                      onClick={() => openBooking(service.id)}
                      aria-label={`Agendar este serviço: ${service.name}`}
                      className={`${publicDark} col-span-2 sm:col-span-1`}
                    >
                      Agendar
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-base text-[#5C5C5C]">
                Esta barbearia ainda não publicou serviços.
              </p>
            )}
          </div>
        </LightPanel>

        <div className="mt-12 sm:mt-20">
          <RuledSection
            title={isEnglish ? 'Weekly opening hours' : 'Horário semanal'}
            intro={
              isEnglish
                ? 'These are the default hours. Individual barbers may have different schedules.'
                : 'Este é o horário geral. Cada barbeiro pode ter um horário individual diferente.'
            }
            className="border-t-0 !pt-0"
          >
            <dl
              className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]"
              aria-label={
                isEnglish
                  ? 'Weekly opening hours'
                  : 'Horário semanal da barbearia'
              }
            >
              {WEEKDAY_KEYS.map((dayKey) => {
                const day = weekly[dayKey];
                return (
                  <div
                    key={dayKey}
                    className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-4"
                  >
                    <dt className="text-base text-[var(--text-secondary)]">
                      {DAY_LABELS[dayKey][isEnglish ? 'en' : 'pt']}
                    </dt>
                    <dd className="text-right">
                      <span
                        className={`text-lg font-semibold tabular-nums tracking-[-0.02em] ${day.day_off ? 'text-[var(--text-secondary)]' : ''}`}
                      >
                        {day.day_off
                          ? isEnglish
                            ? 'Day off'
                            : 'Folga'
                          : day.work_intervals
                              .map(
                                (item) =>
                                  `${formatTime(item.start)}–${formatTime(item.end)}`,
                              )
                              .join(' e ')}
                      </span>
                      {day.break_intervals.length > 0 && (
                        <span className="block text-sm text-[var(--text-secondary)]">
                          {isEnglish ? 'Breaks: ' : 'Pausas: '}
                          {day.break_intervals
                            .map(
                              (item) =>
                                `${formatTime(item.start)}–${formatTime(item.end)}`,
                            )
                            .join(', ')}
                        </span>
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </RuledSection>

          {amenities && (
            <RuledSection
              title="Comodidades e acessibilidade"
              intro="Informação útil antes da tua visita."
            >
              {amenityItems(amenities).length ? (
                <ul className="grid gap-x-10 sm:grid-cols-2">
                  {amenityItems(amenities).map((label) => (
                    <li
                      key={label}
                      className="border-b border-[var(--border-subtle)] py-4 text-lg font-medium tracking-[-0.02em]"
                    >
                      {label}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-base text-[var(--text-secondary)]">
                  A barbearia ainda não indicou comodidades.
                </p>
              )}
            </RuledSection>
          )}

          <RuledSection
            id="avaliacoes"
            title="Avaliações"
            intro="Só quem já foi atendido pode avaliar, através da ligação segura enviada por email. Não é preciso criar conta. A barbearia pode ocultar avaliações; as ocultadas não contam para a média."
          >
            {shop.reviews.length ? (
              <ul className="-mt-6 divide-y divide-[var(--border-subtle)]">
                {shop.reviews.map((review) => (
                  <li key={review.id} className="py-6">
                    <div className="flex items-baseline justify-between gap-4">
                      <strong className="text-lg font-semibold tracking-[-0.02em]">
                        {review.client_name}
                      </strong>
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-base font-medium tabular-nums">
                        <Star
                          className="size-4 fill-current"
                          aria-hidden="true"
                        />
                        {review.rating}/5
                      </span>
                    </div>
                    {review.comment && (
                      <p className="mt-2 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
                        {review.comment}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-base text-[var(--text-secondary)]">
                Ainda não existem avaliações para esta barbearia.
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link
                href={`/barbershops/${encodeURIComponent(shop.slug)}/review`}
                className={publicOutline}
              >
                Deixar avaliação
              </Link>
              {shop.reviews.length > 0 && (
                <Link
                  href={`/barbershops/${encodeURIComponent(shop.slug)}/reviews`}
                  className={`${publicLink} inline-flex min-h-11 items-center`}
                >
                  Ver todas as avaliações
                </Link>
              )}
            </div>
          </RuledSection>

          {loyaltyEnabled && (
            <RuledSection title="Fidelização">
              <p className="max-w-xl text-lg leading-relaxed text-[var(--text-secondary)]">
                Ganha pontos nas tuas visitas e troca-os por recompensas.
              </p>
              <Link
                href={`/barbershops/${encodeURIComponent(shop.slug)}/loyalty`}
                className={`${publicOutline} mt-6`}
              >
                Ver fidelização
              </Link>
            </RuledSection>
          )}
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#101010] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:hidden">
        <button
          type="button"
          onClick={() => {
            setSelectedServiceId(null);
            setBookingOpen(true);
          }}
          className={`${publicPrimary} w-full`}
        >
          Agendar horário
        </button>
      </div>

      <BookingDrawer
        shop={bookingShop}
        isOpen={bookingOpen}
        onClose={() => {
          setBookingOpen(false);
          setSelectedServiceId(null);
          setActiveBookingOffer(null);
          setActiveBookingProfessionalId(null);
        }}
        selectedServiceId={selectedServiceId}
        selectedDate={activeBookingOffer?.date}
        selectedTime={activeBookingOffer?.time}
        selectedProfessionalId={
          activeBookingOffer?.professionalId ?? activeBookingProfessionalId
        }
        requireBirthDate={shop.require_birth_date !== false}
        cancellationWindowHours={shop.time_limit_cancellation_hours ?? 24}
        minimumBookingNoticeMinutes={shop.minimum_booking_notice_minutes ?? 0}
      />
    </main>
  );
}
