'use client';

import Link from 'next/link';
import { PlatformBellIcon } from '@/components/ui/platform-icons';
import { useLanguage } from '@/context/LanguageContext';
import { useDashboardNotifications } from '@/app/dashboard/_components/DashboardNotificationsProvider';

export function DashboardNotificationBell() {
  const { unreadCount } = useDashboardNotifications();
  const { locale } = useLanguage();
  const label =
    locale === 'en'
      ? unreadCount > 0
        ? `${unreadCount} unread notifications`
        : 'Notifications'
      : unreadCount > 0
        ? `${unreadCount} notificações por ler`
        : 'Notificações';

  return (
    <Link
      href="/dashboard/notificacoes"
      aria-label={label}
      title={label}
      className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] text-zinc-300 transition-colors hover:bg-[#191919] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
    >
      <PlatformBellIcon className="size-[18px]" />
      {unreadCount > 0 ? (
        <span className="absolute right-0 top-0 inline-flex min-w-5 items-center justify-center rounded-full border-2 border-[#101010] bg-primary px-1 py-0.5 text-xs font-semibold leading-none text-[#101010]">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      ) : null}
    </Link>
  );
}
