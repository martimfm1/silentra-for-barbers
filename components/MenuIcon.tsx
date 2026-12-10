'use client';

interface MenuIconProps {
  open: boolean;
  className?: string;
}

export function MenuIcon({ open, className = 'size-6' }: MenuIconProps) {
  const stateClass = open ? ' is-open' : '';

  return (
    <span
      data-icon-swap
      data-state={open ? 'open' : 'closed'}
      className={className}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        stroke="currentColor"
        className="size-full"
        aria-hidden="true"
      >
        <line x1="3" y1="6" x2="21" y2="6" className={'menu-icon__line menu-icon__line--top' + stateClass} />
        <line x1="3" y1="12" x2="21" y2="12" className={'menu-icon__line menu-icon__line--middle' + stateClass} />
        <line x1="3" y1="18" x2="21" y2="18" className={'menu-icon__line menu-icon__line--bottom' + stateClass} />
      </svg>
    </span>
  );
}
