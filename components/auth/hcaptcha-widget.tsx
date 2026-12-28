'use client';

import Script from 'next/script';
import { useCallback, useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    hcaptcha?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: 'light' | 'dark';
          callback: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        },
      ) => string | number;
      reset: (widgetId?: string | number) => void;
      remove: (widgetId: string | number) => void;
    };
  }
}

interface HCaptchaWidgetProps {
  onTokenChange: (token: string | null) => void;
  resetKey?: number;
  language?: string;
}

export function HCaptchaWidget({
  onTokenChange,
  resetKey = 0,
  language = 'pt',
}: HCaptchaWidgetProps) {
  const sitekey = process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY;
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | number | null>(null);
  const [scriptReady, setScriptReady] = useState(false);
  const [widgetError, setWidgetError] = useState(false);

  const clearToken = useCallback(() => onTokenChange(null), [onTokenChange]);

  useEffect(() => {
    if (!sitekey || !scriptReady) return;

    let cancelled = false;
    let attempts = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const mountWidget = () => {
      if (cancelled || widgetIdRef.current !== null) return;

      const container = containerRef.current;
      const hcaptcha = window.hcaptcha;

      // The script's load event can fire just before its global API is ready.
      // Retry briefly instead of silently leaving an empty CAPTCHA container.
      if (!container || !hcaptcha) {
        if (attempts < 50) {
          attempts += 1;
          retryTimer = setTimeout(mountWidget, 100);
        } else {
          setWidgetError(true);
        }
        return;
      }

      try {
        setWidgetError(false);
        widgetIdRef.current = hcaptcha.render(container, {
          sitekey,
          theme: 'dark',
          callback: (token) => onTokenChange(token),
          'expired-callback': clearToken,
          'error-callback': () => {
            clearToken();
            setWidgetError(true);
          },
        });
      } catch (error) {
        console.error('[HCAPTCHA_RENDER_ERROR]', error);
        setWidgetError(true);
      }
    };

    mountWidget();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);

      const widgetId = widgetIdRef.current;
      widgetIdRef.current = null;
      if (widgetId !== null && window.hcaptcha) {
        try {
          window.hcaptcha.remove(widgetId);
        } catch (error) {
          console.warn('[HCAPTCHA_REMOVE_ERROR]', error);
        }
      }
    };
  }, [sitekey, scriptReady, resetKey, onTokenChange, clearToken]);

  if (!sitekey) {
    return (
      <p
        role="alert"
        className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200"
      >
        A verificação de segurança ainda não está configurada. Contacta o
        suporte.
      </p>
    );
  }

  return (
    <div className="grid min-h-[90px] justify-items-center gap-2">
      <Script
        src={`https://js.hcaptcha.com/1/api.js?hl=${encodeURIComponent(language)}&render=explicit`}
        strategy="afterInteractive"
        onLoad={() => setScriptReady(true)}
        onReady={() => setScriptReady(true)}
        onError={() => setWidgetError(true)}
      />
      <div ref={containerRef} className="min-h-[78px] w-full" />
      {widgetError ? (
        <p role="alert" className="text-center text-xs text-red-300">
          Não foi possível carregar o hCaptcha. Verifica a ligação, desativa
          temporariamente bloqueadores de conteúdo e tenta novamente.
        </p>
      ) : null}
    </div>
  );
}
