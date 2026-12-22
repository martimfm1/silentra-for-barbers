'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Gift,
  RefreshCw,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

type Member = {
  id: string;
  name: string | null;
  email: string;
  points_balance: number;
};
type ActivityItem = {
  id: string;
  member_id: string;
  memberName: string;
  points: number;
  type: string;
  description: string | null;
  created_at: string;
};
function OverviewStat({
  icon: Icon,
  label,
  value,
  hint,
  loading,
  locale,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  hint: string;
  loading: boolean;
  locale: string;
}) {
  return (
    <div className="rounded-2xl border border-white/[.08] bg-white/[.025] p-4 sm:p-5">
      <div className="flex items-center gap-2 text-xs text-zinc-400">
        <Icon className="size-4 text-emerald-300" aria-hidden="true" />
        {label}
      </div>
      <p className="mt-3 text-3xl font-semibold tracking-tight text-white tabular-nums">
        {loading
          ? '—'
          : value.toLocaleString(locale === 'en' ? 'en-GB' : 'pt-PT')}
      </p>
      <p className="mt-1 text-xs text-zinc-500">{hint}</p>
    </div>
  );
}

type Overview = {
  stats: {
    activeMembers: number;
    activeRewards: number;
    pendingRedemptions: number;
  };
  programEnabled: boolean;
  topMembers: Member[];
  recentActivity: ActivityItem[];
};

