import { FormEvent } from 'react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { trackMarketingEvent } from '@/lib/analytics/marketing';
import { captureProductEvent } from '@/lib/observability/posthog';
import { sanitizeInviteRedirect } from '@/lib/auth/email-confirmation';

/**
 * Compatibility handler for Supabase confirmation links that still use the
 * legacy implicit flow and return access/refresh tokens in the URL fragment.
 * Fragments never reach the server, so this must be handled in the browser.
 */
if (typeof window !== 'undefined') {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const accessToken = hash.get('access_token');
  const refreshToken = hash.get('refresh_token');
  const authType = hash.get('type');

  if (accessToken && refreshToken && authType === 'signup') {
    void (async () => {
      try {
        const supabase = createClient();
        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

        if (error) {
          console.error('[AUTH_CONFIRMATION_HASH_REJECTED]', error);
          window.location.replace(
            '/login?error=Link+inv%C3%A1lido+ou+expirado',
          );
          return;
        }

        window.history.replaceState({}, document.title, '/login');
        window.location.replace('/email-confirmed');
      } catch (error) {
        console.error('[AUTH_CONFIRMATION_HASH_ERROR]', error);
        window.location.replace('/login?error=Link+inv%C3%A1lido+ou+expirado');
      }
    })();
  }
}

interface RouterLike {
  push: (path: string) => void;
}

interface LoginParams {
  event: FormEvent<HTMLFormElement>;
  setIsSubmitting: (loading: boolean) => void;
  setErrorMsg: (msg: string | null) => void;
  router: RouterLike;
  invalidCredentialsMessage?: string;
  unconfirmedEmailMessage?: string;
  professionalAccountRequiredMessage?: string;
  captchaToken: string | null;
  onCaptchaReset?: () => void;
}

interface LoginResponse {
  error?: string;
  code?:
    | 'EMAIL_NOT_CONFIRMED'
    | 'INVALID_CREDENTIALS'
    | 'PROFESSIONAL_ACCOUNT_REQUIRED';
  session?: { access_token: string; refresh_token: string };
  user?: { barbershopId?: string | null };
  mfaRequired?: boolean;
}

export async function handleLogin({
  event,
  setIsSubmitting,
  setErrorMsg,
  router,
  invalidCredentialsMessage,
  unconfirmedEmailMessage,
  professionalAccountRequiredMessage,
  captchaToken,
  onCaptchaReset,
}: LoginParams) {
  event.preventDefault();
  setIsSubmitting(true);
  setErrorMsg(null);

  const supabase = createClient();
  const formData = new FormData(event.currentTarget);
  const email = formData.get('email') as string;
  const password = formData.get('password') as string;

  const requestedNext =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('redirect')
      : null;
  const safeNext = sanitizeInviteRedirect(requestedNext);

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        captchaToken,
        redirect: safeNext,
      }),
    });

    const contentType = res.headers.get('content-type');
    let result: LoginResponse = {};

    if (contentType && contentType.includes('application/json')) {
      result = await res.json();
    } else {
      const fallbackText = await res.text();
      throw new Error(
        fallbackText || `Server responded with status ${res.status}`,
      );
    }

    if (!res.ok) {
      const errorText =
        result.code === 'PROFESSIONAL_ACCOUNT_REQUIRED'
          ? professionalAccountRequiredMessage ||
            'Esta conta pertence à área de cliente. Usa “As minhas marcações” para consultar as tuas marcações.'
          : result.code === 'EMAIL_NOT_CONFIRMED'
            ? unconfirmedEmailMessage || 'O email ainda não foi confirmado.'
            : result.code === 'INVALID_CREDENTIALS'
              ? invalidCredentialsMessage || 'Credenciais inválidas.'
              : result.error || 'Não foi possível iniciar sessão.';
      toast.error(errorText);
      setErrorMsg(errorText);
      return;
    }

    if (result.session) {
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token,
      });

      if (sessionError) {
        console.error(
          '❌ Failed to sync session on client:',
          sessionError.message,
        );
      }
    }

    const destination =
      safeNext ?? (!result.user?.barbershopId ? '/onboarding' : '/dashboard');
    if (result.mfaRequired) {
      router.push('/auth/mfa?next=' + encodeURIComponent(destination));
      return;
    }
    router.push(destination);
  } catch (error: unknown) {
    const targetError =
      error instanceof Error
        ? error.message
        : 'Erro de ligação. Por favor, tenta novamente.';
    toast.error(targetError);
    console.error('❌ Error during login:', error);
    setErrorMsg(targetError);
  } finally {
    setIsSubmitting(false);
    onCaptchaReset?.();
  }
}

interface PasskeyLoginParams {
  setIsSubmitting: (loading: boolean) => void;
  setErrorMsg: (msg: string | null) => void;
  router: RouterLike;
  captchaToken: string | null;
  professionalAccountRequiredMessage?: string;
  onCaptchaReset?: () => void;
}

