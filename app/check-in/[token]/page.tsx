'use client';

import { use, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import { CheckCircle2, Clock3, Scissors } from 'lucide-react';

type CheckInData = {
  barbershopName: string;
  services: { id: string; name: string; duration: number | null }[];
  professionals: { id: string; name: string }[];
};

type CheckInResult = {
  reference: string;
  position: number;
  estimatedWaitMinutes: number | null;
};

function localizeError(message: string, isEnglish: boolean) {
  if (!isEnglish) return message;
  const translations: Record<string, string> = {
    'Este check-in não está disponível.': 'This check-in is unavailable.',
    'Não foi possível carregar o check-in.': 'Could not load check-in.',
    'Não foi possível carregar os dados do check-in.':
      'Could not load check-in details.',
    'Confirma o serviço e preenche o nome e o telefone corretamente.':
      'Choose a service and enter a valid name and phone number.',
    'Demasiados pedidos. Tenta novamente mais tarde.':
      'Too many attempts. Please try again later.',
    'O serviço selecionado já não está disponível.':
      'The selected service is no longer available.',
    'O profissional selecionado já não está disponível.':
      'The selected barber is no longer available.',
    'Não foi possível validar o check-in.': 'Could not validate this check-in.',
    'Já existe um check-in ativo com este número de telefone.':
      'An active check-in already exists for this phone number.',
    'Não foi possível concluir o check-in. Tenta novamente.':
      'Could not complete check-in. Please try again.',
  };
  return translations[message] ?? message;
}

export default function WalkInCheckInPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const { locale } = useLanguage();
  const isEnglish = locale === 'en';
  const [data, setData] = useState<CheckInData | null>(null);
  const [serviceId, setServiceId] = useState('');
  const [professionalId, setProfessionalId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CheckInResult | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/check-in/${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload) {
          throw new Error(
            localizeError(
              payload?.error || 'Este check-in não está disponível.',
              isEnglish,
            ),
          );
        }
        if (active) {
          setData(payload as CheckInData);
          setServiceId(payload.services?.[0]?.id ?? '');
        }
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : isEnglish
                ? 'Could not load check-in.'
                : 'Não foi possível carregar o check-in.',
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, isEnglish]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const response = await fetch(
        `/api/check-in/${encodeURIComponent(token)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serviceId,
            professionalId: professionalId || null,
            customerName,
            customerPhone,
            customerEmail: customerEmail || null,
          }),
        },
      );
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        throw new Error(
          localizeError(
            payload?.error ||
              'Não foi possível concluir o check-in. Tenta novamente.',
            isEnglish,
          ),
        );
      }
      setResult({
        reference: payload.reference,
        position: payload.position,
        estimatedWaitMinutes:
          typeof payload.estimatedWaitMinutes === 'number'
            ? payload.estimatedWaitMinutes
            : null,
      });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : isEnglish
            ? 'Could not complete check-in.'
            : 'Não foi possível concluir o check-in.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-zinc-950 px-4 py-10 text-zinc-100">
      <section className="w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.04] p-6 shadow-2xl shadow-black/30 sm:p-8">
        <div className="mb-6 flex size-12 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-300">
          <Scissors className="size-5" aria-hidden="true" />
        </div>

        {loading ? (
          <p className="text-sm text-zinc-400">
            {isEnglish ? 'Preparing check-in…' : 'A preparar o check-in…'}
          </p>
        ) : result ? (
          <div className="space-y-5 text-center">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-400/10 text-emerald-300">
              <CheckCircle2 className="size-7" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold">
                {isEnglish ? 'Check-in confirmed' : 'Check-in confirmado'}
              </h1>
              <p className="mt-2 text-sm text-zinc-400">
                {data?.barbershopName}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/20 p-5">
              <p className="text-xs uppercase tracking-[0.18em] text-zinc-500">
                {isEnglish ? 'Your reference' : 'A tua referência'}
              </p>
              <p className="mt-2 text-3xl font-semibold tracking-widest">
                {result.reference}
              </p>
              <div className="mt-4 flex items-center justify-center gap-2 text-sm text-emerald-300">
                <Clock3 className="size-4" aria-hidden="true" />
                <span>
                  {isEnglish ? 'Current position: ' : 'Posição atual: '}
                  {result.position}
                </span>
              </div>
              {result.estimatedWaitMinutes !== null && (
                <p className="mt-3 text-sm text-zinc-300">
                  {isEnglish ? 'Estimated wait: ' : 'Espera estimada: '}
                  <span className="font-semibold text-emerald-300">
                    {result.estimatedWaitMinutes} min
                  </span>
                </p>
              )}
            </div>
            <p className="text-sm leading-6 text-zinc-400">
              {isEnglish
                ? 'You are in the queue. The team will call you when it is your turn. No account is needed.'
                : 'Já estás na fila. A equipa chama-te quando chegar a tua vez. Não precisas de criar conta.'}
            </p>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-semibold">
              {isEnglish ? 'Walk-in check-in' : 'Check-in presencial'}
            </h1>
            <p className="mt-2 text-sm leading-6 text-zinc-400">
              {data?.barbershopName || (isEnglish ? 'Barbershop' : 'Barbearia')}{' '}
              ·{' '}
              {isEnglish
                ? 'Join the queue without creating an account.'
                : 'Entra na fila sem criar conta.'}
            </p>
            {data?.services.length === 0 ? (
              <p className="mt-6 rounded-xl border border-amber-400/20 bg-amber-400/10 p-4 text-sm text-amber-200">
                {isEnglish
                  ? 'There are no services available for check-in right now.'
                  : 'Não existem serviços disponíveis para check-in neste momento.'}
              </p>
            ) : (
              <form className="mt-6 space-y-4" onSubmit={submit}>
                <label className="block space-y-2 text-sm">
                  <span className="text-zinc-300">
                    {isEnglish ? 'Service' : 'Serviço'}
                  </span>
                  <select
                    required
                    value={serviceId}
                    onChange={(event) => setServiceId(event.target.value)}
                    className="min-h-12 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-base text-white outline-none focus:border-emerald-400/60"
                  >
                    {data?.services.map((service) => (
                      <option key={service.id} value={service.id}>
                        {service.name}
                        {service.duration ? ` · ${service.duration} min` : ''}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-2 text-sm">
                  <span className="text-zinc-300">
                    {isEnglish
                      ? 'Barber (optional)'
                      : 'Profissional (opcional)'}
                  </span>
                  <select
                    value={professionalId}
                    onChange={(event) => setProfessionalId(event.target.value)}
                    className="min-h-12 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-base text-white outline-none focus:border-emerald-400/60"
                  >
                    <option value="">
                      {isEnglish ? 'Any barber' : 'Qualquer profissional'}
                    </option>
                    {data?.professionals.map((professional) => (
                      <option key={professional.id} value={professional.id}>
                        {professional.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-2 text-sm">
                  <span className="text-zinc-300">
                    {isEnglish ? 'Name' : 'Nome'}
                  </span>
                  <input
                    required
                    minLength={2}
                    maxLength={120}
                    autoComplete="name"
                    value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)}
                    className="min-h-12 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-base text-white outline-none focus:border-emerald-400/60"
                    placeholder={isEnglish ? 'Your name' : 'O teu nome'}
                  />
                </label>

                <label className="block space-y-2 text-sm">
                  <span className="text-zinc-300">
                    {isEnglish ? 'Phone number' : 'Telemóvel'}
                  </span>
                  <input
                    required
                    type="tel"
                    minLength={7}
                    maxLength={30}
                    autoComplete="tel"
                    value={customerPhone}
                    onChange={(event) => setCustomerPhone(event.target.value)}
                    className="min-h-12 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-base text-white outline-none focus:border-emerald-400/60"
                    placeholder="+351 9xx xxx xxx"
                  />
                </label>

                <label className="block space-y-2 text-sm">
                  <span className="text-zinc-300">
                    {isEnglish ? 'Email (optional)' : 'Email (opcional)'}
                  </span>
                  <input
                    type="email"
                    maxLength={254}
                    autoComplete="email"
                    value={customerEmail}
                    onChange={(event) => setCustomerEmail(event.target.value)}
                    className="min-h-12 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-base text-white outline-none focus:border-emerald-400/60"
                    placeholder="email@example.com"
                  />
                </label>

                {error && (
                  <p
                    role="alert"
                    className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || !serviceId}
                  className="min-h-12 w-full rounded-xl bg-emerald-400 px-4 font-semibold text-zinc-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting
                    ? isEnglish
                      ? 'Confirming…'
                      : 'A confirmar…'
                    : isEnglish
                      ? 'Join the queue'
                      : 'Entrar na fila'}
                </button>
                <p className="text-center text-xs leading-5 text-zinc-500">
                  {isEnglish
                    ? 'Your details are only used to manage this walk-in visit.'
                    : 'Os teus dados são usados apenas para gerir este atendimento presencial.'}
                </p>
              </form>
            )}
          </>
        )}
      </section>
    </main>
  );
}
