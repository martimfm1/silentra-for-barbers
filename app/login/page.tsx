'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Spinner } from '@/components/ui/spinner';
import { SiteNavbar } from '@/components/site-navbar';
import { TermsDrawer } from '@/components/legal/terms-drawer';
import { AuthField } from '@/components/auth/auth-field';
import { HCaptchaWidget } from '@/components/auth/hcaptcha-widget';
import { NextStepsPanel } from '@/components/auth/next-steps-panel';
import { PasswordRules } from '@/components/auth/password-rules';
import { TodayPanel } from '@/components/auth/today-panel';
import { useLanguage } from '@/context/LanguageContext';
import {
  handleLogin,
  handlePasskeyLogin,
  handleRegister,
} from './services/auth-handles';
import { cn } from '@/lib/utils';
import { sanitizeInviteRedirect } from '@/lib/auth/email-confirmation';
import { isStrongPassword } from '@/lib/security/password-policy';

type Tab = 'login' | 'register';

const focus =
  'outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)]';
const textLink =
  'rounded-sm font-medium text-[var(--text-primary)] underline decoration-[#6F6F6F] underline-offset-4 transition-colors hover:decoration-[var(--color-primary)] ' +
  focus;
const submitButton =
  '!h-14 !min-h-14 w-full rounded-[var(--silentra-radius-control)] bg-[var(--color-primary)] text-base font-semibold text-[#101010] shadow-none hover:translate-y-0 hover:bg-[var(--color-light)] hover:text-[#101010] hover:shadow-none disabled:translate-y-0 disabled:bg-[#292929] disabled:!text-[#A3A3A3] disabled:!opacity-100';
const passkeyButton =
  '!h-14 !min-h-14 w-full rounded-[var(--silentra-radius-control)] border-[var(--border-strong)] bg-transparent text-base font-medium text-[var(--text-primary)] shadow-none hover:translate-y-0 hover:border-[#6F6F6F] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] hover:shadow-none disabled:!opacity-100 disabled:!text-[#A3A3A3]';