export async function handlePasskeyLogin({
  setIsSubmitting,
  setErrorMsg,
  router,
  captchaToken,
  professionalAccountRequiredMessage,
  onCaptchaReset,
}: PasskeyLoginParams) {
  setIsSubmitting(true);
  setErrorMsg(null);

  try {
    if (!captchaToken) {
      throw new Error(
        'Conclui a verificação de segurança antes de continuar com a passkey.',
      );
    }

    if (
      typeof window === 'undefined' ||
      !window.isSecureContext ||
      typeof window.PublicKeyCredential === 'undefined' ||
      !navigator.credentials
    ) {
      throw new Error(
        'Este navegador ou dispositivo não suporta passkeys neste contexto.',
      );
    }

    const supabase = createClient();
    const { error: passkeyError } = await supabase.auth.signInWithPasskey({
      options: { captchaToken },
    });
    if (passkeyError) throw passkeyError;

    const requestedNext = new URLSearchParams(window.location.search).get(
      'redirect',
    );
    const safeNext = sanitizeInviteRedirect(requestedNext);
    const sessionUrl = new URL(
      '/api/auth/passkey/session',
      window.location.origin,
    );
    if (safeNext) sessionUrl.searchParams.set('redirect', safeNext);

    const response = await fetch(sessionUrl.toString(), {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    const result = (await response.json().catch(() => ({}))) as {
      error?: string;
      code?: string;
      user?: { barbershopId?: string | null; role?: string | null };
      mfaRequired?: boolean;
    };

    if (!response.ok) {
      if (result.code === 'PROFESSIONAL_ACCOUNT_REQUIRED') {
        throw new Error(
          professionalAccountRequiredMessage ||
            'Esta conta pertence à área de cliente. Usa “As minhas marcações” para consultar as tuas marcações.',
        );
      }
      throw new Error(result.error || 'Não foi possível validar a sessão.');
    }

    const destination =
      safeNext ?? (!result.user?.barbershopId ? '/onboarding' : '/dashboard');

    if (result.mfaRequired) {
      router.push('/auth/mfa?next=' + encodeURIComponent(destination));
      return;
    }

    router.push(destination);
  } catch (error) {
    const authError = error as Error & { code?: string };
    const message =
      authError.code === 'passkey_disabled'
        ? 'A autenticação por passkey ainda não está ativada. Tenta novamente mais tarde.'
        : authError.name === 'NotAllowedError' ||
            authError.name === 'AbortError'
          ? 'A autenticação por passkey foi cancelada ou não foi concluída.'
          : error instanceof Error
            ? error.message
            : 'Não foi possível iniciar sessão com passkey.';
    console.error('[PASSKEY_LOGIN_ERROR]', authError.code ?? authError.name);
    toast.error(message);
    setErrorMsg(message);
  } finally {
    setIsSubmitting(false);
    onCaptchaReset?.();
  }
}

interface RegisterParams {
  event: FormEvent<HTMLFormElement>;
  setIsSubmitting: (loading: boolean) => void;
  setErrorMsg: (msg: string | null) => void;
  acceptedTerms: boolean;
  termsErrorMessage?: string;
  onSuccess?: () => void;
  successMessage?: string;
  redirectPath?: string | null;
  captchaToken: string | null;
  onCaptchaReset?: () => void;
}

export async function handleRegister({
  event,
  setIsSubmitting,
  setErrorMsg,
  acceptedTerms,
  termsErrorMessage = 'Deves aceitar os termos e condições.',
  onSuccess,
  successMessage,
  redirectPath,
  captchaToken,
  onCaptchaReset,
}: RegisterParams) {
  event.preventDefault();

  if (!acceptedTerms) {
    toast.error(termsErrorMessage);
    return;
  }

  setIsSubmitting(true);
  setErrorMsg(null);

  const formData = new FormData(event.currentTarget);
  const name = formData.get('name') as string;
  const email = formData.get('email') as string;
  const phone = formData.get('phone') as string;
  const password = formData.get('password') as string;

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name_complete: name,
        email,
        num_phone: phone,
        password,
        redirect: redirectPath,
        captchaToken,
        acceptedTerms,
      }),
    });

    const contentType = res.headers.get('content-type');
    let data: { error?: string; requiresEmailConfirmation?: boolean } = {};

    if (contentType && contentType.includes('application/json')) {
      data = await res.json();
    } else {
      const fallbackText = await res.text();
      throw new Error(
        fallbackText || `Server responded with status ${res.status}`,
      );
    }

    if (!res.ok) {
      throw new Error(data.error || 'Falha ao criar conta.');
    }

    trackMarketingEvent('sign_up', {
      method: 'email',
      registration_step: 'account_created',
      email_confirmation_required: data.requiresEmailConfirmation ?? true,
    });
    // Sem nome, email ou telefone: só o necessário para medir o funil de registo.
    captureProductEvent('signup_completed', {
      method: 'email',
      confirmation_required: data.requiresEmailConfirmation ?? true,
      has_invite: Boolean(redirectPath),
    });

    toast.success(
      successMessage ||
        'Verifica a tua caixa de entrada para os próximos passos.',
    );

    if (onSuccess) {
      onSuccess();
    } else {
      throw new Error(
        'Registo concluído, mas não foi definida uma página de confirmação.',
      );
    }
  } catch (error) {
    const targetError =
      error instanceof Error
        ? error.message
        : 'Erro de ligação. Por favor, tenta novamente.';
    toast.error(targetError);
    console.error('❌ Error during registration:', error);
    setErrorMsg(targetError);
  } finally {
    setIsSubmitting(false);
    onCaptchaReset?.();
  }
}
