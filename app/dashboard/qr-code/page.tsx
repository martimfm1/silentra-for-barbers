'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Printer,
  QrCode,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { toast } from 'sonner';
import { ManagementPageHeader } from '@/app/dashboard/_components/shared/ManagementPageHeader';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useLanguage } from '@/context/LanguageContext';
import { normalizePublicProfileSlug } from '@/lib/barbershops/public-profile-slug';

function download(href: string, filename: string) {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.click();
}

function WalkInCheckInQrCard() {
  const { locale } = useLanguage();
  const isEnglish = locale === 'en';
  const [config, setConfig] = useState<{
    enabled: boolean;
    url: string;
    waitTimeAdjustmentMinutes: number;
  } | null>(null);
  const [adjustmentInput, setAdjustmentInput] = useState('0');
  const [png, setPng] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/barbershops/check-in-qr', {
        cache: 'no-store',
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload || typeof payload.url !== 'string') {
        throw new Error(
          payload?.error || 'Não foi possível carregar o QR de check-in.',
        );
      }
      setConfig({
        enabled: payload.enabled === true,
        url: payload.url,
        waitTimeAdjustmentMinutes: Number.isInteger(
          payload.waitTimeAdjustmentMinutes,
        )
          ? payload.waitTimeAdjustmentMinutes
          : 0,
      });
      setAdjustmentInput(
        String(
          Number.isInteger(payload.waitTimeAdjustmentMinutes)
            ? payload.waitTimeAdjustmentMinutes
            : 0,
        ),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível carregar o QR de check-in.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!config?.url) {
      setPng('');
      return;
    }
    let active = true;
    void QRCode.toDataURL(config.url, {
      width: 720,
      margin: 2,
      errorCorrectionLevel: 'M',
    })
      .then((value) => {
        if (active) setPng(value);
      })
      .catch(() => {
        if (active)
          setError('Não foi possível gerar a imagem do QR de check-in.');
      });
    return () => {
      active = false;
    };
  }, [config?.url]);

  const update = async (changes: {
    enabled?: boolean;
    rotate?: boolean;
    waitTimeAdjustmentMinutes?: number;
  }) => {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch('/api/barbershops/check-in-qr', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changes),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload || typeof payload.url !== 'string') {
        throw new Error(
          payload?.error || 'Não foi possível guardar o QR de check-in.',
        );
      }
      setConfig({
        enabled: payload.enabled === true,
        url: payload.url,
        waitTimeAdjustmentMinutes: Number.isInteger(
          payload.waitTimeAdjustmentMinutes,
        )
          ? payload.waitTimeAdjustmentMinutes
          : 0,
      });
      setAdjustmentInput(
        String(
          Number.isInteger(payload.waitTimeAdjustmentMinutes)
            ? payload.waitTimeAdjustmentMinutes
            : 0,
        ),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível guardar o QR de check-in.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Check-in presencial por QR Code</CardTitle>
        <CardDescription>
          Os clientes podem entrar na fila ao chegar à barbearia, sem criar
          conta nem fazer uma marcação online.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 md:grid-cols-[220px_1fr]">
        <div className="flex min-h-[220px] items-center justify-center rounded-2xl bg-white p-4">
          {loading ? (
            <Skeleton className="size-44" />
          ) : png ? (
            <img
              src={png}
              alt="QR Code para check-in presencial"
              className="aspect-square w-full max-w-48"
            />
          ) : (
            <div className="text-center text-xs text-zinc-500">
              QR indisponível
            </div>
          )}
        </div>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-zinc-200">
              Estado do check-in
            </span>
            <span
              className={
                config?.enabled
                  ? 'rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-xs text-emerald-300'
                  : 'rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-zinc-400'
              }
            >
              {config?.enabled ? 'Ativo' : 'Pausado'}
            </span>
          </div>
          <p className="text-sm leading-6 text-zinc-400">
            {isEnglish
              ? 'Print this code and place it at reception. The queue is available in the team agenda.'
              : 'Imprime este código e coloca-o na receção. A fila fica disponível na agenda da equipa.'}
          </p>
          <div className="max-w-sm space-y-2 rounded-xl border border-white/10 bg-white/[0.025] p-3">
            <label
              htmlFor="walk-in-wait-adjustment"
              className="text-sm font-medium text-zinc-200"
            >
              {isEnglish
                ? 'Manual wait adjustment (minutes)'
                : 'Ajuste manual da espera (minutos)'}
            </label>
            <div className="flex gap-2">
              <Input
                id="walk-in-wait-adjustment"
                type="number"
                min={-180}
                max={180}
                step={5}
                value={adjustmentInput}
                disabled={loading || saving}
                onChange={(event) => setAdjustmentInput(event.target.value)}
                aria-describedby="walk-in-wait-adjustment-hint"
              />
              <Button
                type="button"
                variant="outline"
                disabled={
                  loading ||
                  saving ||
                  !config ||
                  !/^-?\d+$/.test(adjustmentInput) ||
                  Number(adjustmentInput) < -180 ||
                  Number(adjustmentInput) > 180 ||
                  Number(adjustmentInput) === config.waitTimeAdjustmentMinutes
                }
                onClick={() =>
                  void update({
                    waitTimeAdjustmentMinutes: Number(adjustmentInput),
                  })
                }
              >
                {isEnglish ? 'Save' : 'Guardar'}
              </Button>
            </div>
            <p
              id="walk-in-wait-adjustment-hint"
              className="text-xs text-zinc-500"
            >
              {isEnglish
                ? 'Adds or subtracts up to 180 minutes from reliable estimates. Estimates stay hidden when queue data is incomplete.'
                : 'Adiciona ou retira até 180 minutos às estimativas fiáveis. A estimativa fica oculta quando faltam dados.'}
            </p>
          </div>
          {config?.url && (
            <div className="flex min-w-0 gap-2">
              <Input
                value={config.url}
                readOnly
                aria-label="Link público de check-in"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() =>
                  void navigator.clipboard
                    .writeText(config.url)
                    .then(() => toast.success('Link copiado.'))
                    .catch(() => toast.error('Não foi possível copiar o link.'))
                }
                aria-label="Copiar link de check-in"
              >
                <Copy className="size-4" />
              </Button>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-300">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={loading || saving || !config}
              onClick={() => void update({ enabled: !config?.enabled })}
            >
              {saving
                ? 'A guardar…'
                : config?.enabled
                  ? 'Pausar check-in'
                  : 'Ativar check-in'}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={loading || saving || !config}
              onClick={() => {
                if (
                  window.confirm(
                    'Ao gerar um novo QR, o código antigo deixa de funcionar. Queres continuar?',
                  )
                ) {
                  void update({ rotate: true });
                }
              }}
            >
              <RefreshCw className="size-4" />
              Gerar novo QR
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!png || !config}
              onClick={() => download(png, 'check-in-presencial.png')}
            >
              <Download className="size-4" />
              Descarregar QR
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function QrCodePage() {
  const { t } = useLanguage();
  const defaultText = t('qrCodePage.defaultText');
  const [slug, setSlug] = useState('');
  const [savedSlug, setSavedSlug] = useState('');
  const [resolvedPublicUrl, setResolvedPublicUrl] = useState('');
  const [canCustomize, setCanCustomize] = useState(false);
  const [name, setName] = useState('Barbearia');
  const [text, setText] = useState(defaultText);
  const [savedText, setSavedText] = useState(defaultText);
  const [png, setPng] = useState('');
  const [svg, setSvg] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const normalizedSlug = useMemo(
    () => normalizePublicProfileSlug(slug),
    [slug],
  );
  const publicUrl =
    resolvedPublicUrl ||
    (normalizedSlug
      ? `${(process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || (typeof window === 'undefined' ? '' : window.location.origin)).replace(/\/$/, '')}/barbershops/${encodeURIComponent(normalizedSlug)}`
      : '');
  const loadConfig = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await fetch('/api/barbershops/qr-code', {
        cache: 'no-store',
      });
      const payload = (await response.json().catch(() => null)) as {
        slug?: unknown;
        name?: unknown;
        text?: unknown;
        canCustomize?: unknown;
        publicUrl?: unknown;
        error?: string;
      } | null;
      if (
        !response.ok ||
        !payload ||
        typeof payload.slug !== 'string' ||
        typeof payload.name !== 'string' ||
        typeof payload.text !== 'string' ||
        typeof payload.canCustomize !== 'boolean'
      ) {
        throw new Error(payload?.error || t('qrCodePage.loadError'));
      }

      setSlug(payload.slug);
      setSavedSlug(payload.slug);
      setCanCustomize(payload.canCustomize);
      setResolvedPublicUrl(
        typeof payload.publicUrl === 'string' ? payload.publicUrl : '',
      );
      setName(payload.name);
      setText(payload.text);
      setSavedText(payload.text);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : t('qrCodePage.loadError'),
      );
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);
  useEffect(() => {
    if (!publicUrl) return;
    void Promise.all([
      QRCode.toDataURL(publicUrl, {
        width: 720,
        margin: 2,
        errorCorrectionLevel: 'M',
      }),
      QRCode.toString(publicUrl, {
        type: 'svg',
        margin: 2,
        errorCorrectionLevel: 'M',
      }),
    ]).then(([nextPng, nextSvg]) => {
      setPng(nextPng);
      setSvg(nextSvg);
    });
  }, [publicUrl]);
  const saveSettings = async () => {
    if (!canCustomize) return;
    setSaving(true);
    try {
      const response = await fetch('/api/barbershops/qr-code', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: normalizedSlug, text }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        slug?: string;
        text?: string;
        publicUrl?: string;
        error?: string;
      };
      if (!response.ok || !data.slug || !data.text)
        throw new Error(data.error || t('qrCodePage.saveError'));
      setSlug(data.slug);
      setSavedSlug(data.slug);
      if (typeof data.publicUrl === 'string')
        setResolvedPublicUrl(data.publicUrl);
      setText(data.text);
      setSavedText(data.text);
      toast.success(t('qrCodePage.saveSuccess'));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('qrCodePage.saveError'),
      );
    } finally {
      setSaving(false);
    }
  };
  const copyUrl = async () => {
    await navigator.clipboard.writeText(publicUrl);
    toast.success(t('qrCodePage.copiedUrl'));
  };
  const share = async () => {
    if (navigator.share) {
      await navigator.share({ title: name, text, url: publicUrl });
    } else {
      await copyUrl();
    }
  };
  const print = () => {
    const page = window.open('about:blank', '_blank');
    if (!page) return toast.error(t('qrCodePage.popupError'));

    page.opener = null;
    const doc = page.document;
    doc.title = t('qrCodePage.documentTitle', { name });

    const styles = doc.createElement('style');
    styles.textContent = `
      @page { margin: 12mm; }
      body {
        display: grid;
        place-items: center;
        min-height: 100vh;
        margin: 0;
        font-family: Arial, sans-serif;
      }
      main {
        padding: 36px;
        border: 1px solid #ddd;
        border-radius: 16px;
        text-align: center;
      }
      img {
        width: 360px;
        max-width: 80vw;
      }
      p {
        overflow-wrap: anywhere;
      }
    `;
    doc.head.append(styles);

    const main = doc.createElement('main');
    const heading = doc.createElement('h1');
    heading.textContent = name;

    const image = doc.createElement('img');
    image.src = png;
    image.alt = t('qrCodePage.qrAlt');

    const paragraph = doc.createElement('p');
    paragraph.textContent = text;

    const url = doc.createElement('small');
    url.textContent = publicUrl;

    main.append(heading, image, paragraph, url);
    doc.body.append(main);

    let printStarted = false;
    const printPage = () => {
      if (printStarted) return;
      printStarted = true;
      page.print();
    };
    image.addEventListener('load', printPage, { once: true });
    image.addEventListener('error', printPage, { once: true });
    if (image.complete) page.setTimeout(printPage, 0);
  };
  return (
    <div className="w-full min-w-0">
      <div className="mx-auto max-w-6xl space-y-6">
        <ManagementPageHeader
          icon={QrCode}
          eyebrow={t('qrCodePage.kicker')}
          title={t('qrCodePage.title')}
          description={t('qrCodePage.description')}
          accentClassName="border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
        />
        {loading ? (
          <div className="grid gap-6 lg:grid-cols-2" aria-busy="true">
            <Skeleton className="h-[420px]" />
            <Skeleton className="h-[420px]" />
          </div>
        ) : loadError ? (
          <Card className="border-amber-300/20 bg-amber-300/[0.04]">
            <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
              <div role="alert" className="flex flex-col items-center gap-2">
                <AlertTriangle
                  className="size-7 text-amber-200"
                  aria-hidden="true"
                />
                <h2 className="font-medium">{t('qrCodePage.loadError')}</h2>
                <p className="max-w-lg text-sm text-muted-foreground">
                  {loadError}
                </p>
              </div>
              <Button onClick={() => void loadConfig()} disabled={loading}>
                <RefreshCw className="mr-2 size-4" aria-hidden="true" />
                {t('common.retry')}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
              <Card>
                <CardContent className="p-6 sm:p-8">
                  <div className="mx-auto max-w-sm rounded-2xl bg-white p-5">
                    <p className="text-center text-sm font-semibold text-zinc-900">
                      {name}
                    </p>
                    <img
                      src={png}
                      alt={t('qrCodePage.previewAlt')}
                      className="mt-3 aspect-square w-full"
                    />
                    <p className="mt-4 text-center text-base font-semibold text-zinc-900">
                      {text || defaultText}
                    </p>
                    <p className="mt-2 break-all text-center text-xs text-zinc-500">
                      {publicUrl}
                    </p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>{t('qrCodePage.pageTitle')}</CardTitle>
                  <CardDescription>
                    {t('qrCodePage.pageDescription')}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="silentra-form-field">
                    <label htmlFor="qr-url">{t('qrCodePage.publicUrl')}</label>
                    <div className="flex gap-2">
                      <Input id="qr-url" value={publicUrl} readOnly />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={() => void copyUrl()}
                        aria-label={t('qrCodePage.copyUrl')}
                      >
                        <Copy className="size-4" />
                      </Button>
                    </div>
                  </div>
                  <div className="silentra-form-field">
                    <label htmlFor="qr-slug">
                      {t('qrCodePage.publicSlug')}
                    </label>
                    <div className="flex min-w-0 overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] focus-within:border-emerald-400/30">
                      <span className="hidden shrink-0 items-center border-r border-white/10 px-3 text-xs text-zinc-500 sm:inline-flex">
                        barbers.silentra.me/barbershops/
                      </span>
                      <Input
                        id="qr-slug"
                        value={slug}
                        maxLength={60}
                        disabled={!canCustomize || saving}
                        onChange={(event) => setSlug(event.target.value)}
                        placeholder={t('qrCodePage.slugPlaceholder')}
                        className="min-w-0 border-0 bg-transparent shadow-none focus-visible:ring-0"
                        aria-describedby="qr-slug-hint"
                      />
                    </div>
                    <p
                      id="qr-slug-hint"
                      className="text-xs text-muted-foreground"
                    >
                      {canCustomize
                        ? t('qrCodePage.slugHint')
                        : t('qrCodePage.proFeatureHint')}
                    </p>
                  </div>
                  <div className="silentra-form-field">
                    <label htmlFor="qr-text">
                      {t('qrCodePage.adjacentText')}
                    </label>
                    <Input
                      id="qr-text"
                      value={text}
                      maxLength={160}
                      disabled={!canCustomize || saving}
                      onChange={(event) => setText(event.target.value)}
                    />
                    <div className="flex justify-between gap-3 text-xs text-muted-foreground">
                      <span>{t('qrCodePage.previewPrintHint')}</span>
                      <span className="shrink-0 tabular-nums">
                        {text.length}/160
                      </span>
                    </div>
                  </div>
                  {!canCustomize ? (
                    <p className="rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2.5 text-xs leading-5 text-zinc-500">
                      {t('qrCodePage.proFeatureHint')}
                    </p>
                  ) : null}
                  <Button
                    aria-label={t('qrCodePage.saveSettings')}
                    type="button"
                    onClick={() => void saveSettings()}
                    disabled={
                      !canCustomize ||
                      saving ||
                      (normalizedSlug === savedSlug && text === savedText)
                    }
                    className="min-h-11 w-full sm:w-auto"
                  >
                    {saving ? (
                      t('qrCodePage.saving')
                    ) : (
                      <>
                        <Check className="size-4" />
                        {t('qrCodePage.saveSettings')}
                      </>
                    )}
                  </Button>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => download(png, `${slug}-qr-code.png`)}
                    >
                      <Download className="size-4" />
                      {t('qrCodePage.downloadPng')}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        download(
                          `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
                          `${slug}-qr-code.svg`,
                        )
                      }
                    >
                      <Download className="size-4" />
                      {t('qrCodePage.downloadSvg')}
                    </Button>
                    <Button type="button" variant="outline" onClick={print}>
                      <Printer className="size-4" />
                      {t('qrCodePage.print')}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void share()}
                    >
                      <Share2 className="size-4" />
                      {t('qrCodePage.share')}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
            <Card size="sm">
              <CardHeader>
                <CardTitle>{t('qrCodePage.howToUse')}</CardTitle>
                <CardDescription>
                  Coloca o QR na rececao, em cartoes, junto aos espelhos ou nas
                  redes sociais para levar clientes diretamente ao agendamento.
                </CardDescription>
              </CardHeader>
            </Card>
            <WalkInCheckInQrCard />
          </>
        )}
      </div>
    </div>
  );
}
