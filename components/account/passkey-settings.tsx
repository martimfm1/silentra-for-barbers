'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Fingerprint,
  KeyRound,
  Pencil,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { createClient } from '@/lib/supabase/client';

type Locale = 'pt' | 'en';
type PasskeyItem = {
  id: string;
  friendly_name?: string;
  created_at: string;
  last_used_at?: string;
};

const copy = {
  pt: {
    title: 'Passkeys',
    description:
      'Inicia sessão de forma segura com Face ID, Touch ID, Windows Hello ou o gestor de palavras-passe do teu dispositivo.',
    add: 'Adicionar passkey',
    empty: 'Ainda não tens passkeys registadas.',
    emptyHint:
      'Regista uma chave neste dispositivo para poderes iniciar sessão sem palavra-passe.',
    registered: 'Passkey adicionada com sucesso.',
    renamed: 'Nome da passkey atualizado.',
    deleted: 'Passkey removida.',
    rename: 'Alterar nome',
    save: 'Guardar',
    cancel: 'Cancelar',
    remove: 'Remover',
    created: 'Adicionada',
    lastUsed: 'Última utilização',
    neverUsed: 'Ainda não utilizada',
    defaultName: 'Passkey',
    unsupported:
      'Este navegador ou dispositivo não suporta passkeys neste contexto. Experimenta Safari, Chrome ou Edge num dispositivo compatível, através de HTTPS.',
    disabled:
      'A autenticação por passkey ainda não está ativada no Supabase Auth. Ativa-a em Authentication → Passkeys e configura o domínio barbers.silentra.me.',
    loadError: 'Não foi possível carregar as passkeys.',
    actionError: 'Não foi possível concluir esta operação.',
    invalidName: 'O nome deve ter entre 1 e 120 caracteres.',
    confirmDelete:
      'Queres mesmo remover esta passkey? Poderás continuar a iniciar sessão com email e palavra-passe.',
    securityNote:
      'As passkeys ficam associadas ao domínio barbers.silentra.me. Não alteres o domínio WebAuthn depois de os utilizadores registarem chaves.',
    confirmMfaFirst:
      'Confirma primeiro a autenticação de dois fatores para gerir passkeys.',
  },
  en: {
    title: 'Passkeys',
    description:
      'Sign in securely with Face ID, Touch ID, Windows Hello or your device password manager.',
    add: 'Add passkey',
    empty: 'You have no registered passkeys yet.',
    emptyHint: 'Register a key on this device to sign in without a password.',
    registered: 'Passkey added successfully.',
    renamed: 'Passkey name updated.',
    deleted: 'Passkey removed.',
    rename: 'Rename',
    save: 'Save',
    cancel: 'Cancel',
    remove: 'Remove',
    created: 'Added',
    lastUsed: 'Last used',
    neverUsed: 'Not used yet',
    defaultName: 'Passkey',
    unsupported:
      'This browser or device does not support passkeys in this context. Try Safari, Chrome or Edge on a compatible device over HTTPS.',
    disabled:
      'Passkey authentication is not enabled in Supabase Auth yet. Enable it under Authentication → Passkeys and configure barbers.silentra.me.',
    loadError: 'Could not load passkeys.',
    actionError: 'Could not complete this action.',
    invalidName: 'The name must contain between 1 and 120 characters.',
    confirmDelete:
      'Remove this passkey? You can still sign in with email and password.',
    securityNote:
      'Passkeys are bound to barbers.silentra.me. Do not change the WebAuthn domain after users register credentials.',
    confirmMfaFirst:
      'Verify multi-factor authentication first to manage passkeys.',
  },
} as const;

