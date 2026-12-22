export type SilentraLoaderProps = {
  label?: string;
  fullscreen?: boolean;
  compact?: boolean;
  className?: string;
};

type SilentraLoadingProps = SilentraLoaderProps & {
  variant?: 'fullscreen' | 'compact' | 'dashboard';
  message?: string;
};

/** Loading UI intentionally disabled platform-wide. */
export function SilentraLoader(_props: SilentraLoaderProps) {
  return null;
}

/** Backwards-compatible API; no visual loading state is rendered. */
export function SilentraLoading(_props: SilentraLoadingProps) {
  return null;
}
