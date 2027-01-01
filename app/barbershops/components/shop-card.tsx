'use client';

import Image from 'next/image';
import Link from 'next/link';
import React, { useState, useMemo } from 'react';
import { Star } from 'lucide-react';
import { publicLink, publicPrimary } from '@/components/marketing/public-ui';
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
      <div className="aspect-[16/10] w-full animate-pulse rounded-2xl bg-[#191919]" />
    );

  const hasRating = ratingValue > 0 && totalReviews > 0;
  const publicPageEnabled = shop.public_profile_enabled !== false;
  const displayPrice = formatDisplayPrice(shop.price, locale);

  const address = [shop.address, shop.city].filter(Boolean).join(', ');
  const facts = [
    shopAsMarket.distanceKm > 0
      ? t('directory.distance', {
          distance: new Intl.NumberFormat(locale === 'pt' ? 'pt-PT' : 'en-GB', {
            maximumFractionDigits: 1,
          }).format(shopAsMarket.distanceKm),
        })
      : null,
    shop.hours || null,
  ].filter((fact): fact is string => Boolean(fact));

  return (
    <article className="group flex min-w-0 flex-col">
      <button
        type="button"
        onClick={publicPageEnabled ? () => onNavigate?.(rawShop) : undefined}
        disabled={!publicPageEnabled}
        className="block w-full rounded-2xl text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-4 focus-visible:ring-offset-[var(--bg-canvas)] disabled:cursor-default"
        aria-label={
          publicPageEnabled
            ? t('directory.viewDetails', { shop: shop.name })
            : undefined
        }
      >
        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-[#191919]">
          <Image
            src={displayedBannerUrl}
            alt=""
            fill
            sizes="(max-width: 767px) 100vw, (max-width: 1279px) 50vw, 33vw"
            quality={60}
            loading="lazy"
            onError={() => setBannerError(true)}
            className="object-cover transition-opacity duration-200 group-hover:opacity-85 motion-reduce:transition-none"
          />
        </div>
        <div className="mt-5 flex items-center gap-4">
          <div className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-[#202020]">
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
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-xl font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
              {shop.name}
            </h3>
            {address ? (
              <p className="mt-0.5 truncate text-sm text-[var(--text-secondary)]">
                {address}
              </p>
            ) : null}
          </div>
        </div>
        {facts.length > 0 || (shop.tags?.length ?? 0) > 0 ? (
          <div className="mt-4 space-y-1 text-sm leading-relaxed text-[var(--text-secondary)]">
            {facts.map((fact) => (
              <p key={fact} className="truncate">
                {fact}
              </p>
            ))}
            {shop.tags?.length ? (
              <p className="truncate">
                {shop.tags.slice(0, 3).join(', ')}
                {shop.tags.length > 3 ? ` +${shop.tags.length - 3}` : ''}
              </p>
            ) : null}
          </div>
        ) : null}
      </button>

      <div className="mt-auto pt-5">
        <div className="flex items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-5">
          <p className="min-w-0 text-sm text-[var(--text-secondary)]">
            {displayPrice ? (
              <>
                {locale === 'pt' ? 'A partir de' : 'From'}
                <span className="block text-xl font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
                  {displayPrice}
                </span>
              </>
            ) : locale === 'pt' ? (
              'Consultar preços'
            ) : (
              'Prices on request'
            )}
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenBooking?.(rawShop);
            }}
            className={`${publicPrimary} shrink-0`}
          >
            {locale === 'pt' ? 'Agendar' : 'Book'}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-6 text-sm">
          {publicPageEnabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onNavigate?.(rawShop);
              }}
              className={`${publicLink} min-h-11`}
            >
              {locale === 'pt' ? 'Detalhes' : 'Details'}
            </button>
          )}
          <Link
            href={`/barbershops/${encodeURIComponent(shop.slug)}/reviews`}
            onClick={(event) => event.stopPropagation()}
            className={`${publicLink} inline-flex min-h-11 items-center gap-1.5`}
          >
            {hasRating ? (
              <>
                <Star className="size-3.5 fill-current" aria-hidden="true" />
                <span className="tabular-nums">
                  {ratingValue.toLocaleString(
                    locale === 'pt' ? 'pt-PT' : 'en-GB',
                    { minimumFractionDigits: 1, maximumFractionDigits: 1 },
                  )}
                </span>
              </>
            ) : null}
            <span>{t('directory.viewReviews', { count: totalReviews })}</span>
          </Link>
        </div>
      </div>
    </article>
  );
};
