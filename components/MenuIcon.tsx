'use client';

interface MenuIconProps {
  open: boolean;
  className?: string;
}

export function MenuIcon({ open, className = 'size-6' }: MenuIconProps) {
  const line =
    'absolute left-1/2 top-1/2 h-[1.75px] w-[18px] -translate-x-1/2 rounded-full bg-current transition-transform duration-100 ease-out motion-reduce:transition-none';

  return (
    <span
      data-icon-swap
      data-state={open ? 'open' : 'closed'}
      className={`relative inline-block ${className}`}
      aria-hidden="true"
    >
      <span
        className={`${line} menu-icon__line--top ${open ? 'rotate-45' : '-translate-y-[6px]'}`}
      />
      <span
        className={`${line} menu-icon__line--middle transition-opacity duration-100 ease-out motion-reduce:transition-none ${open ? 'opacity-0' : 'opacity-100'}`}
      />
      <span
        className={`${line} menu-icon__line--bottom ${open ? '-rotate-45' : 'translate-y-[6px]'}`}
      />
    </span>
  );
}
