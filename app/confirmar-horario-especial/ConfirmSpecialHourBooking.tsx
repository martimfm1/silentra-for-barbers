'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Clock3, Loader2 } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

export default function ConfirmSpecialHourBooking() {
  const { locale } = useLanguage();
  const en = locale === 'en';
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const value = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
    setToken(value);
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
        throw new Error(typeof result.error === 'string' ? result.error : 'CONFIRMATION_FAILED');
      }
      setConfirmed(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : (en ? 'Could not confirm your booking.' : 'Não foi possível confirmar a marcação.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-[70vh] items-center justify-center px-4 py-16">
      <section className="w-full max-w-md rounded-3xl border border-white/10 bg-[#111113] p-7 text-center shadow-2xl sm:p-9">
        {confirmed ? (
          <>
            <CheckCircle2 className="mx-auto size-11 text-emerald-400" />
            <h1 className="mt-5 text-2xl font-semibold text-white">{en ? 'Booking confirmed' : 'Marcação confirmada'}</h1>
            <p className="mt-3 text-sm leading-6 text-zinc-400">{en ? 'Your special-hour booking is now confirmed. You will also receive a confirmation email.' : 'A tua marcação em horário especial está confirmada. Vais receber também um email de confirmação.'}</p>
          </>
        ) : (
          <>
            <Clock3 className="mx-auto size-11 text-emerald-400" />
            <h1 className="mt-5 text-2xl font-semibold text-white">{en ? 'Confirm your booking' : 'Confirma a tua marcação'}</h1>
            <p className="mt-3 text-sm leading-6 text-zinc-400">{en ? 'The barber approved your requested time. Confirm below to create your appointment.' : 'O barbeiro aceitou o horário que pediste. Confirma abaixo para criar a tua marcação.'}</p>
            <p className="mt-2 text-xs text-zinc-500">{en ? 'This one-time link expires 24 hours after it was sent.' : 'Este link só pode ser utilizado uma vez e expira 24 horas depois de ser enviado.'}</p>
            {error ? <p role="alert" className="mt-4 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-300">{error}</p> : null}
            <button
              type="button"
              onClick={() => void confirm()}
              disabled={loading || !/^[a-f0-9]{64}$/.test(token)}
              className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? <Loader2 className="size-4 animate-spin" /> : null}
              {loading ? (en ? 'Confirming…' : 'A confirmar…') : (en ? 'Confirm booking' : 'Confirmar marcação')}
            </button>
          </>
        )}
        <p className="mt-7 text-[11px] tracking-wide text-zinc-600">SILENTRA FOR BARBERS</p>
      </section>
    </main>
  );
}
