'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import {
  Accessibility,
  Armchair,
  ArrowLeft,
  Baby,
  Calendar,
  Car,
  CheckCircle2,
  Coffee,
  CreditCard,
  Dog,
  DoorOpen,
  GlassWater,
  MapPin,
  Phone,
  Star,
  Toilet,
  Wifi,
  Wind,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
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

type AmenityItem = { label: string; Icon: typeof Wifi };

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

function amenityItems(amenities: BarbershopAmenities): AmenityItem[] {
  return [
    amenities.wifi && { label: 'Wi-Fi', Icon: Wifi },
    amenities.wheelchair_accessible && {
      label: 'Acesso para cadeira de rodas',
      Icon: Accessibility,
    },
    amenities.accessible_entrance && {
      label: 'Entrada acessível',
      Icon: DoorOpen,
    },
    amenities.accessible_toilet && {
      label: 'WC acessível',
      Icon: Accessibility,
    },
    amenities.kids_friendly && { label: 'Adequado para crianças', Icon: Baby },
    amenities.waiting_area && { label: 'Área de espera', Icon: Armchair },
    amenities.restroom && { label: 'Casa de banho', Icon: Toilet },
    amenities.air_conditioning && { label: 'Ar condicionado', Icon: Wind },
    amenities.card_payments && {
      label: 'Pagamento por cartão',
      Icon: CreditCard,
    },
    amenities.walk_ins && { label: 'Atendimento sem marcação', Icon: Calendar },
    amenities.coffee && { label: 'Café', Icon: Coffee },
    amenities.water && { label: 'Água', Icon: GlassWater },
    amenities.pet_friendly && { label: 'Pet friendly', Icon: Dog },
    amenities.appointment_required && {
      label: 'Agendamento obrigatório',
      Icon: Calendar,
    },
  ].filter(Boolean) as AmenityItem[];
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

  return (
    <main className="silentra-page-shell pb-24 text-foreground">
      <section className="relative h-64 overflow-hidden border-b border-white/[0.08] sm:h-80">
        <Image
          src={displayedBannerUrl}
          alt={`Banner da ${shop.name}`}
          fill
          priority
          sizes="100vw"
          onError={() => setBannerImageError(true)}
          className="object-cover opacity-45"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-background via-background/45 to-transparent"
          aria-hidden="true"
        />
        <Link
          href="/barbershops"
          className="absolute left-4 top-4 z-10 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-zinc-950/65 px-3.5 text-sm font-medium text-zinc-200 backdrop-blur-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Voltar
        </Link>
      </section>

      <div className="silentra-page-content pt-0!">
        <section className="relative -mt-16 sm:-mt-24">
          <div className="silentra-surface-raised rounded-3xl p-4 sm:p-6 glassmorphism">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="flex min-w-0 items-end gap-4">
                <div className="relative size-24 shrink-0 overflow-hidden rounded-2xl border-4 border-zinc-950 bg-zinc-900 shadow-2xl sm:size-32">
                  <Image
                    src={displayedAvatarUrl}
                    alt={`Logótipo de ${shop.name}`}
                    fill
                    sizes="128px"
                    onError={() => setAvatarImageError(true)}
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0 pb-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-heading text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
                      {shop.name}
                    </h1>
                    {shop.city && (
                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-zinc-300">
                        {shop.city}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs text-zinc-400 sm:text-sm">
                    <span className="inline-flex items-center gap-1.5">
                      <Star
                        className="size-4 fill-amber-300 text-amber-300"
                        aria-hidden="true"
                      />{' '}
                      {rating.toFixed(1)} ({shop.reviewsCount})
                    </span>
                    {shop.address && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="size-4" aria-hidden="true" />{' '}
                        {shop.address}
                      </span>
                    )}
                    {shop.phone && (
                      <a
                        href={`tel:${shop.phone}`}
                        className="inline-flex items-center gap-1.5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                      >
                        <Phone className="size-4" aria-hidden="true" />{' '}
                        {shop.phone}
                      </a>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {shop.landing_page_url && (
                  <Link
                    href={shop.landing_page_url}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] px-4 text-sm font-semibold text-zinc-100 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  >
                    Ver website
                  </Link>
                )}
                <Button
                  type="button"
                  onClick={() => {
                    setActiveBookingOffer(null);
                    setActiveBookingProfessionalId(null);
                    setSelectedServiceId(null);
                    setBookingOpen(true);
                  }}
                  className="min-h-11 rounded-xl bg-zinc-50 px-5 text-sm font-semibold text-zinc-950 hover:bg-white focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <Calendar className="mr-2 size-4" aria-hidden="true" />
                  Agendar horário
                </Button>
              </div>
            </div>
          </div>
        </section>

        <section
          className="silentra-section-block mt-6 rounded-3xl p-4 sm:p-5 glassmorphism"
          aria-label={
            locale === 'en'
              ? 'Weekly opening hours'
              : 'Horário semanal da barbearia'
          }
        >
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-zinc-100">
              {locale === 'en' ? 'Weekly opening hours' : 'Horário semanal'}
            </h2>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              {locale === 'en'
                ? 'These are the default hours. Individual barbers may have different schedules.'
                : 'Este é o horário geral. Cada barbeiro pode ter um horário individual diferente.'}
            </p>
          </div>
          <div className="grid min-w-0 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {WEEKDAY_KEYS.map((dayKey) => {
              const weekly = normalizeWeeklySchedule(
                shop.weekly_schedule,
                shop,
              );
              const day = weekly[dayKey];
              const labels: Record<WeekdayKey, { pt: string; en: string }> = {
                monday: { pt: 'Segunda-feira', en: 'Monday' },
                tuesday: { pt: 'Terça-feira', en: 'Tuesday' },
                wednesday: { pt: 'Quarta-feira', en: 'Wednesday' },
                thursday: { pt: 'Quinta-feira', en: 'Thursday' },
                friday: { pt: 'Sexta-feira', en: 'Friday' },
                saturday: { pt: 'Sábado', en: 'Saturday' },
                sunday: { pt: 'Domingo', en: 'Sunday' },
              };
              return (
                <div
                  key={dayKey}
                  className="min-w-0 rounded-xl border border-white/[.07] bg-white/[.025] px-3 py-3"
                >
                  <p className="text-xs font-semibold text-zinc-200">
                    {labels[dayKey][locale === 'en' ? 'en' : 'pt']}
                  </p>
                  <p
                    className={`mt-1 text-sm font-semibold ${day.day_off ? 'text-amber-200' : 'text-zinc-100'}`}
                  >
                    {day.day_off
                      ? locale === 'en'
                        ? 'Day off'
                        : 'Folga'
                      : day.work_intervals
                          .map(
                            (item) =>
                              `${formatTime(item.start)}–${formatTime(item.end)}`,
                          )
                          .join(' · ')}
                  </p>
                  {day.break_intervals.length > 0 && (
                    <p className="mt-1 text-[11px] leading-4 text-zinc-500">
                      {locale === 'en' ? 'Breaks: ' : 'Pausas: '}
                      {day.break_intervals
                        .map(
                          (item) =>
                            `${formatTime(item.start)}–${formatTime(item.end)}`,
                        )
                        .join(', ')}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {amenities && (
          <section
            className="silentra-section-block mt-4 rounded-3xl p-5 sm:p-6 glassmorphism"
            aria-labelledby="amenities-heading"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="silentra-eyebrow">Estabelecimento</p>
                <h2
                  id="amenities-heading"
                  className="silentra-page-title !text-2xl sm:!text-3xl"
                >
                  Comodidades e acessibilidade
                </h2>
                <p className="silentra-page-description !mt-2 !text-sm">
                  Informação útil antes da tua visita.
                </p>
              </div>
              {amenities.parking !== 'none' && (
                <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-zinc-300">
                  <Car className="size-4" aria-hidden="true" />
                  {amenities.parking === 'free'
                    ? 'Estacionamento gratuito'
                    : 'Estacionamento pago'}
                </span>
              )}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {amenityItems(amenities).map(({ label, Icon }) => (
                <span
                  key={label}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-xs font-medium text-zinc-200"
                >
                  <Icon
                    className="size-4 text-emerald-300"
                    aria-hidden="true"
                  />
                  {label}
                </span>
              ))}
              {!amenityItems(amenities).length &&
                amenities.parking === 'none' && (
                  <p className="text-sm text-zinc-500">
                    A barbearia ainda não indicou comodidades.
                  </p>
                )}
            </div>
          </section>
        )}

        <section
          className="silentra-section-block mt-4 rounded-3xl p-5 sm:p-6 glassmorphism"
          aria-labelledby="services-heading"
        >
          <p className="silentra-eyebrow">Serviços</p>
          <h2
            id="services-heading"
            className="silentra-page-title !text-2xl sm:!text-3xl"
          >
            Escolhe o que queres marcar
          </h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {shop.services.map((service) => (
              <article
                key={service.id}
                className="rounded-2xl border border-white/[0.08] bg-white/[0.018] p-4 glassmorphim"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-zinc-100">
                      {service.name}
                    </h3>
                    <p className="mt-1 text-xs text-zinc-500">
                      {service.duration} min
                    </p>
                  </div>
                  <span className="font-semibold">
                    €{Number(service.price).toFixed(2)}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setActiveBookingOffer(null);
                    setActiveBookingProfessionalId(null);
                    setSelectedServiceId(service.id);
                    setBookingOpen(true);
                  }}
                  className="mt-4 min-h-10 w-full rounded-xl border border-white/10 bg-white/[0.04] text-xs font-semibold text-zinc-100 focus-visible:ring-2 focus-visible:ring-emerald-400 glassmorphim"
                >
                  Agendar este serviço
                </Button>
              </article>
            ))}
          </div>
        </section>

        <section
          className="silentra-section-block mt-4 rounded-3xl p-5 sm:p-6 glassmorphism"
          aria-labelledby="reviews-heading"
        >
          <p className="silentra-eyebrow">Confiança</p>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2
                id="reviews-heading"
                className="silentra-page-title !text-2xl sm:!text-3xl"
              >
                Avaliações
              </h2>
              <p className="mt-2 text-sm leading-6 text-zinc-400">
                As avaliações ajudam outros clientes a conhecer a experiência
                nesta barbearia.
              </p>
            </div>
            <Link
              href={`/barbershops/${encodeURIComponent(shop.slug)}/review`}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-4 text-sm font-semibold text-zinc-100 transition hover:bg-white/[0.09] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <Star className="size-4 text-amber-300" aria-hidden="true" />
              Deixar avaliação
            </Link>
          </div>
          <p className="mt-3 text-xs leading-5 text-zinc-500">
            Só podes avaliar através da ligação segura enviada por email após um
            atendimento concluído. Não precisas de criar conta.
          </p>
          <div className="mt-5 grid gap-3">
            {shop.reviews.length ? (
              shop.reviews.map((review) => (
                <article
                  key={review.id}
                  className="rounded-2xl border border-white/[0.07] bg-white/[0.014] p-4"
                >
                  <div className="flex items-center justify-between">
                    <strong className="text-sm">{review.client_name}</strong>
                    <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                      <Star
                        className="size-3.5 fill-amber-300 text-amber-300"
                        aria-hidden="true"
                      />
                      {review.rating}/5
                    </span>
                  </div>
                  {review.comment && (
                    <p className="mt-2 text-sm leading-6 text-zinc-400">
                      {review.comment}
                    </p>
                  )}
                </article>
              ))
            ) : (
              <p className="rounded-2xl border border-white/[0.07] bg-white/[0.014] p-4 text-sm text-zinc-500">
                Ainda não existem avaliações para esta barbearia.
              </p>
            )}
          </div>
        </section>

        {loyaltyEnabled && (
          <section className="mt-4 rounded-3xl border border-emerald-400/15 bg-emerald-400/[0.03] p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-emerald-400/10 p-2 text-emerald-300">
                  <CheckCircle2 className="size-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-300">
                    Fidelização
                  </p>
                  <h2 className="mt-1 text-lg font-semibold">
                    Volta. Acumula. Ganha.
                  </h2>
                  <p className="mt-1 text-sm text-zinc-400">
                    Ganha pontos nas tuas visitas e troca-os por recompensas.
                  </p>
                </div>
              </div>
              <Link
                href={`/barbershops/${encodeURIComponent(shop.slug)}/loyalty`}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-300 px-4 text-xs font-bold text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                Ver fidelização
              </Link>
            </div>
          </section>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-zinc-950/90 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-2xl sm:hidden">
        <Button
          type="button"
          onClick={() => {
            setSelectedServiceId(null);
            setBookingOpen(true);
          }}
          className="min-h-12 w-full rounded-xl bg-emerald-300 text-sm font-semibold text-zinc-950 shadow-lg shadow-emerald-950/20 hover:bg-emerald-200"
        >
          <Calendar className="mr-2 size-4" aria-hidden="true" />
          Agendar horário
        </Button>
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
