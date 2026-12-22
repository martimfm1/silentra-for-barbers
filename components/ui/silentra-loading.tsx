'use client';
import { useLanguage } from '@/context/LanguageContext';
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
function Placeholder({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={
        'silentra-skeleton-shimmer block rounded-xl bg-white/[0.07] ' +
        className
      }
    />
  );
}
export function SilentraLoader({
  label,
  fullscreen = true,
  compact = false,
  className = '',
}: SilentraLoaderProps) {
  const { locale } = useLanguage();
  const resolved =
    label ?? (locale === 'en' ? 'Loading page' : 'A carregar página');
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={resolved}
      className={
        'flex w-full flex-col items-center justify-center gap-4 ' +
        (fullscreen ? 'min-h-[65vh]' : 'min-h-32') +
        ' ' +
        (compact ? 'flex-row' : '') +
        ' ' +
        className
      }
    >
      <div className={'flex items-center gap-3 ' + (compact ? '' : 'flex-col')}>
        <Placeholder
          className={compact ? 'size-10 rounded-xl' : 'size-14 rounded-2xl'}
        />
        <div className="space-y-2">
          <Placeholder className={compact ? 'h-4 w-32' : 'h-5 w-40'} />
          <Placeholder className="h-3 w-28" />
        </div>
      </div>
      {!compact && (
        <div className="w-full max-w-md space-y-3 px-6">
          <Placeholder className="h-3 w-full" />
          <Placeholder className="h-3 w-5/6" />
          <Placeholder className="h-3 w-2/3" />
        </div>
      )}
    </div>
  );
}
export function SilentraLoading({
  variant = 'fullscreen',
  message,
  label,
  fullscreen,
  className,
}: SilentraLoadingProps) {
  const { locale } = useLanguage();
  const resolved =
    label ??
    message ??
    (locale === 'en' ? 'Loading page' : 'A carregar página');
  return (
    <SilentraLoader
      label={resolved}
      fullscreen={fullscreen ?? variant !== 'compact'}
      compact={variant === 'compact'}
      className={className}
    />
  );
}
export default SilentraLoading;
