'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, CalendarClock, Save, ShieldCheck, Wrench } from 'lucide-react';

type Notice = {
  enabled: boolean;
  title: string;
  message: string;
  starts_at: string;
  ends_at: string;
};
const inputClass = 'mt-2 w-full rounded-xl border border-white/10 bg-white/[0.045] px-3 py-2.5 text-sm text-white outline-none transition focus:border-emerald-400/50';

function toLocalInput(value?: string) {
  const date = value ? new Date(value) : new Date(Date.now() + 60 * 60 * 1000);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export default function MaintenanceAdmin() {
  const [enabled, setEnabled] = useState(false);
  const [title, setTitle] = useState('Manutenção programada');
  const [message, setMessage] = useState('Vamos realizar uma manutenção para melhorar a plataforma. Durante este período, algumas funcionalidades poderão estar temporariamente indisponíveis.');
  const [startsAt, setStartsAt] = useState(toLocalInput());
  const [days, setDays] = useState('0');
  const [hours, setHours] = useState('2');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/silentra-admin/maintenance', { cache: 'no-store' })
      .then(async response => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Não foi possível carregar.');
        const notice = payload.notice as Notice | null;
        if (!active || !notice) return;
        setEnabled(notice.enabled);
        setTitle(notice.title);
        setMessage(notice.message);
        setStartsAt(toLocalInput(notice.starts_at));
        const duration = Math.max(1, Math.round((new Date(notice.ends_at).getTime() - new Date(notice.starts_at).getTime()) / 3600000));
        setDays(String(Math.floor(duration / 24)));
        setHours(String(duration % 24 || (duration < 24 ? duration : 0)));
      })
      .catch(error => { if (active) setFeedback({ ok: false, text: error.message }); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const save = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/silentra-admin/maintenance', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled, title, message, startsAt: new Date(startsAt).toISOString(), durationDays: Number(days), durationHours: Number(hours) }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Não foi possível guardar.');
      setFeedback({ ok: true, text: enabled ? 'Aviso de manutenção atualizado e publicado.' : 'Aviso guardado e desativado.' });
    } catch (error) {
      setFeedback({ ok: false, text: error instanceof Error ? error.message : 'Erro inesperado.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#08090b] px-4 py-6 text-zinc-100 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <Link href="/silentra-admin" className="inline-flex items-center gap-2 text-xs text-zinc-400 transition hover:text-white"><ArrowLeft className="size-3.5" /> Centro de controlo</Link>
        <header className="mt-5 rounded-2xl border border-amber-300/15 bg-amber-300/[0.045] p-5 sm:p-6">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-300"><ShieldCheck className="size-3.5" /> Silentra / Operações</div>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight">Aviso de manutenção</h1>
          <p className="mt-1 text-sm text-zinc-400">Controla o banner global apresentado aos utilizadores da plataforma.</p>
        </header>

        <section className="mt-5 space-y-5 rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-6">
          {loading ? <p className="text-sm text-zinc-500">A carregar configuração…</p> : <>
            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.025] p-4">
              <span><span className="block text-sm font-medium">Publicar aviso</span><span className="mt-1 block text-xs text-zinc-500">O banner aparece em toda a plataforma até à hora prevista de conclusão.</span></span>
              <input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} className="size-5 accent-emerald-400" />
            </label>
            <div>
              <label className="text-xs font-medium text-zinc-300">Título</label>
              <input className={inputClass} maxLength={100} value={title} onChange={event => setTitle(event.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-zinc-300">Mensagem</label>
              <textarea className={inputClass + ' min-h-28 resize-y'} maxLength={1000} value={message} onChange={event => setMessage(event.target.value)} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className="text-xs font-medium text-zinc-300">Início previsto</label><input type="datetime-local" className={inputClass} value={startsAt} onChange={event => setStartsAt(event.target.value)} /></div>
              <div>
                <label className="text-xs font-medium text-zinc-300">Duração prevista</label>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <label className="text-xs text-zinc-500">Dias<input type="number" min="0" max="30" className={inputClass + ' mt-1'} value={days} onChange={event => setDays(event.target.value)} /></label>
                  <label className="text-xs text-zinc-500">Horas<input type="number" min="0" max="23" className={inputClass + ' mt-1'} value={hours} onChange={event => setHours(event.target.value)} /></label>
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2 rounded-xl border border-white/8 bg-white/[0.025] p-3 text-xs leading-relaxed text-zinc-400"><CalendarClock className="mt-0.5 size-4 shrink-0 text-amber-300" /> A previsão é calculada a partir do início. Podes alterar a duração e guardar novamente para prolongar ou antecipar a conclusão.</div>
            {feedback ? <p role="status" className={feedback.ok ? 'text-sm text-emerald-300' : 'text-sm text-red-300'}>{feedback.text}</p> : null}
            <button type="button" disabled={saving} onClick={() => void save()} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-3 text-sm font-semibold text-black transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"><Save className="size-4" />{saving ? 'A guardar…' : 'Guardar configuração'}</button>
          </>}
        </section>
      </div>
    </main>
  );
}
