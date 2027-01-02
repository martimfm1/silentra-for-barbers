'use client';

import { useEffect, useState } from 'react';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';
import { Button } from '@/components/ui/button';

const DISMISSED_KEY = 'silentra:calendar-personal-link-notice';

/**
 * Calendar links became personal and the shared ones stopped. Only teams with
 * the sync switched on see this, until each person says it is done.
 */
export function CalendarRelinkNotice() {
  const { t } = useLanguage();
  const [feedUrl, setFeedUrl] = useState('');

  useEffect(() => {
    try {
      if (window.localStorage.getItem(DISMISSED_KEY)) return;
    } catch {
      // Storage may be blocked; the notice can still be shown.
    }

    const controller = new AbortController();
    fetch('/api/calendar/feed/settings', {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as {
          enabled?: boolean;
          feedUrl?: string | null;
        };
        if (body.enabled && body.feedUrl) setFeedUrl(body.feedUrl);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  if (!feedUrl) return null;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(feedUrl);
      toast.success(t('agenda.calendarRelinkCopied'));
    } catch {
      toast.error(t('agenda.calendarSyncCopyFailed'));
    }
  };

  const dismiss = () => {
    try {
      window.localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      // Storage may be blocked; hide it for this visit.
    }
    setFeedUrl('');
  };

  return (
    <section
      aria-labelledby="calendar-relink-title"
      className="mx-4 mb-6 flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/[.025] p-4 sm:mx-6 sm:px-5 lg:mx-8 lg:flex-row lg:items-center lg:justify-between"
    >
      <div className="min-w-0">
        <h2
          id="calendar-relink-title"
          className="text-sm font-semibold text-zinc-100"
        >
          {t('agenda.calendarRelinkTitle')}
        </h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-400">
          {t('agenda.calendarRelinkDescription')}
        </p>
      </div>
      <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          onClick={() => void copyLink()}
          className="min-h-11 w-full bg-white text-zinc-950 hover:bg-zinc-200 sm:w-auto"
        >
          <Copy className="mr-2 size-4" aria-hidden="true" />
          {t('agenda.calendarRelinkCopy')}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={dismiss}
          className="min-h-11 w-full border-white/10 sm:w-auto"
        >
          {t('agenda.calendarRelinkDone')}
        </Button>
      </div>
    </section>
  );
}
