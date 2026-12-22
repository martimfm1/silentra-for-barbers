'use client';

import Image from 'next/image';
import Link from 'next/link';
import React, { useState, useMemo } from 'react';
import {
  MapPin,
  Clock,
  Star,
  ArrowRight,
  Eye,
  MessageSquareText,
} from 'lucide-react';
import type { ShopCardProps } from '@/types/marketplace/components';
import { useLanguage } from '@/context/LanguageContext';
import type { BarbershopPublicDetails } from '@/app/barbershops/[slug]/services/public-barbershop.service';
import {
  DEFAULT_BARBERSHOP_AVATAR,
  DEFAULT_BARBERSHOP_BANNER,
} from '@/lib/barbershops/default-media';

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(
  /\/$/,
  '',
);

type ExtendedBarbershopDetails = BarbershopPublicDetails & {
  barbershop_id?: string;
  avatar_path?: string;
  cover_path?: string;
  banner_path?: string;
  banner_url?: string;
  reviewsCount?: number;
  reviews?: number;
  hours?: string;
  public_profile_enabled?: boolean | null;
};

function getStorageUrl(
  bucket: 'avatar' | 'banner',
  pathOrUrl?: string | null,
  barbershopId?: string | null,
): string | null {
  if (!SUPABASE_URL) return null;
  if (pathOrUrl) {
    if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://'))
      return pathOrUrl;
    const cleanPath = pathOrUrl.replace(/^\//, '');
    if (cleanPath.startsWith(`${bucket}/`))
      return `${SUPABASE_URL}/storage/v1/object/public/${cleanPath}`;
    return `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${cleanPath}`;
  }
  return barbershopId
    ? `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${barbershopId}/${bucket}.webp`
    : null;
}

const formatDisplayPrice = (
  rawPrice: unknown,
  locale: string,
): string | null => {
  if (rawPrice === null || rawPrice === undefined || rawPrice === '')
    return null;
  const parsed =
    typeof rawPrice === 'number'
      ? rawPrice
      : typeof rawPrice === 'string'
        ? Number.parseFloat(rawPrice.replace(',', '.').replace(/[^0-9.]/g, ''))
        : Number.NaN;
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return new Intl.NumberFormat(locale === 'pt' ? 'pt-PT' : 'en-GB', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
  }).format(parsed);
};

