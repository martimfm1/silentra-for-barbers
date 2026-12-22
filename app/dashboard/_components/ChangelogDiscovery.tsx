'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Megaphone, Sparkles, X } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useDashboardNotifications } from '@/app/dashboard/_components/DashboardNotificationsProvider';

type ChangelogEntry = {
  id: string;
  slug: string;
  title_pt: string;
  title_en: string | null;
  excerpt_pt: string;
  excerpt_en: string | null;
  category: 'feature' | 'improvement' | 'fix' | 'security' | 'announcement';
  published_at: string;
};

type FeedPayload = { entries?: ChangelogEntry[] };

const CAMPAIGN_ID = 'changelog-discovery-2026-12';

const CATEGORY_LABELS = {
  feature: { pt: 'Nova funcionalidade', en: 'New feature' },
  improvement: { pt: 'Melhoria', en: 'Improvement' },
  fix: { pt: 'Correção', en: 'Fix' },
  security: { pt: 'Segurança', en: 'Security' },
  announcement: { pt: 'Anúncio', en: 'Announcement' },
} as const;

function formatDate(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value));
}

export function ChangelogDiscovery() {
  const { locale } = useLanguage();
  const isEnglish = locale === 'en';
  const { notifications, markAsRead } = useDashboardNotifications();
  const [entries, setEntries] = useState<ChangelogEntry[]>([]);
  const [dashboardEnabled, setDashboardEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [dismissedCampaignId, setDismissedCampaignId] = useState<string | null>(
    null,
  );
  const [preferenceReady, setPreferenceReady] = useState(false);
  const [savingDismissal, setSavingDismissal] = useState(false);
  const [feedError, setFeedError] = useState(false);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    void fetch('/api/dashboard/changelog-preferences', {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('CHANGELOG_PREFERENCES_FAILED');
        return response.json() as Promise<{
          dashboardEnabled?: boolean;
          dismissedCampaignId?: string | null;
        }>;
      })
      .then(async (preferences) => {
        if (!active) return;
        const enabled = preferences.dashboardEnabled === true;
        setDashboardEnabled(enabled);
        setDismissedCampaignId(preferences.dismissedCampaignId ?? null);
        if (!enabled) return;
        const response = await fetch('/api/changelog?limit=3', {
          cache: 'force-cache',
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('CHANGELOG_FEED_FAILED');
        const feed = (await response.json()) as FeedPayload;
        if (active)
          setEntries(
            Array.isArray(feed.entries) ? feed.entries.slice(0, 3) : [],
          );
      })
      .catch(() => {
        // Fail closed: dashboard discovery is opt-in and remains hidden if preferences cannot load.
        if (active) setFeedError(true);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setPreferenceReady(true);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const unreadSlugs = useMemo(
    () =>
      new Set(
        notifications
          .filter(
            (item) =>
              item.type === 'platform.announcement' && item.read_at === null,
          )
          .map((item) => item.metadata.changelogSlug)
          .filter((slug): slug is string => typeof slug === 'string'),
      ),
    [notifications],
  );

  const dismissBanner = useCallback(async () => {
    if (savingDismissal) return;
    setSavingDismissal(true);
    try {
      const response = await fetch('/api/dashboard/changelog-preferences', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaignId: CAMPAIGN_ID }),
      });
      if (!response.ok) throw new Error('CHANGELOG_DISMISS_FAILED');
      setDismissedCampaignId(CAMPAIGN_ID);
    } catch {
      // Keep the banner visible when persistence fails so the action is not lost.
    } finally {
      setSavingDismissal(false);
    }
  }, [savingDismissal]);

  const handleEntryOpen = useCallback(
    (slug: string) => {
      const notification = notifications.find(
        (item) =>
          item.type === 'platform.announcement' &&
          item.read_at === null &&
          item.metadata.changelogSlug === slug,
      );
      if (notification) void markAsRead(notification.id);
    },
    [markAsRead, notifications],
  );

  const showBanner =
    dashboardEnabled && preferenceReady && dismissedCampaignId !== CAMPAIGN_ID;

  if (!preferenceReady || !dashboardEnabled) return null;

  return (
    <section
      className="mb-6 space-y-4"
      aria-label={isEnglish ? 'Silentra updates' : 'Novidades da Silentra'}
    >
      {showBanner ? (
        <div className="relative overflow-hidden rounded-2xl border border-emerald-400/20 bg-[radial-gradient(ellipse_at_100%_0%,rgba(16,185,129,0.17),transparent_48%),linear-gradient(135deg,#111b19,#101114_68%)] p-4 shadow-[0_16px_44px_rgba(0,0,0,0.18)] sm:p-5">
          <div
            className="pointer-events-none absolute -right-10 -top-12 size-44 rounded-full border border-emerald-300/10"
            aria-hidden="true"
          />
          <div className="relative flex items-start gap-3 sm:gap-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-emerald-300/20 bg-emerald-300/10 text-emerald-300">
              <Megaphone className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/20 bg-emerald-300/[0.08] px-2 py-1 text-[9px] font-bold tracking-[0.16em] text-emerald-200">
                <Sparkles className="size-3" aria-hidden="true" />
                {isEnglish ? 'NEW' : 'NOVIDADE'}
              </span>
              <h2 className="mt-2 text-base font-semibold tracking-tight text-white sm:text-lg">
                {isEnglish
                  ? 'Silentra is evolving.'
                  : 'A Silentra está a evoluir.'}
              </h2>
              <p className="mt-1 max-w-3xl text-xs leading-5 text-zinc-300 sm:text-sm">
                {isEnglish
                  ? 'Discover the new features, improvements and fixes we are constantly bringing to the platform.'
                  : 'Descobre as novas funcionalidades, melhorias e correções que estamos constantemente a implementar na plataforma.'}
              </p>
              <Link
                href="/changelog"
                className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-300 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition-[background-color,transform] duration-100 ease-out hover:bg-emerald-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#111b19]"
              >
                {isEnglish ? 'Explore updates' : 'Explorar novidades'}
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
            <button
              type="button"
              onClick={() => void dismissBanner()}
              disabled={savingDismissal}
              aria-label={
                isEnglish
                  ? 'Dismiss updates banner'
                  : 'Dispensar aviso de novidades'
              }
              className="grid size-9 shrink-0 place-items-center rounded-lg text-zinc-500 transition-colors duration-100 hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:opacity-50"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      <div className="rounded-2xl border border-white/[0.07] bg-white/[0.018] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-zinc-100 sm:text-base">
              {isEnglish ? "What's new?" : 'O que há de novo?'}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {isEnglish
                ? 'The latest product updates.'
                : 'As últimas atualizações da plataforma.'}
            </p>
          </div>
          <Link
            href="/changelog"
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-emerald-300 transition-colors duration-100 hover:bg-emerald-300/10 hover:text-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            {isEnglish ? 'All updates' : 'Ver todas as atualizações'}
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div
            className="mt-4 grid gap-2 sm:grid-cols-3"
            aria-label={isEnglish ? 'Loading updates' : 'A carregar novidades'}
            aria-busy="true"
          >
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="animate-pulse rounded-xl border border-white/[0.05] bg-white/[0.025] p-3 motion-reduce:animate-none"
              >
                <div className="h-3 w-24 rounded bg-white/10" />
                <div className="mt-3 h-4 w-4/5 rounded bg-white/10" />
                <div className="mt-2 h-3 w-full rounded bg-white/[0.06]" />
                <div className="mt-1 h-3 w-2/3 rounded bg-white/[0.06]" />
              </div>
            ))}
          </div>
        ) : feedError ? (
          <p
            className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-4 text-xs text-zinc-400"
            role="status"
          >
            {isEnglish
              ? 'Updates are temporarily unavailable. You can still open the changelog.'
              : 'As novidades estão temporariamente indisponíveis. Podes consultar o Changelog na mesma.'}
          </p>
        ) : entries.length === 0 ? (
          <p
            className="mt-4 rounded-xl border border-dashed border-white/10 px-3 py-5 text-center text-xs text-zinc-500"
            role="status"
          >
            {isEnglish
              ? 'No published updates yet.'
              : 'Ainda não existem atualizações publicadas.'}
          </p>
        ) : (
          <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {entries.map((entry) => {
              const category =
                CATEGORY_LABELS[entry.category] ?? CATEGORY_LABELS.announcement;
              const unread = unreadSlugs.has(entry.slug);
              return (
                <Link
                  key={entry.id}
                  href={`/changelog/${encodeURIComponent(entry.slug)}`}
                  onClick={() => handleEntryOpen(entry.slug)}
                  className="group min-w-0 rounded-xl border border-white/[0.06] bg-white/[0.018] p-3 transition-[border-color,background-color] duration-100 hover:border-emerald-300/20 hover:bg-emerald-300/[0.035] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[10px] font-semibold text-emerald-300">
                      {isEnglish ? category.en : category.pt}
                    </span>
                    <span className="shrink-0 text-[10px] tabular-nums text-zinc-500">
                      {formatDate(entry.published_at, locale)}
                    </span>
                  </div>
                  <div className="mt-2 flex items-start gap-2">
                    <h3 className="min-w-0 flex-1 text-sm font-medium leading-5 text-zinc-100 group-hover:text-white">
                      {isEnglish
                        ? entry.title_en || entry.title_pt
                        : entry.title_pt}
                    </h3>
                    {unread ? (
                      <>
                        <span
                          className="mt-1 size-2 shrink-0 rounded-full bg-emerald-300"
                          aria-hidden="true"
                        />
                        <span className="sr-only">
                          {isEnglish
                            ? 'Unread update'
                            : 'Novidade por consultar'}
                        </span>
                      </>
                    ) : null}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-5 text-zinc-400">
                    {isEnglish
                      ? entry.excerpt_en || entry.excerpt_pt
                      : entry.excerpt_pt}
                  </p>
                  <span className="sr-only">
                    {isEnglish
                      ? 'Read full update'
                      : 'Consultar atualização completa'}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
