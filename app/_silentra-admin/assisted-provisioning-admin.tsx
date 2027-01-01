'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { EMAIL_PATTERN } from '@/lib/validation';
import {
  WEEKDAY_KEYS,
  validateWeeklySchedule,
  type WeekdayKey,
  type WeeklySchedule,
} from '@/lib/scheduling/weekly-schedule';
import { ExternalLink, Mail, Plus, UserRoundPlus } from 'lucide-react';

type Tier = 'free' | 'pro' | 'enterprise';
type Plan = {
  id: string;
  name: string;
  tier: Tier;
  pricing_mode: 'free' | 'manual' | 'quote';
  monthly_price_eur: number | null;
  is_active: boolean;
  is_system: boolean;
};
type ProvisionResult = {
  ok: true;
  ownerUserId: string;
  barbershopId: string;
  slug: string;
  plan: Tier;
  serviceId: string | null;
  invitationSent: boolean;
  accountEmailConfirmed: boolean;
  accountRecoveredFromAuth: boolean;
  message: string;
  paymentRequestId?: string | null;
  paymentEmailSent?: boolean;
  paymentError?: string | null;
};

const field =
  'min-h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--border-subtle)] focus:ring-2 focus:ring-[var(--color-primary)]';
const muted = 'text-sm leading-5 text-[var(--text-secondary)]';
const surface = 'rounded-2xl border border-[var(--border-subtle)] bg-[#191919]';
const tierName: Record<Tier, string> = {
  free: 'Free',
  pro: 'Pro',
  enterprise: 'Enterprise',
};
const weekdayLabels: Record<WeekdayKey, string> = {
  monday: 'Segunda-feira',
  tuesday: 'Terça-feira',
  wednesday: 'Quarta-feira',
  thursday: 'Quinta-feira',
  friday: 'Sexta-feira',
  saturday: 'Sábado',
  sunday: 'Domingo',
};

function createUnconfiguredWeeklySchedule(): WeeklySchedule {
  return Object.fromEntries(
    WEEKDAY_KEYS.map((day) => [
      day,
      { day_off: true, work_intervals: [], break_intervals: [] },
    ]),
  ) as unknown as WeeklySchedule;
}

async function parseResponse(response: Response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(
      data.error || 'Não foi possível concluir a operação.',
    ) as Error & { code?: string };
    error.code = data.code;
    throw error;
  }
  return data;
}

