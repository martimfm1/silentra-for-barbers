'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  Users,
  MailPlus,
  MapPin,
  History,
  RefreshCw,
  Loader2,
  LockKeyhole,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useDashboardConfirm } from '@/components/dashboard/dashboard-confirm-provider';
import { SettingsPageHeader } from '@/app/dashboard/settings/_components/settings-primitives';

type Role = {
  id: string;
  role_key: string;
  name: string;
  description: string | null;
  permissions: Record<string, boolean>;
  is_system: boolean;
};
type Location = { id: string; name: string };
type Member = {
  id: string;
  name_complete: string | null;
  email: string | null;
  role: string;
};
type Scope = {
  id: string;
  user_id: string;
  role_id: string;
  scope_type: 'global' | 'locations';
};
type Audit = {
  id: number;
  actor_id: string | null;
  target_user_id: string | null;
  operation: string;
  details: Record<string, unknown>;
  created_at: string;
};
type Invite = {
  id: string;
  email: string;
  role_id: string;
  scope_type: string;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  created_at: string;
};
type Data = {
  roles: Role[];
  locations: Location[];
  members: Member[];
  scopes: Scope[];
  scopeLocations: { membership_scope_id: string; location_id: string }[];
  overrides: {
    user_id: string;
    permission: string;
    allowed: boolean;
    location_id: string | null;
  }[];
  audit: Audit[];
  invites: Invite[];
  canManageInvites: boolean;
  canManageRoles: boolean;
  canManageGlobalAccess: boolean;
  canViewAudit: boolean;
  assignableRoleIds: string[];
};

const PERMISSIONS = [
  ['appointments.read', 'Ver agenda'],
  ['appointments.create', 'Criar marcações'],
  ['appointments.manage', 'Alterar marcações'],
  ['appointments.manage_own', 'Alterar próprias marcações'],
  ['staff.read', 'Ver profissionais'],
  ['staff.manage', 'Gerir profissionais'],
  ['services.read', 'Ver serviços'],
  ['services.manage', 'Gerir serviços'],
  ['clients.read', 'Ver clientes'],
  ['clients.manage', 'Gerir clientes'],
  ['reports.read', 'Consultar relatórios'],
  ['pos.manage', 'Gerir POS'],
  ['inventory.manage', 'Gerir inventário'],
  ['commissions.read', 'Consultar comissões'],
  ['commissions.manage', 'Gerir comissões'],
  ['team.manage', 'Gerir membros e permissões'],
  ['team.audit', 'Consultar auditoria'],
] as const;

