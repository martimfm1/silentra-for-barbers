'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Eye,
  Power,
  Save,
  ShieldCheck,
  TimerOff,
  Wrench,
} from 'lucide-react';

type Mode = 'off' | 'immediate' | 'scheduled';
type Notice = {
  id: string;
  enabled: boolean;
  title: string;
  message: string;
  starts_at: string;
  ends_at: string;
  contact_url: string | null;
  auto_disable: boolean;
  updated_at: string;
  updated_by: string | null;
  activated_at: string | null;
  activated_by: string | null;
  deactivated_at: string | null;
  deactivated_by: string | null;
};
type AuditEntry = {
  id: string;
  action: string;
  actor_id: string | null;
  created_at: string;
  details: Record<string, unknown> | null;
};

const TIME_ZONE = 'Europe/Lisbon';
const inputClass =
  'mt-2 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--border-subtle)] disabled:cursor-not-allowed disabled:opacity-45';
const defaultTitle = 'Estamos a preparar algo melhor.';
const defaultMessage =
  'A Silentra for Barbers encontra-se temporariamente em manutenção para melhorias técnicas e otimização da plataforma. A nossa equipa está a trabalhar para restabelecer o serviço o mais rapidamente possível. Obrigado pela compreensão.';

function toLisbonInput(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value ?? '';
  return (
    part('year') +
    '-' +
    part('month') +
    '-' +
    part('day') +
    'T' +
    part('hour') +
    ':' +
    part('minute')
  );
}

/** Converts a Portugal mainland wall-clock input to UTC without depending on
 * the browser timezone. Non-existent DST times are rejected instead of shifted. */
function lisbonInputToIso(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error('Indica uma data e hora válidas.');
  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const desiredUtc = Date.UTC(year, month - 1, day, hour, minute);
  const checkDate = new Date(desiredUtc);
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59
  ) {
    throw new Error('Indica uma data e hora válidas.');
  }

  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  let candidate = desiredUtc;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = formatter.formatToParts(new Date(candidate));
    const part = (type: string) =>
      Number(parts.find((item) => item.type === type)?.value);
    const representedUtc = Date.UTC(
      part('year'),
      part('month') - 1,
      part('day'),
      part('hour'),
      part('minute'),
    );
    const correction = desiredUtc - representedUtc;
    candidate += correction;
    if (correction === 0) break;
  }

  const resolved = new Date(candidate);
  if (toLisbonInput(resolved.toISOString()) !== value) {
    throw new Error(
      'Esta hora não existe em Europe/Lisbon devido à mudança de horário. Escolhe outra hora.',
    );
  }
  return resolved.toISOString();
}

function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-PT', {
    timeZone: TIME_ZONE,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function statusFor(notice: Notice | null): Mode {
  if (!notice?.enabled) return 'off';
  return Date.parse(notice.starts_at) > Date.now() ? 'scheduled' : 'immediate';
}

function statusLabel(mode: Mode) {
  return mode === 'off'
    ? 'Desativada'
    : mode === 'scheduled'
      ? 'Agendada'
      : 'Ativa';
}

function auditLabel(action: string) {
  const labels: Record<string, string> = {
    scheduled: 'Manutenção agendada',
    activated: 'Manutenção ativada manualmente',
    deactivated: 'Manutenção desativada manualmente',
    updated: 'Configuração atualizada',
    auto_activated: 'Ativação automática',
    auto_deactivated: 'Desativação automática',
  };
  return labels[action] ?? 'Alteração de manutenção';
}

