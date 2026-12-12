'use client';

import { useLanguage } from '@/context/LanguageContext';
import { Button } from '@/components/ui/button';
import {
  DASHBOARD_MOBILE_NAVIGATION_OPTIONS,
  DEFAULT_DASHBOARD_MOBILE_NAVIGATION,
  MAX_DASHBOARD_MOBILE_NAVIGATION_ITEMS,
  type DashboardNavigationHref,
} from '@/app/dashboard/_components/dashboard-navigation';

const GROUP_LABELS = {
  main: { pt: 'Principal', en: 'Main' },
  management: { pt: 'Gestão', en: 'Management' },
  relationships: { pt: 'Relacionamento', en: 'Customer relationships' },
  growth: { pt: 'Crescimento', en: 'Business growth' },
  account: { pt: 'Conta e ajuda', en: 'Account & support' },
} as const;

export function MobileNavigationSettings({
  selectedItems,
  onChange,
  disabled = false,
}: {
  selectedItems: DashboardNavigationHref[];
  onChange: (items: DashboardNavigationHref[]) => void;
  disabled?: boolean;
}) {
  const { t, locale } = useLanguage();
  const isEnglish = locale === 'en';

  const toggleItem = (href: DashboardNavigationHref, checked: boolean) => {
    if (disabled) return;
    if (checked) {
      if (selectedItems.length >= MAX_DASHBOARD_MOBILE_NAVIGATION_ITEMS) return;
      onChange([...selectedItems, href]);
      return;
    }
    if (selectedItems.length <= 1) return;
    onChange(selectedItems.filter((item) => item !== href));
  };

  return (
    <section className="rounded-2xl border border-white/[.08] bg-white/[.018] p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/[.08] bg-white/[.035] text-zinc-300" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <rect x="5" y="2.75" width="14" height="18.5" rx="2.5" />
              <path d="M9 5.75h6M10 18.25h4" />
            </svg>
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-100">{t('settingsPage.mobileNavigationTitle')}</h3>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-500">{t('settingsPage.mobileNavigationDescription')}</p>
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-emerald-400/15 bg-emerald-400/[.06] px-2.5 py-1 text-[11px] font-medium tabular-nums text-emerald-200">
          {t('settingsPage.mobileNavigationCount', { count: selectedItems.length })}
        </span>
      </div>

      <div className="mt-4 grid gap-4">
        {(['main', 'management', 'relationships', 'growth', 'account'] as const).map((group) => {
          const options = DASHBOARD_MOBILE_NAVIGATION_OPTIONS.filter((item) => item.group === group);
          return (
            <section key={group} className="min-w-0">
              <h4 className="mb-2 text-[10px] font-semibold uppercase tracking-[.15em] text-zinc-500">
                {isEnglish ? GROUP_LABELS[group].en : GROUP_LABELS[group].pt}
              </h4>
              <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                {options.map((item) => {
                  const checked = selectedItems.includes(item.href);
                  const selectedIndex = selectedItems.indexOf(item.href);
                  const limitReached = !checked && selectedItems.length >= MAX_DASHBOARD_MOBILE_NAVIGATION_ITEMS;
                  const lastSelected = checked && selectedItems.length === 1;
                  return (
                    <label
                      key={item.href}
                      className={`flex min-h-11 min-w-0 items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors ${checked ? 'border-emerald-400/25 bg-emerald-400/[.06]' : 'border-white/[.07] bg-white/[.018]'} ${disabled || limitReached || lastSelected ? 'cursor-not-allowed opacity-55' : 'cursor-pointer hover:border-white/15 hover:bg-white/[.04]'}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) => toggleItem(item.href, event.currentTarget.checked)}
                        disabled={disabled || limitReached || lastSelected}
                        className="size-4 shrink-0 accent-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
                      />
                      <span className="min-w-0 flex-1 truncate text-xs font-medium text-zinc-200">
                        {isEnglish ? item.labelEn : item.labelPt}
                      </span>
                      {checked ? (
                        <span className="grid size-5 shrink-0 place-items-center rounded-md bg-emerald-400/15 text-[10px] font-semibold tabular-nums text-emerald-200">
                          {selectedIndex + 1}
                        </span>
                      ) : null}
                    </label>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[.07] pt-3">
        <p className="text-[11px] leading-5 text-zinc-500">
          {t('settingsPage.mobileNavigationLimit')}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled || (selectedItems.length === DEFAULT_DASHBOARD_MOBILE_NAVIGATION.length &&
            selectedItems.every((item, index) => item === DEFAULT_DASHBOARD_MOBILE_NAVIGATION[index]))}
          onClick={() => onChange([...DEFAULT_DASHBOARD_MOBILE_NAVIGATION])}
          className="min-h-9 rounded-lg px-2 text-xs text-zinc-300 hover:bg-white/[.06] hover:text-white"
        >
          {t('settingsPage.mobileNavigationReset')}
        </Button>
      </div>
    </section>
  );
}
