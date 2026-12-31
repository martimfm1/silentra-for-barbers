import type { ReactNode, SVGProps } from 'react';

type PlatformIconProps = SVGProps<SVGSVGElement> & {
  children: ReactNode;
};

/**
 * Shared SVG frame for the platform's Line MD-inspired icon family.
 * Uses currentColor, a 2 px outline, and rounded caps/joins.
 */
function PlatformIcon({
  children,
  className,
  width = 24,
  height = 24,
  ...props
}: PlatformIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={width}
      height={height}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      aria-hidden="true"
      data-platform-icon
      className={className}
      {...props}
    >
      {children}
    </svg>
  );
}

/** Home icon supplied as the new platform visual reference. */
export function PlatformHomeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <PlatformIcon {...props}>
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10" />
        <path d="M21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9" />
        <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
      </g>
    </PlatformIcon>
  );
}

/** Bell icon supplied as the new platform visual reference. */
export function PlatformBellIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <PlatformIcon {...props}>
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
        <path strokeDasharray="4" strokeDashoffset="0" d="M12 3v2" />
        <path
          strokeDasharray="30"
          strokeDashoffset="0"
          d="M12 5c-3.31 0 -6 2.69 -6 6l0 6c-1 0 -2 1 -2 2h8M12 5c3.31 0 6 2.69 6 6l0 6c1 0 2 1 2 2h-8"
        />
        <path
          strokeDasharray="10"
          strokeDashoffset="0"
          d="M10 20c0 1.1 0.9 2 2 2c1.1 0 2 -0.9 2 -2"
        />
      </g>
    </PlatformIcon>
  );
}

/** Account icon supplied as the new platform visual reference. */
export function PlatformAccountIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <PlatformIcon {...props}>
      <g fill="none" stroke="currentColor" strokeDasharray="28" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
        <path d="M4 21v-1c0 -3.31 2.69 -6 6 -6h4c3.31 0 6 2.69 6 6v1" strokeDashoffset="0" />
        <path d="M12 11c-2.21 0 -4 -1.79 -4 -4c0 -2.21 1.79 -4 4 -4c2.21 0 4 1.79 4 4c0 2.21 -1.79 4 -4 4Z" strokeDashoffset="0" />
      </g>
    </PlatformIcon>
  );
}

export function PlatformArrowRightIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <PlatformIcon {...props}>
      <path d="M4 12h16M13 5l7 7-7 7" />
    </PlatformIcon>
  );
}

export function PlatformAlertTriangleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <PlatformIcon {...props}>
      <path d="M12 8v4m0 4h.01M10.3 3.9 2.8 17a2 2 0 0 0 1.74 3h14.92a2 2 0 0 0 1.74-3l-7.46-13.1a2 2 0 0 0-3.48 0Z" />
    </PlatformIcon>
  );
}

export function PlatformSunIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <PlatformIcon {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
    </PlatformIcon>
  );
}

export function PlatformMoonIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <PlatformIcon {...props}>
      <path d="M20.2 15.1A8.5 8.5 0 0 1 8.9 3.8 8.5 8.5 0 1 0 20.2 15.1Z" />
    </PlatformIcon>
  );
}

export const PLATFORM_MAP_PIN_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" data-platform-icon aria-hidden="true"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>';
