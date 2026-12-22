'use client';

import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import Image from 'next/image';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { PasskeySettings } from '@/components/account/passkey-settings';
import {
  isStrongPassword,
  PASSWORD_POLICY_MESSAGE,
} from '@/lib/security/password-policy';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import {
  Check,
  ChevronDown,
  Copy,
  KeyRound,
  Mail,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';

type Locale = 'pt' | 'en';
type TotpFactor = {
  id: string;
  friendly_name?: string | null;
  status: string;
};

const copy = {
  pt: {
    title: 'Segurança da conta',
    description:
      'Gere o email, a palavra-passe e a autenticação de dois fatores da tua conta.',
    email: 'Endereço de email',
    currentEmail: 'Email atual',
    newEmail: 'Novo endereço de email',
    changeEmail: 'Enviar confirmação',
    emailPending:
      'Pedido enviado. Confirma a alteração através dos emails recebidos. O endereço só muda depois da confirmação.',
    password: 'Palavra-passe',
    currentPassword: 'Palavra-passe atual',
    newPassword: 'Nova palavra-passe',
    confirmPassword: 'Confirmar nova palavra-passe',
    updatePassword: 'Atualizar palavra-passe',
    resetPassword: 'Enviar link de recuperação',
    resetSent:
      'Se a conta estiver ativa, receberás um email com os próximos passos.',
    passwordPolicy:
      'A palavra-passe deve ter pelo menos 12 caracteres, incluindo maiúsculas, minúsculas, números e símbolos.',
    mfa: 'Autenticação multifator',
    mfaDescription:
      'Adiciona uma segunda camada de segurança com uma aplicação autenticadora, como 1Password, Google Authenticator ou Apple Passwords.',
    mfaEnabled: 'Autenticação multifator ativa',
    mfaDisabled: 'Autenticação multifator desativada',
    mfaEnabledDescription:
      'A tua conta exige um código da aplicação autenticadora ao iniciar sessão.',
    mfaDisabledDescription:
      'Apenas a palavra-passe é necessária para iniciar sessão.',
    enableMfa: 'Configurar aplicação autenticadora',
    addAuthenticator: 'Adicionar outro autenticador',
    scanQr: 'Lê este QR code com a tua aplicação autenticadora.',
    manualSecret: 'Ou introduz manualmente esta chave:',
    copySecret: 'Copiar chave',
    verifyCode: 'Código de 6 dígitos',
    confirmMfa: 'Confirmar e ativar',
    cancel: 'Cancelar',
    disableMfa: 'Desativar MFA',
    disableDescription:
      'Introduz o código atual da tua aplicação para confirmar a remoção.',
    confirmDisable: 'Confirmar desativação',
    noEmail: 'Não foi possível obter o email desta sessão.',
    emailRequired: 'Introduz um endereço de email válido.',
    sameEmail: 'O novo endereço é igual ao atual.',
    emailSuccess:
      'Enviámos os pedidos de confirmação para concluir a alteração do email.',
    passwordMismatch: 'As palavras-passe não coincidem.',
    passwordSuccess: 'Palavra-passe atualizada com sucesso.',
    resetError: 'Não foi possível solicitar a recuperação da palavra-passe.',
    mfaEnabledSuccess: 'Autenticação multifator ativada.',
    mfaDisabledSuccess: 'Autenticação multifator desativada.',
    codeInvalid: 'Introduz um código válido de 6 dígitos.',
    loadError: 'Não foi possível carregar as definições de segurança.',
    actionError: 'Não foi possível concluir esta operação.',
    pendingFactor:
      'Existe uma configuração de MFA por concluir. Remove-a para começar novamente.',
    mfaPending: 'Configuração pendente',
    emailAccordionDescription:
      'Endereço atual e confirmação de uma nova morada.',
    passwordAccordionDescription:
      'Atualiza a palavra-passe ou pede um link de recuperação.',
    mfaAccordionDescription:
      'Aplicações autenticadoras e verificação em dois passos.',
    removePending: 'Remover configuração pendente',
    loading: 'A carregar…',
    unavailable: 'Indisponível',
  },
  en: {
    title: 'Account security',
    description:
      'Manage your account email, password and multi-factor authentication.',
    email: 'Email address',
    currentEmail: 'Current email',
    newEmail: 'New email address',
    changeEmail: 'Send confirmation',
    emailPending:
      'Request sent. Confirm the change using the emails received. The address changes only after confirmation.',
    password: 'Password',
    currentPassword: 'Current password',
    newPassword: 'New password',
    confirmPassword: 'Confirm new password',
    updatePassword: 'Update password',
    resetPassword: 'Send recovery link',
    resetSent:
      'If the account is active, you will receive an email with the next steps.',
    passwordPolicy:
      'Use at least 12 characters, including uppercase, lowercase, numbers and symbols.',
    mfa: 'Multi-factor authentication',
    mfaDescription:
      'Add another security layer with an authenticator app such as 1Password, Google Authenticator or Apple Passwords.',
    mfaEnabled: 'Multi-factor authentication enabled',
    mfaDisabled: 'Multi-factor authentication disabled',
    mfaEnabledDescription:
      'Your account requires a code from your authenticator app when signing in.',
    mfaDisabledDescription: 'Only your password is required to sign in.',
    enableMfa: 'Set up authenticator app',
    addAuthenticator: 'Add another authenticator',
    scanQr: 'Scan this QR code with your authenticator app.',
    manualSecret: 'Or enter this key manually:',
    copySecret: 'Copy key',
    verifyCode: '6-digit code',
    confirmMfa: 'Verify and enable',
    cancel: 'Cancel',
    disableMfa: 'Disable MFA',
    disableDescription:
      'Enter the current code from your authenticator app to confirm removal.',
    confirmDisable: 'Confirm disable',
    noEmail: 'Could not read the email for this session.',
    emailRequired: 'Enter a valid email address.',
    sameEmail: 'The new address is the same as the current one.',
    emailSuccess:
      'Confirmation requests were sent to complete the email change.',
    passwordMismatch: 'Passwords do not match.',
    passwordSuccess: 'Password updated successfully.',
    resetError: 'Could not request password recovery.',
    mfaEnabledSuccess: 'Multi-factor authentication enabled.',
    mfaDisabledSuccess: 'Multi-factor authentication disabled.',
    codeInvalid: 'Enter a valid 6-digit code.',
    loadError: 'Could not load security settings.',
    actionError: 'Could not complete this action.',
    pendingFactor:
      'There is an unfinished MFA setup. Remove it to start again.',
    mfaPending: 'Setup pending',
    emailAccordionDescription:
      'Current address and confirmation of a new email.',
    passwordAccordionDescription:
      'Update your password or request a recovery link.',
    mfaAccordionDescription: 'Authenticator apps and two-step verification.',
    removePending: 'Remove pending setup',
    loading: 'Loading…',
    unavailable: 'Unavailable',
  },
} as const;

export function AccountSecuritySettings({
  locale,
  requireCurrentPassword = false,
  emailConfirmationNextPath = '/email-confirmed',
  onSecurityChanged,
}: {
  locale: Locale;
  requireCurrentPassword?: boolean;
  emailConfirmationNextPath?: string;
  onSecurityChanged?: () => Promise<void>;
}) {
  const t = copy[locale];
  const [loading, setLoading] = useState(true);
  const [currentEmail, setCurrentEmail] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [verifiedFactors, setVerifiedFactors] = useState<TotpFactor[]>([]);
  const [pendingFactors, setPendingFactors] = useState<TotpFactor[]>([]);
  const [enrollmentId, setEnrollmentId] = useState<string | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [enrollmentCode, setEnrollmentCode] = useState('');
  const [removalCode, setRemovalCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const supabase = createClient();
    const [userResult, factorsResult] = await Promise.all([
      supabase.auth.getUser(),
      supabase.auth.mfa.listFactors(),
    ]);
    if (userResult.error) throw userResult.error;
    if (factorsResult.error) throw factorsResult.error;
    setCurrentEmail(userResult.data.user?.email ?? '');
    setVerifiedFactors(
      (factorsResult.data.totp ?? []).filter(
        (factor) => factor.status === 'verified',
      ),
    );
    setPendingFactors(
      (factorsResult.data.totp ?? []).filter(
        (factor) => factor.status !== 'verified',
      ),
    );
  }, []);

  useEffect(() => {
    let active = true;
    void refresh()
      .catch((error) => {
        console.error('[ACCOUNT_SECURITY_LOAD_ERROR]', error);
        if (active) toast.error(t.loadError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refresh, t.loadError]);

  async function changeEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = newEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      toast.error(t.emailRequired);
      return;
    }
    if (value === currentEmail.toLowerCase()) {
      toast.error(t.sameEmail);
      return;
    }
    setBusy('email');
    try {
      const supabase = createClient();
      const callback = new URL('/api/auth/callback', window.location.origin);
      callback.searchParams.set('next', emailConfirmationNextPath);
      const { error } = await supabase.auth.updateUser(
        { email: value },
        { emailRedirectTo: callback.toString() },
      );
      if (error) throw error;
      setNewEmail('');
      toast.success(t.emailPending);
    } catch (error) {
      console.error('[ACCOUNT_EMAIL_CHANGE_ERROR]', error);
      toast.error(error instanceof Error ? error.message : t.actionError);
    } finally {
      setBusy(null);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error(t.passwordMismatch);
      return;
    }
    if (!isStrongPassword(newPassword)) {
      toast.error(PASSWORD_POLICY_MESSAGE);
      return;
    }
    setBusy('password');
    try {
      const supabase = createClient();
      const attributes = {
        password: newPassword,
        ...(currentPassword ? { current_password: currentPassword } : {}),
      } as Parameters<typeof supabase.auth.updateUser>[0];
      const { error } = await supabase.auth.updateUser(attributes);
      if (error) throw error;
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await onSecurityChanged?.();
      toast.success(t.passwordSuccess);
    } catch (error) {
      console.error('[ACCOUNT_PASSWORD_CHANGE_ERROR]', error);
      toast.error(error instanceof Error ? error.message : t.actionError);
    } finally {
      setBusy(null);
    }
  }

  async function requestPasswordReset() {
    if (!currentEmail) {
      toast.error(t.noEmail);
      return;
    }
    setBusy('recovery');
    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: currentEmail }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || t.resetError);
      toast.success(t.resetSent);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t.resetError);
    } finally {
      setBusy(null);
    }
  }

  async function beginEnrollment() {
    setBusy('enroll');
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Silentra for Barbers',
      });
      if (error) throw error;
      setEnrollmentId(data.id);
      setQrCode(data.totp.qr_code);
      setSecret(data.totp.secret);
      setEnrollmentCode('');
    } catch (error) {
      console.error('[ACCOUNT_MFA_ENROLL_ERROR]', error);
      toast.error(error instanceof Error ? error.message : t.actionError);
    } finally {
      setBusy(null);
    }
  }

  async function confirmEnrollment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enrollmentId || !/^\d{6}$/.test(enrollmentCode.trim())) {
      toast.error(t.codeInvalid);
      return;
    }
    setBusy('verify-enroll');
    try {
      const supabase = createClient();
      const challenge = await supabase.auth.mfa.challenge({
        factorId: enrollmentId,
      });
      if (challenge.error) throw challenge.error;
      const verification = await supabase.auth.mfa.verify({
        factorId: enrollmentId,
        challengeId: challenge.data.id,
        code: enrollmentCode.trim(),
      });
      if (verification.error) throw verification.error;
      setEnrollmentId(null);
      setQrCode(null);
      setSecret(null);
      setEnrollmentCode('');
      await refresh();
      await onSecurityChanged?.();
      toast.success(t.mfaEnabledSuccess);
    } catch (error) {
      console.error('[ACCOUNT_MFA_VERIFY_ERROR]', error);
      toast.error(error instanceof Error ? error.message : t.actionError);
    } finally {
      setBusy(null);
    }
  }

  async function disableMfa(
    event: FormEvent<HTMLFormElement>,
    factorId: string,
  ) {
    event.preventDefault();
    if (!/^\d{6}$/.test(removalCode.trim())) {
      toast.error(t.codeInvalid);
      return;
    }
    setBusy('disable-mfa');
    try {
      const supabase = createClient();
      const challenge = await supabase.auth.mfa.challenge({ factorId });
      if (challenge.error) throw challenge.error;
      const verification = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.data.id,
        code: removalCode.trim(),
      });
      if (verification.error) throw verification.error;
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (error) throw error;
      setRemovalCode('');
      await refresh();
      await onSecurityChanged?.();
      toast.success(t.mfaDisabledSuccess);
    } catch (error) {
      console.error('[ACCOUNT_MFA_UNENROLL_ERROR]', error);
      toast.error(error instanceof Error ? error.message : t.actionError);
    } finally {
      setBusy(null);
    }
  }

  async function removePendingFactor(factorId: string) {
    setBusy('remove-pending');
    try {
      const { error } = await createClient().auth.mfa.unenroll({ factorId });
      if (error) throw error;
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t.actionError);
    } finally {
      setBusy(null);
    }
  }

  const qrSource = qrCode
    ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qrCode)
    : null;

  const enrollmentForm =
    enrollmentId && qrSource ? (
      <form onSubmit={confirmEnrollment} className="space-y-5">
        <div className="rounded-2xl border border-emerald-300/15 bg-gradient-to-br from-emerald-300/[0.09] via-white/[0.025] to-transparent p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-300/10 text-emerald-200">
              <ShieldCheck className="size-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-zinc-100">
                {locale === 'en'
                  ? 'Step 1 · Connect your app'
                  : 'Passo 1 · Liga a aplicação'}
              </p>
              <p className="mt-0.5 text-xs text-zinc-400">{t.scanQr}</p>
            </div>
          </div>
          <div className="mx-auto flex w-full max-w-[260px] items-center justify-center rounded-2xl bg-white p-3 shadow-xl shadow-black/20">
            <Image
              src={qrSource}
              alt="QR code de configuração MFA"
              width={220}
              height={220}
              unoptimized
              className="h-auto w-full"
            />
          </div>
          {secret ? (
            <div className="mt-4 space-y-2">
              <p className="text-xs font-medium text-zinc-300">
                {t.manualSecret}
              </p>
              <div className="flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-black/20 p-3">
                <code className="min-w-0 flex-1 break-all text-xs leading-5 text-zinc-200">
                  {secret}
                </code>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={t.copySecret}
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(secret)
                      .then(() => toast.success(t.copySecret))
                      .catch(() => toast.error(t.actionError))
                  }
                >
                  <Copy className="size-4" />
                </Button>
              </div>
            </div>
          ) : null}
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl bg-sky-300/10 text-sky-200">
              <Check className="size-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-zinc-100">
                {locale === 'en'
                  ? 'Step 2 · Verify it is you'
                  : 'Passo 2 · Confirma que és tu'}
              </p>
              <p className="mt-0.5 text-xs text-zinc-400">
                {locale === 'en'
                  ? 'Enter the 6-digit code shown in your app.'
                  : 'Introduz o código de 6 dígitos apresentado na aplicação.'}
              </p>
            </div>
          </div>
          <label className="block max-w-sm space-y-2">
            <span className="text-xs font-medium text-zinc-300">
              {t.verifyCode}
            </span>
            <Input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={6}
              value={enrollmentCode}
              onChange={(event) =>
                setEnrollmentCode(
                  event.target.value.replace(/\D/g, '').slice(0, 6),
                )
              }
              placeholder="000000"
              className="h-14 rounded-xl border-white/10 bg-black/20 text-center text-xl tracking-[0.55em] tabular-nums"
            />
          </label>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Button
              type="submit"
              disabled={busy !== null || enrollmentCode.length !== 6}
              className="min-h-11 w-full rounded-xl sm:w-auto"
            >
              {busy === 'verify-enroll' ? (
                <Spinner className="mr-2 size-4" />
              ) : (
                <Check className="mr-2 size-4" />
              )}
              {t.confirmMfa}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy !== null}
              onClick={() => void removePendingFactor(enrollmentId)}
              className="min-h-11 w-full rounded-xl text-zinc-400 sm:w-auto"
            >
              {t.cancel}
            </Button>
          </div>
        </div>
      </form>
    ) : null;

  if (loading) {
    return (
      <section
        id="settings-auth-security"
        className="rounded-2xl border border-white/10 bg-white/[0.025] p-5"
      >
        <div className="flex items-center gap-3 text-sm text-zinc-400">
          <Spinner className="size-4" /> {t.loading}
        </div>
      </section>
    );
  }

  return (
    <section
      id="settings-auth-security"
      className="space-y-5 rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5"
    >
      <div>
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
          <ShieldCheck className="size-4 text-emerald-300" />
          {t.title}
        </div>
        <p className="mt-1 text-xs leading-5 text-zinc-400">{t.description}</p>
      </div>

      <PasskeySettings locale={locale} />

      <div className="space-y-2">
        <details
          id="settings-auth-email"
          open
          className="group min-w-0 overflow-hidden rounded-xl border border-white/[0.08] bg-black/10"
        >
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 [&::-webkit-details-marker]:hidden">
            <span className="flex min-w-0 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.035] text-zinc-400">
                <Mail className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-zinc-100">
                  {t.email}
                </span>
                <span className="mt-0.5 block truncate text-xs text-zinc-400">
                  {currentEmail || t.unavailable}
                </span>
              </span>
            </span>
            <ChevronDown
              className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="space-y-3 border-t border-white/[0.07] px-4 py-4">
            <p className="text-xs leading-5 text-zinc-400">
              {t.emailAccordionDescription}
            </p>
            <form
              onSubmit={changeEmail}
              className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
            >
              <label className="block min-w-0 space-y-1.5">
                <span className="text-xs text-zinc-400">{t.newEmail}</span>
                <Input
                  type="email"
                  autoComplete="email"
                  required
                  value={newEmail}
                  onChange={(event) => setNewEmail(event.target.value)}
                  className="min-h-11 rounded-xl border-white/10 bg-white/[0.04]"
                />
              </label>
              <Button
                type="submit"
                variant="outline"
                disabled={busy !== null || !newEmail.trim()}
                className="min-h-11 w-full rounded-xl border-white/10 sm:w-auto"
              >
                {busy === 'email' ? (
                  <Spinner className="mr-2 size-4" />
                ) : (
                  <Mail className="mr-2 size-4" />
                )}
                {t.changeEmail}
              </Button>
            </form>
          </div>
        </details>

        <details
          id="settings-auth-password"
          className="group min-w-0 overflow-hidden rounded-xl border border-white/[0.08] bg-black/10"
        >
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 [&::-webkit-details-marker]:hidden">
            <span className="flex min-w-0 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.035] text-zinc-400">
                <KeyRound className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-zinc-100">
                  {t.password}
                </span>
                <span className="mt-0.5 block text-xs text-zinc-400">
                  {t.passwordAccordionDescription}
                </span>
              </span>
            </span>
            <ChevronDown
              className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="space-y-3 border-t border-white/[0.07] px-4 py-4">
            <form
              onSubmit={changePassword}
              className="grid min-w-0 gap-3 sm:grid-cols-2"
            >
              <label className="block min-w-0 space-y-1.5">
                <span className="text-xs text-zinc-400">
                  {t.currentPassword}
                </span>
                <Input
                  type="password"
                  autoComplete="current-password"
                  required={requireCurrentPassword}
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  className="min-h-11 rounded-xl border-white/10 bg-white/[0.04]"
                />
              </label>
              <div className="hidden sm:block" aria-hidden="true" />
              <label className="block min-w-0 space-y-1.5">
                <span className="text-xs text-zinc-400">{t.newPassword}</span>
                <Input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={12}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  className="min-h-11 rounded-xl border-white/10 bg-white/[0.04]"
                />
              </label>
              <label className="block min-w-0 space-y-1.5">
                <span className="text-xs text-zinc-400">
                  {t.confirmPassword}
                </span>
                <Input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={12}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className="min-h-11 rounded-xl border-white/10 bg-white/[0.04]"
                />
              </label>
              <p className="text-[11px] leading-5 text-zinc-400 sm:col-span-2">
                {t.passwordPolicy}
              </p>
              <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row">
                <Button
                  type="submit"
                  disabled={busy !== null}
                  className="min-h-11 w-full rounded-xl sm:w-auto"
                >
                  {busy === 'password' ? (
                    <Spinner className="mr-2 size-4" />
                  ) : (
                    <KeyRound className="mr-2 size-4" />
                  )}
                  {t.updatePassword}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => void requestPasswordReset()}
                  disabled={busy !== null}
                  className="min-h-11 w-full rounded-xl text-xs text-zinc-400 hover:text-zinc-100 sm:w-auto"
                >
                  {busy === 'recovery' ? (
                    <Spinner className="mr-2 size-4" />
                  ) : null}
                  {t.resetPassword}
                </Button>
              </div>
            </form>
          </div>
        </details>

        <details
          id="settings-auth-mfa"
          className="group min-w-0 overflow-hidden rounded-2xl border border-emerald-300/15 bg-gradient-to-br from-emerald-300/[0.035] to-transparent"
        >
          <summary className="flex min-h-[76px] cursor-pointer list-none flex-col items-stretch gap-3 px-4 py-4 text-left marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 [&::-webkit-details-marker]:hidden sm:px-5">
            <span className="flex min-w-0 items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-300/15 bg-emerald-300/[0.07] text-emerald-200">
                <Smartphone className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-semibold leading-5 text-zinc-100">
                  {t.mfa}
                </span>
                <span className="mt-1 block whitespace-normal break-words text-xs leading-5 text-zinc-400">
                  {t.mfaAccordionDescription}
                </span>
              </span>
              <ChevronDown
                className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 group-open:rotate-180"
                aria-hidden="true"
              />
            </span>
            <span className="flex min-w-0 items-center pl-14">
              <span
                className={
                  'inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-semibold leading-4 ' +
                  (verifiedFactors.length > 0
                    ? 'border-emerald-300/20 bg-emerald-300/10 text-emerald-200'
                    : pendingFactors.length > 0
                      ? 'border-amber-300/20 bg-amber-300/10 text-amber-200'
                      : 'border-white/10 bg-white/[0.04] text-zinc-400')
                }
              >
                <span
                  className={
                    'size-1.5 shrink-0 rounded-full ' +
                    (verifiedFactors.length > 0
                      ? 'bg-emerald-300'
                      : pendingFactors.length > 0
                        ? 'bg-amber-300'
                        : 'bg-zinc-500')
                  }
                />
                <span className="whitespace-normal break-words">
                  {verifiedFactors.length > 0
                    ? t.mfaEnabled
                    : pendingFactors.length > 0
                      ? t.mfaPending
                      : t.mfaDisabled}
                </span>
              </span>
            </span>
          </summary>
          <div className="space-y-4 border-t border-white/[0.07] px-4 py-5 sm:px-5">
            {!enrollmentForm ? (
              <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.07] bg-black/10 p-4 sm:flex-row sm:items-center">
                <span
                  className={
                    'flex size-10 shrink-0 items-center justify-center rounded-xl ' +
                    (verifiedFactors.length
                      ? 'bg-emerald-300/10 text-emerald-200'
                      : 'bg-white/[0.05] text-zinc-400')
                  }
                >
                  {verifiedFactors.length ? (
                    <ShieldCheck className="size-5" />
                  ) : (
                    <Smartphone className="size-5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-zinc-100">
                    {verifiedFactors.length ? t.mfaEnabled : t.mfaDisabled}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-zinc-400">
                    {verifiedFactors.length
                      ? t.mfaEnabledDescription
                      : t.mfaDisabledDescription}
                  </p>
                </div>
                {verifiedFactors.length === 0 && pendingFactors.length === 0 ? (
                  <Button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void beginEnrollment()}
                    className="min-h-11 w-full rounded-xl sm:w-auto"
                  >
                    {busy === 'enroll' ? (
                      <Spinner className="mr-2 size-4" />
                    ) : (
                      <ShieldCheck className="mr-2 size-4" />
                    )}
                    {t.enableMfa}
                  </Button>
                ) : null}
              </div>
            ) : null}
            {enrollmentForm}
            {pendingFactors.map((factor) => (
              <div
                key={factor.id}
                className="flex flex-col gap-3 rounded-xl border border-amber-300/15 bg-amber-300/[0.045] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-amber-100">
                    {t.mfaPending}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-amber-100/70">
                    {t.pendingFactor}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy !== null}
                  onClick={() => void removePendingFactor(factor.id)}
                  className="min-h-11 rounded-xl border-white/10"
                >
                  {busy === 'remove-pending' ? (
                    <Spinner className="mr-2 size-4" />
                  ) : null}
                  {t.removePending}
                </Button>
              </div>
            ))}
            {verifiedFactors.length > 0 ? (
              <div className="space-y-3">
                <div>
                  <p className="text-sm font-semibold text-zinc-100">
                    {locale === 'en'
                      ? 'Connected authenticators'
                      : 'Autenticadores ligados'}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-zinc-400">
                    {locale === 'en'
                      ? 'Keep at least one authenticator connected to avoid losing access.'
                      : 'Mantém pelo menos um autenticador ligado para não perderes o acesso.'}
                  </p>
                </div>
                {verifiedFactors.map((factor) => (
                  <form
                    key={factor.id}
                    onSubmit={(event) => void disableMfa(event, factor.id)}
                    className="grid min-w-0 gap-3 rounded-xl border border-white/[0.08] bg-black/10 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
                  >
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-zinc-200">
                        {factor.friendly_name ||
                          (locale === 'en'
                            ? 'Authenticator app'
                            : 'Aplicação autenticadora')}
                      </p>
                      <label className="block space-y-1.5">
                        <span className="text-xs text-zinc-400">
                          {t.disableDescription}
                        </span>
                        <Input
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          value={removalCode}
                          onChange={(event) =>
                            setRemovalCode(
                              event.target.value.replace(/\D/g, '').slice(0, 6),
                            )
                          }
                          placeholder="000000"
                          className="min-h-11 rounded-xl border-white/10 bg-white/[0.04] tracking-[0.35em]"
                        />
                      </label>
                    </div>
                    <Button
                      type="submit"
                      variant="outline"
                      disabled={busy !== null || removalCode.length !== 6}
                      className="min-h-11 w-full rounded-xl border-rose-400/20 text-rose-200 hover:bg-rose-400/10 sm:w-auto"
                    >
                      {busy === 'disable-mfa' ? (
                        <Spinner className="mr-2 size-4" />
                      ) : null}
                      {t.disableMfa}
                    </Button>
                  </form>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy !== null}
                  onClick={() => void beginEnrollment()}
                  className="min-h-11 w-full rounded-xl border-white/10 sm:w-auto"
                >
                  {busy === 'enroll' ? (
                    <Spinner className="mr-2 size-4" />
                  ) : (
                    <Smartphone className="mr-2 size-4" />
                  )}
                  {t.addAuthenticator}
                </Button>
              </div>
            ) : null}
          </div>
        </details>
      </div>
    </section>
  );
}