export default function EnterpriseTeamAccessPage() {
  const { locale } = useLanguage();
  const confirm = useDashboardConfirm();
  const isEnglish = locale === 'en';
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('');
  const [inviteLocations, setInviteLocations] = useState<string[]>([]);
  const [inviteScope, setInviteScope] = useState<'global' | 'locations'>(
    'locations',
  );
  const [customRoleName, setCustomRoleName] = useState('');
  const [customPermissions, setCustomPermissions] = useState<
    Record<string, boolean>
  >({});
  const [activeTab, setActiveTab] = useState<'members' | 'invites' | 'audit'>(
    'members',
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/enterprise/team/access', {
        cache: 'no-store',
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? 'Não foi possível carregar a equipa.');
      setData(result);
      setInviteRole(
        (current) =>
          current ||
          result.roles.find(
            (role: Role) =>
              role.role_key === 'professional' &&
              result.assignableRoleIds.includes(role.id),
          )?.id ||
          result.roles.find((role: Role) =>
            result.assignableRoleIds.includes(role.id),
          )?.id ||
          '',
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao carregar permissões.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveAccess(
    userId: string,
    roleId: string,
    scopeType: 'global' | 'locations',
    locationIds: string[],
  ) {
    setSaving(true);
    try {
      const response = await fetch('/api/enterprise/team/access', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assign',
          userId,
          roleId,
          scopeType,
          locationIds,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? 'Não foi possível guardar.');
      toast.success('Acesso atualizado.');
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao guardar.');
    } finally {
      setSaving(false);
    }
  }

  async function createInvite() {
    if (
      !inviteEmail ||
      !inviteRole ||
      (inviteScope === 'locations' && !inviteLocations.length)
    )
      return;
    setSaving(true);
    try {
      const response = await fetch('/api/enterprise/team/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: inviteEmail,
          roleId: inviteRole,
          scopeType: inviteScope,
          locationIds: inviteLocations,
          expiresInHours: 168,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? 'Não foi possível enviar o convite.');
      toast.success('Convite enviado por email.');
      setInviteEmail('');
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao enviar convite.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveOverride(
    userId: string,
    permission: string,
    allowed: boolean,
    locationId: string | null,
  ) {
    const response = await fetch('/api/enterprise/team/access', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'override',
        userId,
        permission,
        allowed,
        locationId,
      }),
    });
    const result = await response.json();
    if (!response.ok) {
      toast.error(result.error ?? 'Não foi possível guardar a exceção.');
      return;
    }
    toast.success('Exceção de permissão guardada.');
    await load();
  }

  async function createCustomRole() {
    const permissions = Object.fromEntries(
      PERMISSIONS.map(([key]) => [key, Boolean(customPermissions[key])]),
    );
    const response = await fetch('/api/enterprise/team/roles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: customRoleName, permissions }),
    });
    const result = await response.json();
    if (!response.ok) {
      toast.error(result.error ?? 'Não foi possível criar o papel.');
      return;
    }
    toast.success('Papel personalizado criado.');
    setCustomRoleName('');
    setCustomPermissions({});
    await load();
  }

  async function removeMember(member: Member) {
    const confirmed = await confirm({
      title: 'Remover membro da organização?',
      description: `A conta de ${member.name_complete || member.email || 'este membro'} deixará de ter acesso à organização. O histórico de marcações será preservado.`,
      confirmLabel: 'Remover membro',
      cancelLabel: 'Cancelar',
      destructive: true,
    });
    if (!confirmed) return;
    setRemovingMemberId(member.id);
    try {
      const response = await fetch('/api/team/members', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: member.id }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? 'Não foi possível remover o membro.');
      toast.success('Membro removido da organização.');
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao remover membro.',
      );
    } finally {
      setRemovingMemberId(null);
    }
  }

  async function revokeInvite(inviteId: string) {
    const response = await fetch('/api/enterprise/team/invites', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inviteId }),
    });
    const result = await response.json();
    if (!response.ok) {
      toast.error(result.error ?? 'Não foi possível revogar.');
      return;
    }
    toast.success('Convite revogado.');
    await load();
  }

  const scopeFor = (userId: string) =>
    data?.scopes.find((scope) => scope.user_id === userId);
  const assignedLocationIds = (scopeId?: string) =>
    data?.scopeLocations
      .filter((item) => item.membership_scope_id === scopeId)
      .map((item) => item.location_id) ?? [];

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 space-y-6 px-3 py-5 sm:px-6">
      <SettingsPageHeader
        title={isEnglish ? 'Team and permissions' : 'Equipa e permissões'}
        description={
          isEnglish
            ? 'Control who can access each area and organization location.'
            : 'Controla quem pode aceder a cada área e localização da organização.'
        }
        backLabel={isEnglish ? 'Back to settings' : 'Voltar às definições'}
        action={
          <Button
            variant="outline"
            onClick={() => void load()}
            disabled={loading}
            className="min-h-11 w-full sm:w-auto"
          >
            <RefreshCw className="mr-2 size-4" />
            {isEnglish ? 'Refresh' : 'Atualizar'}
          </Button>
        }
      />
      {loading || !data ? (
        <Card className="border-white/10 bg-[#191919]">
          <CardContent className="flex min-h-40 items-center justify-center text-zinc-400">
            <Loader2 className="mr-2 size-4 animate-spin" />A carregar acessos…
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="border-white/10 bg-[#191919]">
              <CardContent className="flex items-center gap-3 p-4">
                <Users className="size-5 text-emerald-300" />
                <div>
                  <p className="text-xl font-semibold text-white">
                    {data.members.length}
                  </p>
                  <p className="text-xs text-zinc-400">Membros ativos</p>
                </div>
              </CardContent>
            </Card>
            <Card className="border-white/10 bg-[#191919]">
              <CardContent className="flex items-center gap-3 p-4">
                <MapPin className="size-5 text-emerald-300" />
                <div>
                  <p className="text-xl font-semibold text-white">
                    {data.locations.length}
                  </p>
                  <p className="text-xs text-zinc-400">
                    Localizações disponíveis
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card className="border-white/10 bg-[#191919]">
              <CardContent className="flex items-center gap-3 p-4">
                <LockKeyhole className="size-5 text-emerald-300" />
                <div>
                  <p className="text-xl font-semibold text-white">
                    {data.roles.length}
                  </p>
                  <p className="text-xs text-zinc-400">Papéis configurados</p>
                </div>
              </CardContent>
            </Card>
          </div>
          <div className="space-y-4">
            <div className="grid h-auto w-full grid-cols-3 gap-1 rounded-xl bg-[#151515] p-1">
              {(['members', 'invites', 'audit'] as const)
                .filter((tab) => tab !== 'audit' || data.canViewAudit)
                .map((tab) => (
                  <Button
                    key={tab}
                    size="sm"
                    variant={activeTab === tab ? 'default' : 'ghost'}
                    onClick={() => setActiveTab(tab)}
                  >
                    {tab === 'members'
                      ? isEnglish
                        ? 'Members'
                        : 'Membros'
                      : tab === 'invites'
                        ? isEnglish
                          ? 'Invites'
                          : 'Convites'
                        : isEnglish
                          ? 'Audit'
                          : 'Auditoria'}
                  </Button>
                ))}
            </div>

            {activeTab === 'members' && (
              <div className="space-y-3">
                {data.members.map((member) => {
                  const scope = scopeFor(member.id);
                  const role = data.roles.find(
                    (item) => item.id === scope?.role_id,
                  );
                  const isOwner = member.role === 'owner';
                  const selectedLocations = assignedLocationIds(scope?.id);
                  return (
                    <Card
                      key={member.id}
                      className="border-white/10 bg-[#191919]"
                    >
                      <CardContent className="space-y-4 p-4 sm:p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="font-semibold text-white">
                              {member.name_complete || member.email || 'Membro'}
                            </p>
                            <p className="text-xs text-zinc-400">
                              {member.email ?? 'Sem email associado'} ·{' '}
                              {role?.name ?? member.role}
                            </p>
                          </div>
                          {isOwner ? (
                            <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-300">
                              Proprietário · acesso total
                            </span>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-zinc-400">
                                {scope?.scope_type === 'global'
                                  ? 'Acesso global'
                                  : selectedLocations.length + ' localizações'}
                              </span>
                              {data.canManageRoles && (
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => void removeMember(member)}
                                  disabled={removingMemberId === member.id}
                                >
                                  <Trash2 className="mr-1 size-3.5" />
                                  {removingMemberId === member.id
                                    ? 'A remover…'
                                    : 'Remover'}
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                        {!isOwner && (
                          <>
                            <AccessEditor
                              member={member}
                              roles={data.roles.filter((item) =>
                                data.assignableRoleIds.includes(item.id),
                              )}
                              locations={data.locations}
                              initialRole={scope?.role_id ?? ''}
                              initialScope={scope?.scope_type ?? 'locations'}
                              initialLocations={selectedLocations}
                              canGrantGlobalAccess={data.canManageGlobalAccess}
                              saving={saving}
                              onSave={saveAccess}
                            />
                            <MemberOverrides
                              member={member}
                              role={role}
                              locations={data.locations}
                              defaultLocationId={selectedLocations[0]}
                              canGrantGlobalAccess={data.canManageGlobalAccess}
                              overrides={data.overrides.filter(
                                (item) => item.user_id === member.id,
                              )}
                              onSave={saveOverride}
                            />
                          </>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
            {activeTab === 'invites' && (
              <div>
                {data.canManageInvites ? (
                  <Card className="border-white/10 bg-[#191919]">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base text-white">
                        <MailPlus className="size-4 text-emerald-300" />
                        Convidar por email
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="enterprise-invite-email">Email</Label>
                          <Input
                            id="enterprise-invite-email"
                            type="email"
                            value={inviteEmail}
                            onChange={(event) =>
                              setInviteEmail(event.target.value)
                            }
                            placeholder="pessoa@exemplo.pt"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="enterprise-invite-role">Papel</Label>
                          <Select
                            value={inviteRole}
                            onValueChange={setInviteRole}
                          >
                            <SelectTrigger id="enterprise-invite-role">
                              <SelectValue placeholder="Selecionar papel" />
                            </SelectTrigger>
                            <SelectContent>
                              {data.roles
                                .filter((role) =>
                                  data.assignableRoleIds.includes(role.id),
                                )
                                .map((role) => (
                                  <SelectItem key={role.id} value={role.id}>
                                    {role.name}
                                  </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant={
                            inviteScope === 'locations' ? 'default' : 'outline'
                          }
                          onClick={() => setInviteScope('locations')}
                        >
                          Localizações específicas
                        </Button>
                        {data.canManageGlobalAccess && (
                          <Button
                            size="sm"
                            variant={
                              inviteScope === 'global' ? 'default' : 'outline'
                            }
                            onClick={() => setInviteScope('global')}
                          >
                            Acesso global
                          </Button>
                        )}
                      </div>
                      {inviteScope === 'locations' && (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {data.locations.map((location) => (
                            <label
                              key={location.id}
                              className="flex items-center gap-2 rounded-xl border border-white/10 p-3 text-sm text-zinc-300"
                            >
                              <Checkbox
                                checked={inviteLocations.includes(location.id)}
                                onCheckedChange={(checked) =>
                                  setInviteLocations((current) =>
                                    checked
                                      ? [...current, location.id]
                                      : current.filter(
                                          (id) => id !== location.id,
                                        ),
                                  )
                                }
                              />
                              {location.name}
                            </label>
                          ))}
                        </div>
                      )}
                      <Button
                        onClick={() => void createInvite()}
                        disabled={
                          saving ||
                          !inviteEmail ||
                          !inviteRole ||
                          (inviteScope === 'locations' &&
                            !inviteLocations.length)
                        }
                      >
                        <MailPlus className="mr-2 size-4" />
                        Enviar convite
                      </Button>
                      <p className="text-xs text-zinc-400">
                        Os convites são válidos durante 7 dias, de utilização
                        única e associados ao endereço de email convidado.
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <p className="rounded-xl border border-white/10 p-4 text-sm text-zinc-400">
                    Apenas o proprietário pode enviar e revogar convites.
                  </p>
                )}
                <div className="mt-4 space-y-2">
                  <h3 className="text-sm font-semibold text-white">
                    Convites recentes
                  </h3>
                  {data.invites.map((invite) => (
                    <div
                      key={invite.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-3"
                    >
                      <div>
                        <p className="text-sm text-zinc-200">{invite.email}</p>
                        <p className="text-xs text-zinc-400">
                          {invite.accepted_at
                            ? 'Aceite'
                            : invite.revoked_at
                              ? 'Revogado'
                              : new Date(invite.expires_at) < new Date()
                                ? 'Expirado'
                                : 'Pendente'}{' '}
                          · Expira{' '}
                          {new Date(invite.expires_at).toLocaleString('pt-PT')}
                        </p>
                      </div>
                      {data.canManageInvites &&
                        !invite.accepted_at &&
                        !invite.revoked_at &&
                        new Date(invite.expires_at) > new Date() && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void revokeInvite(invite.id)}
                          >
                            Revogar
                          </Button>
                        )}
                    </div>
                  ))}
                  {data.invites.length === 0 && (
                    <p className="text-xs text-zinc-400">
                      Ainda não existem convites.
                    </p>
                  )}
                </div>
              </div>
            )}
            {activeTab === 'audit' && data.canViewAudit && (
              <div className="space-y-2">
                {data.audit.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#191919] p-3"
                  >
                    <div className="flex items-center gap-2">
                      <History className="size-4 text-emerald-300" />
                      <div>
                        <p className="text-sm text-white">{item.operation}</p>
                        <p className="text-[11px] text-zinc-400">
                          Ator: {item.actor_id ?? 'Sistema'} · Alvo:{' '}
                          {item.target_user_id ?? '—'}
                        </p>
                      </div>
                    </div>
                    <time className="text-xs text-zinc-400">
                      {new Date(item.created_at).toLocaleString('pt-PT')}
                    </time>
                  </div>
                ))}
              </div>
            )}
          </div>
          <Card className="border-white/10 bg-[#191919]">
            <CardHeader>
              <CardTitle className="text-base text-white">
                Matriz de permissões por papel
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table
                aria-label="Matriz de permissões por papel"
                className="w-full min-w-[620px] text-left text-xs"
              >
                <thead>
                  <tr className="border-b border-white/10 text-zinc-400">
                    <th scope="col" className="py-2 pr-3">
                      Permissão
                    </th>
                    {data.roles
                      .filter((role) => role.role_key !== 'owner')
                      .map((role) => (
                        <th key={role.id} scope="col" className="px-2 py-2">
                          {role.name}
                        </th>
                      ))}
                  </tr>
                </thead>
                <tbody>
                  {PERMISSIONS.map(([key, label]) => (
                    <tr key={key} className="border-b border-white/5">
                      <th
                        scope="row"
                        className="py-3 pr-3 text-left font-medium text-zinc-300"
                      >
                        {label}
                      </th>
                      {data.roles
                        .filter((role) => role.role_key !== 'owner')
                        .map((role) => (
                          <td key={role.id} className="px-2 py-3 text-center">
                            <span className="sr-only">
                              {role.permissions[key]
                                ? isEnglish
                                  ? 'Allowed'
                                  : 'Permitido'
                                : isEnglish
                                  ? 'Not allowed'
                                  : 'Não permitido'}
                            </span>
                            {role.permissions[key] ? (
                              <span
                                aria-hidden="true"
                                className="text-emerald-300"
                              >
                                ●
                              </span>
                            ) : (
                              <span
                                aria-hidden="true"
                                className="text-zinc-400"
                              >
                                —
                              </span>
                            )}
                          </td>
                        ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-zinc-400">
                A matriz apresenta as permissões base dos papéis. As exceções
                individuais e por localização são aplicadas adicionalmente no
                servidor.
              </p>
            </CardContent>
          </Card>
          {data.canManageRoles && (
            <Card className="border-white/10 bg-[#191919]">
              <CardHeader>
                <CardTitle className="text-base text-white">
                  Criar papel personalizado
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="enterprise-custom-role-name">
                    Nome do papel
                  </Label>
                  <Input
                    id="enterprise-custom-role-name"
                    value={customRoleName}
                    onChange={(event) => setCustomRoleName(event.target.value)}
                    placeholder="Ex.: Coordenador de operações"
                    maxLength={80}
                    className="min-h-11"
                  />
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {PERMISSIONS.map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 rounded-lg border border-white/10 p-2 text-xs text-zinc-300"
                    >
                      <Checkbox
                        checked={Boolean(customPermissions[key])}
                        onCheckedChange={(checked) =>
                          setCustomPermissions((current) => ({
                            ...current,
                            [key]: Boolean(checked),
                          }))
                        }
                      />
                      {label}
                    </label>
                  ))}
                </div>
                <Button
                  onClick={() => void createCustomRole()}
                  disabled={customRoleName.trim().length < 2}
                >
                  Criar papel
                </Button>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function MemberOverrides({
  member,
  role,
  locations,
  defaultLocationId,
  canGrantGlobalAccess,
  overrides,
  onSave,
}: {
  member: Member;
  role?: Role;
  locations: Location[];
  defaultLocationId?: string;
  canGrantGlobalAccess: boolean;
  overrides: {
    permission: string;
    allowed: boolean;
    location_id: string | null;
  }[];
  onSave: (
    userId: string,
    permission: string,
    allowed: boolean,
    locationId: string | null,
  ) => Promise<void>;
}) {
  const [locationId, setLocationId] = useState(
    canGrantGlobalAccess
      ? 'organization'
      : (defaultLocationId ?? locations[0]?.id ?? 'organization'),
  );
  const scopedOverrides = overrides.filter((item) =>
    locationId === 'organization'
      ? item.location_id === null
      : item.location_id === locationId,
  );
  return (
    <details className="rounded-xl border border-white/10 bg-[#151515] p-3">
      <summary className="cursor-pointer text-xs font-medium text-zinc-300">
        Exceções individuais e por localização
      </summary>
      <div className="mt-3 space-y-3">
        <Select value={locationId} onValueChange={setLocationId}>
          <SelectTrigger aria-label="Âmbito da exceção">
            <SelectValue placeholder="Âmbito da exceção" />
          </SelectTrigger>
          <SelectContent>
            {canGrantGlobalAccess && (
              <SelectItem value="organization">Toda a organização</SelectItem>
            )}
            {locations.map((location) => (
              <SelectItem key={location.id} value={location.id}>
                {location.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {PERMISSIONS.map(([key, label]) => {
            const override = scopedOverrides.find(
              (item) => item.permission === key,
            );
            const checked =
              override?.allowed ?? Boolean(role?.permissions[key]);
            return (
              <label
                key={key}
                className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-white/5 px-3 py-2 text-xs text-zinc-300"
              >
                <span>
                  {label}
                  {override ? (
                    <span className="ml-1 text-emerald-300">· exceção</span>
                  ) : null}
                </span>
                <Checkbox
                  checked={checked}
                  onCheckedChange={(value) =>
                    void onSave(
                      member.id,
                      key,
                      Boolean(value),
                      locationId === 'organization' ? null : locationId,
                    )
                  }
                />
              </label>
            );
          })}
        </div>
      </div>
    </details>
  );
}

function AccessEditor({
  member,
  roles,
  locations,
  initialRole,
  initialScope,
  initialLocations,
  canGrantGlobalAccess,
  saving,
  onSave,
}: {
  member: Member;
  roles: Role[];
  locations: Location[];
  initialRole: string;
  initialScope: 'global' | 'locations';
  initialLocations: string[];
  canGrantGlobalAccess: boolean;
  saving: boolean;
  onSave: (
    userId: string,
    roleId: string,
    scope: 'global' | 'locations',
    locations: string[],
  ) => Promise<void>;
}) {
  const [roleId, setRoleId] = useState(initialRole);
  const [scope, setScope] = useState<'global' | 'locations'>(initialScope);
  const [locationIds, setLocationIds] = useState(initialLocations);
  const autosaveAttemptRef = useRef<string | null>(null);
  const onSaveRef = useRef(onSave);
  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);
  useEffect(() => {
    setRoleId(initialRole);
    setScope(initialScope);
    setLocationIds(initialLocations);
    autosaveAttemptRef.current = null;
  }, [initialRole, initialScope, initialLocations.join('|')]);

  const autosaveSnapshot = JSON.stringify({ roleId, scope, locationIds: [...locationIds].sort() });
  const dirty = roleId !== initialRole || scope !== initialScope ||
    JSON.stringify([...locationIds].sort()) !== JSON.stringify([...initialLocations].sort());

  useEffect(() => {
    if (!dirty || saving || !roleId || (scope === 'locations' && !locationIds.length)) return;
    if (autosaveAttemptRef.current === autosaveSnapshot) return;
    const timeout = window.setTimeout(() => {
      autosaveAttemptRef.current = autosaveSnapshot;
      void onSaveRef.current(member.id, roleId, scope, locationIds);
    }, 1800);
    return () => window.clearTimeout(timeout);
  }, [autosaveSnapshot, dirty, locationIds, member.id, roleId, saving, scope]);
  return (
    <div className="space-y-3 border-t border-white/10 pt-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={`member-role-${member.id}`}>Papel</Label>
          <Select value={roleId} onValueChange={setRoleId}>
            <SelectTrigger id={`member-role-${member.id}`}>
              <SelectValue placeholder="Selecionar papel" />
            </SelectTrigger>
            <SelectContent>
              {roles.map((role) => (
                <SelectItem key={role.id} value={role.id}>
                  {role.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`member-scope-${member.id}`}>Âmbito</Label>
          <Select
            value={scope}
            onValueChange={(value) => setScope(value as 'global' | 'locations')}
          >
            <SelectTrigger id={`member-scope-${member.id}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="locations">Localizações atribuídas</SelectItem>
              {canGrantGlobalAccess && (
                <SelectItem value="global">Global</SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>
      </div>
      {scope === 'locations' && (
        <div className="grid gap-2 sm:grid-cols-2">
          {locations.map((location) => (
            <label
              key={location.id}
              className="flex items-center gap-2 rounded-lg border border-white/10 p-2 text-xs text-zinc-300"
            >
              <Checkbox
                checked={locationIds.includes(location.id)}
                onCheckedChange={(checked) =>
                  setLocationIds((current) =>
                    checked
                      ? [...current, location.id]
                      : current.filter((id) => id !== location.id),
                  )
                }
              />
              {location.name}
            </label>
          ))}
        </div>
      )}
      <p className="text-xs text-zinc-500" role="status" aria-live="polite">
        {saving ? 'A guardar acesso automaticamente…' : 'As alterações de acesso são guardadas automaticamente.'}
      </p>
    </div>
  );
}