export const ShopCard: React.FC<ShopCardProps> = ({
  shop: rawShop,
  onNavigate,
  onOpenBooking,
}) => {
  const { t, locale } = useLanguage();
  const shop = rawShop as unknown as ExtendedBarbershopDetails | undefined;
  const shopAsMarket = rawShop;
  const [avatarError, setAvatarError] = useState(false);
  const [bannerError, setBannerError] = useState(false);
  const barbershopId = shop?.barbershop_id || null;
  const ratingValue = typeof shop?.rating === 'number' ? shop.rating : 0;
  const totalReviews =
    typeof shop?.reviewsCount === 'number'
      ? shop.reviewsCount
      : Number(shop?.reviews || 0);

  const avatarUrl = useMemo(
    () =>
      shop
        ? getStorageUrl(
            'avatar',
            shop.avatar_url || shop.avatar_path,
            barbershopId,
          )
        : null,
    [shop, barbershopId],
  );
  const bannerUrl = useMemo(
    () =>
      shop
        ? getStorageUrl(
            'banner',
            shop.cover_url ||
              shop.cover_path ||
              shop.banner_path ||
              shop.banner_url,
            barbershopId,
          )
        : null,
    [shop, barbershopId],
  );
  const displayedAvatarUrl =
    avatarError || !avatarUrl ? DEFAULT_BARBERSHOP_AVATAR : avatarUrl;
  const displayedBannerUrl =
    bannerError || !bannerUrl ? DEFAULT_BARBERSHOP_BANNER : bannerUrl;

  if (!shop)
    return (
      <div className="h-72 w-full animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4" />
    );

  const hasRating = ratingValue > 0 && totalReviews > 0;
  const publicPageEnabled = shop.public_profile_enabled !== false;
  const displayPrice = formatDisplayPrice(shop.price, locale);

  return (
    <article className="group relative flex min-w-0 flex-col overflow-hidden rounded-[1.35rem] border border-white/[0.08] bg-gradient-to-b from-zinc-900/90 to-zinc-950/95 shadow-xl shadow-black/20 backdrop-blur-3xl transition duration-300 sm:hover:-translate-y-0.5 sm:hover:border-emerald-300/20 sm:hover:shadow-2xl sm:hover:shadow-black/30">
      <button
        type="button"
        onClick={publicPageEnabled ? () => onNavigate?.(rawShop) : undefined}
        disabled={!publicPageEnabled}
        className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-inset disabled:cursor-default"
        aria-label={
          publicPageEnabled
            ? t('directory.viewDetails', { shop: shop.name })
            : undefined
        }
      >
        <div className="relative h-36 w-full overflow-hidden border-b border-white/[0.07] bg-zinc-900 sm:h-40">
          <Image
            src={displayedBannerUrl}
            alt={`Banner ${shop.name || ''}`}
            fill
            sizes="(max-width: 767px) 100vw, 50vw"
            quality={60}
            loading="lazy"
            onError={() => setBannerError(true)}
            className="object-cover opacity-65 transition duration-300 ease-out group-hover:scale-[1.04] group-hover:opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/40 to-transparent" />
        </div>
        <div className="relative px-4 pb-4 sm:p-5 sm:pt-0">
          <div className="-mt-7 mb-3 flex items-end justify-between gap-2">
            <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-zinc-950 bg-zinc-900 text-zinc-300 shadow-xl sm:h-15 sm:w-15">
              <Image
                src={displayedAvatarUrl}
                alt={t('directory.shopLogo', {
                  shop: shop.name || t('storefront.barbershop'),
                })}
                fill
                sizes="60px"
                quality={65}
                loading="lazy"
                onError={() => setAvatarError(true)}
                className="object-cover"
              />
            </div>
            <div className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-zinc-950/90 px-2.5 py-1 text-xs font-semibold shadow-sm">
              {hasRating ? (
                <>
                  <Star className="h-3.5 w-3.5 fill-white text-white" />
                  <span className="text-white">{ratingValue.toFixed(1)}</span>
                  <span className="text-[10px] font-normal text-zinc-500">
                    ({totalReviews})
                  </span>
                </>
              ) : (
                <span className="text-[10px] text-zinc-400">
                  {locale === 'pt' ? 'Novo' : 'New'}
                </span>
              )}
            </div>
          </div>
          <div className="space-y-2.5">
            <h3 className="truncate text-lg font-bold tracking-tight text-white transition-colors sm:text-xl sm:group-hover:text-emerald-100">
              {shop.name}
            </h3>
            <div className="space-y-1.5 text-xs text-zinc-400">
              {(shop.address || shop.city) && (
                <div className="flex min-w-0 items-start gap-1.5">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500" />
                  <span className="line-clamp-2">
                    {shop.address
                      ? `${shop.address}${shop.city ? `, ${shop.city}` : ''}`
                      : shop.city}
                  </span>
                </div>
              )}
              {shopAsMarket.distanceKm > 0 && (
                <div className="flex items-center gap-1.5 text-emerald-300">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {t('directory.distance', {
                      distance: new Intl.NumberFormat(
                        locale === 'pt' ? 'pt-PT' : 'en-GB',
                        { maximumFractionDigits: 1 },
                      ).format(shopAsMarket.distanceKm),
                    })}
                  </span>
                </div>
              )}
              {shop.hours && (
                <div className="flex min-w-0 items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                  <span className="truncate">{shop.hours}</span>
                </div>
              )}
            </div>
            {shop.tags && shop.tags.length > 0 && (
              <div className="flex gap-1.5 overflow-x-auto pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {shop.tags.slice(0, 3).map((tag) => (
                  <span
                    key={tag}
                    className="max-w-[8rem] shrink-0 truncate rounded-md border border-white/10 bg-white/[0.05] px-2 py-1 text-[10px] text-zinc-300"
                  >
                    #{tag}
                  </span>
                ))}
                {shop.tags.length > 3 && (
                  <span className="shrink-0 rounded-md border border-white/10 bg-white/[0.02] px-1.5 py-1 text-[10px] text-zinc-500">
                    +{shop.tags.length - 3}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </button>
      <div className="mt-auto grid grid-cols-1 gap-3 border-t border-white/[0.07] bg-black/20 p-3.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-4">
        <div className="min-w-0">
          {displayPrice ? (
            <>
              <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                {locale === 'pt' ? 'A partir de' : 'From'}
              </span>
              <span className="text-base font-extrabold text-white sm:text-lg">
                {displayPrice}
              </span>
            </>
          ) : (
            <span className="text-xs font-medium text-zinc-500">
              {locale === 'pt' ? 'Consultar preços' : 'Prices on request'}
            </span>
          )}
        </div>
        <div
          className={
            publicPageEnabled
              ? 'grid grid-cols-2 gap-2 sm:flex sm:shrink-0'
              : 'grid grid-cols-1 gap-2 sm:flex sm:shrink-0'
          }
        >
          {publicPageEnabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onNavigate?.(rawShop);
              }}
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs font-semibold text-zinc-200 transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 sm:w-auto"
            >
              <Eye className="h-3.5 w-3.5 text-zinc-400" />
              <span>{locale === 'pt' ? 'Detalhes' : 'Details'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenBooking?.(rawShop);
            }}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 text-xs font-bold text-zinc-950 transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 sm:w-auto"
          >
            <span>{locale === 'pt' ? 'Agendar' : 'Book'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <Link
          href={`/barbershops/${encodeURIComponent(shop.slug)}/reviews`}
          onClick={(event) => event.stopPropagation()}
          className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-3 text-xs font-semibold text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 sm:col-span-2"
        >
          <MessageSquareText
            className="size-3.5 text-emerald-300"
            aria-hidden="true"
          />
          {t('directory.viewReviews', { count: totalReviews })}
        </Link>
      </div>
    </article>
  );
};
