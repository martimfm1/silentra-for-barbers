import { withApiObservability } from '@/lib/observability/api';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { sanitizeInviteRedirect } from '@/lib/auth/email-confirmation';
import { syncCustomerEmailAfterAuthChange } from '@/lib/customer-booking-portal';

function getSafeNext(value: string | null): string {
  if (
    value === '/email-confirmed' ||
    value === '/reset-password' ||
    value === '/my-bookings'
  )
    return value;
  return sanitizeInviteRedirect(value) ?? '/email-confirmed';
}

async function GET__unobserved(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const tokenHash = requestUrl.searchParams.get('token_hash');
  const tokenType = requestUrl.searchParams.get('type');
  const next = getSafeNext(requestUrl.searchParams.get('next'));
  const origin = requestUrl.origin;

  if (
    code ||
    (tokenHash &&
      (tokenType === 'signup' ||
        tokenType === 'email' ||
        tokenType === 'recovery' ||
        tokenType === 'invite'))
  ) {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) =>
                cookieStore.set(name, value, options),
              );
            } catch {
              // Ignorado no contexto de Server Components / Handlers
            }
          },
        },
      },
    );

    const { error } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : await supabase.auth.verifyOtp({
          token_hash: tokenHash!,
          type: tokenType as 'signup' | 'email' | 'invite' | 'recovery',
        });

    if (!error) {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();
      if (!userError && userData.user?.email) {
        try {
          await syncCustomerEmailAfterAuthChange(
            userData.user.id,
            userData.user.email,
          );
        } catch (syncError) {
          console.error(
            '[CUSTOMER_AUTH_EMAIL_SYNC_ERROR]',
            syncError instanceof Error ? syncError.name : 'unknown',
          );
        }
      }
      return NextResponse.redirect(new URL(next, origin));
    }

    console.warn('[AUTH_CALLBACK_REJECTED]', {
      code: error.code,
      status: error.status,
    });
  }

  return NextResponse.redirect(
    new URL('/login?error=Link+inv%C3%A1lido+ou+expirado', origin),
  );
}

export const GET = withApiObservability('/api/auth/callback', GET__unobserved);
