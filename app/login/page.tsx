'use client';

import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  BellRing,
  CalendarDays,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  LayoutDashboard,
  LockKeyhole,
  Mail,
  Phone,
  User,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { SiteNavbar } from '@/components/site-navbar';
import { TermsDrawer } from '@/components/legal/terms-drawer';
import { HCaptchaWidget } from '@/components/auth/hcaptcha-widget';
import { useLanguage } from '@/context/LanguageContext';
import {
  handleLogin,
  handlePasskeyLogin,
  handleRegister,
} from './services/auth-handles';
import { sanitizeInviteRedirect } from '@/lib/auth/email-confirmation';

export default function LoginPage() {
  const { t, locale } = useLanguage();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isUnconfirmed, setIsUnconfirmed] = useState(false);
  const [isInvalidCredentials, setIsInvalidCredentials] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [isClientReady, setIsClientReady] = useState(false);
  const [inviteRedirect, setInviteRedirect] = useState<string | null>(null);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const loginEmailHintId = useId();

  useEffect(() => {
    setIsClientReady(true);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get('tab');
    const requestedEmail = params.get('email');
    const status = params.get('status');
    const errorParam = params.get('error');
    setInviteRedirect(sanitizeInviteRedirect(params.get('redirect')));

    if (requestedTab === 'register') setActiveTab('register');
    if (requestedEmail) setLoginEmail(requestedEmail);

    if (status === 'registered') setSuccessMsg(t('auth.registered'));
    if (status === 'confirmed') setSuccessMsg(t('auth.confirmed'));
    if (errorParam === 'unconfirmed_email') {
      setIsUnconfirmed(true);
      setErrorMsg(t('auth.unconfirmed'));
    }
  }, [t]);

  const confirmEmailParams = new URLSearchParams();
  if (loginEmail) confirmEmailParams.set('email', loginEmail);
  if (inviteRedirect) confirmEmailParams.set('redirect', inviteRedirect);
  const confirmEmailHref = confirmEmailParams.toString()
    ? '/confirm-email?' + confirmEmailParams.toString()
    : '/confirm-email';

  const clearMessages = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsUnconfirmed(false);
    setIsInvalidCredentials(false);
  };

  const switchTab = (tab: 'login' | 'register') => {
    setActiveTab(tab);
    setCaptchaToken(null);
    setCaptchaResetKey((value) => value + 1);
    clearMessages();
  };

  return (
    <TooltipProvider delayDuration={300}>
      <main className="min-h-dvh bg-[#171719] text-[#F5F5F5] antialiased">
        <div className="flex min-h-dvh flex-col">
          <SiteNavbar />

          <section className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-8 px-4 pb-8 pt-24 sm:px-6 sm:pt-28 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-20 lg:px-8 lg:pb-12 lg:pt-32">
            <div className="order-1 w-full max-w-[500px] justify-self-center lg:justify-self-start">
              <Card className="w-full gap-0 rounded-2xl border-[#36363C] bg-[#202023] py-0 text-[#F5F5F5] shadow-[0_24px_70px_rgba(0,0,0,0.28)] backdrop-blur-none transition-none hover:translate-y-0 hover:border-[#36363C] hover:bg-[#202023] hover:shadow-[0_24px_70px_rgba(0,0,0,0.28)]">
                <CardHeader className="space-y-5 p-5 sm:p-7">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#34D399]">
                      {t('auth.reservedArea')}
                    </p>
                    <span className="inline-flex items-center gap-2 text-sm text-[#A1A1AA]">
                      <span
                        aria-hidden="true"
                        className="size-2 rounded-full bg-[#34D399]"
                      />
                      Silentra for Barbers
                    </span>
                  </div>

                  <div
                    role="group"
                    aria-label={locale === 'en' ? 'Account access' : 'Tipo de acesso'}
                    className="grid grid-cols-2 gap-1 rounded-xl border border-[#3A3A40] bg-[#171719] p-1"
                  >
                    <button
                      id="login-tab"
                      type="button"
                      aria-pressed={activeTab === 'login'}
                      onClick={() => switchTab('login')}
                      className={
                        activeTab === 'login'
                          ? 'min-h-12 rounded-[10px] bg-[#34D399] px-4 text-base font-semibold text-[#171719] shadow-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#34D399] focus-visible:ring-offset-2 focus-visible:ring-offset-[#171719]'
                          : 'min-h-12 rounded-[10px] px-4 text-base font-semibold text-[#A1A1AA] outline-none transition-colors hover:bg-white/[0.06] hover:text-[#F5F5F5] focus-visible:ring-2 focus-visible:ring-[#34D399]'
                      }
                    >
                      {t('auth.loginTab')}
                    </button>
                    <button
                      id="register-tab"
                      type="button"
                      aria-pressed={activeTab === 'register'}
                      onClick={() => switchTab('register')}
                      className={
                        activeTab === 'register'
                          ? 'min-h-12 rounded-[10px] bg-[#34D399] px-4 text-base font-semibold text-[#171719] shadow-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#34D399] focus-visible:ring-offset-2 focus-visible:ring-offset-[#171719]'
                          : 'min-h-12 rounded-[10px] px-4 text-base font-semibold text-[#A1A1AA] outline-none transition-colors hover:bg-white/[0.06] hover:text-[#F5F5F5] focus-visible:ring-2 focus-visible:ring-[#34D399]'
                      }
                    >
                      {t('auth.registerTab')}
                    </button>
                  </div>

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeTab}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                    >
                      <CardTitle className="font-heading text-2xl font-semibold tracking-tight text-[#F5F5F5]">
                        {activeTab === 'login'
                          ? t('auth.welcomeBack')
                          : t('auth.createWorkspace')}
                      </CardTitle>
                      <CardDescription className="mt-2 text-base leading-relaxed text-[#A1A1AA]">
                        {activeTab === 'login'
                          ? t('auth.loginCredentials')
                          : t('auth.createWorkspaceSubtitle')}
                      </CardDescription>
                    </motion.div>
                  </AnimatePresence>
                </CardHeader>

                <CardContent className="space-y-5 px-5 pb-6 pt-0 sm:px-7 sm:pb-7">
                  {successMsg ? (
                    <div
                      className="flex items-start gap-3 rounded-xl border border-[#34D399]/25 bg-[#34D399]/10 p-4 text-base leading-relaxed text-[#B8F5DA]"
                      role="status"
                      aria-live="polite"
                    >
                      <CheckCircle2
                        className="mt-0.5 size-5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{successMsg}</span>
                    </div>
                  ) : null}

                  {errorMsg ? (
                    <div
                      className="space-y-3 rounded-xl border border-red-400/35 bg-red-500/10 p-4 text-base leading-relaxed text-red-200"
                      role="alert"
                      aria-live="assertive"
                    >
                      <p>{errorMsg}</p>
                      {isInvalidCredentials ? (
                        <div className="space-y-1">
                          <p className="text-sm text-red-100/90">
                            {locale === 'en'
                              ? 'Check your email and password, or create an account.'
                              : 'Confirma o email e a palavra-passe ou cria uma conta.'}
                          </p>
                          <button
                            type="button"
                            onClick={() => switchTab('register')}
                            className="inline-flex min-h-11 items-center rounded-[10px] border border-white/15 bg-white/[0.06] px-4 text-base font-semibold text-[#F5F5F5] transition-colors hover:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
                          >
                            {t('auth.registerTab')}
                          </button>
                        </div>
                      ) : null}
                      {isUnconfirmed ? (
                        <div className="space-y-1">
                          <p className="text-sm text-red-100/90">
                            {locale === 'en'
                              ? 'Open the confirmation email or request a new one.'
                              : 'Abre o email de confirmação ou pede um novo envio.'}
                          </p>
                          <Link
                            href={confirmEmailHref}
                            className="inline-flex min-h-11 items-center rounded-[10px] border border-red-300/30 bg-red-400/10 px-4 text-base font-semibold text-[#F5F5F5] transition-colors hover:bg-red-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
                          >
                            {t('auth.resendConfirmation')}
                          </Link>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {activeTab === 'login' ? (
                    <form
                      data-testid="login-form"
                      data-login-ready={isClientReady ? 'true' : 'false'}
                      className="grid gap-4"
                      aria-busy={isSubmitting}
                      onSubmit={(event) =>
                        handleLogin({
                          event,
                          router,
                          setIsSubmitting,
                          captchaToken,
                          onCaptchaReset: () => {
                            setCaptchaToken(null);
                            setCaptchaResetKey((value) => value + 1);
                          },
                          invalidCredentialsMessage: t(
                            'auth.invalidCredentials',
                          ),
                          unconfirmedEmailMessage: t('auth.unconfirmedLogin'),
                          setErrorMsg: (message) => {
                            setErrorMsg(message);
                            setIsUnconfirmed(
                              message === t('auth.unconfirmedLogin'),
                            );
                            setIsInvalidCredentials(
                              message === t('auth.invalidCredentials'),
                            );
                          },
                        })
                      }
                    >
                      <div className="space-y-2">
                        <Label
                          htmlFor="login-email"
                          className="text-base font-medium text-[#F5F5F5]"
                        >
                          {t('auth.emailAddress')}
                        </Label>
                        <div className="relative">
                          <Mail
                            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#A1A1AA]"
                            aria-hidden="true"
                          />
                          <Input
                            id="login-email"
                            name="email"
                            type="email"
                            required
                            autoComplete="email"
                            value={loginEmail}
                            onChange={(event) =>
                              setLoginEmail(event.target.value)
                            }
                            placeholder="admin@barbearia.pt"
                            aria-describedby={loginEmailHintId}
                            className="!min-h-12 !h-12 !rounded-[10px] !border-[#3A3A40] !bg-[#171719] !px-11 !text-base !text-[#F5F5F5] placeholder:!text-[#777780] hover:!border-[#55555D] focus-visible:!border-[#34D399] focus-visible:!ring-[#34D399]/20"
                          />
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                aria-label={
                                  locale === 'en'
                                    ? 'Email information'
                                    : 'Informação sobre o email'
                                }
                                className="absolute right-1 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:text-[#F5F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
                              >
                                <Info className="size-4" aria-hidden="true" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent id={loginEmailHintId}>
                              {t('auth.verifiedEmailHint')}
                            </TooltipContent>
                          </Tooltip>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label
                          htmlFor="login-password"
                          className="text-base font-medium text-[#F5F5F5]"
                        >
                          {t('auth.password')}
                        </Label>
                        <div className="relative">
                          <LockKeyhole
                            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#A1A1AA]"
                            aria-hidden="true"
                          />
                          <Input
                            id="login-password"
                            name="password"
                            type={showLoginPassword ? 'text' : 'password'}
                            required
                            autoComplete="current-password"
                            className="!min-h-12 !h-12 !rounded-[10px] !border-[#3A3A40] !bg-[#171719] !px-11 !pr-14 !text-base !text-[#F5F5F5] placeholder:!text-[#777780] hover:!border-[#55555D] focus-visible:!border-[#34D399] focus-visible:!ring-[#34D399]/20"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setShowLoginPassword((value) => !value)
                            }
                            aria-label={
                              showLoginPassword
                                ? t('auth.hidePassword')
                                : t('auth.showPassword')
                            }
                            aria-pressed={showLoginPassword}
                            className="absolute right-1 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:text-[#F5F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
                          >
                            {showLoginPassword ? (
                              <EyeOff className="size-4" aria-hidden="true" />
                            ) : (
                              <Eye className="size-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1">
                        <label className="flex min-h-11 items-center gap-3 text-base text-[#D4D4D8]">
                          <Checkbox id="remember" />
                          {t('auth.rememberMe')}
                        </label>
                        <Link
                          href="/forgot-password"
                          className="inline-flex min-h-11 items-center text-base font-medium text-[#A1A1AA] underline-offset-4 transition-colors hover:text-[#F5F5F5] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
                        >
                          {t('auth.forgotPassword')}
                        </Link>
                      </div>

                      <HCaptchaWidget
                        onTokenChange={setCaptchaToken}
                        resetKey={captchaResetKey}
                        language={locale === 'en' ? 'en' : 'pt'}
                      />

                      <Button
                        aria-label={
                          isSubmitting ? 'A iniciar sessão' : 'Iniciar sessão'
                        }
                        type="submit"
                        disabled={
                          isSubmitting || !isClientReady || !captchaToken
                        }
                        className="!h-12 !min-h-12 w-full rounded-[10px] bg-[#34D399] text-base font-semibold text-[#171719] shadow-none transition-colors hover:translate-y-0 hover:bg-[#10B981] hover:text-[#171719] hover:shadow-none focus-visible:ring-4 focus-visible:ring-[#34D399]/25 disabled:translate-y-0 disabled:bg-[#34D399]/40 disabled:text-[#171719]/60"
                      >
                        {isSubmitting ? (
                          <Spinner className="size-4" />
                        ) : (
                          <span className="inline-flex items-center gap-2">
                            {t('auth.signInDashboard')}
                            <ArrowRight className="size-4" aria-hidden="true" />
                          </span>
                        )}
                      </Button>

                      <div className="relative py-1 text-center">
                        <span
                          className="absolute inset-x-0 top-1/2 border-t border-[#3A3A40]"
                          aria-hidden="true"
                        />
                        <span className="relative bg-[#202023] px-3 text-xs font-medium uppercase tracking-[0.14em] text-[#A1A1AA]">
                          {locale === 'en' ? 'or' : 'ou'}
                        </span>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        disabled={
                          isSubmitting || !isClientReady || !captchaToken
                        }
                        onClick={() =>
                          void handlePasskeyLogin({
                            router,
                            setIsSubmitting,
                            setErrorMsg,
                            captchaToken,
                            onCaptchaReset: () => {
                              setCaptchaToken(null);
                              setCaptchaResetKey((value) => value + 1);
                            },
                          })
                        }
                        className="!h-12 !min-h-12 w-full rounded-[10px] border-[#3A3A40] bg-transparent text-base font-semibold text-[#F5F5F5] backdrop-blur-none transition-colors hover:translate-y-0 hover:border-[#55555D] hover:bg-white/[0.05] hover:text-[#F5F5F5] focus-visible:ring-2 focus-visible:ring-[#34D399]"
                      >
                        {isSubmitting ? (
                          <Spinner className="mr-2 size-4" />
                        ) : (
                          <KeyRound className="mr-2 size-4" aria-hidden="true" />
                        )}
                        {locale === 'en'
                          ? 'Continue with a passkey'
                          : 'Continuar com uma passkey'}
                      </Button>
                    </form>
                  ) : (
                    <form
                      className="grid gap-4"
                      aria-busy={isSubmitting}
                      onSubmit={async (event) => {
                        const formData = new FormData(event.currentTarget);
                        const email = String(formData.get('email') ?? '');
                        await handleRegister({
                          event,
                          setIsSubmitting,
                          setErrorMsg,
                          acceptedTerms,
                          captchaToken,
                          onCaptchaReset: () => {
                            setCaptchaToken(null);
                            setCaptchaResetKey((value) => value + 1);
                          },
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
                      <div className="space-y-2">
                        <Label
                          htmlFor="reg-name"
                          className="text-base font-medium text-[#F5F5F5]"
                        >
                          {t('auth.fullName')}
                        </Label>
                        <div className="relative">
                          <User
                            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#A1A1AA]"
                            aria-hidden="true"
                          />
                          <Input
                            id="reg-name"
                            name="name"
                            required
                            autoComplete="name"
                            placeholder={t('auth.fullNamePlaceholder')}
                            className="!min-h-12 !h-12 !rounded-[10px] !border-[#3A3A40] !bg-[#171719] !px-11 !text-base !text-[#F5F5F5] placeholder:!text-[#777780] hover:!border-[#55555D] focus-visible:!border-[#34D399] focus-visible:!ring-[#34D399]/20"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label
                          htmlFor="reg-email"
                          className="text-base font-medium text-[#F5F5F5]"
                        >
                          {t('auth.emailAddress')}
                        </Label>
                        <div className="relative">
                          <Mail
                            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#A1A1AA]"
                            aria-hidden="true"
                          />
                          <Input
                            id="reg-email"
                            name="email"
                            type="email"
                            required
                            autoComplete="email"
                            placeholder="admin@barbearia.pt"
                            className="!min-h-12 !h-12 !rounded-[10px] !border-[#3A3A40] !bg-[#171719] !px-11 !text-base !text-[#F5F5F5] placeholder:!text-[#777780] hover:!border-[#55555D] focus-visible:!border-[#34D399] focus-visible:!ring-[#34D399]/20"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label
                          htmlFor="reg-phone"
                          className="text-base font-medium text-[#F5F5F5]"
                        >
                          {t('auth.mobilePhone')}
                        </Label>
                        <div className="relative">
                          <Phone
                            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#A1A1AA]"
                            aria-hidden="true"
                          />
                          <Input
                            id="reg-phone"
                            name="phone"
                            type="tel"
                            inputMode="tel"
                            required
                            autoComplete="tel"
                            defaultValue="+351"
                            className="!min-h-12 !h-12 !rounded-[10px] !border-[#3A3A40] !bg-[#171719] !px-11 !text-base !text-[#F5F5F5] placeholder:!text-[#777780] hover:!border-[#55555D] focus-visible:!border-[#34D399] focus-visible:!ring-[#34D399]/20"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label
                          htmlFor="reg-password"
                          className="text-base font-medium text-[#F5F5F5]"
                        >
                          {t('auth.password')}
                        </Label>
                        <div className="relative">
                          <LockKeyhole
                            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#A1A1AA]"
                            aria-hidden="true"
                          />
                          <Input
                            id="reg-password"
                            name="password"
                            type={showRegisterPassword ? 'text' : 'password'}
                            required
                            minLength={12}
                            autoComplete="new-password"
                            className="!min-h-12 !h-12 !rounded-[10px] !border-[#3A3A40] !bg-[#171719] !px-11 !pr-14 !text-base !text-[#F5F5F5] placeholder:!text-[#777780] hover:!border-[#55555D] focus-visible:!border-[#34D399] focus-visible:!ring-[#34D399]/20"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setShowRegisterPassword((value) => !value)
                            }
                            aria-label={
                              showRegisterPassword
                                ? t('auth.hidePassword')
                                : t('auth.showPassword')
                            }
                            aria-pressed={showRegisterPassword}
                            className="absolute right-1 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:text-[#F5F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
                          >
                            {showRegisterPassword ? (
                              <EyeOff className="size-4" aria-hidden="true" />
                            ) : (
                              <Eye className="size-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-start gap-3 py-1 text-base leading-relaxed text-[#D4D4D8]">
                        <Checkbox
                          id="terms"
                          checked={acceptedTerms}
                          onCheckedChange={(value) =>
                            setAcceptedTerms(Boolean(value))
                          }
                          className="mt-1"
                        />
                        <div className="min-w-0">
                          <label htmlFor="terms" className="cursor-pointer">
                            {t('legal.agreePrefix')}{' '}
                          </label>
                          <TermsDrawer
                            trigger={
                              <button
                                type="button"
                                className="font-semibold text-[#F5F5F5] underline underline-offset-4 transition-colors hover:text-[#34D399] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
                              >
                                {t('legal.termsLink')}
                              </button>
                            }
                          />
                          <span className="mx-1.5 text-[#777780]">·</span>
                          <Link
                            href="/privacy"
                            className="font-semibold text-[#F5F5F5] underline underline-offset-4 transition-colors hover:text-[#34D399] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
                          >
                            {locale === 'en'
                              ? 'Privacy Policy'
                              : 'Política de Privacidade'}
                          </Link>
                        </div>
                      </div>

                      <HCaptchaWidget
                        onTokenChange={setCaptchaToken}
                        resetKey={captchaResetKey}
                        language={locale === 'en' ? 'en' : 'pt'}
                      />

                      <Button
                        aria-label={
                          isSubmitting ? 'A iniciar sessão' : 'Continuar'
                        }
                        type="submit"
                        disabled={isSubmitting || !captchaToken}
                        className="!h-12 !min-h-12 w-full rounded-[10px] bg-[#34D399] text-base font-semibold text-[#171719] shadow-none transition-colors hover:translate-y-0 hover:bg-[#10B981] hover:text-[#171719] hover:shadow-none focus-visible:ring-4 focus-visible:ring-[#34D399]/25 disabled:translate-y-0 disabled:bg-[#34D399]/40 disabled:text-[#171719]/60"
                      >
                        {isSubmitting ? (
                          <Spinner className="size-4" />
                        ) : (
                          <span className="inline-flex items-center gap-2">
                            {t('auth.createAccountWorkspace')}
                            <ArrowRight className="size-4" aria-hidden="true" />
                          </span>
                        )}
                      </Button>
                    </form>
                  )}
                </CardContent>
              </Card>
            </div>

            <aside
              aria-labelledby="login-intro-title"
              className="order-2 hidden space-y-10 lg:block"
            >
              <div className="max-w-xl space-y-5">
                <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#34D399]">
                  <span
                    aria-hidden="true"
                    className="size-2 rounded-full bg-[#34D399]"
                  />
                  {locale === 'en' ? 'Made for barbershops' : 'Feito para barbearias'}
                </p>
                <h1
                  id="login-intro-title"
                  className="max-w-xl font-heading text-4xl font-semibold leading-[1.12] tracking-tight text-[#F5F5F5] xl:text-5xl"
                >
                  {locale === 'en'
                    ? 'The whole barbershop. In one place.'
                    : 'A barbearia inteira. Num só lugar.'}
                </h1>
              </div>

              <ul className="max-w-lg space-y-4">
                <li className="flex items-center gap-4">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-[#36363C] bg-[#202023] text-[#34D399]">
                    <CalendarDays className="size-5" aria-hidden="true" />
                  </span>
                  <span className="text-base font-medium text-[#E4E4E7]">
                    {locale === 'en' ? 'Online bookings' : 'Marcações online'}
                  </span>
                </li>
                <li className="flex items-center gap-4">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-[#36363C] bg-[#202023] text-[#34D399]">
                    <BellRing className="size-5" aria-hidden="true" />
                  </span>
                  <span className="text-base font-medium text-[#E4E4E7]">
                    {locale === 'en'
                      ? 'Automatic confirmations and reminders'
                      : 'Confirmações e lembretes automáticos'}
                  </span>
                </li>
                <li className="flex items-center gap-4">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-[#36363C] bg-[#202023] text-[#34D399]">
                    <LayoutDashboard className="size-5" aria-hidden="true" />
                  </span>
                  <span className="text-base font-medium text-[#E4E4E7]">
                    {locale === 'en'
                      ? 'Your agenda in one dashboard'
                      : 'Agenda num só painel'}
                  </span>
                </li>
              </ul>
            </aside>

            <aside
              role="note"
              aria-label="Silentra · Área do cliente"
              className="order-3 col-span-full flex flex-col gap-4 rounded-2xl border border-[#36363C] bg-[#202023] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#34D399]">
                  Silentra · {locale === 'en' ? 'Customer area' : 'Área do cliente'}
                </p>
                <p className="mt-1 text-base font-semibold tracking-tight text-[#F5F5F5]">
                  {t('auth.customerAreaTitle')}
                </p>
                <p className="mt-1 text-base leading-relaxed text-[#A1A1AA]">
                  {t('auth.customerAreaDescription')}
                </p>
              </div>
              <Link
                href="/my-bookings"
                data-haptic="selection"
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-[10px] border border-[#34D399]/35 bg-[#34D399]/10 px-4 text-base font-semibold text-[#B8F5DA] transition-colors hover:border-[#34D399]/60 hover:bg-[#34D399]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
              >
                {t('auth.customerAreaLink')}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </aside>
          </section>
        </div>
      </main>
    </TooltipProvider>
  );
}
