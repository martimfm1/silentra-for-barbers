'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Clock3 } from 'lucide-react';

type Notice = {
  title: string;
  message: string;
  startsAt: string;
  endsAt: string;
  scheduled: boolean;
};

function remainingLabel(milliseconds: number) {
  const totalMinutes = Math.max(0, Math.ceil(milliseconds / 60000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes || !parts.length) parts.push(`${minutes}min`);
  return parts.join(' ');
}

export function PlatformMaintenanceBanner() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const response = await fetch('/api/maintenance-notice', { cache: 'no-store' });
        const payload = await response.json();
        if (mounted) setNotice(payload.notice ?? null);
      } catch {
        if (mounted) setNotice(null);
      }
    };
    void load();
    const refresh = window.setInterval(() => void load(), 60_000);
    const tick = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      mounted = false;
      window.clearInterval(refresh);
      window.clearInterval(tick);
    };
  }, []);

  if (!notice) return null;
  const target = notice.scheduled ? new Date(notice.startsAt).getTime() : new Date(notice.endsAt).getTime();
  const remaining = target - now;

  return (
    <aside
      role="status"
      aria-live="polite"
      className="relative z-[90] border-b border-amber-300/20 bg-amber-400/[0.09] px-4 py-3 text-amber-50 shadow-[0_8px_30px_rgba(0,0,0,0.12)]"
    >
      <div className="mx-auto flex max-w-7xl items-start gap-3">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-amber-300/10 text-amber-300">
          <AlertTriangle className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{notice.title}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-amber-100/80 sm:text-sm">{notice.message}</p>
          <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-200/90">
            <Clock3 className="size-3" aria-hidden="true" />
            {notice.scheduled ? 'Início previsto dentro de' : 'Conclusão prevista dentro de'} {remainingLabel(remaining)}
          </p>
        </div>
      </div>
    </aside>
  );
}
