'use client';

import { useDashboardConfirm } from '@/components/dashboard/dashboard-confirm-provider';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Trash2, UserRoundCheck, Loader2 } from 'lucide-react';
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
type TeamRole = Exclude<Role, 'owner'>;
type Permissions = Record<string, boolean>;
type Member = {
  user_id: string;
  name_complete: string | null;
  email: string | null;
  num_phone: string | null;
  role: Role;
  team_role: TeamRole;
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

const OWNER_TEAM_ROLES: TeamRole[] = [
  'barber',
  'admin',
  'manager',
  'receptionist',
  'staff',
];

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
  const [viewerIsOwner, setViewerIsOwner] = useState(false);
  const [canChangeOwnerRole, setCanChangeOwnerRole] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/team/members', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || t('teamMembers.loadError'));
      setViewerIsOwner(data.viewerIsOwner === true);
      setCanChangeOwnerRole(data.canChangeOwnerRole === true);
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

  async function changeOwnerRole(member: Member, role: TeamRole) {
    if (member.role !== 'owner' || role === member.team_role) return;
    const roleName = t(`teamMembers.roles.${role}`);
    if (member.team_role === 'barber') {
      const description = t('teamMembers.ownerRoleDescription', {
        role: roleName,
      });
      const confirmed = await confirm({
        title: t('teamMembers.ownerRoleTitle'),
        description:
          seats.used <= 1
            ? `${description} ${t('teamMembers.ownerRoleLastBarber')}`
            : description,
        confirmLabel: t('teamMembers.ownerRoleConfirm'),
      });
      if (!confirmed) return;
    }
    setSavingId(member.user_id);
    try {
      const response = await fetch('/api/team/members', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: member.user_id, role }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(data.error || t('teamMembers.ownerRoleError'));
      toast.success(t('teamMembers.ownerRoleUpdated', { role: roleName }));
      await load();
      await onMembershipChanged?.();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t('teamMembers.ownerRoleError'),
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
                className="flex items-center gap-3 rounded-md border border-white/10 p-3"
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
          <div className="silentra-empty text-sm text-zinc-500">
            {t('teamMembers.empty')}
          </div>
        ) : (
          members.map((member) => {
            const isOwner = member.role === 'owner';
            return (
              <div key={member.user_id} className="silentra-panel">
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
                      <span className="text-xs text-zinc-400">
                        {t(`teamMembers.roles.${member.role}`)}
                      </span>
                      {isOwner && (
                        <span className="text-xs text-emerald-400">
                          {t('teamMembers.ownerPlan')}
                        </span>
                      )}
                      {isOwner && (
                        <span className="rounded-full border border-white/10 bg-[#202020] px-2 py-0.5 text-xs text-zinc-200">
                          {t(`teamMembers.roles.${member.team_role}`)}
                        </span>
                      )}
                      {member.role === 'barber' && member.professional && (
                        <span className="text-xs text-zinc-200">
                          {t('teamMembers.barberProfileLinked')}
                        </span>
                      )}
                      {member.joined_via_code && (
                        <span className="text-xs text-zinc-300">
                          {t('teamMembers.joinedByCode')}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-zinc-500">
                      {member.email || t('teamMembers.noEmail')}
                      {member.num_phone ? ` · ${member.num_phone}` : ''}
                    </p>
                  </div>

                  {isOwner && viewerIsOwner && (
                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-52 sm:max-w-72">
                      <label
                        htmlFor={
                          canChangeOwnerRole ? 'owner-team-role' : undefined
                        }
                        className="text-xs font-medium text-zinc-400"
                      >
                        {t('teamMembers.ownerRole')}
                      </label>
                      {canChangeOwnerRole ? (
                        <>
                          <Select
                            value={member.team_role}
                            disabled={savingId === member.user_id}
                            onValueChange={(value) =>
                              void changeOwnerRole(member, value as TeamRole)
                            }
                          >
                            <SelectTrigger
                              id="owner-team-role"
                              className="min-h-11 w-full border-white/10 bg-white/[0.04] text-white"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {OWNER_TEAM_ROLES.map((value) => (
                                <SelectItem key={value} value={value}>
                                  {t(`teamMembers.roles.${value}`)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <p className="text-xs leading-5 text-zinc-400">
                            {t('teamMembers.ownerRoleHint')}
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="text-sm text-zinc-100">
                            {t('teamMembers.ownerRoleFree')}
                          </p>
                          <Link
                            href="/plans"
                            className="inline-flex min-h-11 items-center text-sm text-emerald-400 underline-offset-4 hover:underline"
                          >
                            {t('teamMembers.ownerRolePlans')}
                          </Link>
                        </>
                      )}
                    </div>
                  )}
                  {!isOwner && (
                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-52">
                      <label className="text-xs font-medium text-zinc-500">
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
                    <div className="silentra-panel mt-5">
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
                          'pos',
                          'inventory',
                          'commissions',
                          'commission_rules',
                          'commission_periods',
                          'commission_adjustments',
                          'commission_approve',
                          'commission_pay',
                        ].map((key) => (
                          <label
                            key={key}
                            className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-white/5 bg-white/[0.02] px-3 py-2.5 text-xs text-zinc-300"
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
                        className="min-h-11 bg-primary text-[#101010] shadow-sm hover:bg-primary/85 sm:w-auto"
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
