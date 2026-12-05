'use client';

import Link from 'next/link';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowUpRight,
  Scissors,
  Sparkles,
  Compass,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

export default function NotFound() {
  const { t } = useLanguage();
  const reduceMotion = useReducedMotion();

  return (
    <main className="silentra-404 relative isolate flex min-h-[100svh] w-full items-center justify-center overflow-hidden bg-[#070a09] px-4 py-10 text-zinc-50 sm:px-6">
      <style>{`
        @keyframes silentra-orbit { to { transform: rotate(360deg); } }
        @keyframes silentra-counter-orbit { to { transform: rotate(-360deg); } }
        @keyframes silentra-float { 0%,100% { transform: translate3d(0,0,0) rotate(-8deg); } 50% { transform: translate3d(0,-12px,0) rotate(4deg); } }
        @keyframes silentra-pulse { 0%,100% { opacity: .35; transform: scale(.94); } 50% { opacity: .75; transform: scale(1.06); } }
        .silent-orbit { animation: silentra-orbit 32s linear infinite; }
        .silent-counter-orbit { animation: silentra-counter-orbit 24s linear infinite; }
        .silent-float { animation: silentra-float 6s ease-in-out infinite; }
        .silent-pulse { animation: silentra-pulse 5s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .silent-orbit,.silent-counter-orbit,.silent-float,.silent-pulse { animation: none !important; }
        }
      `}</style>

      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute left-1/2 top-[42%] h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-500/[0.09] blur-[110px] sm:h-[46rem] sm:w-[46rem]" />
        <div className="absolute -right-32 -top-40 h-[28rem] w-[28rem] rounded-full bg-emerald-300/[0.045] blur-[100px]" />
        <div className="absolute -bottom-48 -left-40 h-[30rem] w-[30rem] rounded-full bg-teal-500/[0.06] blur-[110px]" />
        <div className="absolute inset-0 opacity-[0.17]" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.045) 1px, transparent 1px)', backgroundSize: '64px 64px', maskImage: 'radial-gradient(ellipse at center, black 5%, transparent 76%)' }} />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-300/30 to-transparent" />
        <div className="silent-pulse absolute left-[12%] top-[22%] h-1.5 w-1.5 rounded-full bg-emerald-200 shadow-[0_0_18px_5px_rgba(52,211,153,.4)]" />
        <div className="silent-pulse absolute bottom-[21%] right-[14%] h-1 w-1 rounded-full bg-emerald-100 shadow-[0_0_16px_4px_rgba(52,211,153,.35)]" />
      </div>

      <div className="relative mx-auto flex w-full max-w-6xl flex-col items-center">
        <motion.header
          initial={reduceMotion ? false : { opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-9 flex w-full items-center justify-between sm:mb-14"
        >
          <Link href="/" aria-label="Silentra for Barbers — página inicial" className="group inline-flex items-center gap-2.5 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-emerald-300">
            <span className="grid size-9 place-items-center rounded-xl border border-emerald-300/20 bg-emerald-300/[0.08] text-emerald-200 shadow-[0_0_28px_rgba(16,185,129,.1)] transition group-hover:border-emerald-200/40 group-hover:bg-emerald-300/[0.13]">
              <Scissors className="size-[17px]" strokeWidth={1.8} />
            </span>
            <span className="text-[13px] font-semibold tracking-[0.19em] text-zinc-100">SILENTRA<span className="text-emerald-300">.</span></span>
            <span className="hidden border-l border-white/10 pl-2.5 text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-500 sm:inline">for barbers</span>
          </Link>
          <span className="rounded-full border border-white/[0.09] bg-white/[0.035] px-3 py-1.5 font-mono text-[10px] tracking-[0.16em] text-zinc-500 backdrop-blur-xl">
            SYSTEM / 404
          </span>
        </motion.header>

        <section className="grid w-full items-center gap-8 md:grid-cols-[1.05fr_.95fr] md:gap-10 lg:gap-16">
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
            className="relative z-10 order-2 text-center md:order-1 md:text-left"
          >
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-300/15 bg-emerald-300/[0.055] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200/90 shadow-[0_0_30px_rgba(16,185,129,.06)]">
              <span className="relative flex size-1.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-300 opacity-50" />
                <span className="relative inline-flex size-1.5 rounded-full bg-emerald-300" />
              </span>
              {t('notFound.status')}
            </div>

            <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.28em] text-zinc-500">
              {t('notFound.statusCode')}
            </p>
            <h1 className="select-none text-[clamp(6.5rem,19vw,12.5rem)] font-semibold leading-[.78] tracking-[-.105em] text-transparent [background:linear-gradient(145deg,#f4fff9_5%,#a7f3d0_38%,#3f7d68_72%,#183b31_100%)] bg-clip-text drop-shadow-[0_12px_55px_rgba(16,185,129,.13)]">
              404<span className="text-emerald-300">.</span>
            </h1>

            <div className="mx-auto my-7 h-px w-20 bg-gradient-to-r from-transparent via-emerald-300/60 to-transparent md:mx-0" />

            <h2 className="mx-auto max-w-xl text-balance text-2xl font-semibold leading-tight tracking-[-0.045em] text-white sm:text-3xl lg:text-[2.65rem] md:mx-0">
              {t('notFound.title')}
            </h2>
            <p className="mx-auto mt-4 max-w-md text-pretty text-sm leading-7 text-zinc-400 sm:text-base md:mx-0">
              {t('notFound.description')}
            </p>

            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row md:justify-start">
              <Link
                href="/"
                className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-300 px-5 py-3 text-sm font-semibold text-[#06251a] shadow-[0_8px_32px_rgba(16,185,129,.18)] transition duration-200 hover:-translate-y-0.5 hover:bg-emerald-200 hover:shadow-[0_12px_38px_rgba(16,185,129,.26)] active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070a09]"
              >
                <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-1" />
                {t('notFound.backHome')}
              </Link>
              <Link
                href="/barbershops"
                className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/[0.11] bg-white/[0.035] px-5 py-3 text-sm font-medium text-zinc-200 backdrop-blur-xl transition duration-200 hover:-translate-y-0.5 hover:border-emerald-200/25 hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200"
              >
                <Compass className="size-4 text-emerald-200/80" />
                Explorar barbearias
                <ArrowUpRight className="size-3.5 text-zinc-500 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            </div>
          </motion.div>

          <motion.div
            initial={reduceMotion ? false : { opacity: 0, scale: 0.9, rotate: 3 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            transition={{ duration: 0.9, delay: 0.12, ease: [0.2, 0.8, 0.2, 1] }}
            className="order-1 mx-auto flex aspect-square w-full max-w-[19rem] items-center justify-center md:order-2 md:max-w-[31rem]"
            aria-hidden="true"
          >
            <div className="relative grid aspect-square w-full place-items-center">
              <div className="absolute inset-[5%] rounded-full border border-dashed border-emerald-100/[0.13] silent-orbit" />
              <div className="absolute inset-[14%] rounded-full border border-white/[0.07]" />
              <div className="absolute inset-[22%] rounded-full border border-emerald-200/[0.14] silent-counter-orbit">
                <span className="absolute -top-1 left-1/2 size-2 -translate-x-1/2 rounded-full bg-emerald-200 shadow-[0_0_18px_5px_rgba(110,231,183,.45)]" />
                <span className="absolute -bottom-1 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-white/70" />
              </div>
              <div className="absolute inset-[29%] rounded-full bg-emerald-400/[0.07] blur-2xl" />
              <div className="silent-float relative grid size-[54%] place-items-center rounded-[2.4rem] border border-emerald-100/[0.17] bg-gradient-to-br from-white/[0.11] via-white/[0.035] to-emerald-300/[0.055] shadow-[inset_0_1px_0_rgba(255,255,255,.12),0_30px_100px_rgba(0,0,0,.45),0_0_75px_rgba(16,185,129,.1)] backdrop-blur-2xl sm:rounded-[3rem]">
                <div className="absolute inset-2 rounded-[1.9rem] border border-white/[0.055] sm:rounded-[2.5rem]" />
                <div className="absolute left-[18%] top-[17%] size-2 rounded-full bg-emerald-200/70 shadow-[0_0_16px_4px_rgba(110,231,183,.25)]" />
                <div className="relative flex flex-col items-center">
                  <div className="mb-3 grid size-16 place-items-center rounded-2xl border border-emerald-200/20 bg-emerald-300/[0.09] text-emerald-100 shadow-[0_0_38px_rgba(16,185,129,.12)] sm:mb-4 sm:size-20 sm:rounded-[1.6rem]">
                    <Scissors className="size-8 sm:size-10" strokeWidth={1.25} />
                  </div>
                  <span className="font-mono text-[clamp(2rem,6vw,4rem)] font-medium leading-none tracking-[-0.09em] text-white/90">LOST</span>
                  <span className="mt-2 text-[9px] font-semibold uppercase tracking-[0.27em] text-emerald-100/55 sm:text-[10px]">off the map</span>
                </div>
                <div className="absolute -right-3 top-[24%] rounded-xl border border-white/10 bg-[#111a16]/90 px-3 py-2 shadow-xl backdrop-blur-xl sm:-right-8">
                  <div className="flex items-center gap-2">
                    <Sparkles className="size-3.5 text-emerald-200" />
                    <span className="font-mono text-[9px] tracking-[0.12em] text-zinc-300">PAGE NOT FOUND</span>
                  </div>
                </div>
                <div className="absolute -bottom-4 -left-5 rounded-xl border border-white/10 bg-[#111a16]/90 px-3 py-2 shadow-xl backdrop-blur-xl sm:-bottom-5 sm:-left-8">
                  <span className="font-mono text-[9px] tracking-[0.12em] text-zinc-400">✳ &nbsp; TAKE A BREATHER</span>
                </div>
              </div>
              <span className="absolute left-[8%] top-[27%] size-1.5 rounded-full bg-emerald-100/70 shadow-[0_0_14px_4px_rgba(110,231,183,.35)]" />
              <span className="absolute bottom-[18%] right-[12%] size-1 rounded-full bg-white/70 shadow-[0_0_12px_3px_rgba(255,255,255,.2)]" />
            </div>
          </motion.div>
        </section>

        <motion.footer
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.7, delay: 0.5 }}
          className="mt-12 flex w-full flex-col items-center justify-between gap-3 border-t border-white/[0.07] pt-5 text-center sm:mt-16 sm:flex-row sm:text-left"
        >
          <p className="text-[10px] tracking-[0.08em] text-zinc-600">
            © {new Date().getFullYear()} SILENTRA FOR BARBERS <span className="px-1.5 text-zinc-700">/</span> YOU THINK. WE DO.
          </p>
          <p className="font-mono text-[9px] tracking-[0.16em] text-zinc-700">MADE TO KEEP YOU SHARP.</p>
        </motion.footer>
      </div>
    </main>
  );
}