export default function AssistedProvisioningAdmin({
  initialEmail = '',
}: {
  initialEmail?: string;
}) {
  const normalizedInitialEmail = initialEmail.trim().toLowerCase();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [accountMode, setAccountMode] = useState<'create' | 'existing'>(
    normalizedInitialEmail ? 'existing' : 'create',
  );
  const [accountLookup, setAccountLookup] = useState<{
    status:
      | 'new_account'
      | 'existing_profile'
      | 'auth_without_profile'
      | 'profile_without_auth'
      | 'already_linked'
      | 'not_eligible'
      | 'ambiguous';
    recommendedMode: 'create' | 'existing' | null;
    canProvision: boolean;
    emailConfirmed?: boolean;
    message: string;
  } | null>(null);
  const [checkingAccount, setCheckingAccount] = useState(false);
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState(normalizedInitialEmail);
  const [phone, setPhone] = useState('');
  const [barbershopName, setBarbershopName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [weeklySchedule, setWeeklySchedule] = useState<WeeklySchedule>(
    createUnconfiguredWeeklySchedule,
  );
  const [planId, setPlanId] = useState('');
  const [promotionCode, setPromotionCode] = useState('');
  const [paymentLink, setPaymentLink] = useState('');
  const [addService, setAddService] = useState(false);
  const [serviceName, setServiceName] = useState('');
  const [servicePrice, setServicePrice] = useState('');
  const [serviceDuration, setServiceDuration] = useState('30');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProvisionResult | null>(null);

  useEffect(() => {
    let alive = true;
    void fetch('/api/silentra-admin/plan-catalog', { cache: 'no-store' })
      .then(parseResponse)
      .then((data) => {
        if (!alive) return;
        const activePlans = (data.plans ?? []).filter(
          (plan: Plan) => plan.is_active,
        );
        setPlans(activePlans);
        const defaultPlan =
          activePlans.find(
            (plan: Plan) => plan.is_system && plan.tier === 'free',
          ) ?? activePlans[0];
        if (defaultPlan) setPlanId(defaultPlan.id);
      })
      .catch((cause) => {
        if (alive)
          setError(
            cause instanceof Error
              ? cause.message
              : 'Não foi possível carregar os planos.',
          );
      })
      .finally(() => {
        if (alive) setLoadingPlans(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const selectedPlan = useMemo(
    () => plans.find((plan) => plan.id === planId) ?? null,
    [plans, planId],
  );

  function updateScheduleDay(
    day: WeekdayKey,
    patch: { day_off?: boolean; start?: string; end?: string },
  ) {
    setWeeklySchedule((current) => {
      const currentDay = current[day];
      const currentInterval = currentDay.work_intervals[0] ?? {
        start: '09:00',
        end: '19:00',
      };

      if (patch.day_off === true) {
        return {
          ...current,
          [day]: { ...currentDay, day_off: true, work_intervals: [] },
        };
      }

      if (patch.day_off === false) {
        return {
          ...current,
          [day]: {
            ...currentDay,
            day_off: false,
            work_intervals: [currentInterval],
          },
        };
      }

      return {
        ...current,
        [day]: {
          ...currentDay,
          day_off: false,
          work_intervals: [
            {
              ...currentInterval,
              ...(patch.start ? { start: patch.start } : {}),
              ...(patch.end ? { end: patch.end } : {}),
            },
          ],
        },
      };
    });
  }

  function resetForm() {
    setOwnerName('');
    setWeeklySchedule(createUnconfiguredWeeklySchedule());
    setEmail('');
    setPhone('');
    setBarbershopName('');
    setAddress('');
    setCity('');
    setAccountMode('create');
    setAddService(false);
    setPromotionCode('');
    setPaymentLink('');
    setServiceName('');
    setServicePrice('');
    setServiceDuration('30');
    setResult(null);
    setError(null);
    setAccountLookup(null);
  }

  async function checkAccount() {
    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setError('Indica primeiro um email válido.');
      return;
    }
    setCheckingAccount(true);
    setError(null);
    setAccountLookup(null);
    try {
      const response = await fetch(
        '/api/silentra-admin/provisioning?email=' +
          encodeURIComponent(normalizedEmail),
        { cache: 'no-store' },
      );
      const data = (await parseResponse(response)) as typeof accountLookup;
      if (!data) throw new Error('Não foi possível verificar esta conta.');
      setAccountLookup(data);
      if (data.recommendedMode) setAccountMode(data.recommendedMode);
      if (!data.canProvision) setError(data.message);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível verificar esta conta.',
      );
    } finally {
      setCheckingAccount(false);
    }
  }

  async function retryPayment() {
    if (
      !result ||
      !selectedPlan ||
      selectedPlan.tier === 'free' ||
      selectedPlan.pricing_mode !== 'manual'
    )
      return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch('/api/silentra-admin/provisioning/payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerUserId: result.ownerUserId,
          barbershopId: result.barbershopId,
          plan: selectedPlan.tier,
          planCatalogId: selectedPlan.id,
          promotionCode: promotionCode.trim(),
          paymentLink: paymentLink.trim(),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) {
        setResult({
          ...result,
          paymentRequestId:
            payload.requestId ?? result.paymentRequestId ?? null,
          paymentEmailSent: false,
          paymentError:
            payload.error || 'Não foi possível enviar o email de pagamento.',
        });
        return;
      }
      setResult({
        ...result,
        paymentRequestId: payload.requestId ?? result.paymentRequestId ?? null,
        paymentEmailSent: true,
        paymentError: null,
      });
    } catch (cause) {
      setResult({
        ...result,
        paymentEmailSent: false,
        paymentError:
          cause instanceof Error
            ? cause.message
            : 'Não foi possível enviar o email de pagamento.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPlan) {
      setError('Escolhe primeiro uma oferta válida.');
      return;
    }
    if (WEEKDAY_KEYS.every((day) => weeklySchedule[day].day_off)) {
      setError(
        'Define pelo menos um dia de funcionamento antes de criar a barbearia.',
      );
      return;
    }
    const scheduleError = validateWeeklySchedule(weeklySchedule, 'pt');
    if (scheduleError) {
      setError(scheduleError);
      return;
    }
    setSaving(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch('/api/silentra-admin/provisioning', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountMode,
          ownerName,
          email,
          phone,
          barbershopName,
          address,
          city,
          weeklySchedule,
          plan: selectedPlan.tier,
          planCatalogId: selectedPlan.id,
          serviceName: addService ? serviceName : '',
          servicePrice: addService ? servicePrice : '',
          serviceDuration: addService ? serviceDuration : '',
        }),
      });
      const data = (await parseResponse(response)) as ProvisionResult;

      if (
        selectedPlan.tier !== 'free' &&
        selectedPlan.pricing_mode === 'manual'
      ) {
        try {
          const paymentResponse = await fetch(
            '/api/silentra-admin/provisioning/payment',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                ownerUserId: data.ownerUserId,
                barbershopId: data.barbershopId,
                plan: selectedPlan.tier,
                planCatalogId: selectedPlan.id,
                promotionCode: promotionCode.trim(),
                paymentLink: paymentLink.trim(),
              }),
            },
          );
          const paymentData = await paymentResponse.json().catch(() => ({}));
          if (!paymentResponse.ok || !paymentData.ok) {
            setResult({
              ...data,
              paymentRequestId: paymentData.requestId ?? null,
              paymentEmailSent: false,
              paymentError:
                paymentData.error ||
                'A barbearia foi criada, mas não foi possível enviar o email de pagamento.',
            });
          } else {
            setResult({
              ...data,
              paymentRequestId: paymentData.requestId ?? null,
              paymentEmailSent: true,
            });
          }
        } catch (paymentCause) {
          setResult({
            ...data,
            paymentEmailSent: false,
            paymentError:
              paymentCause instanceof Error
                ? paymentCause.message
                : 'A barbearia foi criada, mas o email de pagamento falhou.',
          });
        }
      } else {
        setResult(data);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível criar o cliente.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Criar cliente e barbearia
          </h2>
          <p className={muted + ' mt-2 max-w-3xl'}>
            Recolhe os dados essenciais, escolhe a oferta e deixa a Silentra
            criar a conta, a barbearia e o primeiro serviço. O cliente só
            precisa de ativar o acesso.
          </p>
        </div>
        <div className="rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#191919] px-3 py-2 text-sm text-[var(--text-secondary)]">
          <span className="font-semibold text-[var(--text-primary)]">
            Não criamos nem definimos uma palavra-passe
          </span>
          <span className="mt-1 block">
            O cliente recebe um convite e define o seu próprio acesso.
          </span>
        </div>
      </div>

      {result ? (
        <section className={surface + ' overflow-hidden'}>
          <div className="border-b border-[var(--border-subtle)] bg-[#202020] p-5">
            <div className="flex items-start gap-3">
              <div>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  Barbearia criada com sucesso
                </h3>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  {result.message}
                </p>
              </div>
            </div>
          </div>
          <div className="grid gap-3 p-5 sm:grid-cols-2">
            <div className="silentra-tile">
              <p className={muted}>Endereço público</p>
              <p className="mt-1 break-all text-sm font-medium text-[var(--text-primary)]">
                /barbershops/{result.slug}
              </p>
              <a
                href={'/barbershops/' + result.slug}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--text-primary)]"
              >
                Abrir perfil <ExternalLink className="size-3.5" />
              </a>
            </div>
            <div className="silentra-tile">
              <p className={muted}>Acesso do proprietário</p>
              <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                {email}
              </p>
              <p className="mt-2 text-sm text-[var(--text-secondary)]">
                {result.invitationSent
                  ? 'Convite de ativação enviado por email.'
                  : result.accountEmailConfirmed
                    ? 'Conta existente associada. O cliente pode entrar com as credenciais atuais.'
                    : 'Conta recuperada e associada. O email ainda precisa de ser confirmado pelo cliente.'}
              </p>
            </div>
            <div className="silentra-tile">
              <p className={muted}>Plano selecionado</p>
              <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                {tierName[result.plan]}
              </p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {result.plan === 'free'
                  ? 'Acesso Free ativo.'
                  : 'Acesso Free até à confirmação do pagamento.'}
              </p>
            </div>
            {result.plan !== 'free' ? (
              <div className="silentra-tile sm:col-span-2">
                <p className={muted}>Pagamento</p>
                {result.paymentEmailSent ? (
                  <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                    Email de pagamento enviado com sucesso.
                  </p>
                ) : result.paymentError ? (
                  <p role="alert" className="mt-1 text-sm text-[#FCD58A]">
                    {result.paymentError}
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-[var(--text-primary)]">
                    Oferta sob orçamento ou sem envio automático de pagamento.
                  </p>
                )}
                {result.paymentRequestId ? (
                  <p className="mt-1 break-all text-sm text-[var(--text-secondary)]">
                    Pedido: {result.paymentRequestId}
                  </p>
                ) : null}
                {!result.paymentEmailSent &&
                selectedPlan?.pricing_mode === 'manual' ? (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1.5">
                      <span className={muted}>Código de cupão</span>
                      <input
                        maxLength={40}
                        className={field}
                        value={promotionCode}
                        onChange={(event) =>
                          setPromotionCode(event.target.value.toUpperCase())
                        }
                        placeholder="Opcional"
                      />
                    </label>
                    <label className="space-y-1.5">
                      <span className={muted}>Link de pagamento</span>
                      <input
                        type="url"
                        maxLength={2048}
                        className={field}
                        value={paymentLink}
                        onChange={(event) => setPaymentLink(event.target.value)}
                        placeholder="https://…"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void retryPayment()}
                      disabled={saving || !paymentLink.trim()}
                      className="inline-flex min-h-11 items-center justify-center rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-4 text-sm font-semibold text-[#101010] hover:bg-[#9AF2C7] disabled:opacity-50 sm:col-span-2"
                    >
                      {saving
                        ? 'A enviar…'
                        : 'Validar cupão e enviar email de pagamento'}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
            <div className="silentra-tile">
              <p className={muted}>Identificadores internos</p>
              <p className="mt-1 break-all text-sm text-[var(--text-secondary)]">
                Barbearia: {result.barbershopId}
              </p>
              <p className="mt-1 break-all text-sm text-[var(--text-secondary)]">
                Proprietário: {result.ownerUserId}
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] p-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-4 text-sm font-semibold text-[#101010] hover:bg-[#9AF2C7]"
            >
              <Plus className="size-4" />
              Criar outro cliente
            </button>
          </div>
        </section>
      ) : (
        <form
          onSubmit={submit}
          className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(18rem,.8fr)]"
        >
          <div className="space-y-4">
            <section className={surface + ' p-4 sm:p-5'}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    1. Conta do proprietário
                  </h3>
                  <p className={muted + ' mt-1'}>
                    Criar um acesso novo ou associar alguém que já tenha conta
                    Silentra.
                  </p>
                </div>
                <UserRoundPlus className="size-5 text-[var(--text-secondary)]" />
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setAccountMode('create')}
                  className={
                    'min-h-12 rounded-[var(--silentra-radius-control)] border px-3 text-left text-sm ' +
                    (accountMode === 'create'
                      ? 'border-transparent bg-[#F5F5F5] text-[#101010]'
                      : 'border-[var(--border-subtle)] bg-[#101010] text-[var(--text-secondary)]')
                  }
                >
                  <span className="block font-semibold">
                    Criar conta e enviar convite
                  </span>
                  <span className="mt-1 block text-sm text-[var(--text-secondary)]">
                    Recomendado para novos clientes.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setAccountMode('existing')}
                  className={
                    'min-h-12 rounded-[var(--silentra-radius-control)] border px-3 text-left text-sm ' +
                    (accountMode === 'existing'
                      ? 'border-transparent bg-[#F5F5F5] text-[#101010]'
                      : 'border-[var(--border-subtle)] bg-[#101010] text-[var(--text-secondary)]')
                  }
                >
                  <span className="block font-semibold">
                    Associar conta existente
                  </span>
                  <span className="mt-1 block text-sm text-[var(--text-secondary)]">
                    Para um utilizador sem barbearia associada.
                  </span>
                </button>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="space-y-1.5">
                  <span className={muted}>Nome do proprietário *</span>
                  <input
                    required
                    maxLength={120}
                    className={field}
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Nome completo"
                  />
                </label>
                <div className="space-y-1.5">
                  <span className={muted}>Email de acesso *</span>
                  <div className="flex gap-2">
                    <input
                      required
                      type="email"
                      maxLength={254}
                      className={field}
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setAccountLookup(null);
                      }}
                      placeholder="cliente@email.pt"
                    />
                    <button
                      type="button"
                      onClick={() => void checkAccount()}
                      disabled={checkingAccount || !email.trim()}
                      className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-3 text-sm font-semibold text-[var(--text-primary)] hover:bg-[#202020] disabled:opacity-50"
                    >
                      {checkingAccount ? 'A verificar…' : 'Verificar'}
                    </button>
                  </div>
                  {accountLookup ? (
                    <p
                      role="status"
                      className={
                        'rounded-[var(--silentra-radius-control)] border px-3 py-2 text-sm leading-5 ' +
                        (accountLookup.canProvision
                          ? 'border-transparent bg-[#F5F5F5] text-[#101010]'
                          : 'border-[var(--border-subtle)] bg-[#202020] text-[#FCD58A]')
                      }
                    >
                      {accountLookup.message}
                      {accountLookup.recommendedMode === 'existing'
                        ? ' A opção “Associar conta existente” foi selecionada.'
                        : accountLookup.recommendedMode === 'create'
                          ? ' A opção “Criar conta” foi selecionada.'
                          : ''}
                    </p>
                  ) : null}
                </div>
                <label className="space-y-1.5 sm:col-span-2">
                  <span className={muted}>Telefone de contacto</span>
                  <input
                    maxLength={40}
                    className={field}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+351…"
                  />
                </label>
              </div>
            </section>

            <section className={surface + ' p-4 sm:p-5'}>
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  2. Dados da barbearia
                </h3>
                <p className={muted + ' mt-1'}>
                  A estrutura inicial é criada de forma transacional. O cliente
                  pode completar o horário, serviços e imagem depois de entrar.
                </p>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="space-y-1.5 sm:col-span-2">
                  <span className={muted}>Nome da barbearia *</span>
                  <input
                    required
                    maxLength={120}
                    className={field}
                    value={barbershopName}
                    onChange={(e) => setBarbershopName(e.target.value)}
                    placeholder="Nome comercial"
                  />
                </label>
                <label className="space-y-1.5 sm:col-span-2">
                  <span className={muted}>Morada</span>
                  <input
                    maxLength={240}
                    className={field}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Rua, número…"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className={muted}>Cidade *</span>
                  <input
                    required
                    maxLength={100}
                    className={field}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Porto"
                  />
                </label>
              </div>
            </section>

            <section className={surface + ' p-4 sm:p-5'}>
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  3. Horário semanal
                </h3>
                <p className={muted + ' mt-1'}>
                  Define o horário antes de entregar o acesso. Todos os dias
                  começam como folga; ativa apenas os dias em que a barbearia
                  recebe marcações.
                </p>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {WEEKDAY_KEYS.map((day) => {
                  const schedule = weeklySchedule[day];
                  const interval = schedule.work_intervals[0] ?? {
                    start: '09:00',
                    end: '19:00',
                  };
                  return (
                    <div key={day} className="silentra-tile min-w-0">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-medium text-[var(--text-primary)]">
                          {weekdayLabels[day]}
                        </span>
                        <label className="inline-flex min-h-11 shrink-0 items-center gap-2 text-sm text-[var(--text-secondary)]">
                          <input
                            type="checkbox"
                            checked={schedule.day_off}
                            onChange={(event) =>
                              updateScheduleDay(day, {
                                day_off: event.target.checked,
                              })
                            }
                            className="size-4 accent-[#36E6A0]"
                          />
                          Folga
                        </label>
                      </div>
                      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                        <label className="min-w-0 space-y-1">
                          <span className={muted}>Abre</span>
                          <input
                            type="time"
                            value={interval.start}
                            disabled={schedule.day_off}
                            onChange={(event) =>
                              updateScheduleDay(day, {
                                start: event.target.value,
                              })
                            }
                            className={
                              field +
                              ' min-w-0 disabled:cursor-not-allowed disabled:opacity-40'
                            }
                          />
                        </label>
                        <span className="pt-5 text-sm text-[var(--text-secondary)]">
                          —
                        </span>
                        <label className="min-w-0 space-y-1">
                          <span className={muted}>Fecha</span>
                          <input
                            type="time"
                            value={interval.end}
                            disabled={schedule.day_off}
                            onChange={(event) =>
                              updateScheduleDay(day, {
                                end: event.target.value,
                              })
                            }
                            className={
                              field +
                              ' min-w-0 disabled:cursor-not-allowed disabled:opacity-40'
                            }
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className={muted + ' mt-3'}>
                Ao ativar um dia, o horário inicial sugerido é 09:00–19:00.
                Podes ajustá-lo antes de criar a barbearia.
              </p>
            </section>
          </div>

          <div className="space-y-4">
            <section className={surface + ' p-4 sm:p-5'}>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                4. Oferta e acesso
              </h3>
              <p className={muted + ' mt-1'}>
                A oferta escolhida é registada na barbearia e determina o perfil
                técnico associado.
              </p>
              <label className="mt-4 block space-y-1.5">
                <span className={muted}>Plano / oferta *</span>
                <select
                  required
                  className={field}
                  disabled={loadingPlans || !plans.length}
                  value={planId}
                  onChange={(e) => setPlanId(e.target.value)}
                >
                  <option value="">Escolher oferta</option>
                  {plans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} · {tierName[plan.tier]}
                      {plan.pricing_mode === 'quote'
                        ? ' · Sob orçamento'
                        : plan.pricing_mode === 'free'
                          ? ' · Gratuito'
                          : plan.monthly_price_eur !== null
                            ? ' · ' +
                              plan.monthly_price_eur.toLocaleString('pt-PT', {
                                style: 'currency',
                                currency: 'EUR',
                              }) +
                              '/mês'
                            : ''}
                    </option>
                  ))}
                </select>
              </label>
              {selectedPlan ? (
                <p className="silentra-tile mt-2 text-sm leading-5 text-[var(--text-secondary)]">
                  Plano comercial:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {tierName[selectedPlan.tier]}
                  </strong>
                  . Os planos pagos só são ativados depois da confirmação do
                  pagamento; até lá, o acesso mantém-se no Free.
                </p>
              ) : null}
              {selectedPlan &&
              selectedPlan.tier !== 'free' &&
              selectedPlan.pricing_mode === 'manual' ? (
                <div className="silentra-tile mt-4 space-y-3">
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      Pagamento e promoção
                    </p>
                    <p className={muted + ' mt-1'}>
                      O pedido é criado depois do provisionamento e o email de
                      pagamento é enviado automaticamente.
                    </p>
                  </div>
                  <label className="block space-y-1.5">
                    <span className={muted}>Código de cupão (opcional)</span>
                    <input
                      maxLength={40}
                      className={field}
                      value={promotionCode}
                      onChange={(event) =>
                        setPromotionCode(event.target.value.toUpperCase())
                      }
                      placeholder="Ex.: NEW2027"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className={muted}>Link de pagamento *</span>
                    <input
                      required
                      type="url"
                      maxLength={2048}
                      className={field}
                      value={paymentLink}
                      onChange={(event) => setPaymentLink(event.target.value)}
                      placeholder="https://…"
                    />
                  </label>
                </div>
              ) : selectedPlan && selectedPlan.pricing_mode === 'quote' ? (
                <p className="silentra-tile mt-4 text-sm leading-5 text-[#FCD58A]">
                  Esta oferta é sob orçamento. O provisionamento fica preparado,
                  mas o pedido e o email de pagamento devem ser tratados após a
                  proposta Enterprise.
                </p>
              ) : null}
              <div className="mt-4 border-t border-[var(--border-subtle)] pt-4">
                <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={addService}
                    onChange={(e) => setAddService(e.target.checked)}
                    className="size-4 accent-[#36E6A0]"
                  />
                  Adicionar o primeiro serviço agora
                </label>
                {addService ? (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1.5 sm:col-span-2">
                      <span className={muted}>Nome do serviço *</span>
                      <input
                        required
                        maxLength={100}
                        className={field}
                        value={serviceName}
                        onChange={(e) => setServiceName(e.target.value)}
                        placeholder="Corte clássico"
                      />
                    </label>
                    <label className="space-y-1.5">
                      <span className={muted}>Preço (€) *</span>
                      <input
                        required
                        type="number"
                        min="0"
                        max="10000"
                        step="0.01"
                        className={field}
                        value={servicePrice}
                        onChange={(e) => setServicePrice(e.target.value)}
                        placeholder="15"
                      />
                    </label>
                    <label className="space-y-1.5">
                      <span className={muted}>Duração (min) *</span>
                      <input
                        required
                        type="number"
                        min="1"
                        max="1440"
                        step="1"
                        className={field}
                        value={serviceDuration}
                        onChange={(e) => setServiceDuration(e.target.value)}
                      />
                    </label>
                  </div>
                ) : null}
              </div>
            </section>
            <section className={surface + ' p-4 sm:p-5'}>
              <div className="flex items-start gap-2">
                <Mail className="mt-0.5 size-4 text-[var(--text-primary)]" />
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    O que acontece a seguir?
                  </h3>
                  <p className={muted + ' mt-1'}>
                    {accountMode === 'create'
                      ? 'A Silentra cria a conta e a barbearia, associa o proprietário e envia o convite de ativação. O cliente define a própria palavra-passe.'
                      : 'A Silentra associa a conta existente e cria a barbearia. As credenciais e a confirmação de email existentes são preservadas.'}
                  </p>
                </div>
              </div>
            </section>
            {error ? (
              <p role="alert" className="silentra-tile text-sm text-[#FDA4A4]">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={saving || loadingPlans || !selectedPlan}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-4 text-sm font-semibold text-[#101010] hover:bg-[#9AF2C7] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? accountMode === 'create'
                  ? 'A criar cliente e barbearia…'
                  : 'A associar conta e barbearia…'
                : accountMode === 'create'
                  ? 'Criar cliente e enviar convite'
                  : 'Criar cliente e associar conta'}
            </button>
            <p className={muted + ' text-center'}>
              A operação é registada no audit log administrativo.
            </p>
          </div>
        </form>
      )}
    </div>
  );
}
