'use client';

import { use, useEffect, useState } from 'react';
import { CheckCircle2, Clock3, Scissors } from 'lucide-react';

type CheckInData = {
  barbershopName: string;
  services: { id: string; name: string; duration: number | null }[];
  professionals: { id: string; name: string }[];
};

type CheckInResult = {
  reference: string;
  position: number;
};

export default function WalkInCheckInPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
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
          throw new Error(payload?.error || 'Este check-in não está disponível.');
        }
        if (active) {
          setData(payload as CheckInData);
          setServiceId(payload.services?.[0]?.id ?? '');
        }
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Não foi possível carregar o check-in.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const response = await fetch(`/api/check-in/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId,
          professionalId: professionalId || null,
          customerName,
          customerPhone,
          customerEmail: customerEmail || null,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error || 'Não foi possível concluir o check-in.');
      }
      setResult({ reference: payload.reference, position: payload.position });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível concluir o check-in.');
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
          <p className="text-sm text-zinc-400">A preparar o check-in…</p>
        ) : result ? (
          <div className="space-y-5 text-center">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-400/10 text-emerald-300">
              <CheckCircle2 className="size-7" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold">Check-in confirmado</h1>
              <p className="mt-2 text-sm text-zinc-400">{data?.barbershopName}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/20 p-5">
              <p className="text-xs uppercase tracking-[0.18em] text-zinc-500">A tua referência</p>
              <p className="mt-2 text-3xl font-semibold tracking-widest">{result.reference}</p>
              <div className="mt-4 flex items-center justify-center gap-2 text-sm text-emerald-300">
                <Clock3 className="size-4" aria-hidden="true" />
                <span>Posição atual: {result.position}</span>
              </div>
            </div>
            <p className="text-sm leading-6 text-zinc-400">
              Já estás na fila. A equipa chama-te quando chegar a tua vez. Não precisas de criar conta.
            </p>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-semibold">Check-in presencial</h1>
            <p className="mt-2 text-sm leading-6 text-zinc-400">
              {data?.barbershopName || 'Barbearia'} · Entra na fila sem criar conta.
            </p>
            {data?.services.length === 0 ? (
              <p className="mt-6 rounded-xl border border-amber-400/20 bg-amber-400/10 p-4 text-sm text-amber-200">
                Não existem serviços disponíveis para check-in neste momento.
              </p>
            ) : (
              <form className="mt-6 space-y-4" onSubmit={submit}>
                <label className="block space-y-2 text-sm">
                  <span className="text-zinc-300">Serviço</span>
                  <select
                    required
                    value={serviceId}
                    onChange={(event) => setServiceId(event.target.value)}
                    className="min-h-12 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-base text-white outline-none focus:border-emerald-400/60"
                  >
                    {data?.services.map((service) => (
                      <option key={service.id} value={service.id}>
                        {service.name}{service.duration ? ` · ${service.duration} min` : ''}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-2 text-sm">
                  <span className="text-zinc-300">Profissional (opcional)</span>
                  <select
                    value={professionalId}
                    onChange={(event) => setProfessionalId(event.target.value)}
                    className="min-h-12 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-base text-white outline-none focus:border-emerald-400/60"
                  >
                    <option value="">Qualquer profissional</option>
                    {data?.professionals.map((professional) => (
                      <option key={professional.id} value={professional.id}>{professional.name}</option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-2 text-sm">
                  <span className="text-zinc-300">Nome</span>
                  <input
                    required
                    minLength={2}
                    maxLength={120}
                    autoComplete="name"
                    value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)}
                    className="min-h-12 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-base text-white outline-none focus:border-emerald-400/60"
                    placeholder="O teu nome"
                  />
                </label>

                <label className="block space-y-2 text-sm">
                  <span className="text-zinc-300">Telemóvel</span>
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
                  <span className="text-zinc-300">Email (opcional)</span>
                  <input
                    type="email"
                    maxLength={254}
                    autoComplete="email"
                    value={customerEmail}
                    onChange={(event) => setCustomerEmail(event.target.value)}
                    className="min-h-12 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-base text-white outline-none focus:border-emerald-400/60"
                    placeholder="email@exemplo.pt"
                  />
                </label>

                {error && (
                  <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || !serviceId}
                  className="min-h-12 w-full rounded-xl bg-emerald-400 px-4 font-semibold text-zinc-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? 'A confirmar…' : 'Entrar na fila'}
                </button>
                <p className="text-center text-xs leading-5 text-zinc-500">
                  Os teus dados são usados apenas para gerir este atendimento presencial.
                </p>
              </form>
            )}
          </>
        )}

        {error && !result && !loading && (
          <p role="alert" className="mt-5 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">
            {error}
          </p>
        )}
      </section>
    </main>
  );
}
