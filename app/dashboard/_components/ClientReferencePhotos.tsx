'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Image from 'next/image';
import { ImagePlus, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useLanguage } from '@/context/LanguageContext';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

type ReferencePhoto = {
  id: string;
  createdAt: string;
  signedUrl: string;
};

type ReferencePhotoPayload = {
  consentGranted: boolean;
  consent: { method: 'verbal' | 'written'; grantedAt: string } | null;
  photos: ReferencePhoto[];
  cleanupPending?: boolean;
};

async function authHeaders(sessionExpiredMessage: string) {
  const supabase = createClient();
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();
  if (error || !session?.access_token) throw new Error(sessionExpiredMessage);
  return { Authorization: `Bearer ${session.access_token}` };
}

export function ClientReferencePhotos({ clientId }: { clientId: string }) {
  const { t, locale } = useLanguage();
  const [photos, setPhotos] = useState<ReferencePhoto[]>([]);
  const [consent, setConsent] =
    useState<ReferencePhotoPayload['consent']>(null);
  const [consentGranted, setConsentGranted] = useState(false);
  const [cleanupPending, setCleanupPending] = useState(false);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [consentMethod, setConsentMethod] = useState<'verbal' | 'written'>(
    'verbal',
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function loadPhotos() {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(
        `/api/crm/clients/${encodeURIComponent(clientId)}/reference-photos`,
        {
          headers: await authHeaders(
            t('crmDetail.referencePhotosSessionExpired'),
          ),
          cache: 'no-store',
        },
      );
      const payload = (await response.json()) as ReferencePhotoPayload;
      if (!response.ok)
        throw new Error(t('crmDetail.referencePhotosLoadError'));
      setConsentGranted(payload.consentGranted === true);
      setConsent(payload.consent ?? null);
      setConsentMethod(payload.consent?.method ?? 'verbal');
      setCleanupPending(payload.cleanupPending === true);
      setPhotos(Array.isArray(payload.photos) ? payload.photos : []);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : t('crmDetail.referencePhotosLoadError'),
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(
          `/api/crm/clients/${encodeURIComponent(clientId)}/reference-photos`,
          {
            headers: await authHeaders(
              t('crmDetail.referencePhotosSessionExpired'),
            ),
            cache: 'no-store',
          },
        );
        const payload = (await response.json()) as ReferencePhotoPayload;
        if (!response.ok)
          throw new Error(t('crmDetail.referencePhotosLoadError'));
        if (cancelled) return;
        setConsentGranted(payload.consentGranted === true);
        setConsent(payload.consent ?? null);
        setConsentMethod(payload.consent?.method ?? 'verbal');
        setCleanupPending(payload.cleanupPending === true);
        setPhotos(Array.isArray(payload.photos) ? payload.photos : []);
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : t('crmDetail.referencePhotosLoadError'),
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clientId, t]);

  async function uploadPhoto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedFile || !consentConfirmed || cleanupPending || saving) return;

    setSaving(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.set('file', selectedFile);
      formData.set('consentConfirmed', 'true');
      formData.set('consentMethod', consentMethod);
      const response = await fetch(
        `/api/crm/clients/${encodeURIComponent(clientId)}/reference-photos`,
        {
          method: 'POST',
          headers: await authHeaders(
            t('crmDetail.referencePhotosSessionExpired'),
          ),
          body: formData,
        },
      );
      if (!response.ok) {
        throw new Error(
          response.status === 409
            ? t('crmDetail.referencePhotosLimitReached')
            : t('crmDetail.referencePhotosUploadError'),
        );
      }
      setSelectedFile(null);
      setConsentConfirmed(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadPhotos();
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : t('crmDetail.referencePhotosUploadError'),
      );
    } finally {
      setSaving(false);
    }
  }

  async function deletePhoto(photoId: string) {
    setDeletingId(photoId);
    setError(null);
    try {
      const response = await fetch(
        `/api/crm/clients/${encodeURIComponent(clientId)}/reference-photos/${encodeURIComponent(photoId)}`,
        {
          method: 'DELETE',
          headers: await authHeaders(
            t('crmDetail.referencePhotosSessionExpired'),
          ),
        },
      );
      if (!response.ok)
        throw new Error(t('crmDetail.referencePhotosDeleteError'));
      await loadPhotos();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : t('crmDetail.referencePhotosDeleteError'),
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function withdrawConsent() {
    if (!window.confirm(t('crmDetail.referencePhotosWithdrawConfirm'))) return;
    setWithdrawing(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/crm/clients/${encodeURIComponent(clientId)}/reference-photos`,
        {
          method: 'DELETE',
          headers: await authHeaders(
            t('crmDetail.referencePhotosSessionExpired'),
          ),
        },
      );
      if (!response.ok)
        throw new Error(t('crmDetail.referencePhotosWithdrawError'));
      setPhotos([]);
      setConsent(null);
      setConsentGranted(false);
      setCleanupPending(false);
      setConsentConfirmed(false);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (withdrawError) {
      setError(
        withdrawError instanceof Error
          ? withdrawError.message
          : t('crmDetail.referencePhotosWithdrawError'),
      );
      await loadPhotos();
    } finally {
      setWithdrawing(false);
    }
  }

  const dateLocale = locale === 'en' ? 'en-GB' : 'pt-PT';

  return (
    <Card className="border-white/10 bg-white/[0.03]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ImagePlus className="h-5 w-5" aria-hidden="true" />
          {t('crmDetail.referencePhotosTitle')}
        </CardTitle>
        <CardDescription>
          {t('crmDetail.referencePhotosDescription')}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex items-start gap-3 rounded-xl border border-emerald-400/15 bg-emerald-400/[0.05] p-3 text-sm">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="font-medium text-foreground">
              {consentGranted
                ? t('crmDetail.referencePhotosConsentGranted')
                : t('crmDetail.referencePhotosNoConsent')}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t('crmDetail.referencePhotosPrivacyHint')}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t('crmDetail.referencePhotosSanitizationHint')}
            </p>
            {consent?.grantedAt ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {new Intl.DateTimeFormat(dateLocale, {
                  dateStyle: 'medium',
                }).format(new Date(consent.grantedAt))}
                {' · '}
                {consent.method === 'written'
                  ? t('crmDetail.referencePhotosWritten')
                  : t('crmDetail.referencePhotosVerbal')}
              </p>
            ) : null}
          </div>
        </div>

        {cleanupPending ? (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-3 text-sm text-amber-100 sm:flex-row sm:items-center sm:justify-between"
          >
            <span>{t('crmDetail.referencePhotosCleanupPending')}</span>
            <Button
              type="button"
              variant="outline"
              className="min-h-10 border-amber-300/25 text-amber-100 hover:bg-amber-300/10"
              disabled={withdrawing}
              onClick={() => void withdrawConsent()}
            >
              {withdrawing
                ? t('crmDetail.referencePhotosWithdrawing')
                : t('crmDetail.referencePhotosRetryCleanup')}
            </Button>
          </div>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="rounded-lg border border-red-400/20 bg-red-400/[0.06] px-3 py-2 text-sm text-red-200"
          >
            {error}
          </p>
        ) : null}

        <form
          onSubmit={(event) => void uploadPhoto(event)}
          className="space-y-3"
        >
          <label className="block space-y-2 text-sm font-medium">
            <span>{t('crmDetail.referencePhotosSelect')}</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) =>
                setSelectedFile(event.currentTarget.files?.[0] ?? null)
              }
              className="block min-h-11 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm text-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-foreground"
            />
          </label>
          <p className="text-xs text-muted-foreground">
            {t('crmDetail.referencePhotosUploadHint')}
          </p>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-black/10 p-3 text-sm">
            <input
              type="checkbox"
              checked={consentConfirmed}
              onChange={(event) =>
                setConsentConfirmed(event.currentTarget.checked)
              }
              className="mt-1 size-4 shrink-0 accent-emerald-500"
              required
            />
            <span>{t('crmDetail.referencePhotosConsentConfirm')}</span>
          </label>
          <label className="block space-y-2 text-sm">
            <span className="text-muted-foreground">
              {t('crmDetail.referencePhotosConsentMethod')}
            </span>
            <select
              value={consentMethod}
              onChange={(event) =>
                setConsentMethod(
                  event.currentTarget.value as 'verbal' | 'written',
                )
              }
              disabled={consentGranted}
              className="min-h-11 w-full rounded-xl border border-white/10 bg-black/20 px-3 text-foreground"
            >
              <option value="verbal">
                {t('crmDetail.referencePhotosVerbal')}
              </option>
              <option value="written">
                {t('crmDetail.referencePhotosWritten')}
              </option>
            </select>
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              {t('crmDetail.referencePhotosCount').replace(
                '{count}',
                String(photos.length),
              )}
            </span>
            <Button
              type="submit"
              disabled={
                !selectedFile ||
                !consentConfirmed ||
                cleanupPending ||
                saving ||
                photos.length >= 4
              }
            >
              <Upload className="mr-2 h-4 w-4" aria-hidden="true" />
              {saving
                ? t('crmDetail.referencePhotosUploading')
                : t('crmDetail.referencePhotosUpload')}
            </Button>
          </div>
        </form>

        {loading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t('crmDetail.referencePhotosLoading')}
          </p>
        ) : photos.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-muted-foreground">
            {t('crmDetail.referencePhotosNoPhotos')}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {photos.map((photo) => (
              <article
                key={photo.id}
                className="min-w-0 overflow-hidden rounded-xl border border-white/10 bg-black/20"
              >
                <div className="relative aspect-[4/5]">
                  <Image
                    src={photo.signedUrl}
                    alt={t('crmDetail.referencePhotosImageAlt')}
                    fill
                    unoptimized
                    loading="eager"
                    sizes="(max-width: 640px) 50vw, 25vw"
                    className="object-cover"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 p-2">
                  <span className="min-w-0 truncate text-[10px] text-muted-foreground">
                    {new Intl.DateTimeFormat(dateLocale, {
                      dateStyle: 'medium',
                    }).format(new Date(photo.createdAt))}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9 shrink-0 text-red-300 hover:bg-red-400/10 hover:text-red-200"
                    aria-label={t('crmDetail.referencePhotosDelete')}
                    disabled={deletingId === photo.id}
                    onClick={() => void deletePhoto(photo.id)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}

        {consentGranted ? (
          <div className="flex justify-end border-t border-white/10 pt-4">
            <Button
              type="button"
              variant="outline"
              className="min-h-11 border-red-400/25 text-red-200 hover:bg-red-400/10 hover:text-red-100"
              disabled={withdrawing}
              onClick={() => void withdrawConsent()}
            >
              <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
              {withdrawing
                ? t('crmDetail.referencePhotosWithdrawing')
                : t('crmDetail.referencePhotosWithdraw')}
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
