'use client';

interface MenuIconProps {
  open: boolean;
  className?: string;
}

/** Compact two-line menu icon used by the public navigation. */
export function MenuIcon({ open, className = 'size-6' }: MenuIconProps) {
  const line =
    'platform-menu-icon__line transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none';

  return (
    <span
      data-icon-swap
      data-state={open ? 'open' : 'closed'}
      className={`inline-grid place-items-center ${className}`}
      aria-hidden="true"
    >
      <svg
        data-platform-icon
        viewBox="0 0 24 24"
        className="size-full"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        focusable="false"
      >
        <path
          d="M3 8h18"
          className={line}
          style={{
            transform: open ? 'translateY(4px) rotate(45deg)' : undefined,
          }}
        />
        <path
          d="M3 16h18"
          className={line}
          style={{
            transform: open ? 'translateY(-4px) rotate(-45deg)' : undefined,
          }}
        />
      </svg>
    </span>
  );
}
