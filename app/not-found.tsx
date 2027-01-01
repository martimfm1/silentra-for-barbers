'use client';

import Link from 'next/link';
import { BarberIcon } from '@/components/BarberIcon';
import { publicOutline, publicPrimary } from '@/components/marketing/public-ui';
import { useLanguage } from '@/context/LanguageContext';

export default function NotFound() {
  const { t } = useLanguage();

  return (
    <main className="flex min-h-svh flex-col bg-[#101010] px-4 py-6 text-[#F5F5F5] sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2.5 self-start rounded-md text-base font-semibold tracking-[-0.02em] outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <BarberIcon className="size-6" aria-hidden="true" />
          Silentra for Barbers
        </Link>

        <section className="my-auto py-16">
          <h1 className="text-balance text-[clamp(3rem,11vw,8rem)] font-semibold leading-[0.95] tracking-[-0.06em]">
            {t('notFound.titleLead')} {t('notFound.titleAccent')}
          </h1>
          <p className="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-[var(--text-secondary)] sm:text-xl">
            {t('notFound.description')}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/" className={publicPrimary}>
              {t('notFound.backHome')}
            </Link>
            <Link href="/barbershops" className={publicOutline}>
              {t('notFound.explore')}
            </Link>
          </div>
        </section>

        <p className="border-t border-[var(--border-subtle)] pt-5 text-sm text-[var(--text-secondary)]">
          {t('notFound.status')}
        </p>
      </div>
    </main>
  );
}
