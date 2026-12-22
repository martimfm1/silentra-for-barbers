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
    if (!sitekey || !scriptReady || !containerRef.current || !window.hcaptcha)
      return;

    setWidgetError(false);
    widgetIdRef.current = window.hcaptcha.render(containerRef.current, {
      sitekey,
      theme: 'dark',
      callback: (token) => onTokenChange(token),
      'expired-callback': clearToken,
      'error-callback': () => {
        clearToken();
        setWidgetError(true);
      },
    });

    return () => {
      if (widgetIdRef.current !== null && window.hcaptcha) {
        window.hcaptcha.remove(widgetIdRef.current);
        widgetIdRef.current = null;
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
    <div className="grid justify-items-center gap-2">
      <Script
        src={`https://js.hcaptcha.com/1/api.js?hl=${encodeURIComponent(language)}&render=explicit`}
        strategy="afterInteractive"
        onReady={() => setScriptReady(true)}
        onError={() => setWidgetError(true)}
      />
      <div ref={containerRef} className="min-h-[78px]" />
      {widgetError ? (
        <p role="alert" className="text-center text-xs text-red-300">
          Não foi possível carregar o hCaptcha. Verifica a ligação e tenta
          novamente.
        </p>
      ) : null}
    </div>
  );
}
