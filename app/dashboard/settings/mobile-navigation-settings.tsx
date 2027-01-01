'use client';

import { ArrowDown, ArrowUp } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { usePlanNavigation } from '@/hooks/usePlanNavigation';
import { resolveMobileNavigation } from '@/app/dashboard/_components/dashboard-plan-navigation';
import { Button } from '@/components/ui/button';
import {
  DASHBOARD_MOBILE_NAVIGATION_OPTIONS,
  DEFAULT_DASHBOARD_MOBILE_NAVIGATION,
  MAX_DASHBOARD_MOBILE_NAVIGATION_ITEMS,
  isDashboardMobileNavigationHref,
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
  selectedItems: savedItems,
  onChange,
  disabled = false,
}: {
  selectedItems: DashboardNavigationHref[];
  onChange: (items: DashboardNavigationHref[]) => void;
  disabled?: boolean;
}) {
  const { t, locale } = useLanguage();
  const isEnglish = locale === 'en';
  const { navigation } = usePlanNavigation();
  // Only offer what the plan includes, and show what the bar really displays.
  const availableHrefs = new Set<string>(
    [
      ...navigation.groups.flatMap((group) => group.items),
      ...navigation.account,
      navigation.settings,
    ].map((item) => item.href),
  );
  const selectedItems = resolveMobileNavigation(savedItems, navigation)
    .map((item) => item.href)
    .filter(isDashboardMobileNavigationHref);
  const defaultItems = resolveMobileNavigation(
    DEFAULT_DASHBOARD_MOBILE_NAVIGATION,
    navigation,
  )
    .map((item) => item.href)
    .filter(isDashboardMobileNavigationHref);
  const selectedOptions = selectedItems
    .map((href) =>
      DASHBOARD_MOBILE_NAVIGATION_OPTIONS.find((item) => item.href === href),
    )
    .filter(
      (item): item is (typeof DASHBOARD_MOBILE_NAVIGATION_OPTIONS)[number] =>
        Boolean(item),
    );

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

  const moveItem = (index: number, direction: -1 | 1) => {
    if (disabled) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= selectedItems.length) return;
    const next = [...selectedItems];
    [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
    onChange(next);
  };

  return (
    <section className="silentra-panel w-full min-w-0 space-y-5">
      <div className="flex min-w-0 flex-col items-start gap-3 sm:flex-row sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-100">
              {t('settingsPage.mobileNavigationTitle')}
            </h3>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-500">
              {t('settingsPage.mobileNavigationDescription')}
            </p>
          </div>
        </div>
        <span className="shrink-0 text-xs font-medium tabular-nums text-emerald-200">
          {t('settingsPage.mobileNavigationCount', {
            count: selectedItems.length,
          })}
        </span>
      </div>

      <section
        aria-label={
          isEnglish
            ? 'Navigation preview and order'
            : 'Pré-visualização e ordem da navegação'
        }
        className="silentra-tile w-full min-w-0"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-zinc-400">
            {isEnglish ? 'Your mobile navigation' : 'A tua navegação móvel'}
          </p>
          <span className="text-xs text-zinc-600">
            {isEnglish ? 'Order' : 'Ordem'}
          </span>
        </div>
        <ol className="grid w-full min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
          {selectedOptions.map((item, index) => (
            <li
              key={item.href}
              className="flex min-h-11 min-w-0 items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[#202020] px-2 py-2 sm:px-2.5"
            >
              <span className="grid size-6 shrink-0 place-items-center rounded-md bg-[#202020] text-xs font-semibold tabular-nums text-zinc-300">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1 break-words text-xs font-medium leading-4 text-zinc-200">
                {isEnglish ? item.labelEn : item.labelPt}
              </span>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => moveItem(index, -1)}
                  disabled={disabled || index === 0}
                  aria-label={
                    isEnglish
                      ? `Move ${item.labelEn} up`
                      : `Mover ${item.labelPt} para cima`
                  }
                  className="grid size-11 place-items-center rounded-lg text-zinc-400 transition hover:bg-white/[.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ArrowUp className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => moveItem(index, 1)}
                  disabled={disabled || index === selectedOptions.length - 1}
                  aria-label={
                    isEnglish
                      ? `Move ${item.labelEn} down`
                      : `Mover ${item.labelPt} para baixo`
                  }
                  className="grid size-11 place-items-center rounded-lg text-zinc-400 transition hover:bg-white/[.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ArrowDown className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-zinc-200">
              {isEnglish ? 'Available destinations' : 'Destinos disponíveis'}
            </h4>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              {isEnglish
                ? 'Choose what appears in the mobile navigation.'
                : 'Escolhe o que aparece na navegação do telemóvel.'}
            </p>
          </div>
          <p className="text-xs tabular-nums text-zinc-500">
            {selectedItems.length}/{MAX_DASHBOARD_MOBILE_NAVIGATION_ITEMS}
          </p>
        </div>
        {(
          ['main', 'management', 'relationships', 'growth', 'account'] as const
        ).map((group) => {
          const options = DASHBOARD_MOBILE_NAVIGATION_OPTIONS.filter(
            (item) => item.group === group && availableHrefs.has(item.href),
          );
          if (options.length === 0) return null;
          return (
            <section key={group} className="min-w-0">
              <h5 className="mb-2 break-words text-xs font-semibold text-zinc-500 sm:">
                {isEnglish ? GROUP_LABELS[group].en : GROUP_LABELS[group].pt}
              </h5>
              <div className="grid min-w-0 grid-cols-1 gap-2 xl:grid-cols-2">
                {options.map((item) => {
                  const checked = selectedItems.includes(item.href);
                  const limitReached =
                    !checked &&
                    selectedItems.length >=
                      MAX_DASHBOARD_MOBILE_NAVIGATION_ITEMS;
                  const lastSelected = checked && selectedItems.length === 1;
                  return (
                    <label
                      key={item.href}
                      className={`!flex !w-full !min-w-0 !flex-row items-center gap-2.5 rounded-xl border px-3 py-3 transition-colors sm:gap-3 ${checked ? 'border-[#F5F5F5] bg-[#202020]' : 'border-white/[.07] bg-white/[.018]'} ${disabled || limitReached || lastSelected ? 'cursor-not-allowed opacity-55' : 'cursor-pointer hover:border-white/15 hover:bg-white/[.04]'}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) =>
                          toggleItem(item.href, event.currentTarget.checked)
                        }
                        disabled={disabled || limitReached || lastSelected}
                        className="!inline-block !h-5 !w-5 !min-w-5 !max-w-5 !shrink-0 !p-0 !m-0 !align-middle accent-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
                      />
                      <span className="!block !w-auto !min-w-0 !flex-1 !whitespace-normal text-left text-xs font-medium leading-5 text-zinc-200 [writing-mode:horizontal-tb] [overflow-wrap:normal]">
                        {isEnglish ? item.labelEn : item.labelPt}
                      </span>
                      {checked ? (
                        <span className="shrink-0 text-xs font-semibold tabular-nums text-emerald-200">
                          {selectedItems.indexOf(item.href) + 1}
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

      <div className="flex flex-col gap-3 border-t border-white/[.07] pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-5 text-zinc-500">
          {t('settingsPage.mobileNavigationLimit')}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={
            disabled ||
            (selectedItems.length === defaultItems.length &&
              selectedItems.every(
                (item, index) => item === defaultItems[index],
              ))
          }
          onClick={() => onChange(defaultItems)}
          className="min-h-11 w-full rounded-md border-white/10 bg-white/[.025] text-xs text-zinc-200 hover:bg-white/[.07] sm:w-auto"
        >
          {t('settingsPage.mobileNavigationReset')}
        </Button>
      </div>
    </section>
  );
}