export default function LoginPage() {
  const { t, locale } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const pt = locale === 'pt';
  // The address decides which form shows, so links, back and reload all agree.
  const activeTab: Tab =
    searchParams.get('tab') === 'register' ? 'register' : 'login';
  const registering = activeTab === 'register';
  const inviteRedirect = sanitizeInviteRedirect(searchParams.get('redirect'));

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [usingPasskey, setUsingPasskey] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [termsError, setTermsError] = useState(false);
  const [passwordError, setPasswordError] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isUnconfirmed, setIsUnconfirmed] = useState(false);
  const [isInvalidCredentials, setIsInvalidCredentials] = useState(false);
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isClientReady, setIsClientReady] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const errorBox = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusHeading = useRef(false);

  useEffect(() => {
    setIsClientReady(true);
  }, []);

  useEffect(() => {
    const requestedEmail = searchParams.get('email');
    const status = searchParams.get('status');
    const errorParam = searchParams.get('error');

    if (requestedEmail) setEmail(requestedEmail);
    if (status === 'registered') setSuccessMsg(t('auth.registered'));
    if (status === 'confirmed') setSuccessMsg(t('auth.confirmed'));
    if (searchParams.get('reset') === 'success')
      setSuccessMsg(t('auth.passwordUpdated'));
    if (errorParam === 'unconfirmed_email') {
      setIsUnconfirmed(true);
      setErrorMsg(t('auth.unconfirmed'));
    } else if (errorParam) {
      // Never print text that arrives in the address.
      setErrorMsg(
        pt
          ? 'Este link já não é válido. Entra na conta ou pede um novo email.'
          : 'This link is no longer valid. Sign in or request a new email.',
      );
    }
  }, [searchParams, t, pt]);

  useEffect(() => {
    if (errorMsg) errorBox.current?.scrollIntoView({ block: 'nearest' });
  }, [errorMsg]);

  const resetCaptcha = () => {
    setCaptchaToken(null);
    setCaptchaResetKey((value) => value + 1);
  };

  useEffect(() => {
    if (!focusHeading.current) return;
    focusHeading.current = false;
    window.scrollTo({ top: 0 });
    heading.current?.focus();
  }, [activeTab]);

  const confirmEmailParams = new URLSearchParams();
  if (email) confirmEmailParams.set('email', email);
  if (inviteRedirect) confirmEmailParams.set('redirect', inviteRedirect);
  const confirmEmailHref = confirmEmailParams.toString()
    ? '/confirm-email?' + confirmEmailParams.toString()
    : '/confirm-email';

  const switchTab = (tab: Tab) => {
    const params = new URLSearchParams({ tab });
    if (inviteRedirect) params.set('redirect', inviteRedirect);
    focusHeading.current = true;
    resetCaptcha();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsUnconfirmed(false);
    setIsInvalidCredentials(false);
    setTermsError(false);
    setPasswordError(false);
    window.history.pushState(null, '', '/login?' + params.toString());
  };

  const alert = errorMsg ? (
    <div
      ref={errorBox}
      id="auth-error"
      role="alert"
      className="scroll-my-28 rounded-[var(--silentra-radius-control)] border border-red-400/40 bg-red-500/10 p-4 text-base leading-relaxed text-red-100"
    >
      <p>{errorMsg}</p>
      {isInvalidCredentials ? (
        <button
          type="button"
          onClick={() => switchTab('register')}
          className={'mt-1 inline-flex min-h-11 items-center ' + textLink}
        >
          {pt ? 'Criar conta' : 'Create an account'}
        </button>
      ) : null}
      {isUnconfirmed ? (
        <Link
          href={confirmEmailHref}
          className={'mt-1 inline-flex min-h-11 items-center ' + textLink}
        >
          {t('auth.resendConfirmation')}
        </Link>
      ) : null}
    </div>
  ) : null;

  const captcha = (
    <div>
      <HCaptchaWidget
        onTokenChange={setCaptchaToken}
        resetKey={captchaResetKey}
        language={pt ? 'pt' : 'en'}
      />
      {isClientReady && !captchaToken && !isSubmitting ? (
        <p
          id="captcha-hint"
          className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]"
        >
          {pt
            ? 'Completa esta verificação para poderes continuar.'
            : 'Complete this check to continue.'}
        </p>
      ) : null}
    </div>
  );

  return (
    <main className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased">
      <SiteNavbar />

      <div className="mx-auto grid w-full max-w-7xl gap-8 px-3 pb-8 pt-28 sm:px-6 sm:pt-32 lg:min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16 lg:px-8 lg:pb-12 lg:pt-32">
        <div className="order-2 px-1 lg:order-1 lg:self-center lg:py-6">
          <div className="mx-auto w-full max-w-[27.5rem] lg:mx-0">
            <h1
              ref={heading}
              tabIndex={-1}
              className="text-balance text-[2.5rem] font-semibold leading-[1.04] tracking-[-0.05em] outline-none sm:text-5xl"
            >
              {registering
                ? inviteRedirect
                  ? pt
                    ? 'Cria a tua conta'
                    : 'Create your account'
                  : pt
                    ? 'Cria a tua barbearia'
                    : 'Create your barbershop'
                : pt
                  ? 'Entra na tua barbearia'
                  : 'Sign in to your barbershop'}
            </h1>
            <p className="mt-4 text-base leading-relaxed text-[var(--text-secondary)]">
              {registering ? (
                <>
                  {inviteRedirect
                    ? pt
                      ? 'Foste convidado para uma equipa. '
                      : 'You were invited to a team. '
                    : pt
                      ? 'Grátis para um barbeiro, sem cartão. '
                      : 'Free for one barber, no card needed. '}
                  <span className="inline-block whitespace-nowrap">
                    {' '}
                    {pt ? 'Já tens conta?' : 'Already have an account?'}{' '}
                    <button
                      id="login-tab"
                      type="button"
                      onClick={() => switchTab('login')}
                      className={
                        '-my-3 inline-flex min-h-11 items-center ' + textLink
                      }
                    >
                      {t('auth.signIn')}
                    </button>
                  </span>
                </>
              ) : (
                <>
                  {pt ? 'Ainda não tens conta?' : 'No account yet?'}{' '}
                  <button
                    id="register-tab"
                    type="button"
                    onClick={() => switchTab('register')}
                    className={
                      '-my-3 inline-flex min-h-11 items-center ' + textLink
                    }
                  >
                    {inviteRedirect
                      ? pt
                        ? 'Criar conta'
                        : 'Create an account'
                      : pt
                        ? 'Criar barbearia grátis'
                        : 'Create a free barbershop'}
                  </button>
                </>
              )}
            </p>

            {successMsg ? (
              <p
                role="status"
                className="mt-6 rounded-[var(--silentra-radius-control)] border border-[var(--color-primary)]/30 bg-[var(--color-primary)]/10 p-4 text-base leading-relaxed text-[var(--color-light)]"
              >
                {successMsg}
              </p>
            ) : null}

            {registering ? (
              <form
                key="register"
                className="mt-6 grid gap-4"
                aria-busy={isSubmitting}
                onSubmit={async (event) => {
                  const strong = isStrongPassword(newPassword);
                  setPasswordError(!strong);
                  setTermsError(!acceptedTerms);
                  if (!strong || !acceptedTerms) {
                    event.preventDefault();
                    document
                      .getElementById(strong ? 'terms' : 'reg-password')
                      ?.focus();
                    return;
                  }
                  await handleRegister({
                    event,
                    setIsSubmitting,
                    setErrorMsg,
                    acceptedTerms,
                    captchaToken,
                    onCaptchaReset: resetCaptcha,
                    termsErrorMessage: t('legal.acceptRequired'),
                    successMessage: t('auth.registered'),
                    redirectPath: inviteRedirect,
                    onSuccess: () => {
                      const params = new URLSearchParams();
                      if (email) params.set('email', email);
                      if (inviteRedirect)
                        params.set('redirect', inviteRedirect);
                      router.push('/confirm-email?' + params.toString());
                    },
                  });
                }}
              >
                <AuthField
                  id="reg-name"
                  name="name"
                  label={t('auth.fullName')}
                  required
                  autoComplete="name"
                />
                <AuthField
                  id="reg-email"
                  name="email"
                  type="email"
                  label={t('auth.email')}
                  required
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
                <AuthField
                  id="reg-phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  label={t('auth.mobilePhone')}
                  required
                  autoComplete="tel"
                  defaultValue="+351"
                />
                <div>
                  <AuthField
                    id="reg-password"
                    name="password"
                    type="password"
                    label={t('auth.password')}
                    required
                    minLength={12}
                    maxLength={128}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => {
                      setNewPassword(event.target.value);
                      setPasswordError(false);
                    }}
                    aria-invalid={passwordError || undefined}
                    aria-describedby={
                      passwordError
                        ? 'reg-password-error reg-password-rules'
                        : 'reg-password-rules'
                    }
                  />
                  <PasswordRules id="reg-password-rules" value={newPassword} />
                  {passwordError ? (
                    <p
                      id="reg-password-error"
                      role="alert"
                      className="mt-2 text-sm text-red-300"
                    >
                      {pt
                        ? 'A palavra-passe ainda não cumpre todos os requisitos.'
                        : 'The password does not meet every requirement yet.'}
                    </p>
                  ) : null}
                </div>

                <div className="mt-2">
                  <div className="flex items-start gap-3 text-base leading-relaxed text-[var(--text-secondary)]">
                    <Checkbox
                      id="terms"
                      checked={acceptedTerms}
                      onCheckedChange={(value) => {
                        setAcceptedTerms(Boolean(value));
                        setTermsError(false);
                      }}
                      aria-invalid={termsError || undefined}
                      aria-describedby={termsError ? 'terms-error' : undefined}
                      className="mt-0.5 size-6 !min-h-6 rounded-[6px] border-[#6F6F6F]"
                    />
                    <div className="min-w-0">
                      <label htmlFor="terms" className="cursor-pointer">
                        {t('legal.agreePrefix')}{' '}
                      </label>
                      <TermsDrawer
                        trigger={
                          <button
                            type="button"
                            className={'!min-h-0 ' + textLink}
                          >
                            {t('legal.termsLink')}
                          </button>
                        }
                      />{' '}
                      <label htmlFor="terms" className="cursor-pointer">
                        {pt ? 'e li a' : 'and have read the'}
                      </label>{' '}
                      <Link
                        href="/privacy"
                        target="_blank"
                        className={textLink}
                      >
                        {pt ? 'Política de Privacidade' : 'Privacy Policy'}
                      </Link>
                      .
                    </div>
                  </div>
                  {termsError ? (
                    <p
                      id="terms-error"
                      role="alert"
                      className="mt-2 text-sm text-red-300"
                    >
                      {t('legal.acceptRequired')}
                    </p>
                  ) : null}
                </div>

                {captcha}
                {alert}

                <Button
                  type="submit"
                  disabled={isSubmitting || !isClientReady || !captchaToken}
                  aria-describedby={captchaToken ? undefined : 'captcha-hint'}
                  className={submitButton}
                >
                  {isSubmitting ? (
                    <>
                      <Spinner className="size-4" aria-hidden="true" />
                      {pt ? 'A criar a conta' : 'Creating the account'}
                    </>
                  ) : pt ? (
                    'Criar conta'
                  ) : (
                    'Create account'
                  )}
                </Button>
              </form>
            ) : (
              <form
                key="login"
                data-testid="login-form"
                data-login-ready={isClientReady ? 'true' : 'false'}
                className="mt-6 grid gap-4"
                aria-busy={isSubmitting}
                onSubmit={(event) => {
                  setUsingPasskey(false);
                  void handleLogin({
                    event,
                    router,
                    setIsSubmitting,
                    captchaToken,
                    onCaptchaReset: resetCaptcha,
                    invalidCredentialsMessage: t('auth.invalidCredentials'),
                    unconfirmedEmailMessage: t('auth.unconfirmedLogin'),
                    professionalAccountRequiredMessage: t(
                      'auth.professionalAccountRequired',
                    ),
                    setErrorMsg: (message) => {
                      setErrorMsg(message);
                      setIsUnconfirmed(message === t('auth.unconfirmedLogin'));
                      setIsInvalidCredentials(
                        message === t('auth.invalidCredentials'),
                      );
                    },
                  });
                }}
              >
                <AuthField
                  id="login-email"
                  name="email"
                  type="email"
                  label={t('auth.email')}
                  required
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  aria-invalid={isInvalidCredentials || undefined}
                  aria-describedby={
                    isInvalidCredentials ? 'auth-error' : undefined
                  }
                />
                <AuthField
                  id="login-password"
                  name="password"
                  type="password"
                  label={t('auth.password')}
                  required
                  autoComplete="current-password"
                  aria-invalid={isInvalidCredentials || undefined}
                  aria-describedby={
                    isInvalidCredentials ? 'auth-error' : undefined
                  }
                  aside={
                    <Link
                      href="/forgot-password"
                      className={
                        'inline-flex min-h-11 items-center text-sm ' + textLink
                      }
                    >
                      {pt ? 'Esqueci-me' : 'Forgot it'}
                      <span className="sr-only">
                        {pt ? ' da palavra-passe' : ', reset password'}
                      </span>
                    </Link>
                  }
                />

                {captcha}
                {alert}

                <Button
                  type="submit"
                  disabled={isSubmitting || !isClientReady || !captchaToken}
                  aria-describedby={captchaToken ? undefined : 'captcha-hint'}
                  className={submitButton}
                >
                  {isSubmitting && !usingPasskey ? (
                    <>
                      <Spinner className="size-4" aria-hidden="true" />
                      {pt ? 'A entrar' : 'Signing in'}
                    </>
                  ) : (
                    t('auth.signIn')
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSubmitting || !isClientReady || !captchaToken}
                  onClick={() => {
                    setUsingPasskey(true);
                    setIsUnconfirmed(false);
                    setIsInvalidCredentials(false);
                    void handlePasskeyLogin({
                      router,
                      setIsSubmitting,
                      setErrorMsg,
                      captchaToken,
                      professionalAccountRequiredMessage: t(
                        'auth.professionalAccountRequired',
                      ),
                      onCaptchaReset: resetCaptcha,
                    });
                  }}
                  className={'-mt-1 ' + passkeyButton}
                >
                  {isSubmitting && usingPasskey ? (
                    <Spinner className="size-4" aria-hidden="true" />
                  ) : (
                    <KeyRound className="size-4" aria-hidden="true" />
                  )}
                  {pt ? 'Continuar com uma passkey' : 'Continue with a passkey'}
                </Button>
              </form>
            )}

            <aside
              aria-label={pt ? 'Área do cliente' : 'Customer area'}
              className="mt-10 border-t border-[var(--border-subtle)] pt-6 text-base leading-relaxed text-[var(--text-secondary)]"
            >
              <p className="font-medium text-[var(--text-primary)]">
                {t('auth.customerAreaTitle')}
              </p>
              <p className="mt-1">{t('auth.customerAreaDescription')}</p>
              <Link
                href="/my-bookings"
                data-haptic="selection"
                className={'mt-1 inline-flex min-h-11 items-center ' + textLink}
              >
                {t('auth.customerAreaLink')}
              </Link>
            </aside>
          </div>
        </div>

        <div
          className={cn(
            'mx-auto w-full max-w-[28rem] lg:max-w-none lg:order-2',
            registering ? 'order-3' : 'order-1',
          )}
        >
          {registering ? (
            <NextStepsPanel invited={Boolean(inviteRedirect)} />
          ) : (
            <TodayPanel />
          )}
        </div>
      </div>
    </main>
  );
}
