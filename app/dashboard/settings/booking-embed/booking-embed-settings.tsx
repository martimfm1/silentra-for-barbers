'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Globe2, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';

type EmbedSettings = {
  enabled: boolean;
  allowedOrigins: string[];
  updatedAt: string | null;
};

const EMPTY_SETTINGS: EmbedSettings = {
  enabled: false,
  allowedOrigins: [],
  updatedAt: null,
};

function normalizeOrigin(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash ||
      !url.hostname.includes('.') ||
      url.hostname === 'localhost' ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(url.hostname)
    ) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function BookingEmbedSettings() {
  const { locale } = useLanguage();
  const isPt = locale === 'pt';
  const [settings, setSettings] = useState<EmbedSettings>(EMPTY_SETTINGS);
  const [initial, setInitial] = useState<EmbedSettings>(EMPTY_SETTINGS);
  const [publicSlug, setPublicSlug] = useState('');
  const [originInput, setOriginInput] = useState('');
  const [originError, setOriginError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const copy = {
    title: isPt ? 'Booking integrado' : 'Embedded booking',
    description: isPt
      ? 'Integra o motor de marcações Silentra diretamente no teu website atual.'
      : 'Integrate the Silentra booking engine directly into your existing website.',
    enabled: isPt ? 'Permitir integração externa' : 'Allow external embedding',
    enabledHint: isPt
      ? 'Só os domínios autorizados abaixo podem carregar o booking integrado.'
      : 'Only the authorized domains below can load the embedded booking flow.',
    domains: isPt ? 'Domínios autorizados' : 'Authorized domains',
    domainHint: isPt
      ? 'Adiciona a origem exata do teu website, incluindo https:// e sem caminhos.'
      : 'Add the exact origin of your website, including https:// and without paths.',
    add: isPt ? 'Adicionar domínio' : 'Add domain',
    placeholder: 'https://www.exemplo.pt',
    save: isPt ? 'Guardar alterações' : 'Save changes',
    loading: isPt ? 'A carregar configuração…' : 'Loading configuration…',
    empty: isPt ? 'Ainda não existem domínios autorizados.' : 'No authorized domains yet.',
    code: isPt ? 'Código de integração' : 'Embed code',
    codeHint: isPt
      ? 'Copia este código e coloca-o no local do website onde queres mostrar as marcações.'
      : 'Copy this snippet into the part of your website where bookings should appear.',
    copy: isPt ? 'Copiar código' : 'Copy code',
    copied: isPt ? 'Código copiado.' : 'Embed code copied.',
    loadError: isPt
      ? 'Não foi possível carregar as definições Enterprise. Confirma que tens acesso ao plano Enterprise.'
      : 'Could not load Enterprise settings. Confirm that your account has Enterprise access.',
    saveError: isPt ? 'Não foi possível guardar as alterações.' : 'Could not save changes.',
    originError: isPt
      ? 'Introduz uma origem HTTPS válida, sem caminho, parâmetros ou wildcard.'
      : 'Enter a valid HTTPS origin without a path, query, or wildcard.',
    duplicate: isPt ? 'Este domínio já está na lista.' : 'This domain is already listed.',
    enableError: isPt
      ? 'Adiciona pelo menos um domínio antes de ativares a integração.'
      : 'Add at least one domain before enabling the embed.',
    limit: isPt ? 'Podes adicionar até 20 domínios.' : 'You can add up to 20 domains.',
    security: isPt ? 'Proteção por domínio' : 'Domain protection',
    securityHint: isPt
      ? 'A origem é validada no servidor. O código de integração, por si só, não concede acesso.'
      : 'The origin is validated server-side. The embed snippet alone does not grant access.',
    noSlug: isPt
      ? 'Não foi possível resolver o endereço público da barbearia.'
      : 'Could not resolve the public barbershop slug.',
    refresh: isPt ? 'Tentar novamente' : 'Try again',
    saved: isPt ? 'Configuração guardada.' : 'Settings saved.',
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsResponse, profileResponse] = await Promise.all([
        fetch('/api/enterprise/booking-embed', { cache: 'no-store' }),
        fetch('/api/barbershops/public-profile', { cache: 'no-store' }),
      ]);
      const [settingsBody, profileBody] = await Promise.all([
        settingsResponse.json().catch(() => null),
        profileResponse.json().catch(() => null),
      ]);
      if (!settingsResponse.ok || !profileResponse.ok || !profileBody?.data?.slug) {
        throw new Error('BOOKING_EMBED_SETTINGS_LOAD_FAILED');
      }
      const next: EmbedSettings = {
        enabled: settingsBody?.enabled === true,
        allowedOrigins: Array.isArray(settingsBody?.allowedOrigins)
          ? settingsBody.allowedOrigins.filter((value: unknown): value is string => typeof value === 'string')
          : [],
        updatedAt: typeof settingsBody?.updatedAt === 'string' ? settingsBody.updatedAt : null,
      };
      setSettings(next);
      setInitial(next);
      setPublicSlug(String(profileBody.data.slug));
    } catch {
      toast.error(copy.loadError);
    } finally {
      setLoading(false);
    }
  }, [copy.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  const dirty = useMemo(
    () => JSON.stringify(settings) !== JSON.stringify(initial),
    [settings, initial],
  );

  const addOrigin = () => {
    const normalized = normalizeOrigin(originInput);
    if (!normalized) {
      setOriginError(copy.originError);
      return;
    }
    if (settings.allowedOrigins.includes(normalized)) {
      setOriginError(copy.duplicate);
      return;
    }
    if (settings.allowedOrigins.length >= 20) {
      setOriginError(copy.limit);
      return;
    }
    setSettings((current) => ({
      ...current,
      allowedOrigins: [...current.allowedOrigins, normalized],
    }));
    setOriginInput('');
    setOriginError('');
  };

  const save = async () => {
    if (settings.enabled && settings.allowedOrigins.length === 0) {
      toast.error(copy.enableError);
      return;
    }
    setSaving(true);
    try {
      const response = await fetch('/api/enterprise/booking-embed', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled: settings.enabled,
          allowedOrigins: settings.allowedOrigins,
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || 'BOOKING_EMBED_SAVE_FAILED');
      const next: EmbedSettings = {
        enabled: body.enabled === true,
        allowedOrigins: Array.isArray(body.allowedOrigins) ? body.allowedOrigins : [],
        updatedAt: typeof body.updatedAt === 'string' ? body.updatedAt : null,
      };
      setSettings(next);
      setInitial(next);
      toast.success(copy.saved);
    } catch {
      toast.error(copy.saveError);
    } finally {
      setSaving(false);
    }
  };

  const embedCode = publicSlug
    ? `<div id="silentra-booking"></div>
<script
  src="https://barbers.silentra.me/silentra-booking.js"
  data-silentra-slug="${publicSlug}"
  data-silentra-target="#silentra-booking"
  async
></script>`
    : '';

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(embedCode);
      toast.success(copy.copied);
    } catch {
      toast.error(isPt ? 'Não foi possível copiar o código.' : 'Could not copy the code.');
    }
  };

  if (loading) {
    return <div className="rounded-2xl border border-white/[.08] bg-white/[.02] p-6 text-sm text-zinc-400">{copy.loading}</div>;
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[.18em] text-emerald-300">SILENTRA ENTERPRISE</p>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">{copy.title}</h1>
        <p className="max-w-2xl text-sm leading-6 text-zinc-400">{copy.description}</p>
      </header>

      <Card className="border-white/[.08] bg-zinc-950/60 text-zinc-100">
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <div className="min-w-0">
            <CardTitle className="text-base">{copy.enabled}</CardTitle>
            <p className="mt-1 text-xs leading-5 text-zinc-500">{copy.enabledHint}</p>
          </div>
          <Switch
            checked={settings.enabled}
            onCheckedChange={(enabled) => setSettings((current) => ({ ...current, enabled }))}
            disabled={settings.allowedOrigins.length === 0}
            aria-label={copy.enabled}
          />
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-zinc-200">{copy.domains}</h2>
              <p className="mt-1 text-xs leading-5 text-zinc-500">{copy.domainHint}</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={originInput}
                onChange={(event) => {
                  setOriginInput(event.target.value);
                  setOriginError('');
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addOrigin();
                  }
                }}
                placeholder={copy.placeholder}
                className="min-h-11 rounded-xl border-white/10 bg-white/[.04] text-zinc-100"
                aria-label={copy.domains}
              />
              <Button type="button" variant="outline" onClick={addOrigin} className="min-h-11 shrink-0 rounded-xl border-white/10">
                <Plus className="mr-2 size-4" />{copy.add}
              </Button>
            </div>
            {originError ? <p className="text-xs text-rose-300" role="alert">{originError}</p> : null}
            {settings.allowedOrigins.length ? (
              <ul className="space-y-2">
                {settings.allowedOrigins.map((origin) => (
                  <li key={origin} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-white/[.07] bg-white/[.025] px-3 py-2.5">
                    <span className="min-w-0 break-all text-sm text-zinc-200">{origin}</span>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-9 shrink-0 text-zinc-400 hover:text-rose-300"
                      onClick={() => setSettings((current) => ({
                        ...current,
                        allowedOrigins: current.allowedOrigins.filter((item) => item !== origin),
                        enabled: current.allowedOrigins.length === 1 ? false : current.enabled,
                      }))}
                      aria-label={isPt ? `Remover ${origin}` : `Remove ${origin}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl border border-dashed border-white/10 px-4 py-5 text-center text-sm text-zinc-500">{copy.empty}</p>
            )}
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-emerald-400/15 bg-emerald-400/[.04] p-3">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-300" aria-hidden="true" />
            <div>
              <p className="text-sm font-medium text-emerald-100">{copy.security}</p>
              <p className="mt-1 text-xs leading-5 text-emerald-100/60">{copy.securityHint}</p>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-white/[.07] pt-4 sm:flex-row sm:justify-end">
            <Button type="button" onClick={() => void load()} variant="ghost" className="min-h-11 rounded-xl text-zinc-400" disabled={saving}>
              <RefreshCw className="mr-2 size-4" />{copy.refresh}
            </Button>
            <Button type="button" onClick={() => void save()} className="min-h-11 rounded-xl" disabled={!dirty || saving}>
              {saving ? <RefreshCw className="mr-2 size-4 animate-spin" /> : <Check className="mr-2 size-4" />}
              {copy.save}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-white/[.08] bg-zinc-950/60 text-zinc-100">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><Globe2 className="size-4 text-emerald-300" />{copy.code}</CardTitle>
          <p className="text-xs leading-5 text-zinc-500">{copy.codeHint}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {publicSlug ? (
            <pre className="overflow-x-auto rounded-xl border border-white/[.07] bg-black/30 p-4 text-xs leading-6 text-zinc-300"><code>{embedCode}</code></pre>
          ) : (
            <p className="text-sm text-amber-300">{copy.noSlug}</p>
          )}
          <div className="flex justify-end">
            <Button type="button" variant="outline" className="min-h-10 rounded-xl border-white/10" onClick={() => void copyCode()} disabled={!embedCode}>
              <Copy className="mr-2 size-4" />{copy.copy}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