export function LoyaltyOverview() {
  const { locale } = useLanguage();
  const english = locale === 'en';
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const response = await fetch('/api/loyalty/overview', {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error('overview unavailable');
      setData(payload as Overview);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const date = (value: string) =>
    new Intl.DateTimeFormat(english ? 'en-GB' : 'pt-PT', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value));
  const activityLabel = (item: ActivityItem) => {
    if (english) {
      const labels: Record<string, string> = {
        booking: 'Completed booking',
        welcome: 'Welcome points',
        referral: 'Referral bonus',
        adjustment: 'Points adjustment',
        redemption: 'Reward redeemed',
        refund: 'Points returned',
        product: 'Product purchase',
      };
      return labels[item.type] ?? item.description ?? 'Points activity';
    }
    const labels: Record<string, string> = {
      booking: 'Marcação concluída',
      welcome: 'Pontos de boas-vindas',
      referral: 'Bónus de recomendação',
      adjustment: 'Ajuste de pontos',
      redemption: 'Recompensa resgatada',
      refund: 'Pontos devolvidos',
      product: 'Compra de produto',
    };
    return labels[item.type] ?? item.description ?? 'Movimento de pontos';
  };

  return (
    <section className="space-y-4" aria-labelledby="loyalty-overview-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[.17em] text-emerald-300">
            {english ? 'Program overview' : 'Resumo do programa'}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2
              id="loyalty-overview-title"
              className="text-xl font-semibold tracking-tight text-white"
            >
              {english
                ? 'See how loyalty is working'
                : 'Acompanha a fidelização'}
            </h2>
            {data ? (
              <span
                className={
                  data.programEnabled
                    ? 'rounded-full border border-emerald-300/20 bg-emerald-300/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-200'
                    : 'rounded-full border border-white/10 bg-white/[.04] px-2.5 py-1 text-[10px] font-semibold text-zinc-400'
                }
              >
                {data.programEnabled
                  ? english
                    ? 'Active'
                    : 'Ativo'
                  : english
                    ? 'Paused'
                    : 'Pausado'}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-zinc-500">
            {english
              ? 'Members, rewards and the latest points activity in one place.'
              : 'Clientes, recompensas e os movimentos mais recentes num só lugar.'}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 px-3 text-xs font-medium text-zinc-300 transition hover:bg-white/[.05] disabled:opacity-50"
          >
            <RefreshCw
              className={loading ? 'size-3.5 animate-spin' : 'size-3.5'}
            />
            {english ? 'Refresh' : 'Atualizar'}
          </button>
          <Link
            href="/dashboard/loyalty/validate"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-300 px-3 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-200"
          >
            {english ? 'Validate reward' : 'Validar recompensa'}
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-2xl border border-rose-400/20 bg-rose-400/[.04] p-4 text-sm text-rose-200 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>
            {english
              ? 'We could not load loyalty statistics.'
              : 'Não foi possível carregar os dados da fidelização.'}
          </span>
          <button
            type="button"
            onClick={() => void load()}
            className="text-left font-semibold underline underline-offset-4"
          >
            {english ? 'Try again' : 'Tentar novamente'}
          </button>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <OverviewStat
          icon={Users}
          label={english ? 'Active members' : 'Clientes inscritos'}
          value={data?.stats.activeMembers ?? 0}
          hint={
            english
              ? 'Customers collecting points'
              : 'Clientes a acumular pontos'
          }
          loading={loading}
          locale={locale}
        />
        <OverviewStat
          icon={Gift}
          label={english ? 'Active rewards' : 'Recompensas ativas'}
          value={data?.stats.activeRewards ?? 0}
          hint={
            english ? 'Available to customers' : 'Disponíveis para os clientes'
          }
          loading={loading}
          locale={locale}
        />
        <OverviewStat
          icon={Activity}
          label={english ? 'Pending redemptions' : 'Resgates por validar'}
          value={data?.stats.pendingRedemptions ?? 0}
          hint={
            english
              ? 'Waiting for an in-store scan'
              : 'À espera de validação na barbearia'
          }
          loading={loading}
          locale={locale}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <section
          className="rounded-2xl border border-white/[.08] bg-white/[.02] p-4 sm:p-5"
          aria-labelledby="loyalty-top-members-title"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3
                id="loyalty-top-members-title"
                className="font-semibold text-white"
              >
                {english ? 'Most points' : 'Clientes com mais pontos'}
              </h3>
              <p className="mt-1 text-xs text-zinc-500">
                {english
                  ? 'Your most engaged members'
                  : 'Os clientes mais envolvidos no programa'}
              </p>
            </div>
            <Link
              href="/dashboard/clientes"
              className="text-xs font-medium text-emerald-300 hover:text-emerald-200"
            >
              {english ? 'Clients' : 'Clientes'}
            </Link>
          </div>
          {loading ? (
            <div className="mt-4 h-28 animate-pulse rounded-xl bg-white/[.035]" />
          ) : data?.topMembers.length ? (
            <ul className="mt-3 divide-y divide-white/[.06]">
              {data.topMembers.map((member, index) => (
                <li
                  key={member.id}
                  className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/[.06] text-xs font-semibold text-zinc-300">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-zinc-200">
                      {member.name || member.email}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-zinc-500">
                      {member.email}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-emerald-300/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-emerald-200">
                    {member.points_balance.toLocaleString(
                      english ? 'en-GB' : 'pt-PT',
                    )}{' '}
                    pts
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-zinc-500">
              {english
                ? 'No members yet. Customers will appear here after joining.'
                : 'Ainda não existem clientes inscritos. Aparecem aqui assim que aderirem.'}
            </p>
          )}
        </section>

        <section
          className="rounded-2xl border border-white/[.08] bg-white/[.02] p-4 sm:p-5"
          aria-labelledby="loyalty-activity-overview-title"
        >
          <div>
            <h3
              id="loyalty-activity-overview-title"
              className="font-semibold text-white"
            >
              {english ? 'Recent activity' : 'Atividade recente'}
            </h3>
            <p className="mt-1 text-xs text-zinc-500">
              {english
                ? 'Points earned and redeemed'
                : 'Pontos ganhos e utilizados'}
            </p>
          </div>
          {loading ? (
            <div className="mt-4 h-28 animate-pulse rounded-xl bg-white/[.035]" />
          ) : data?.recentActivity.length ? (
            <ul className="mt-3 divide-y divide-white/[.06]">
              {data.recentActivity.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-zinc-200">
                      {item.memberName}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-zinc-500">
                      {activityLabel(item)} · {date(item.created_at)}
                    </span>
                  </span>
                  <span
                    className={
                      item.points > 0
                        ? 'shrink-0 text-xs font-semibold tabular-nums text-emerald-300'
                        : 'shrink-0 text-xs font-semibold tabular-nums text-rose-200'
                    }
                  >
                    {item.points > 0 ? '+' : ''}
                    {item.points} pts
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-zinc-500">
              {english
                ? 'No points activity yet.'
                : 'Ainda não existem movimentos de pontos.'}
            </p>
          )}
        </section>
      </div>
    </section>
  );
}