export default function MaintenanceAdmin() {
  const [mode, setMode] = useState<Mode>('off');
  const [title, setTitle] = useState(defaultTitle);
  const [message, setMessage] = useState(defaultMessage);
  const [startsAt, setStartsAt] = useState(
    toLisbonInput(new Date(Date.now() + 60 * 60 * 1000).toISOString()),
  );
  const [endsAt, setEndsAt] = useState(
    toLisbonInput(new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString()),
  );
  const [contactUrl, setContactUrl] = useState('mailto:support@silentra.me');
  const [autoDisable, setAutoDisable] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const load = async () => {
    const response = await fetch('/api/silentra-admin/maintenance', {
      cache: 'no-store',
    });
    const payload = await response.json();
    if (!response.ok)
      throw new Error(
        payload.error || 'Não foi possível carregar a manutenção.',
      );
    const current = (payload.notice ?? null) as Notice | null;
    setNotice(current);
    setAudit(
      Array.isArray(payload.audit) ? (payload.audit as AuditEntry[]) : [],
    );
    if (!current) return;
    setMode(statusFor(current));
    setTitle(current.title);
    setMessage(current.message);
    setStartsAt(toLisbonInput(current.starts_at));
    setEndsAt(toLisbonInput(current.ends_at));
    setContactUrl(current.contact_url || 'mailto:support@silentra.me');
    setAutoDisable(current.auto_disable);
  };

  useEffect(() => {
    let mounted = true;
    void fetch('/api/silentra-admin/maintenance', { cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok)
          throw new Error(
            payload.error || 'Não foi possível carregar a manutenção.',
          );
        if (!mounted) return;
        const current = (payload.notice ?? null) as Notice | null;
        setNotice(current);
        setAudit(
          Array.isArray(payload.audit) ? (payload.audit as AuditEntry[]) : [],
        );
        if (current) {
          setMode(statusFor(current));
          setTitle(current.title);
          setMessage(current.message);
          setStartsAt(toLisbonInput(current.starts_at));
          setEndsAt(toLisbonInput(current.ends_at));
          setContactUrl(current.contact_url || 'mailto:support@silentra.me');
          setAutoDisable(current.auto_disable);
        }
      })
      .catch((error) => {
        if (mounted)
          setFeedback({
            ok: false,
            text:
              error instanceof Error
                ? error.message
                : 'Erro ao carregar a configuração.',
          });
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const previewStatus = useMemo(() => statusLabel(mode), [mode]);

  const save = async () => {
    const confirmText =
      mode === 'immediate'
        ? 'Ativar agora o modo de manutenção global? Os utilizadores serão encaminhados para a página de manutenção.'
        : mode === 'scheduled'
          ? 'Guardar o agendamento? A manutenção será ativada automaticamente à hora definida.'
          : 'Desativar o modo de manutenção global?';
    if (!window.confirm(confirmText)) return;

    setSaving(true);
    setFeedback(null);
    try {
      const startsAtIso =
        mode === 'immediate'
          ? new Date().toISOString()
          : lisbonInputToIso(startsAt);
      const endsAtIso = lisbonInputToIso(endsAt);
      const response = await fetch('/api/silentra-admin/maintenance', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          title,
          message,
          startsAt: startsAtIso,
          endsAt: endsAtIso,
          contactUrl,
          autoDisable,
        }),
      });
      const payload = await response.json();
      if (!response.ok)
        throw new Error(
          payload.error || 'Não foi possível guardar a manutenção.',
        );
      await load();
      setFeedback({
        ok: true,
        text:
          mode === 'off'
            ? 'Modo de manutenção desativado.'
            : mode === 'scheduled'
              ? 'Manutenção agendada com sucesso.'
              : 'Modo de manutenção ativado.',
      });
    } catch (error) {
      setFeedback({
        ok: false,
        text:
          error instanceof Error
            ? error.message
            : 'Erro inesperado ao guardar.',
      });
    } finally {
      setSaving(false);
    }
  };

  const currentStatus = notice ? statusFor(notice) : 'off';

  return (
    <main className="min-h-screen bg-[#101010] px-4 py-6 text-[var(--text-primary)] sm:px-6">
      <div className="mx-auto max-w-4xl">
        <Link
          href="/silentra-admin"
          className="inline-flex items-center gap-2 text-sm text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="size-3.5" /> Centro de controlo
        </Link>

        <header className="mt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-secondary)]">
              <ShieldCheck className="size-3.5" /> Silentra / Operações
            </div>
            <span
              className={
                'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold ' +
                (currentStatus === 'off'
                  ? 'border-[var(--border-subtle)] bg-[#202020] text-[var(--text-primary)]'
                  : currentStatus === 'scheduled'
                    ? 'border-[var(--border-subtle)] bg-[#202020] text-[#FCD58A]'
                    : 'border-[var(--border-subtle)] bg-[#202020] text-[var(--text-primary)]')
              }
            >
              <span className="size-1.5 rounded-full bg-current" />{' '}
              {statusLabel(currentStatus)}
            </span>
          </div>
          <h1 className="silentra-page-title">Modo de manutenção</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
            Define quando a manutenção começa e quando deve terminar. O horário
            é sempre interpretado em Europe/Lisbon.
          </p>
        </header>

        <section className="silentra-panel mt-5 space-y-5">
          {loading ? (
            <p className="text-sm text-[var(--text-secondary)]">
              A carregar configuração…
            </p>
          ) : (
            <>
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Estado pretendido
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {(
                    [
                      {
                        value: 'off',
                        label: 'Desativada',
                        detail: 'A plataforma fica disponível.',
                        icon: Power,
                      },
                      {
                        value: 'immediate',
                        label: 'Ativar agora',
                        detail: 'Entra em manutenção ao guardar.',
                        icon: Wrench,
                      },
                      {
                        value: 'scheduled',
                        label: 'Agendar',
                        detail: 'Ativa automaticamente à hora definida.',
                        icon: CalendarClock,
                      },
                    ] as const
                  ).map((option) => {
                    const Icon = option.icon;
                    const selected = mode === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setMode(option.value)}
                        className={
                          'rounded-[var(--silentra-radius-control)] border p-3 text-left transition ' +
                          (selected
                            ? 'border-[#F5F5F5] bg-[#202020]'
                            : 'border-[var(--border-subtle)] bg-[#191919] hover:bg-[#202020]')
                        }
                      >
                        <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                          <Icon className="size-4 text-[var(--text-primary)]" />{' '}
                          {option.label}
                        </span>
                        <span className="mt-1 block text-sm leading-5 text-[var(--text-secondary)]">
                          {option.detail}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="maintenance-start"
                    className="text-sm font-medium text-[var(--text-primary)]"
                  >
                    Data e hora de início
                  </label>
                  <input
                    id="maintenance-start"
                    type="datetime-local"
                    className={inputClass}
                    value={startsAt}
                    disabled={mode !== 'scheduled'}
                    onChange={(event) => setStartsAt(event.target.value)}
                  />
                  <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                    {mode === 'immediate'
                      ? 'Será ativada no momento em que guardares.'
                      : 'Fuso horário: Europe/Lisbon.'}
                  </p>
                </div>
                <div>
                  <label
                    htmlFor="maintenance-end"
                    className="text-sm font-medium text-[var(--text-primary)]"
                  >
                    Data e hora prevista para terminar
                  </label>
                  <input
                    id="maintenance-end"
                    type="datetime-local"
                    className={inputClass}
                    value={endsAt}
                    onChange={(event) => setEndsAt(event.target.value)}
                  />
                  <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                    Usada como previsão na página pública e como hora de
                    desligar quando essa opção está ativa.
                  </p>
                </div>
              </div>

              <label className="silentra-tile flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={autoDisable}
                  onChange={(event) => setAutoDisable(event.target.checked)}
                  className="mt-0.5 size-4 shrink-0 accent-[#36E6A0]"
                />
                <span>
                  <span className="block text-sm font-semibold text-[var(--text-primary)]">
                    Desativar automaticamente no fim do horário
                  </span>
                  <span className="mt-1 block text-sm leading-5 text-[var(--text-secondary)]">
                    Quando ativada, a manutenção é desligada automaticamente à
                    hora de fim. Desmarcada, a manutenção continua ativa até um
                    administrador a desativar manualmente.
                  </span>
                </span>
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="maintenance-title"
                    className="text-sm font-medium text-[var(--text-primary)]"
                  >
                    Título apresentado aos utilizadores
                  </label>
                  <input
                    id="maintenance-title"
                    className={inputClass}
                    maxLength={100}
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                  />
                </div>
                <div>
                  <label
                    htmlFor="maintenance-contact"
                    className="text-sm font-medium text-[var(--text-primary)]"
                  >
                    Link de contacto / suporte
                  </label>
                  <input
                    id="maintenance-contact"
                    className={inputClass}
                    maxLength={500}
                    value={contactUrl}
                    onChange={(event) => setContactUrl(event.target.value)}
                    placeholder="mailto:support@silentra.me"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="maintenance-message"
                  className="text-sm font-medium text-[var(--text-primary)]"
                >
                  Mensagem
                </label>
                <textarea
                  id="maintenance-message"
                  className={inputClass + ' min-h-28 resize-y'}
                  maxLength={1000}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                />
              </div>

              <div className="silentra-tile flex items-start gap-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                <Clock3 className="mt-0.5 size-4 shrink-0 text-[var(--text-primary)]" />
                As datas são convertidas para UTC no servidor. A hora de verão e
                de inverno de Portugal continental é tida em conta; horas locais
                que não existam na mudança de relógio são recusadas.
              </div>

              <section className="silentra-tile">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                  <Eye className="size-4 text-[var(--text-primary)]" />{' '}
                  Pré-visualização
                </div>
                <div className="mt-3 flex items-center gap-2 text-sm font-semibold text-[var(--text-secondary)]">
                  <Wrench className="size-3.5" /> {previewStatus}
                </div>
                <h2 className="mt-2 text-lg font-semibold text-[var(--text-primary)]">
                  {title || defaultTitle}
                </h2>
                <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">
                  {message || defaultMessage}
                </p>
                <p className="mt-3 text-sm text-[var(--text-secondary)]">
                  Fim previsto:{' '}
                  {endsAt ? endsAt.replace('T', ' · ') : 'Não definido'}{' '}
                  (Lisboa)
                </p>
              </section>

              {notice ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="silentra-tile">
                    <p className="text-sm font-semibold text-[var(--text-secondary)]">
                      Última ativação
                    </p>
                    <p className="mt-1 text-sm text-[var(--text-primary)]">
                      {formatDate(notice.activated_at)}
                    </p>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      {notice.activated_by
                        ? 'ID: ' + notice.activated_by.slice(0, 8)
                        : 'Automática ou não registada'}
                    </p>
                  </div>
                  <div className="silentra-tile">
                    <p className="text-sm font-semibold text-[var(--text-secondary)]">
                      Última desativação
                    </p>
                    <p className="mt-1 text-sm text-[var(--text-primary)]">
                      {formatDate(notice.deactivated_at)}
                    </p>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      {notice.deactivated_by
                        ? 'ID: ' + notice.deactivated_by.slice(0, 8)
                        : 'Automática ou não registada'}
                    </p>
                  </div>
                </div>
              ) : null}

              {audit.length ? (
                <section className="silentra-tile">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Histórico de alterações
                  </h3>
                  <div className="mt-3 space-y-3">
                    {audit.slice(0, 8).map((entry) => (
                      <div key={entry.id} className="flex items-start gap-3">
                        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] text-[var(--text-primary)]">
                          <CheckCircle2 className="size-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-[var(--text-primary)]">
                            {auditLabel(entry.action)}
                          </p>
                          <p className="mt-1 text-sm text-[var(--text-secondary)]">
                            {formatDate(entry.created_at)}
                            {entry.actor_id
                              ? ' · ' + entry.actor_id.slice(0, 8)
                              : ' · Sistema'}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {feedback ? (
                <p
                  role="status"
                  aria-live="polite"
                  className={
                    feedback.ok
                      ? 'text-sm text-[var(--text-primary)]'
                      : 'text-sm text-[#FDA4A4]'
                  }
                >
                  {feedback.text}
                </p>
              ) : null}
              <button
                type="button"
                disabled={saving}
                onClick={() => void save()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-primary px-4 py-3 text-sm font-semibold text-[#101010] transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Save className="size-4" />{' '}
                {saving ? 'A guardar…' : 'Guardar configuração'}
              </button>
            </>
          )}
        </section>

        <p className="mt-4 flex items-center gap-2 text-sm leading-5 text-[var(--text-secondary)]">
          <TimerOff className="size-3.5 shrink-0" /> A hora de fim não desliga a
          manutenção sem a opção de desativação automática estar explicitamente
          selecionada.
        </p>
      </div>
    </main>
  );
}
