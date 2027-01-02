'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { publicOutline } from '@/components/marketing/public-ui';
import {
  AccountNotice,
  AccountShell,
  accountSubmit,
} from '@/components/auth/account-shell';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useLanguage } from '@/context/LanguageContext';

export default function ConfirmSpecialHourBooking() {
  const { locale } = useLanguage();
  const en = locale === 'en';
  const [token, setToken] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [loading, setLoading] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const value =
      new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
    setToken(value);
    setInvalid(!/^[a-f0-9]{64}$/.test(value));
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  const confirm = async () => {
    if (!/^[a-f0-9]{64}$/.test(token) || loading || confirmed) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/special-hour-requests/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(
          typeof result.error === 'string'
            ? result.error
            : 'CONFIRMATION_FAILED',
        );
      }
      setConfirmed(true);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : en
            ? 'Could not confirm your booking.'
            : 'Não foi possível confirmar a marcação.',
      );
    } finally {
      setLoading(false);
    }
  };

  if (confirmed) {
    return (
      <AccountShell
        navbar={false}
        title={en ? 'Booking confirmed' : 'Marcação confirmada'}
        intro={
          <p role="status">
            {en
              ? 'Your special-hour booking is now confirmed. You will also receive a confirmation email.'
              : 'A tua marcação em horário especial está confirmada. Vais receber também um email de confirmação.'}
          </p>
        }
      >
        {null}
      </AccountShell>
    );
  }

  if (invalid) {
    return (
      <AccountShell
        navbar={false}
        title={en ? 'This link does not work' : 'Este link não funciona'}
        intro={
          en
            ? 'It may be incomplete or already used. Open the button in the email you received, or ask the barbershop for a new link.'
            : 'Pode estar incompleto ou já ter sido usado. Abre o botão do email que recebeste ou pede um novo link à barbearia.'
        }
      >
        <Link
          href="/my-bookings"
          className={'w-full sm:w-fit ' + publicOutline}
        >
          {en ? 'See my bookings' : 'Ver as minhas marcações'}
        </Link>
      </AccountShell>
    );
  }

  return (
    <AccountShell
      navbar={false}
      title={en ? 'Confirm your booking' : 'Confirma a tua marcação'}
      intro={
        en
          ? 'The barber approved your requested time. Confirm to create your appointment.'
          : 'O barbeiro aceitou o horário que pediste. Confirma para criar a tua marcação.'
      }
    >
      <div className="grid gap-5 border-t border-[var(--border-subtle)] pt-8">
        {error ? <AccountNotice tone="error">{error}</AccountNotice> : null}
        <Button
          type="button"
          onClick={() => void confirm()}
          disabled={loading || !/^[a-f0-9]{64}$/.test(token)}
          className={accountSubmit}
        >
          {loading ? <Spinner className="size-4" aria-hidden="true" /> : null}
          {loading
            ? en
              ? 'Confirming'
              : 'A confirmar'
            : en
              ? 'Confirm booking'
              : 'Confirmar marcação'}
        </Button>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          {en
            ? 'This one-time link expires 24 hours after it was sent.'
            : 'Este link só pode ser utilizado uma vez e expira 24 horas depois de ser enviado.'}
        </p>
      </div>
    </AccountShell>
  );
}
