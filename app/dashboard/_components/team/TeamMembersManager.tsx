'use client';

import { useDashboardConfirm } from '@/components/dashboard/dashboard-confirm-provider';

import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Trash2, UserRoundCheck, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';

type Role = 'owner' | 'admin' | 'manager' | 'barber' | 'receptionist' | 'staff';
type Permissions = Record<string, boolean>;
type Member = {
  user_id: string;
  name_complete: string | null;
  email: string | null;
  num_phone: string | null;
  role: Role;
  joined_via_code: boolean;
  joined_at: string | null;
  permissions: Permissions;
  professional?: {
    id: string;
    name: string;
    active: boolean;
    commission_percentage: number | null;
  } | null;
};

type TeamMembersManagerProps = {
  onMembershipChanged?: () => Promise<void> | void;
};

export function TeamMembersManager({
  onMembershipChanged,
}: TeamMembersManagerProps) {
  const confirm = useDashboardConfirm();
  const { t } = useLanguage();
  const [members, setMembers] = useState<Member[]>([]);
  const [seats, setSeats] = useState<{
    used: number;
    limit: number;
    unlimited: boolean;
  }>({ used: 0, limit: 1, unlimited: false });
  const [loading, setLoading] = useState(true);
  const [barbershopId, setBarbershopId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/team/members', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || t('teamMembers.loadError'));
      setBarbershopId(
        typeof data.barbershopId === 'string' ? data.barbershopId : null,
      );
      setMembers(data.members ?? []);
      setSeats(data.seats ?? { used: 0, limit: 1, unlimited: false });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('teamMembers.loadError'),
      );
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(member: Member) {
    if (member.role === 'owner') return;
    setSavingId(member.user_id);
    try {
      const response = await fetch('/api/team/members', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: member.user_id,
          role: member.role,
          permissions: member.permissions,
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || t('teamMembers.saveError'));
      toast.success(
        t('teamMembers.updated', {
          name: member.name_complete || t('teamMembers.member'),
        }),
      );
      await load();
      await onMembershipChanged?.();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('teamMembers.saveError'),
      );
    } finally {
      setSavingId(null);
    }
  }

  async function addOwnerAsProfessional(member: Member) {
    if (!barbershopId || member.role !== 'owner' || member.professional) return;
    setSavingId(member.user_id);
    try {
      const response = await fetch(
        `/api/barbershops/${barbershopId}/professionals`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name:
              member.name_complete?.trim() ||
              member.email ||
              t('teamMembers.member'),
            commission_percentage: 100,
            active: true,
          }),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(data.error || t('teamMembers.saveError'));
      toast.success('O teu perfil foi adicionado à equipa de barbeiros.');
      await load();
      await onMembershipChanged?.();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('teamMembers.saveError'),
      );
    } finally {
      setSavingId(null);
    }
  }

  async function remove(member: Member) {
    if (member.role === 'owner') return;
    const confirmed = await confirm({
      title: t('teamMembers.removeTitle'),
      description: t('teamMembers.removeDescription', {
        name: member.name_complete || t('teamMembers.member'),
      }),
      confirmLabel: t('teamMembers.removeAction'),
      destructive: true,
    });
    if (!confirmed) return;
    setSavingId(member.user_id);
    try {
      const response = await fetch('/api/team/members', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: member.user_id }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || t('teamMembers.removeError'));
      toast.success(t('teamMembers.removed'));
      await load();
      await onMembershipChanged?.();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('teamMembers.removeError'),
      );
    } finally {
      setSavingId(null);
    }
  }

  return (
    <Card className="rounded-3xl border-white/10 bg-zinc-900/60 shadow-xl">
      <CardHeader className="border-b border-white/10 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
            <ShieldCheck className="size-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <CardTitle className="text-lg font-semibold text-zinc-50">
              {t('teamMembers.title')}
            </CardTitle>
            <p className="mt-1 text-sm text-zinc-500">
              {t('teamMembers.description')}
            </p>
            <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-300">
              <span className="font-semibold text-white">{seats.used}</span>
              <span className="text-zinc-500">/</span>
              <span>{seats.unlimited ? '∞' : seats.limit}</span>
              <span className="text-zinc-500">
                {t('teamMembers.seatsUsed')}
              </span>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="grid gap-4 p-5 sm:p-6">
        {loading ? (
          <div className="space-y-3" role="status" aria-busy="true">
            {Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="flex items-center gap-3 rounded-xl border border-white/10 p-3"
              >
                <Skeleton className="size-10 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-24" />
                </div>
                <Skeleton className="h-9 w-20 rounded-lg" />
              </div>
            ))}
          </div>
        ) : members.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-sm text-zinc-500">
            {t('teamMembers.empty')}
          </div>
        ) : (
          members.map((member) => {
            const isOwner = member.role === 'owner';
            return (
              <div
                key={member.user_id}
                className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 sm:p-5"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <UserRoundCheck
                        className="size-4 text-zinc-400"
                        aria-hidden="true"
                      />
                      <h3 className="font-semibold text-zinc-100">
                        {member.name_complete ||
                          member.email ||
                          t('teamMembers.member')}
                      </h3>
                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-zinc-400">
                        {t(`teamMembers.roles.${member.role}`)}
                      </span>
                      {isOwner && (
                        <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-400">
                          {t('teamMembers.ownerPlan')}
                        </span>
                      )}
                      {isOwner && member.professional && (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] ${member.professional.active ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400' : 'border-amber-500/25 bg-amber-500/10 text-amber-300'}`}
                        >
                          Barbeiro ·{' '}
                          {member.professional.active ? 'Ativo' : 'Inativo'}
                        </span>
                      )}
                      {member.role === 'barber' && member.professional && (
                        <span className="rounded-full border border-purple-500/20 bg-purple-500/10 px-2 py-0.5 text-[11px] text-purple-300">
                          {t('teamMembers.barberProfileLinked')}
                        </span>
                      )}
                      {member.joined_via_code && (
                        <span className="rounded-full border border-blue-500/20 bg-blue-500/10 px-2 py-0.5 text-[11px] text-blue-400">
                          {t('teamMembers.joinedByCode')}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-zinc-500">
                      {member.email || t('teamMembers.noEmail')}
                      {member.num_phone ? ` · ${member.num_phone}` : ''}
                    </p>
                  </div>

                  {isOwner && !member.professional && (
                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-52">
                      <p className="text-xs leading-5 text-zinc-500">
                        Podes associar o teu próprio perfil à equipa sem alterar
                        a tua função de proprietário.
                      </p>
                      <Button
                        type="button"
                        onClick={() => void addOwnerAsProfessional(member)}
                        disabled={savingId === member.user_id || !barbershopId}
                        className="min-h-11 bg-emerald-500 text-zinc-950 shadow-sm shadow-emerald-950/20 hover:bg-emerald-400"
                      >
                        {savingId === member.user_id ? (
                          <Loader2 className="mr-2 size-4 animate-spin" />
                        ) : (
                          <UserRoundCheck className="mr-2 size-4" />
                        )}
                        Adicionar-me como barbeiro
                      </Button>
                    </div>
                  )}
                  {!isOwner && (
                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-52">
                      <label className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                        {t('teamMembers.role')}
                      </label>
                      <Select
                        value={member.role}
                        onValueChange={(value) =>
                          setMembers((current) =>
                            current.map((item) =>
                              item.user_id === member.user_id
                                ? { ...item, role: value as Role }
                                : item,
                            ),
                          )
                        }
                      >
                        <SelectTrigger className="min-h-11 border-white/10 bg-white/[0.04] text-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(
                            [
                              'admin',
                              'manager',
                              'barber',
                              'receptionist',
                              'staff',
                            ] as Role[]
                          ).map((value) => (
                            <SelectItem key={value} value={value}>
                              {t(`teamMembers.roles.${value}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>

                {!isOwner && (
                  <>
                    <div className="mt-5 rounded-2xl border border-white/5 bg-black/10 p-3">
                      <p className="px-1 pb-2 text-xs text-zinc-500">
                        {t('teamMembers.planFeaturesNote')}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                        {[
                          'dashboard',
                          'agenda',
                          'clients',
                          'services',
                          'team',
                          'messages',
                          'marketing',
                          'loyalty',
                          'automations',
                          'analytics',
                          'qr',
                          'settings',
                          'billing',
                          'commissions',
                          'commission_rules',
                          'commission_periods',
                          'commission_adjustments',
                          'commission_approve',
                          'commission_pay',
                        ].map((key) => (
                          <label
                            key={key}
                            className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5 text-xs text-zinc-300"
                          >
                            <span>{t(`teamMembers.permissions.${key}`)}</span>
                            <Switch
                              checked={Boolean(member.permissions?.[key])}
                              onCheckedChange={(checked) =>
                                setMembers((current) =>
                                  current.map((item) =>
                                    item.user_id === member.user_id
                                      ? {
                                          ...item,
                                          permissions: {
                                            ...item.permissions,
                                            [key]: checked,
                                          },
                                        }
                                      : item,
                                  ),
                                )
                              }
                              aria-label={`${t('teamMembers.permission')}: ${t(`teamMembers.permissions.${key}`)}`}
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                    <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
                      <Button
                        variant="outline"
                        onClick={() => void remove(member)}
                        disabled={savingId === member.user_id}
                        className="min-h-11 border-red-500/20 bg-red-500/5 text-red-400 hover:bg-red-500/10 sm:w-auto"
                      >
                        <Trash2 className="mr-2 size-4" />{' '}
                        {t('teamMembers.remove')}
                      </Button>
                      <Button
                        onClick={() => void save(member)}
                        disabled={savingId === member.user_id}
                        className="min-h-11 bg-emerald-500 text-zinc-950 shadow-sm shadow-emerald-950/20 hover:bg-emerald-400 sm:w-auto"
                        aria-label={
                          savingId === member.user_id
                            ? t('teamMembers.saving')
                            : t('teamMembers.save')
                        }
                      >
                        {savingId === member.user_id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          t('teamMembers.save')
                        )}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
