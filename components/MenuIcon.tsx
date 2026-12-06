'use client';

interface MenuIconProps {
  open: boolean;
  className?: string;
}

export function MenuIcon({ open, className = 'size-6' }: MenuIconProps) {
  const base =
    'absolute left-1/2 h-[1.75px] w-[18px] -translate-x-1/2 rounded-full bg-current transition-[top,transform,opacity] duration-300 ease-in-out motion-reduce:transition-none';

  return (
    <span className={`relative inline-block ${className}`} aria-hidden="true">
      <span
        className={`${base} ${open ? 'top-1/2 -translate-y-1/2 rotate-45' : 'top-[6px]'}`}
      />
      <span
        className={`${base} top-1/2 -translate-y-1/2 ${open ? 'scale-x-0 opacity-0' : 'scale-x-100 opacity-100'}`}
      />
      <span
        className={`${base} ${open ? 'top-1/2 -translate-y-1/2 -rotate-45' : 'top-[18px] -translate-y-1/2'}`}
      />
    </span>
  );
}