export function PasskeySettings({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const router = useRouter();
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'disabled' | 'unsupported' | 'error'
  >('loading');
  const [busy, setBusy] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const refresh = useCallback(async () => {
    if (
      typeof window === 'undefined' ||
      !window.isSecureContext ||
      typeof window.PublicKeyCredential === 'undefined' ||
      !navigator.credentials
    ) {
      setStatus('unsupported');
      return;
    }

    const { data, error } = await createClient().auth.passkey.list();
    if (error) {
      if (error.code === 'passkey_disabled') {
        setPasskeys([]);
        setStatus('disabled');
        return;
      }
      throw error;
    }
    setPasskeys(data ?? []);
    setStatus('ready');
  }, []);

  useEffect(() => {
    let active = true;
    void refresh().catch((error) => {
      console.error('[PASSKEY_LIST_ERROR]', error);
      if (active) {
        setStatus('error');
        toast.error(t.loadError);
      }
    });
    return () => {
      active = false;
    };
  }, [refresh, t.loadError]);

  async function ensureManagementAal2(
    supabase: ReturnType<typeof createClient>,
  ) {
    const { data, error } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) throw error;
    if (data.nextLevel === 'aal2' && data.currentLevel !== 'aal2') {
      const nextPath =
        window.location.pathname +
        window.location.search +
        window.location.hash;
      toast.info(t.confirmMfaFirst);
      router.push('/auth/mfa?next=' + encodeURIComponent(nextPath));
      return false;
    }
    return true;
  }

  async function addPasskey() {
    setBusy('add');
    try {
      const supabase = createClient();
      if (!(await ensureManagementAal2(supabase))) return;
      const { error } = await supabase.auth.registerPasskey();
      if (error) throw error;
      await refresh();
      toast.success(t.registered);
    } catch (error) {
      console.error('[PASSKEY_REGISTER_ERROR]', error);
      if ((error as { code?: string })?.code === 'passkey_disabled') {
        setStatus('disabled');
      }
      toast.error(error instanceof Error ? error.message : t.actionError);
    } finally {
      setBusy(null);
    }
  }

  function beginRename(passkey: PasskeyItem) {
    setEditingId(passkey.id);
    setEditingName(passkey.friendly_name ?? t.defaultName);
  }

  async function saveRename(passkeyId: string) {
    const friendlyName = editingName.trim();
    if (!friendlyName || friendlyName.length > 120) {
      toast.error(t.invalidName);
      return;
    }
    setBusy('rename:' + passkeyId);
    try {
      const { error } = await createClient().auth.passkey.update({
        passkeyId,
        friendlyName,
      });
      if (error) throw error;
      setEditingId(null);
      setEditingName('');
      await refresh();
      toast.success(t.renamed);
    } catch (error) {
      console.error('[PASSKEY_RENAME_ERROR]', error);
      toast.error(error instanceof Error ? error.message : t.actionError);
    } finally {
      setBusy(null);
    }
  }

  async function removePasskey(passkeyId: string) {
    if (!window.confirm(t.confirmDelete)) return;
    setBusy('delete:' + passkeyId);
    try {
      const supabase = createClient();
      if (!(await ensureManagementAal2(supabase))) return;
      const { error } = await supabase.auth.passkey.delete({ passkeyId });
      if (error) throw error;
      await refresh();
      toast.success(t.deleted);
    } catch (error) {
      console.error('[PASSKEY_DELETE_ERROR]', error);
      toast.error(error instanceof Error ? error.message : t.actionError);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section
      id="settings-auth-passkeys"
      data-testid="passkey-settings"
      className="space-y-4 rounded-xl border border-emerald-300/15 bg-gradient-to-br from-emerald-300/[0.07] via-white/[0.025] to-transparent p-4 sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-300/20 bg-emerald-300/10 text-emerald-200">
            <Fingerprint className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-100">{t.title}</h3>
            <p className="mt-1 text-xs leading-5 text-zinc-400">
              {t.description}
            </p>
          </div>
        </div>
        <Button
          type="button"
          onClick={() => void addPasskey()}
          disabled={status !== 'ready' || busy !== null}
          className="min-h-10 w-full shrink-0 rounded-xl sm:w-auto"
        >
          {busy === 'add' ? (
            <Spinner className="mr-2 size-4" />
          ) : (
            <Plus className="mr-2 size-4" />
          )}
          {t.add}
        </Button>
      </div>

      {status === 'loading' ? (
        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <Spinner className="size-4" />{' '}
          {locale === 'pt' ? 'A carregar passkeys…' : 'Loading passkeys…'}
        </div>
      ) : status === 'unsupported' ? (
        <p className="rounded-lg border border-amber-300/15 bg-amber-300/[0.06] p-3 text-xs leading-5 text-amber-100/80">
          {t.unsupported}
        </p>
      ) : status === 'disabled' ? (
        <p className="rounded-lg border border-amber-300/15 bg-amber-300/[0.06] p-3 text-xs leading-5 text-amber-100/80">
          {t.disabled}
        </p>
      ) : status === 'error' ? (
        <p className="text-xs text-zinc-400">{t.loadError}</p>
      ) : passkeys.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-black/10 px-4 py-5 text-center">
          <KeyRound
            className="mx-auto size-5 text-zinc-500"
            aria-hidden="true"
          />
          <p className="mt-2 text-sm font-medium text-zinc-200">{t.empty}</p>
          <p className="mt-1 text-xs leading-5 text-zinc-500">{t.emptyHint}</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {passkeys.map((passkey) => (
            <li
              key={passkey.id}
              className="flex min-w-0 flex-col gap-3 rounded-xl border border-white/[0.08] bg-black/10 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-zinc-300">
                  <ShieldCheck className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  {editingId === passkey.id ? (
                    <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                      <Input
                        value={editingName}
                        maxLength={120}
                        onChange={(event) => setEditingName(event.target.value)}
                        aria-label={t.rename}
                        className="min-h-9 rounded-lg border-white/10 bg-white/[0.04]"
                      />
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void saveRename(passkey.id)}
                          disabled={busy !== null}
                          aria-label={t.save}
                        >
                          <Save className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingId(null)}
                          disabled={busy !== null}
                          aria-label={t.cancel}
                        >
                          <X className="size-4" />
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="truncate text-sm font-medium text-zinc-100">
                      {passkey.friendly_name || t.defaultName}
                    </p>
                  )}
                  <p className="mt-1 text-[11px] leading-5 text-zinc-500">
                    {t.created}:{' '}
                    {new Date(passkey.created_at).toLocaleDateString(
                      locale === 'pt' ? 'pt-PT' : 'en-US',
                    )}
                    {' · '}
                    {t.lastUsed}:{' '}
                    {passkey.last_used_at
                      ? new Date(passkey.last_used_at).toLocaleDateString(
                          locale === 'pt' ? 'pt-PT' : 'en-US',
                        )
                      : t.neverUsed}
                  </p>
                </div>
              </div>
              {editingId !== passkey.id ? (
                <div className="flex shrink-0 gap-1 self-end sm:self-auto">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => beginRename(passkey)}
                    disabled={busy !== null}
                    aria-label={t.rename}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => void removePasskey(passkey.id)}
                    disabled={busy !== null}
                    aria-label={t.remove}
                    className="text-rose-300 hover:text-rose-200"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ) : null}
              {busy === 'delete:' + passkey.id ||
              busy === 'rename:' + passkey.id ? (
                <Spinner className="size-4" />
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <p className="text-[11px] leading-5 text-zinc-500">{t.securityNote}</p>
    </section>
  );
}
