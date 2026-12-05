'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { PointerEvent } from 'react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

export default function NotFound() {
  const { t } = useLanguage();
  const reducedMotion = useReducedMotion() ?? false;

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const rotateY = useSpring(
    useTransform(pointerX, [-1, 1], [-9, 9]),
    { stiffness: 90, damping: 22, mass: 0.8 },
  );
  const rotateX = useSpring(
    useTransform(pointerY, [-1, 1], [7, -7]),
    { stiffness: 90, damping: 22, mass: 0.8 },
  );

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || event.pointerType !== 'mouse') return;
    const bounds = event.currentTarget.getBoundingClientRect();
    pointerX.set(((event.clientX - bounds.left) / bounds.width - 0.5) * 2);
    pointerY.set(((event.clientY - bounds.top) / bounds.height - 0.5) * 2);
  };

  const resetPointer = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  return (
    <main className="silentra-not-found relative isolate flex min-h-[100svh] w-full flex-col overflow-hidden bg-[#070a09] px-5 pb-6 pt-6 text-zinc-50 sm:px-8 sm:pt-8 lg:px-12">
      <style>{`
        @keyframes s404-orbit {
          from { transform: translate(-50%, -50%) rotateX(68deg) rotateZ(0deg); }
          to { transform: translate(-50%, -50%) rotateX(68deg) rotateZ(360deg); }
        }
        @keyframes s404-counter-orbit {
          from { transform: translate(-50%, -50%) rotateX(68deg) rotateZ(360deg); }
          to { transform: translate(-50%, -50%) rotateX(68deg) rotateZ(0deg); }
        }
        @keyframes s404-hover {
          0%, 100% { transform: translate3d(0, 0, 0) rotateZ(-2deg); }
          50% { transform: translate3d(0, -13px, 0) rotateZ(1.5deg); }
        }
        @keyframes s404-glow {
          0%, 100% { opacity: .48; transform: scale(.92); }
          50% { opacity: .82; transform: scale(1.08); }
        }
        @keyframes s404-sweep {
          0% { transform: translateX(-140%) rotate(18deg); opacity: 0; }
          18% { opacity: .55; }
          55%, 100% { transform: translateX(180%) rotate(18deg); opacity: 0; }
        }
        @keyframes s404-particle {
          0%, 100% { transform: translate3d(0, 0, 0); opacity: .25; }
          50% { transform: translate3d(8px, -15px, 0); opacity: .85; }
        }
        .s404-scene { perspective: 1400px; transform-style: preserve-3d; }
        .s404-orbit {
          animation: s404-orbit 34s linear infinite;
          transform-style: preserve-3d;
        }
        .s404-counter-orbit {
          animation: s404-counter-orbit 27s linear infinite;
          transform-style: preserve-3d;
        }
        .s404-hover { animation: s404-hover 7s ease-in-out infinite; }
        .s404-glow { animation: s404-glow 5.5s ease-in-out infinite; }
        .s404-sweep { animation: s404-sweep 8s cubic-bezier(.45,0,.2,1) infinite; }
        .s404-particle { animation: s404-particle 5s ease-in-out infinite; }
        .s404-metal { filter: drop-shadow(0 24px 24px rgba(0,0,0,.48)) drop-shadow(0 0 34px rgba(52,211,153,.13)); }
        @media (prefers-reduced-motion: reduce) {
          .s404-orbit, .s404-counter-orbit, .s404-hover, .s404-glow,
          .s404-sweep, .s404-particle { animation: none !important; }
        }
      `}</style>

      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute left-[58%] top-[43%] h-[38rem] w-[38rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-500/[0.075] blur-[140px] sm:h-[54rem] sm:w-[54rem]" />
        <div className="absolute -right-52 -top-56 h-[36rem] w-[36rem] rounded-full bg-teal-300/[0.045] blur-[130px]" />
        <div className="absolute -bottom-64 -left-52 h-[38rem] w-[38rem] rounded-full bg-emerald-900/[0.18] blur-[140px]" />
        <div
          className="absolute inset-0 opacity-[0.12]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,.055) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.055) 1px, transparent 1px)',
            backgroundSize: '76px 76px',
            maskImage:
              'radial-gradient(ellipse at 60% 48%, black 0%, transparent 76%)',
          }}
        />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-200/30 to-transparent" />
        <span className="s404-particle absolute left-[13%] top-[28%] size-1 rounded-full bg-emerald-100 shadow-[0_0_18px_5px_rgba(52,211,153,.45)]" />
        <span className="s404-particle absolute right-[13%] top-[20%] size-1.5 rounded-full bg-emerald-200/80 shadow-[0_0_20px_5px_rgba(52,211,153,.4)] [animation-delay:1.2s]" />
        <span className="s404-particle absolute bottom-[17%] left-[42%] size-1 rounded-full bg-white/70 shadow-[0_0_14px_4px_rgba(255,255,255,.25)] [animation-delay:2.1s]" />
      </div>

      <motion.header
        initial={reducedMotion ? false : { opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.75, ease: [0.2, 0.8, 0.2, 1] }}
        className="relative z-20 mx-auto flex w-full max-w-[1440px] items-center justify-between"
      >
        <Link
          href="/"
          aria-label="Silentra for Barbers — página inicial"
          className="group inline-flex items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-4 focus-visible:ring-offset-[#070a09]"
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

        <span className="hidden font-mono text-[9px] uppercase tracking-[0.24em] text-zinc-600 sm:inline">
          you think. we do.
        </span>
        <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.09] bg-white/[0.035] px-3 py-2 text-[9px] font-medium uppercase tracking-[0.2em] text-zinc-400 backdrop-blur-xl sm:hidden">
          <span className="size-1.5 rounded-full bg-emerald-300 shadow-[0_0_12px_rgba(52,211,153,.8)]" />
          Silentra
        </span>
      </motion.header>

      <section className="relative mx-auto grid w-full max-w-[1440px] flex-1 items-center gap-2 py-5 md:grid-cols-[.86fr_1.14fr] md:gap-0 lg:py-0">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 26, filter: 'blur(8px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.9, delay: 0.12, ease: [0.2, 0.8, 0.2, 1] }}
          className="relative z-10 order-2 max-w-[600px] pb-5 text-center md:order-1 md:pb-0 md:text-left"
        >
          <div className="mb-6 inline-flex items-center gap-2.5 rounded-full border border-emerald-200/15 bg-emerald-300/[0.055] px-3.5 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,.045),0_8px_32px_rgba(16,185,129,.05)] backdrop-blur-xl">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-300 opacity-35 motion-reduce:animate-none" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-300 shadow-[0_0_12px_rgba(52,211,153,.75)]" />
            </span>
            <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-emerald-100/85 sm:text-[10px]">
              {t('notFound.status')}
            </span>
          </div>

          <h1 className="text-balance text-[clamp(2.85rem,6.1vw,5.75rem)] font-semibold leading-[.99] tracking-[-0.075em] text-white">
            {t('notFound.titleLead')}{' '}
            <span className="relative inline-block text-transparent [background:linear-gradient(112deg,#effff7_0%,#8ce8bf_42%,#329c72_78%,#c2ffdf_100%)] bg-clip-text">
              {t('notFound.titleAccent')}
              <span className="absolute -bottom-2 left-0 h-px w-[72%] bg-gradient-to-r from-emerald-200/75 to-transparent" />
            </span>
          </h1>

          <p className="mx-auto mt-6 max-w-[420px] text-pretty text-sm leading-7 text-zinc-400 sm:text-base sm:leading-8 md:mx-0">
            {t('notFound.description')}
          </p>

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row md:justify-start">
            <Link
              href="/"
              className="group inline-flex min-h-12 items-center justify-center gap-3 rounded-xl bg-gradient-to-br from-emerald-200 via-emerald-300 to-emerald-500 px-5 py-3 text-sm font-semibold text-[#06251a] shadow-[0_12px_42px_rgba(16,185,129,.2),inset_0_1px_0_rgba(255,255,255,.65)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_48px_rgba(16,185,129,.3)] active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-100 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070a09]"
            >
              {t('notFound.backHome')}
              <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
            <Link
              href="/barbershops"
              className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.035] px-5 py-3 text-sm font-medium text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,.045)] backdrop-blur-xl transition duration-300 hover:-translate-y-1 hover:border-emerald-200/30 hover:bg-emerald-200/[0.055] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200"
            >
              {t('notFound.explore')}
              <ArrowUpRight className="size-3.5 text-emerald-200/75 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </Link>
          </div>

          <div className="mt-9 flex items-center justify-center gap-3 text-[9px] font-medium uppercase tracking-[0.2em] text-zinc-600 md:justify-start">
            <span className="h-px w-8 bg-gradient-to-r from-transparent to-emerald-300/50 md:from-emerald-300/50" />
            <span>MADE TO KEEP YOU SHARP</span>
            <span className="h-px w-8 bg-gradient-to-l from-transparent to-emerald-300/50 md:to-emerald-300/50" />
          </div>
        </motion.div>

        <motion.div
          initial={reducedMotion ? false : { opacity: 0, scale: 0.88, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 1.15, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="s404-scene relative order-1 mx-auto flex aspect-square w-full max-w-[610px] items-center justify-center md:order-2 md:-ml-5 lg:-ml-10"
          onPointerMove={handlePointerMove}
          onPointerLeave={resetPointer}
          aria-hidden="true"
        >
          <div className="s404-glow absolute left-1/2 top-1/2 h-[54%] w-[54%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400/[0.14] blur-[75px]" />
          <div className="s404-orbit absolute left-1/2 top-1/2 h-[80%] w-[80%] rounded-full border border-emerald-200/[0.14] shadow-[0_0_36px_rgba(52,211,153,.045)]">
            <span className="absolute left-[14%] top-[15%] size-2 rounded-full bg-emerald-200 shadow-[0_0_20px_6px_rgba(110,231,183,.55)]" />
            <span className="absolute bottom-[13%] right-[14%] size-1.5 rounded-full bg-white/75 shadow-[0_0_16px_4px_rgba(255,255,255,.35)]" />
          </div>
          <div className="s404-counter-orbit absolute left-1/2 top-1/2 h-[68%] w-[68%] rounded-full border border-dashed border-white/[0.09]">
            <span className="absolute right-[9%] top-[21%] size-1.5 rounded-full bg-emerald-100 shadow-[0_0_15px_4px_rgba(52,211,153,.55)]" />
          </div>
          <div className="absolute left-1/2 top-1/2 h-[62%] w-[62%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.06] bg-[radial-gradient(circle_at_35%_25%,rgba(255,255,255,.075),transparent_34%),radial-gradient(circle_at_50%_55%,rgba(16,185,129,.11),rgba(7,10,9,.03)_68%)] shadow-[inset_0_1px_0_rgba(255,255,255,.09),0_35px_90px_rgba(0,0,0,.28)]" />
          <div className="s404-sweep pointer-events-none absolute left-[20%] top-[9%] h-[82%] w-[14%] bg-gradient-to-r from-transparent via-emerald-100/[0.11] to-transparent blur-xl" />

          <motion.div
            className="relative z-10 w-[94%] max-w-[570px]"
            style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
          >
            <div className="s404-hover w-full">
            <svg
              viewBox="0 0 620 620"
              className="s404-metal h-auto w-full overflow-visible"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <linearGradient id="s404-steel" x1="120" y1="80" x2="500" y2="510" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#f8fffc" />
                  <stop offset=".13" stopColor="#829890" />
                  <stop offset=".25" stopColor="#f0fff8" />
                  <stop offset=".43" stopColor="#465b54" />
                  <stop offset=".58" stopColor="#d7e9e1" />
                  <stop offset=".73" stopColor="#71847c" />
                  <stop offset=".88" stopColor="#f5fff9" />
                  <stop offset="1" stopColor="#5c746a" />
                </linearGradient>
                <linearGradient id="s404-steel-light" x1="100" y1="90" x2="490" y2="360" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#ffffff" />
                  <stop offset=".32" stopColor="#c9ded4" />
                  <stop offset=".67" stopColor="#5e746a" />
                  <stop offset="1" stopColor="#e9fff4" />
                </linearGradient>
                <linearGradient id="s404-emerald" x1="180" y1="160" x2="470" y2="480" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#d1fae5" />
                  <stop offset=".38" stopColor="#34d399" />
                  <stop offset=".75" stopColor="#047857" />
                  <stop offset="1" stopColor="#022c22" />
                </linearGradient>
                <radialGradient id="s404-glass" cx="0" cy="0" r="1" gradientTransform="matrix(190 205 -205 190 220 168)" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#d1fae5" stopOpacity=".33" />
                  <stop offset=".3" stopColor="#10b981" stopOpacity=".15" />
                  <stop offset=".72" stopColor="#071b14" stopOpacity=".7" />
                  <stop offset="1" stopColor="#020705" stopOpacity=".96" />
                </radialGradient>
                <filter id="s404-shadow" x="0" y="0" width="620" height="620" colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse">
                  <feGaussianBlur stdDeviation="13" />
                </filter>
                <filter id="s404-soft" x="-30%" y="-30%" width="160%" height="160%" colorInterpolationFilters="sRGB">
                  <feGaussianBlur stdDeviation="2.5" />
                </filter>
              </defs>

              <ellipse cx="310" cy="520" rx="174" ry="32" fill="#000" opacity=".58" filter="url(#s404-shadow)" />

              <circle cx="310" cy="300" r="210" fill="url(#s404-glass)" stroke="#d1fae5" strokeOpacity=".2" strokeWidth="1.5" />
              <circle cx="310" cy="300" r="194" stroke="url(#s404-emerald)" strokeOpacity=".42" strokeWidth="1" />
              <path d="M166 151C204 113 257 91 312 91" stroke="white" strokeOpacity=".26" strokeWidth="2" strokeLinecap="round" />
              <path d="M137 216C150 183 170 157 196 136" stroke="#a7f3d0" strokeOpacity=".22" strokeWidth="1.5" strokeLinecap="round" />
              <circle cx="310" cy="300" r="168" stroke="white" strokeOpacity=".08" strokeDasharray="2 9" />

              <g opacity=".78" transform="translate(0 12)">
                <path d="M300 308C251 253 167 169 84 92C69 78 49 81 40 96C31 111 36 129 50 142C146 227 232 298 293 344C302 336 304 321 300 308Z" fill="#061a13" stroke="#020806" strokeWidth="7" />
                <path d="M320 308C369 253 453 169 536 92C551 78 571 81 580 96C589 111 584 129 570 142C474 227 388 298 327 344C318 336 316 321 320 308Z" fill="#061a13" stroke="#020806" strokeWidth="7" />
              </g>

              <g stroke="url(#s404-steel)" strokeWidth="2" strokeLinejoin="round">
                <path d="M300 308C251 253 167 169 84 92C69 78 49 81 40 96C31 111 36 129 50 142C146 227 232 298 293 344C302 336 304 321 300 308Z" fill="url(#s404-steel)" />
                <path d="M320 308C369 253 453 169 536 92C551 78 571 81 580 96C589 111 584 129 570 142C474 227 388 298 327 344C318 336 316 321 320 308Z" fill="url(#s404-steel-light)" />
              </g>

              <path d="M293 333C261 377 242 405 222 437" stroke="#0a2119" strokeWidth="30" strokeLinecap="round" />
              <path d="M327 333C359 377 378 405 398 437" stroke="#0a2119" strokeWidth="30" strokeLinecap="round" />
              <path d="M293 333C261 377 242 405 222 437" stroke="url(#s404-steel-light)" strokeWidth="21" strokeLinecap="round" />
              <path d="M327 333C359 377 378 405 398 437" stroke="url(#s404-steel)" strokeWidth="21" strokeLinecap="round" />
              <ellipse cx="190" cy="472" rx="48" ry="59" transform="rotate(32 190 472)" stroke="#071a14" strokeWidth="32" />
              <ellipse cx="190" cy="472" rx="48" ry="59" transform="rotate(32 190 472)" stroke="url(#s404-steel)" strokeWidth="22" />
              <ellipse cx="430" cy="472" rx="48" ry="59" transform="rotate(-32 430 472)" stroke="#071a14" strokeWidth="32" />
              <ellipse cx="430" cy="472" rx="48" ry="59" transform="rotate(-32 430 472)" stroke="url(#s404-steel-light)" strokeWidth="22" />
              <path d="M190 417C207 421 220 435 226 452" stroke="white" strokeOpacity=".7" strokeWidth="2.5" strokeLinecap="round" filter="url(#s404-soft)" />
              <path d="M430 417C413 421 400 435 394 452" stroke="white" strokeOpacity=".7" strokeWidth="2.5" strokeLinecap="round" filter="url(#s404-soft)" />

              <path d="M101 110C160 162 226 229 286 294" stroke="white" strokeOpacity=".7" strokeWidth="3" strokeLinecap="round" />
              <path d="M519 110C460 162 394 229 334 294" stroke="white" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" />
              <path d="M81 120C148 182 211 242 269 305" stroke="#34d399" strokeOpacity=".62" strokeWidth="2" strokeLinecap="round" />
              <path d="M539 120C472 182 409 242 351 305" stroke="#a7f3d0" strokeOpacity=".5" strokeWidth="2" strokeLinecap="round" />

              <circle cx="310" cy="322" r="26" fill="#06140f" stroke="#d1fae5" strokeOpacity=".35" strokeWidth="2" />
              <circle cx="310" cy="322" r="18" fill="url(#s404-emerald)" stroke="#ecfdf5" strokeOpacity=".7" strokeWidth="1.5" />
              <circle cx="310" cy="322" r="7" fill="#08251b" stroke="#eafff3" strokeWidth="2" />
              <circle cx="304" cy="316" r="2.5" fill="white" opacity=".9" />

              <path d="M250 189L276 214M350 189L324 214" stroke="#f0fdf4" strokeOpacity=".28" strokeWidth="1.5" />
              <path d="M273 393L262 407M347 393L358 407" stroke="#f0fdf4" strokeOpacity=".23" strokeWidth="1.5" />
              <circle cx="310" cy="108" r="3" fill="#a7f3d0" />
              <circle cx="95" cy="285" r="2" fill="#a7f3d0" opacity=".7" />
              <circle cx="525" cy="285" r="2" fill="#a7f3d0" opacity=".7" />
            </svg>
            </div>
          </motion.div>

          <div className="pointer-events-none absolute bottom-[13%] left-[8%] hidden rounded-xl border border-white/[0.09] bg-[#0b1511]/75 px-4 py-3 shadow-[0_18px_45px_rgba(0,0,0,.32)] backdrop-blur-xl sm:block">
            <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-zinc-500">SILENTRA / 404</p>
            <p className="mt-1 text-[11px] font-medium tracking-wide text-emerald-100/90">{t('notFound.sceneNote')}</p>
          </div>
          <div className="pointer-events-none absolute right-[6%] top-[16%] hidden rounded-full border border-emerald-200/15 bg-emerald-300/[0.07] px-3 py-2 text-[8px] font-semibold uppercase tracking-[0.2em] text-emerald-100/75 shadow-[0_0_35px_rgba(16,185,129,.07)] backdrop-blur-xl sm:block">
            {t('notFound.sceneTag')}
          </div>
        </motion.div>
      </section>

      <motion.footer
        initial={reducedMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.8, delay: 0.55 }}
        className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-col items-center justify-between gap-3 border-t border-white/[0.07] pt-5 text-center sm:flex-row sm:text-left"
      >
        <p className="text-[9px] font-medium uppercase tracking-[0.18em] text-zinc-600">
          © {new Date().getFullYear()} SILENTRA FOR BARBERS
        </p>
        <p className="text-[9px] font-medium uppercase tracking-[0.22em] text-zinc-600">
          YOU THINK. WE DO.
        </p>
      </motion.footer>
    </main>
  );
}
