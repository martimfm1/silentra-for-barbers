'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { motion, useAnimationControls, useReducedMotion } from 'motion/react';
import { BarberIcon } from './BarberIcon';
import { useLanguage } from '@/context/LanguageContext';
import { lockBodyScroll } from '@/lib/ui/body-scroll-lock';
import { cn } from '@/lib/utils';

const links = [
  { href: '/barbershops', pt: 'Barbearias', en: 'Barbershops', group: 'client' },
  { href: '/my-bookings', pt: 'As minhas marcações', en: 'My bookings', group: 'client' },
  { href: '/software-gestao-barbearia', pt: 'Software para barbearias', en: 'Barbershop software', group: 'pro' },
  { href: '/plans', pt: 'Planos', en: 'Plans', group: 'pro' },
] as const;
const ease = [0.22, 1, 0.36, 1] as const;
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b]';
const action = 'inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold';
const cta = action + ' bg-emerald-400 text-zinc-950 hover:bg-emerald-300 ' + focus;

export function PublicSiteNavbar() {
  const { locale, setLocale } = useLanguage();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useAnimationControls();
  const reduced = useReducedMotion();
  const pt = locale === 'pt';
  const label = (item: typeof links[number]) => pt ? item.pt : item.en;
  const active = (href: string) => pathname === href || pathname.startsWith(href + '/');

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 24);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    const update = () => { if (mq.matches) setOpen(false); };
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    let cancelled = false;
    let unlock: (() => void) | undefined;
    if (open) {
      if (!el.open) el.showModal();
      unlock = lockBodyScroll();
      void panel.start({ clipPath: 'inset(0% 0% 0% 0%)', transition: { duration: reduced ? 0 : 0.4, ease } });
    } else if (el.open) {
      void panel.start({ clipPath: 'inset(0% 0% 100% 0%)', transition: { duration: reduced ? 0 : 0.25, delay: reduced ? 0 : 0.06, ease } }).then(() => {
        if (!cancelled) { el.close(); trigger.current?.focus(); }
      });
    }
    return () => { cancelled = true; unlock?.(); };
  }, [open, panel, reduced]);

  const language = (
    <div role="group" aria-label={pt ? 'Idioma' : 'Language'} className="inline-flex items-center gap-1 rounded-xl border border-white/10 p-1">
      {(['pt', 'en'] as const).map(l => (
        <button key={l} type="button" aria-pressed={locale === l} onClick={() => setLocale(l)}
          className={cn('min-h-11 min-w-11 rounded-lg text-xs font-semibold', focus, locale === l ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-white')}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
  const logo = (close = false) => (
    <Link href="/" aria-label="Silentra" onClick={() => { if (close) setOpen(false); }}
      className={cn('inline-flex min-h-11 items-center gap-2 rounded-xl text-zinc-100', focus)}>
      <BarberIcon className="size-8" /><span className="font-heading text-lg font-semibold tracking-tight">Silentra</span>
    </Link>
  );
  const menuIcon = (isOpen: boolean) => (
    <span aria-hidden="true" className="relative block size-5">
      <span className={cn('absolute left-0 top-[6px] h-[2px] w-5 rounded-full bg-current transition-transform duration-[250ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none', isOpen && 'translate-y-[7px] rotate-45')} />
      <span className={cn('absolute left-0 top-[13px] h-[2px] w-5 rounded-full bg-current transition-transform duration-[250ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none', isOpen && '-translate-y-[7px] -rotate-45')} />
    </span>
  );
  return <>
    <header className={cn('fixed inset-x-0 top-0 z-[200] border-b pt-[env(safe-area-inset-top)]', scrolled ? 'border-white/10 bg-[#09090b]/95 backdrop-blur-md' : 'border-transparent bg-transparent')}>
      <div className="mx-auto flex min-h-[76px] max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6 xl:px-10">
        {logo()}
        <nav aria-label={pt ? 'Navegação principal' : 'Main navigation'} className="hidden items-center gap-1 xl:flex">
          {links.map(item => <Link key={item.href} href={item.href} aria-current={active(item.href) ? 'page' : undefined}
            className={cn('relative inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium hover:bg-white/5 hover:text-white', focus, active(item.href) ? 'text-emerald-300' : 'text-zinc-300')}>
            {label(item)}
          </Link>)}
        </nav>
        <div className="hidden items-center gap-2 xl:flex">
          {language}
          <Link href="/login" className={cn(action, focus, 'text-zinc-200 hover:bg-white/5')}>{pt ? 'Acesso profissional' : 'Professional login'}</Link>
          <Link href="/registo" className={cta}>{pt ? 'Criar barbearia grátis' : 'Create a free barbershop'}</Link>
        </div>
        <button ref={trigger} type="button" aria-label={pt ? 'Abrir menu' : 'Open menu'} aria-expanded={open} aria-controls="public-nav-dialog"
          onClick={() => setOpen(true)} className={cn('flex size-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white xl:hidden', focus)}>{menuIcon(false)}</button>
      </div>
    </header>
    <dialog id="public-nav-dialog" ref={dialog} onCancel={e => { e.preventDefault(); setOpen(false); }}
      aria-label={pt ? 'Menu de navegação' : 'Navigation menu'}
      className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 text-zinc-50 backdrop:bg-[#09090b]">
      <motion.div initial={{ clipPath: 'inset(0% 0% 100% 0%)' }} animate={panel}
        className="flex h-full flex-col overflow-y-auto overscroll-contain bg-[#09090b] px-5 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-[calc(env(safe-area-inset-top)+0.75rem)] sm:px-8">
        <div className="flex shrink-0 items-center justify-between">
          {logo(true)}
          <button autoFocus type="button" onClick={() => setOpen(false)} aria-label={pt ? 'Fechar menu' : 'Close menu'} aria-expanded={open} aria-controls="public-nav-dialog"
            className={cn('flex size-11 items-center justify-center rounded-xl border border-white/15 bg-white/5', focus)}>{menuIcon(true)}</button>
        </div>
        <nav className="my-auto flex flex-col gap-5 py-6" aria-label={pt ? 'Navegação' : 'Navigation'}>
          {(['client', 'pro'] as const).map((group, gi) => <div key={group} className="flex flex-col gap-1">
            <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: open ? 1 : 0, y: open ? 0 : 12 }} transition={{ duration: reduced ? 0 : open ? 0.25 : 0.12, ease }}
              className="mb-1 text-xs font-medium text-zinc-400">{gi === 0 ? (pt ? 'Clientes' : 'Customers') : (pt ? 'Profissionais' : 'Professionals')}</motion.p>
            {links.filter(item => item.group === group).map((item, i) => <motion.div key={item.href}
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: open ? 1 : 0, y: open ? 0 : 12 }}
              transition={{ duration: reduced ? 0 : open ? 0.24 : 0.12, delay: reduced || !open ? 0 : 0.04 * (gi * 2 + i), ease }}>
              <Link href={item.href} onClick={() => setOpen(false)} aria-current={active(item.href) ? 'page' : undefined}
                className={cn('flex min-h-12 items-center rounded-xl px-2 text-[clamp(1.25rem,5vw,1.8rem)] font-heading font-semibold tracking-tight', focus, active(item.href) ? 'text-emerald-300' : 'text-white')}>
                {label(item)}
              </Link>
            </motion.div>)}
          </div>)}
        </nav>
        <div className="flex shrink-0 flex-col gap-2 border-t border-white/10 pt-4">
          <Link href="/login" onClick={() => setOpen(false)} className={cn(action, focus, 'border border-white/15 text-white')}>{pt ? 'Acesso profissional' : 'Professional login'}</Link>
          <Link href="/registo" onClick={() => setOpen(false)} className={cta}>{pt ? 'Criar barbearia grátis' : 'Create a free barbershop'}</Link>
          <div className="mt-1 flex justify-end">{language}</div>
        </div>
      </motion.div>
    </dialog>
  </>;
}
