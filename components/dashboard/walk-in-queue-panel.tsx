'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Clock3,
  Play,
  RefreshCw,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

type WalkInEntry = {
  id: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  status: 'waiting' | 'called' | 'in_service';
  source: 'qr' | 'staff';
  checked_in_at: string;
  called_at: string | null;
  started_at: string | null;
  service_id: string;
  professional_id: string | null;
  estimated_wait_minutes: number | null;
  services?: { name?: string | null; duration?: number | null } | null;
  professionals?: { name?: string | null } | null;
};

function timeLabel(value: string, languageTag: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(languageTag, {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Lisbon',
      }).format(date);
}

export function WalkInQueuePanel() {
  const { locale } = useLanguage();
  const isEnglish = locale === 'en';
  const languageTag = isEnglish ? 'en-GB' : 'pt-PT';
  const [entries, setEntries] = useState<WalkInEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/dashboard/walk-ins', {
        cache: 'no-store',
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload || !Array.isArray(payload.entries)) {
        throw new Error(
          payload?.error ||
            (isEnglish
              ? 'Could not load the walk-in queue.'
              : 'Não foi possível carregar a fila.'),
        );
      }
      setEntries(payload.entries as WalkInEntry[]);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : isEnglish
            ? 'Could not load the walk-in queue.'
            : 'Não foi possível carregar a fila.',
      );
    } finally {
      setLoading(false);
    }
  }, [isEnglish]);

  useEffect(() => {
    void load();
  }, [load]);

  const update = async (
    entry: WalkInEntry,
    status: WalkInEntry['status'] | 'completed' | 'cancelled' | 'no_show',
  ) => {
    setBusyId(entry.id);
    try {
      const response = await fetch('/api/dashboard/walk-ins', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: entry.id, status }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        throw new Error(
          payload?.error ||
            (isEnglish
              ? 'Could not update the queue.'
              : 'Não foi possível atualizar a fila.'),
        );
      }
      const terminal = ['completed', 'cancelled', 'no_show'].includes(status);
      setEntries((current) =>
        terminal
          ? current.filter((item) => item.id !== entry.id)
          : current.map((item) =>
              item.id === entry.id
                ? { ...item, status: status as WalkInEntry['status'] }
                : item,
            ),
      );
      toast.success(isEnglish ? 'Queue updated.' : 'Fila atualizada.');
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : isEnglish
            ? 'Could not update the queue.'
            : 'Não foi possível atualizar a fila.',
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2">
            <Users className="size-4 text-emerald-300" aria-hidden="true" />
            {isEnglish ? 'Walk-in queue' : 'Fila de atendimento presencial'}
            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-xs tabular-nums text-zinc-300">
              {entries.length}
            </span>
          </CardTitle>
          <CardDescription>
            {isEnglish
              ? 'Customers who checked in at the barbershop without an online booking.'
              : 'Clientes que fizeram check-in na barbearia sem uma marcação online.'}
          </CardDescription>
        </div>
        <Button
          type="button"
          size="icon"
          variant="outline"
          onClick={() => void load()}
          disabled={loading}
          aria-label={isEnglish ? 'Refresh queue' : 'Atualizar fila'}
        >
          <RefreshCw className={loading ? 'size-4 animate-spin' : 'size-4'} />
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200"
          >
            {error}
          </p>
        )}
        {!loading && !error && entries.length === 0 && (
          <div className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center">
            <Users
              className="mx-auto size-6 text-zinc-500"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-medium text-zinc-300">
              {isEnglish
                ? 'No customers in the queue'
                : 'Não há clientes na fila'}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {isEnglish
                ? 'The queue will appear here after someone scans your check-in QR.'
                : 'A fila aparece aqui quando alguém digitalizar o QR de check-in.'}
            </p>
          </div>
        )}
        {entries.map((entry, index) => (
          <div
            key={entry.id}
            className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400/10 text-sm font-semibold tabular-nums text-emerald-300">
                  {index + 1}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-zinc-100">
                    {entry.customer_name}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {entry.customer_phone}
                  </p>
                  <p className="mt-2 text-sm text-zinc-300">
                    {entry.services?.name ||
                      (isEnglish ? 'Service' : 'Serviço')}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {entry.professionals?.name ||
                      (isEnglish ? 'Any barber' : 'Qualquer profissional')}{' '}
                    ·{' '}
                    {entry.source === 'qr'
                      ? 'QR'
                      : isEnglish
                        ? 'Staff'
                        : 'Equipa'}
                  </p>
                  {entry.status !== 'in_service' && (
                    <p className="mt-1 text-xs text-zinc-400">
                      {entry.estimated_wait_minutes === null
                        ? isEnglish
                          ? 'Wait estimate unavailable'
                          : 'Estimativa de espera indisponível'
                        : isEnglish
                          ? 'Estimated wait: '
                          : 'Espera estimada: '}
                      {entry.estimated_wait_minutes !== null
                        ? `${entry.estimated_wait_minutes} min`
                        : ''}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-xs tabular-nums text-zinc-400">
                <Clock3 className="size-3.5" aria-hidden="true" />
                {timeLabel(entry.checked_in_at, languageTag)}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <span
                className={
                  entry.status === 'in_service'
                    ? 'rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-xs text-emerald-300'
                    : entry.status === 'called'
                      ? 'rounded-full border border-sky-400/20 bg-sky-400/10 px-2.5 py-1 text-xs text-sky-300'
                      : 'rounded-full border border-amber-400/20 bg-amber-400/10 px-2.5 py-1 text-xs text-amber-200'
                }
              >
                {entry.status === 'in_service'
                  ? isEnglish
                    ? 'In service'
                    : 'Em atendimento'
                  : entry.status === 'called'
                    ? isEnglish
                      ? 'Called'
                      : 'Chamado'
                    : isEnglish
                      ? 'Waiting'
                      : 'À espera'}
              </span>
              <div className="flex flex-wrap gap-2">
                {entry.status === 'waiting' && (
                  <Button
                    size="sm"
                    onClick={() => void update(entry, 'called')}
                    disabled={busyId === entry.id}
                  >
                    <UserCheck className="size-3.5" />
                    {isEnglish ? 'Call' : 'Chamar'}
                  </Button>
                )}
                {entry.status === 'called' && (
                  <>
                    <Button
                      size="sm"
                      onClick={() => void update(entry, 'in_service')}
                      disabled={busyId === entry.id}
                    >
                      <Play className="size-3.5" />
                      {isEnglish ? 'Start' : 'Iniciar'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void update(entry, 'waiting')}
                      disabled={busyId === entry.id}
                    >
                      {isEnglish ? 'Back to queue' : 'Voltar à fila'}
                    </Button>
                  </>
                )}
                {entry.status === 'in_service' && (
                  <Button
                    size="sm"
                    onClick={() => void update(entry, 'completed')}
                    disabled={busyId === entry.id}
                  >
                    <Check className="size-3.5" />
                    {isEnglish ? 'Complete' : 'Concluir'}
                  </Button>
                )}
                {entry.status !== 'in_service' && (
                  <Button
                    size="icon"
                    variant="outline"
                    onClick={() => void update(entry, 'cancelled')}
                    disabled={busyId === entry.id}
                    aria-label={
                      isEnglish ? 'Cancel queue entry' : 'Cancelar entrada'
                    }
                  >
                    <XCircle className="size-4" />
                  </Button>
                )}
                {entry.status === 'called' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void update(entry, 'no_show')}
                    disabled={busyId === entry.id}
                  >
                    {isEnglish ? 'No-show' : 'Falta'}
                  </Button>
                )}
              </div>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
