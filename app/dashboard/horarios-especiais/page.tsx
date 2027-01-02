'use client';

import { AnimatedNumber } from '@/components/motion/animated-number';
import { useCallback, useEffect, useState } from 'react';
import { Check, Clock3, RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';

type SpecialHourRequest = {
  id: string;
  requested_at: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  customer_note: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'expired' | 'confirmed';
  expires_at: string;
  services: { name?: string } | { name?: string }[] | null;
  professionals: { name?: string } | { name?: string }[] | null;
  locations: { name?: string } | { name?: string }[] | null;
};
function relationName(value: SpecialHourRequest['services']) {
  return Array.isArray(value) ? value[0]?.name : value?.name;
}
export default function SpecialHourRequestsPage() {
  const { locale } = useLanguage();
  const en = locale === 'en';
  const [requests, setRequests] = useState<SpecialHourRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/dashboard/special-hour-requests', {
        cache: 'no-store',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success)
        throw new Error(data.error || 'LOAD_FAILED');
      setRequests(Array.isArray(data.requests) ? data.requests : []);
    } catch {
      toast.error(
        en
          ? 'Could not load special-hour requests.'
          : 'Não foi possível carregar os pedidos.',
      );
    } finally {
      setLoading(false);
    }
  }, [en]);
  useEffect(() => {
    void load();
  }, [load]);
  const decide = async (id: string, decision: 'accepted' | 'declined') => {
    setBusyId(id);
    try {
      const response = await fetch('/api/dashboard/special-hour-requests', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, decision }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success)
        throw new Error(data.error || 'UPDATE_FAILED');
      toast.success(
        decision === 'accepted'
          ? en
            ? 'Request accepted.'
            : 'Pedido aceite.'
          : en
            ? 'Request declined.'
            : 'Pedido recusado.',
      );
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error && error.message !== 'UPDATE_FAILED'
          ? error.message
          : en
            ? 'Could not update the request.'
            : 'Não foi possível atualizar o pedido.',
      );
    } finally {
      setBusyId(null);
    }
  };
  const dateLabel = (value: string) =>
    new Intl.DateTimeFormat(en ? 'en-GB' : 'pt-PT', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value));
  const pending = requests.filter((item) => item.status === 'pending');
  return (
    <section className="w-full space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="silentra-page-title">
            {en ? 'Special hours' : 'Horários especiais'}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">
            {en
              ? 'Review customer requests for times outside your regular opening hours. Each request expires after two hours.'
              : 'Gere pedidos de clientes para horários fora do funcionamento habitual. Cada pedido expira ao fim de duas horas.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-11 items-center gap-2 self-start rounded-md border border-white/10 bg-white/[0.03] px-3 text-sm text-zinc-200 hover:bg-white/[0.07]"
        >
          <RefreshCw className="size-4" />
          {en ? 'Refresh' : 'Atualizar'}
        </button>
      </header>
      <div className="silentra-stats">
        <div className="silentra-panel">
          <p className="text-xs text-zinc-500">
            {en ? 'Awaiting response' : 'A aguardar resposta'}
          </p>
          <p className="mt-2 text-2xl font-semibold text-white tabular-nums">
            <AnimatedNumber value={pending.length} />
          </p>
        </div>
        <div className="silentra-panel">
          <p className="text-xs text-zinc-500">
            {en ? 'Accepted / confirmed' : 'Aceites / confirmadas'}
          </p>
          <p className="mt-2 text-2xl font-semibold text-white tabular-nums">
            <AnimatedNumber
              value={
                requests.filter(
                  (x) => x.status === 'accepted' || x.status === 'confirmed',
                ).length
              }
            />
          </p>
        </div>
        <div className="silentra-panel">
          <p className="text-xs text-zinc-500">
            {en ? 'Declined or expired' : 'Recusados ou expirados'}
          </p>
          <p className="mt-2 text-2xl font-semibold text-white tabular-nums">
            <AnimatedNumber
              value={
                requests.filter(
                  (x) => x.status === 'declined' || x.status === 'expired',
                ).length
              }
            />
          </p>
        </div>
      </div>
      {loading ? (
        <div className="silentra-empty text-sm text-zinc-400">
          {en ? 'Loading requests…' : 'A carregar pedidos…'}
        </div>
      ) : requests.length === 0 ? (
        <div className="silentra-empty">
          <Clock3 className="mx-auto size-6 text-zinc-500" />
          <p className="mt-3 text-sm font-medium text-zinc-200">
            {en
              ? 'No special-hour requests yet.'
              : 'Ainda não existem pedidos de horário especial.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((item) => (
            <article key={item.id} className="silentra-panel">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-base font-semibold text-white">
                    {item.customer_name}
                  </p>
                  <p className="mt-1 text-xs text-zinc-400">
                    {dateLabel(item.requested_at)} ·{' '}
                    {relationName(item.services) ||
                      (en ? 'Service' : 'Serviço')}{' '}
                    ·{' '}
                    {relationName(item.professionals) ||
                      (en ? 'Barber' : 'Barbeiro')}
                  </p>
                  {relationName(item.locations) ? (
                    <p className="mt-1 text-xs text-zinc-500">
                      {relationName(item.locations)}
                    </p>
                  ) : null}
                </div>
                <span
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium ${item.status === 'pending' ? 'border-amber-400/20 bg-amber-400/10 text-amber-300' : item.status === 'accepted' || item.status === 'confirmed' ? 'border-[#F5F5F5] bg-[#202020] text-emerald-300' : 'border-white/10 bg-white/[0.04] text-zinc-400'}`}
                >
                  {item.status === 'pending'
                    ? en
                      ? 'Pending'
                      : 'Pendente'
                    : item.status === 'confirmed'
                      ? en
                        ? 'Confirmed'
                        : 'Confirmada'
                      : item.status === 'accepted'
                        ? en
                          ? 'Accepted'
                          : 'Aceite'
                        : item.status === 'declined'
                          ? en
                            ? 'Declined'
                            : 'Recusado'
                          : en
                            ? 'Expired'
                            : 'Expirado'}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
                <a
                  href={`tel:${item.customer_phone}`}
                  className="hover:text-white"
                >
                  {item.customer_phone}
                </a>
                <a
                  href={`mailto:${item.customer_email}`}
                  className="hover:text-white"
                >
                  {item.customer_email}
                </a>
              </div>
              {item.customer_note ? (
                <p className="mt-3 rounded-md bg-black/20 p-3 text-sm text-zinc-300">
                  {item.customer_note}
                </p>
              ) : null}
              {item.status === 'pending' ? (
                <>
                  <p className="mt-3 text-xs text-amber-300">
                    {en ? 'Respond by' : 'Responder até'}{' '}
                    {dateLabel(item.expires_at)}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void decide(item.id, 'accepted')}
                      className="inline-flex min-h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-[#101010] disabled:opacity-50"
                    >
                      <Check className="size-4" />
                      {en ? 'Accept' : 'Aceitar'}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void decide(item.id, 'declined')}
                      className="inline-flex min-h-10 items-center gap-2 rounded-md border border-white/10 px-4 text-sm font-medium text-zinc-300 disabled:opacity-50"
                    >
                      <X className="size-4" />
                      {en ? 'Decline' : 'Recusar'}
                    </button>
                  </div>
                </>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
