'use client';

import Image from 'next/image';
import { useState } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { useBarbershop } from '@/context/BarbershopContext';
import { useDashboardLocation } from '@/context/DashboardLocationContext';
import { useLanguage } from '@/context/LanguageContext';
import { DEFAULT_BARBERSHOP_AVATAR } from '@/lib/barbershops/default-media';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

function BrandAvatar({ avatarUrl }: { avatarUrl: string | null }) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const displayedAvatarUrl =
    avatarUrl && failedImageUrl !== avatarUrl
      ? avatarUrl
      : DEFAULT_BARBERSHOP_AVATAR;

  return (
    <span className="relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#202020]">
      <Image
        src={displayedAvatarUrl}
        alt=""
        fill
        sizes="36px"
        className="object-cover"
        unoptimized
        onError={() =>
          setFailedImageUrl(avatarUrl || DEFAULT_BARBERSHOP_AVATAR)
        }
      />
    </span>
  );
}

/**
 * Who the dashboard is about. Roles that manage several barbershops get a
 * menu to move between them; everyone else sees where they work.
 */
export function DashboardLocationSwitcher({
  collapsed = false,
  detail,
}: {
  collapsed?: boolean;
  /** Second line when there is nothing to switch, such as the plan name. */
  detail?: string | null;
}) {
  const { barbershopAvatarUrl, barbershopName } = useBarbershop();
  const { locations, canSwitch, activeLocation, setActiveLocation } =
    useDashboardLocation();
  const { locale } = useLanguage();
  const isEnglish = locale === 'en';
  const accountName =
    barbershopName || (isEnglish ? 'Your barbershop' : 'A tua barbearia');
  const allLabel = isEnglish ? 'All barbershops' : 'Todas as barbearias';

  const identity = (title: string, subtitle: string | null | undefined) => (
    <>
      <BrandAvatar avatarUrl={barbershopAvatarUrl} />
      {collapsed ? null : (
        <span className="min-w-0 flex-1 text-left">
          <span className="block truncate text-sm font-medium text-zinc-100">
            {title}
          </span>
          {subtitle ? (
            <span className="block truncate text-xs text-zinc-400">
              {subtitle}
            </span>
          ) : null}
        </span>
      )}
    </>
  );

  if (!canSwitch) {
    const assigned = locations.length === 1 ? locations[0].name : null;
    const title = assigned ?? accountName;
    return (
      <div
        className={cn(
          'flex min-h-12 items-center',
          collapsed ? 'justify-center' : 'gap-3 px-3',
        )}
        title={collapsed ? title : undefined}
      >
        {identity(
          title,
          assigned && assigned !== accountName ? accountName : detail,
        )}
      </div>
    );
  }

  const title = activeLocation?.name ?? allLabel;
  const options = [
    { id: null, name: allLabel, address: null },
    ...locations,
  ] as Array<{ id: string | null; name: string; address: string | null }>;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={
          isEnglish
            ? `Switch barbershop. Now showing ${title}`
            : `Trocar de barbearia. A mostrar ${title}`
        }
        title={collapsed ? title : undefined}
        className={cn(
          'flex min-h-12 w-full items-center rounded-[var(--silentra-radius-control)] outline-none transition-colors duration-100 hover:bg-[#191919] focus-visible:ring-2 focus-visible:ring-emerald-500 data-[state=open]:bg-[#191919] motion-reduce:transition-none',
          collapsed ? 'justify-center' : 'gap-3 px-3',
        )}
      >
        {activeLocation
          ? identity(activeLocation.name, accountName)
          : identity(accountName, allLabel)}
        {collapsed ? null : (
          <ChevronsUpDown
            className="size-4 shrink-0 text-zinc-500"
            aria-hidden="true"
          />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        sideOffset={6}
        className="z-[70] max-h-80 min-w-58 bg-[#191919]"
      >
        {options.map((option) => {
          const selected = (activeLocation?.id ?? null) === option.id;
          return (
            <DropdownMenuItem
              key={option.id ?? 'all'}
              onSelect={() => setActiveLocation(option.id)}
              aria-current={selected ? 'true' : undefined}
              className="min-h-11 cursor-pointer rounded-md"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate">{option.name}</span>
                {option.address ? (
                  <span className="block truncate text-xs font-normal text-zinc-400">
                    {option.address}
                  </span>
                ) : null}
              </span>
              {selected ? (
                <Check className="size-4 text-primary" aria-hidden="true" />
              ) : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
