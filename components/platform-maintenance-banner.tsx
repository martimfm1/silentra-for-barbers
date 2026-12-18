'use client';

import { useEffect, useState } from 'react';
import { CalendarClock, Clock3, Wrench, X } from 'lucide-react';

type Notice = {
  title: string;
  message: string;
  startsAt: string;
  endsAt: string;
  scheduled: boolean;
  autoDisable?: boolean;
};

function remainingLabel(milliseconds: number) {
  const totalMinutes = Math.max(0, Math.ceil(milliseconds / 60000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const parts: string[] = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes || !parts.length) parts.push(`${minutes}min`);
  return parts.join(' ');
}

function formatLisbonDate(value: string) {
  return new Intl.DateTimeFormat('pt-PT', {
    timeZone: 'Europe/Lisbon',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(value));
}

function formatLisbonTime(value: string) {
  return new Intl.DateTimeFormat('pt-PT', {
    timeZone: 'Europe/Lisbon',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value));
}

export function PlatformMaintenanceBanner() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [now, setNow] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let mounted = true;
    let lastLoadAt = 0;
    const load = async () => {
      if (Date.now() - lastLoadAt < 5_000) return;
      lastLoadAt = Date.now();
      try {
        const response = await fetch('/api/maintenance-notice', { cache: 'no-store' });
        if (!response.ok) throw new Error('Não foi possível carregar o aviso.');
        const payload = await response.json();
        if (!mounted) return;
        const nextNotice = (payload.notice ?? null) as Notice | null;
        setNotice(nextNotice);
        setNow(Date.now());
        if (nextNotice) {
          const key = `silentra:maintenance-dismissed:${nextNotice.endsAt}`;
          try {
            setDismissed(window.localStorage.getItem(key) === '1');
          } catch {
            setDismissed(false);
          }
        } else {
          setDismissed(false);
        }
      } catch {
        if (mounted) setNotice(null);
      }
    };

    // Load once on mount, then refresh only when the user returns to the tab.
    // The previous 60-second interval kept creating serverless invocations
    // even when the maintenance notice was disabled and the page was idle.
    const refreshWhenActive = () => {
      if (document.visibilityState === 'visible') void load();
    };

    void load();
    window.addEventListener('focus', refreshWhenActive);
    document.addEventListener('visibilitychange', refreshWhenActive);
    return () => {
      mounted = false;
      window.removeEventListener('focus', refreshWhenActive);
      document.removeEventListener('visibilitychange', refreshWhenActive);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const tick = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(tick);
  }, [notice]);

  if (!notice || !now || dismissed) return null;

  const startsAt = new Date(notice.startsAt).getTime();
  const endsAt = new Date(notice.endsAt).getTime();
  const target = now < startsAt ? startsAt : endsAt;
  const remaining = target - now;
  const pastExpectedEnd = !notice.scheduled && now >= endsAt && notice.autoDisable !== true;
  const dismiss = () => {
    try {
      window.localStorage.setItem(`silentra:maintenance-dismissed:${notice.endsAt}`, '1');
    } catch {
      // Keep dismissal functional for the current page when storage is blocked.
    }
    setDismissed(true);
  };

  return (
    <aside
      role="status"
      aria-live="polite"
      aria-label="Aviso de manutenção programada"
      className="sticky top-0 z-[2147483647] border-b border-emerald-400/15 bg-[#111816] px-4 py-3 text-zinc-100 shadow-[0_8px_30px_rgba(0,0,0,0.18)] motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-2 motion-safe:duration-300"
    >
      <div className="mx-auto flex max-w-7xl items-start gap-3 sm:gap-4">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/15 bg-emerald-400/10 text-emerald-300">
          <Wrench className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-sm font-semibold tracking-tight text-white">{notice.title}</p>
            <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
              {notice.scheduled ? 'Agendada' : 'Em curso'}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-zinc-300 sm:text-sm">{notice.message}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-medium text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="size-3.5 text-emerald-300" aria-hidden="true" />
              {formatLisbonDate(notice.startsAt)} · {formatLisbonTime(notice.startsAt)}–{formatLisbonTime(notice.endsAt)} (Lisboa)
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-200">
              <Clock3 className="size-3.5" aria-hidden="true" />
              {pastExpectedEnd
                ? 'A manutenção continua em curso'
                : notice.scheduled
                  ? 'Começa dentro de ' + remainingLabel(remaining)
                  : 'Termina dentro de ' + remainingLabel(remaining)}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dispensar aviso de manutenção"
          className="flex size-8 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
