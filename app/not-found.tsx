'use client';

import Image from 'next/image';
import Link from 'next/link';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ArrowUpRight, Scissors } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

export default function NotFound() {
  const { t } = useLanguage();
  const reducedMotion = useReducedMotion() ?? false;

  return (
    <main className="relative isolate flex min-h-svh w-full flex-col overflow-hidden bg-[#080b09] px-5 pb-6 pt-6 text-white sm:px-8 sm:pt-8 lg:px-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute left-[62%] top-[43%] h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-500/[0.09] blur-[120px] sm:h-[48rem] sm:w-[48rem]" />
        <div className="absolute -left-48 bottom-[-18rem] h-[34rem] w-[34rem] rounded-full bg-emerald-950/60 blur-[110px]" />
        <div className="absolute -right-48 -top-56 h-[32rem] w-[32rem] rounded-full bg-teal-300/[0.05] blur-[110px]" />
        <div
          className="absolute inset-0 opacity-[0.14]"
          style={{
            backgroundImage:
              'radial-gradient(rgba(167,243,208,.42) 0.7px, transparent 0.7px)',
            backgroundSize: '28px 28px',
            maskImage:
              'radial-gradient(ellipse at 58% 48%, black 0%, transparent 76%)',
          }}
        />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-200/30 to-transparent" />
      </div>

      <header className="relative z-10 mx-auto flex w-full max-w-[1360px] items-center justify-between">
        <Link
          href="/"
          aria-label="Silentra for Barbers — página inicial"
          className="inline-flex items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-4 focus-visible:ring-offset-[#080b09]"
        >
          <Image
            src="/logo.png"
            alt="Silentra"
            width={176}
            height={48}
            priority
            className="h-7 w-auto max-w-[150px] object-contain sm:h-8"
          />
          <span className="hidden border-l border-white/10 pl-3 text-[9px] font-semibold uppercase tracking-[0.28em] text-zinc-500 sm:inline">
            for barbers
          </span>
        </Link>

        <span className="hidden font-mono text-[10px] uppercase tracking-[0.24em] text-zinc-500 sm:inline">
          you think. we do.
        </span>
        <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-[9px] font-semibold uppercase tracking-[0.2em] text-zinc-300 sm:hidden">
          <span className="size-1.5 rounded-full bg-emerald-300 shadow-[0_0_12px_rgba(52,211,153,.8)]" />
          Silentra
        </span>
      </header>

      <section className="mx-auto grid w-full max-w-[1360px] flex-1 items-center gap-8 py-10 md:grid-cols-[1fr_1fr] md:gap-4 lg:py-12">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10 order-1 mx-auto w-full max-w-[610px] text-center md:mx-0 md:text-left"
        >
          <div className="mb-6 inline-flex items-center gap-2.5 rounded-full border border-emerald-200/15 bg-emerald-300/[0.06] px-3.5 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,.05)]">
            <span className="size-1.5 rounded-full bg-emerald-300 shadow-[0_0_12px_rgba(52,211,153,.9)]" />
            <span className="text-[9px] font-semibold uppercase tracking-[0.22em] text-emerald-100 sm:text-[10px]">
              {t('notFound.status')}
            </span>
          </div>

          <h1 className="text-balance text-[clamp(3.2rem,7vw,6.6rem)] font-semibold leading-[0.94] tracking-[-0.075em]">
            <span className="block text-white">{t('notFound.titleLead')}</span>
            <span className="mt-2 block text-emerald-300">
              {t('notFound.titleAccent')}
            </span>
          </h1>

          <p className="mx-auto mt-7 max-w-[440px] text-pretty text-sm leading-7 text-zinc-400 sm:text-base sm:leading-8 md:mx-0">
            {t('notFound.description')}
          </p>

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row md:justify-start">
            <Link
              href="/"
              className="group inline-flex min-h-12 items-center justify-center gap-3 rounded-xl bg-gradient-to-br from-emerald-200 via-emerald-300 to-emerald-500 px-5 py-3 text-sm font-semibold text-[#06251a] shadow-[0_12px_36px_rgba(16,185,129,.2),inset_0_1px_0_rgba(255,255,255,.65)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_44px_rgba(16,185,129,.28)] active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-100 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080b09]"
            >
              {t('notFound.backHome')}
              <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
            <Link
              href="/barbershops"
              className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-5 py-3 text-sm font-medium text-zinc-200 transition duration-300 hover:-translate-y-0.5 hover:border-emerald-200/30 hover:bg-emerald-200/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200"
            >
              {t('notFound.explore')}
              <ArrowUpRight className="size-4 text-emerald-200/80 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </Link>
          </div>

          <div className="mt-9 flex items-center justify-center gap-3 text-[9px] font-semibold uppercase tracking-[0.22em] text-zinc-600 md:justify-start">
            <span className="h-px w-8 bg-gradient-to-r from-transparent to-emerald-300/50 md:from-emerald-300/50" />
            <span>MADE TO KEEP YOU SHARP</span>
            <span className="h-px w-8 bg-gradient-to-l from-transparent to-emerald-300/50 md:to-emerald-300/50" />
          </div>
        </motion.div>

        <motion.div
          initial={reducedMotion ? false : { opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
          className="relative order-2 mx-auto flex aspect-square w-full max-w-[590px] items-center justify-center"
          aria-hidden="true"
        >
          <div className="absolute inset-[8%] rounded-full border border-emerald-100/[0.12]" />
          <motion.div
            className="absolute inset-[15%] rounded-full border border-dashed border-white/[0.12]"
            animate={reducedMotion ? undefined : { rotate: 360 }}
            transition={
              reducedMotion
                ? undefined
                : { duration: 46, repeat: Infinity, ease: 'linear' }
            }
          />
          <motion.div
            className="absolute right-[13%] top-[18%] size-2 rounded-full bg-emerald-200 shadow-[0_0_22px_7px_rgba(110,231,183,.45)]"
            animate={
              reducedMotion
                ? undefined
                : { y: [0, -8, 0], opacity: [0.55, 1, 0.55] }
            }
            transition={
              reducedMotion
                ? undefined
                : { duration: 4.5, repeat: Infinity, ease: 'easeInOut' }
            }
          />
          <div className="absolute inset-[22%] rounded-full bg-emerald-400/[0.09] blur-[55px]" />

          <div className="absolute inset-0 flex items-center justify-center select-none">
            <span className="translate-y-2 font-mono text-[clamp(8rem,22vw,17rem)] font-bold leading-none tracking-[-0.12em] text-emerald-100/[0.055]">
              404
            </span>
          </div>

          <motion.div
            className="relative z-10 w-[54%] max-w-[290px]"
            animate={
              reducedMotion
                ? undefined
                : { y: [0, -9, 0], rotateZ: [-1, 1, -1] }
            }
            transition={
              reducedMotion
                ? undefined
                : { duration: 7, repeat: Infinity, ease: 'easeInOut' }
            }
          >
            <div className="absolute inset-0 translate-x-3 translate-y-3 rounded-[2rem] border border-emerald-400/15 bg-emerald-950/70 shadow-2xl" />
            <div className="absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-[2rem] border border-white/10 bg-[#0b1711]" />
            <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-[2rem] border border-emerald-100/20 bg-[linear-gradient(145deg,rgba(255,255,255,.12),rgba(12,31,22,.94)_48%,rgba(4,12,8,.98))] shadow-[0_30px_90px_rgba(0,0,0,.55),inset_0_1px_0_rgba(255,255,255,.22)]">
              <div className="absolute inset-4 rounded-[1.4rem] border border-white/[0.07]" />
              <div className="absolute -right-10 -top-10 size-40 rounded-full bg-emerald-300/10 blur-2xl" />
              <div className="absolute bottom-[-20%] left-[-10%] h-1/2 w-[120%] rotate-[-18deg] bg-gradient-to-r from-transparent via-emerald-300/[0.09] to-transparent" />
              <div className="relative flex size-[58%] items-center justify-center rounded-[1.5rem] border border-emerald-100/20 bg-emerald-300/[0.08] shadow-[0_0_45px_rgba(16,185,129,.12),inset_0_1px_0_rgba(255,255,255,.1)]">
                <Scissors
                  className="size-[58%] text-emerald-100 drop-shadow-[0_8px_18px_rgba(52,211,153,.3)]"
                  strokeWidth={1.35}
                />
              </div>
              <span className="absolute bottom-5 left-0 right-0 text-center font-mono text-[9px] font-semibold tracking-[0.32em] text-emerald-100/65">
                SILENTRA
              </span>
            </div>
          </motion.div>

          <div className="absolute bottom-[13%] left-[5%] hidden rounded-xl border border-white/10 bg-[#0c1511]/85 px-4 py-3 shadow-[0_18px_45px_rgba(0,0,0,.3)] backdrop-blur-xl sm:block">
            <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-zinc-500">
              SILENTRA / 404
            </p>
            <p className="mt-1 text-[11px] font-medium tracking-wide text-emerald-100/90">
              {t('notFound.sceneNote')}
            </p>
          </div>
          <div className="absolute right-[4%] top-[15%] hidden rounded-full border border-emerald-200/15 bg-emerald-300/[0.07] px-3 py-2 text-[8px] font-semibold uppercase tracking-[0.2em] text-emerald-100/75 backdrop-blur-xl sm:block">
            {t('notFound.sceneTag')}
          </div>
        </motion.div>
      </section>

      <footer className="relative z-10 mx-auto flex w-full max-w-[1360px] flex-col items-center justify-between gap-3 border-t border-white/[0.07] pt-5 text-center sm:flex-row sm:text-left">
        <p className="text-[9px] font-medium uppercase tracking-[0.18em] text-zinc-600">
          © {new Date().getFullYear()} SILENTRA FOR BARBERS
        </p>
        <p className="text-[9px] font-medium uppercase tracking-[0.22em] text-zinc-600">
          YOU THINK. WE DO.
        </p>
      </footer>
    </main>
  );
}
