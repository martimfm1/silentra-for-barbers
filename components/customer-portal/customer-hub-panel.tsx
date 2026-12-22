'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Image from 'next/image';
import {
  Award,
  CalendarClock,
  Check,
  Clock3,
  Heart,
  History,
  Loader2,
  MessageSquare,
  Scissors,
  Sparkles,
  Star,
  Trophy,
  Wallet,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';

type Professional = {
  id: string;
  name: string;
  barbershop_id: string;
  avatar_url: string | null;
  active: boolean;
  barbershops?: { name?: string } | null;
};
type Review = {
  id: string;
  appointment_id: string;
  professional_id: string | null;
  rating: number;
  comment: string | null;
  created_at: string;
};
type WaitlistEntry = {
  id: string;
  preferred_date: string;
  preferred_time_start: string | null;
  preferred_time_end: string | null;
  offered_date?: string | null;
  offered_time?: string | null;
  status: 'waiting' | 'offered' | 'booked' | 'cancelled' | 'expired';
  services?: { name?: string } | null;
  professionals?: { name?: string } | null;
  barbershops?: { name?: string } | null;
};
type HubData = {
  profile: { favorite_professional_id: string | null };
  professionals: Professional[];
  reviews: Review[];
  waitlist: WaitlistEntry[];
  stats: {
    completedVisits: number;
    totalAppointments: number;
    totalSpent: number;
    firstVisit: string | null;
    favoriteService: string | null;
    reviewCount: number;
  };
  milestones: Array<{
    id: string;
    title: string;
    description: string;
    unlocked: boolean;
  }>;
};

const EMPTY_DATA: HubData = {
  profile: { favorite_professional_id: null },
  professionals: [],
  reviews: [],
  waitlist: [],
  stats: {
    completedVisits: 0,
    totalAppointments: 0,
    totalSpent: 0,
    firstVisit: null,
    favoriteService: null,
    reviewCount: 0,
  },
  milestones: [],
};

export function CustomerHubPanel() {
  const { locale } = useLanguage();
  const en = locale === 'en';
  const [data, setData] = useState<HubData>(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [favoriteId, setFavoriteId] = useState('');

  const copy = {
    title: en ? 'Barber Passport' : 'Barber Passport',
    subtitle: en
      ? 'Your journey with your barbershops, all in one place.'
      : 'O teu percurso nas tuas barbearias, num só lugar.',
    visits: en ? 'Visits completed' : 'Visitas concluídas',
    spent: en ? 'Total spent' : 'Total gasto',
    reviews: en ? 'Reviews' : 'Avaliações',
    firstVisit: en ? 'First visit' : 'Primeira visita',
    favorite: en ? 'Favourite barber' : 'Barbeiro favorito',
    favoriteHint: en
      ? 'Choose a professional you have already visited.'
      : 'Escolhe um profissional que já te atendeu.',
    noFavorite: en ? 'No favourite barber' : 'Sem barbeiro favorito',
    save: en ? 'Save' : 'Guardar',
    unlocked: en ? 'Unlocked' : 'Conquista desbloqueada',
    locked: en ? 'Keep going' : 'Continua o teu percurso',
    reviewHistory: en ? 'My reviews' : 'As minhas avaliações',
    waitlist: en ? 'Waiting list' : 'Lista de espera',
    noReviews: en
      ? 'Your submitted reviews will appear here.'
      : 'As avaliações que já enviaste vão aparecer aqui.',
    noWaitlist: en
      ? 'You have no active waiting-list entries.'
      : 'Não tens entradas ativas na lista de espera.',
    cancel: en ? 'Leave list' : 'Sair da lista',
    waiting: en ? 'Waiting' : 'Em espera',
    offered: en ? 'Time offered' : 'Horário disponível',
    booked: en ? 'Booked' : 'Marcado',
    cancelled: en ? 'Cancelled' : 'Cancelado',
    expired: en ? 'Expired' : 'Expirado',
    service: en ? 'Favourite service' : 'Serviço mais frequente',
    loading: en
      ? 'Loading your customer hub…'
      : 'A carregar o teu espaço pessoal…',
    empty: en
      ? 'Complete your first appointment to start your Barber Passport.'
      : 'Conclui a tua primeira marcação para começares o teu Barber Passport.',
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/customer-portal/hub', {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(
          body.error || 'Não foi possível carregar o teu espaço pessoal.',
        );
      const next = body as HubData;
      setData(next);
      setFavoriteId(next.profile?.favorite_professional_id ?? '');
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar o teu espaço pessoal.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const saveFavorite = async () => {
    setBusy('favorite');
    try {
      const response = await fetch('/api/customer-portal/hub', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ favoriteProfessionalId: favoriteId || null }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.error || 'Não foi possível guardar o favorito.');
      toast.success(
        en ? 'Favourite barber saved.' : 'Barbeiro favorito guardado.',
      );
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível guardar o favorito.',
      );
    } finally {
      setBusy(null);
    }
  };

  const leaveWaitlist = async (id: string) => {
    if (
      !window.confirm(
        en
          ? 'Leave this waiting-list entry?'
          : 'Queres mesmo sair desta lista de espera?',
      )
    )
      return;
    setBusy(id);
    try {
      const response = await fetch('/api/customer-portal/hub', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ waitlistId: id }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(
          body.error || 'Não foi possível sair da lista de espera.',
        );
      toast.success(
        en ? 'You left the waiting list.' : 'Saíste da lista de espera.',
      );
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível sair da lista de espera.',
      );
    } finally {
      setBusy(null);
    }
  };

  const formatDate = (value: string) =>
    new Intl.DateTimeFormat(en ? 'en-GB' : 'pt-PT', {
      dateStyle: 'medium',
    }).format(
      new Date(
        /^\\d{4}-\\d{2}-\\d{2}$/.test(value) ? value + 'T12:00:00' : value,
      ),
    );
  const money = new Intl.NumberFormat(en ? 'en-IE' : 'pt-PT', {
    style: 'currency',
    currency: 'EUR',
  });
  const activeWaitlist = data.waitlist.filter(
    (entry) => entry.status === 'waiting' || entry.status === 'offered',
  );
  const statusLabel = (status: WaitlistEntry['status']) =>
    ({
      waiting: copy.waiting,
      offered: copy.offered,
      booked: copy.booked,
      cancelled: copy.cancelled,
      expired: copy.expired,
    })[status];

  if (loading)
    return (
      <div
        className="flex min-h-32 items-center justify-center gap-2 text-sm text-zinc-400"
        role="status"
      >
        <Loader2 className="size-4 animate-spin" />
        {copy.loading}
      </div>
    );

  return (
    <section className="space-y-4" aria-labelledby="customer-hub-title">
      <div className="overflow-hidden rounded-3xl border border-emerald-300/15 bg-[linear-gradient(135deg,rgba(52,211,153,0.09),rgba(255,255,255,0.018)_55%,transparent)] p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200">
              <Sparkles className="size-3.5" /> SILENTRA CUSTOMER HUB
            </p>
            <h2
              id="customer-hub-title"
              className="mt-2 text-xl font-semibold tracking-tight text-white sm:text-2xl"
            >
              {copy.title}
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-5 text-zinc-400">
              {copy.subtitle}
            </p>
          </div>
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-200/15 bg-emerald-200/[0.07] text-emerald-200">
            <Award className="size-5" />
          </span>
        </div>

        {data.stats.completedVisits === 0 ? (
          <p className="mt-5 rounded-2xl border border-white/[0.07] bg-black/10 p-4 text-sm text-zinc-300">
            {copy.empty}
          </p>
        ) : (
          <>
            <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat
                icon={<Scissors className="size-4" />}
                value={String(data.stats.completedVisits)}
                label={copy.visits}
              />
              <Stat
                icon={<Wallet className="size-4" />}
                value={money.format(data.stats.totalSpent)}
                label={copy.spent}
              />
              <Stat
                icon={<MessageSquare className="size-4" />}
                value={String(data.stats.reviewCount)}
                label={copy.reviews}
              />
              <Stat
                icon={<History className="size-4" />}
                value={
                  data.stats.firstVisit
                    ? formatDate(data.stats.firstVisit)
                    : '—'
                }
                label={copy.firstVisit}
              />
            </div>
            {data.stats.favoriteService ? (
              <p className="mt-3 flex items-center gap-2 text-xs text-zinc-400">
                <Scissors className="size-3.5 text-emerald-200" />
                {copy.service}:{' '}
                <span className="font-medium text-zinc-200">
                  {data.stats.favoriteService}
                </span>
              </p>
            ) : null}
          </>
        )}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.018] p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Heart className="size-4 text-emerald-200" />
            {copy.favorite}
          </div>
          <p className="mt-1 text-xs leading-5 text-zinc-500">
            {copy.favoriteHint}
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <select
              aria-label={copy.favorite}
              value={favoriteId}
              onChange={(event) => setFavoriteId(event.target.value)}
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-zinc-950 px-3 text-sm text-zinc-100 outline-none focus:border-emerald-300/50 focus:ring-2 focus:ring-emerald-300/15"
            >
              <option value="">{copy.noFavorite}</option>
              {data.professionals.map((professional) => (
                <option key={professional.id} value={professional.id}>
                  {professional.name}
                  {professional.barbershops?.name
                    ? ' — ' + professional.barbershops.name
                    : ''}
                  {!professional.active
                    ? en
                      ? ' (inactive)'
                      : ' (inativo)'
                    : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void saveFavorite()}
              disabled={
                busy !== null ||
                favoriteId === (data.profile?.favorite_professional_id ?? '')
              }
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-200 px-4 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {busy === 'favorite' ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Check className="size-4" />
              )}
              {copy.save}
            </button>
          </div>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.018] p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Trophy className="size-4 text-emerald-200" />
            {en ? 'Milestones' : 'Conquistas'}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {data.milestones.map((milestone) => (
              <div
                key={milestone.id}
                className={
                  'rounded-xl border p-3 ' +
                  (milestone.unlocked
                    ? 'border-emerald-200/20 bg-emerald-200/[0.055]'
                    : 'border-white/[0.06] bg-black/10')
                }
              >
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-100">
                  {milestone.unlocked ? (
                    <Check className="size-3.5 text-emerald-200" />
                  ) : (
                    <Star className="size-3.5 text-zinc-500" />
                  )}
                  {milestone.title}
                </div>
                <p className="mt-1 text-[10px] leading-4 text-zinc-500">
                  {milestone.description}
                </p>
                <p
                  className={
                    'mt-2 text-[9px] font-semibold uppercase tracking-wider ' +
                    (milestone.unlocked ? 'text-emerald-200' : 'text-zinc-600')
                  }
                >
                  {milestone.unlocked ? copy.unlocked : copy.locked}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.018] p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Star className="size-4 text-emerald-200" />
              {copy.reviewHistory}
            </h3>
            <span className="text-[10px] tabular-nums text-zinc-500">
              {data.reviews.length}
            </span>
          </div>
          {data.reviews.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-white/10 p-4 text-xs leading-5 text-zinc-500">
              {copy.noReviews}
            </p>
          ) : (
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
              {data.reviews.map((review) => (
                <article
                  key={review.id}
                  className="rounded-xl border border-white/[0.06] bg-black/10 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="flex items-center gap-1"
                      aria-label={
                        en
                          ? review.rating + ' out of 5 stars'
                          : review.rating + ' em 5 estrelas'
                      }
                    >
                      {Array.from({ length: 5 }, (_, index) => (
                        <Star
                          key={index}
                          className={
                            'size-3 ' +
                            (index < review.rating
                              ? 'fill-emerald-200 text-emerald-200'
                              : 'text-zinc-700')
                          }
                        />
                      ))}
                    </div>
                    <time className="text-[10px] text-zinc-500">
                      {formatDate(review.created_at)}
                    </time>
                  </div>
                  {review.professional_id ? (
                    <p className="mt-2 text-[10px] text-emerald-200/80">
                      {en ? 'Barber: ' : 'Barbeiro: '}
                      {data.professionals.find(
                        (professional) =>
                          professional.id === review.professional_id,
                      )?.name ?? (en ? 'Previous barber' : 'Barbeiro anterior')}
                    </p>
                  ) : null}
                  {review.comment ? (
                    <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-zinc-300">
                      {review.comment}
                    </p>
                  ) : (
                    <p className="mt-2 text-xs text-zinc-500">
                      {en ? 'Rating only' : 'Avaliação sem comentário'}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.018] p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <CalendarClock className="size-4 text-emerald-200" />
              {copy.waitlist}
            </h3>
            <span className="text-[10px] tabular-nums text-zinc-500">
              {activeWaitlist.length} {en ? 'active' : 'ativas'}
            </span>
          </div>
          {activeWaitlist.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-white/10 p-4 text-xs leading-5 text-zinc-500">
              {copy.noWaitlist}
            </p>
          ) : (
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
              {activeWaitlist.map((entry) => (
                <article
                  key={entry.id}
                  className="rounded-xl border border-white/[0.06] bg-black/10 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-zinc-100">
                        {entry.services?.name ?? (en ? 'Service' : 'Serviço')} ·{' '}
                        {entry.barbershops?.name ??
                          (en ? 'Barbershop' : 'Barbearia')}
                      </p>
                      <p className="mt-1 text-[11px] text-zinc-400">
                        {entry.status === 'offered' && entry.offered_date
                          ? formatDate(entry.offered_date)
                          : formatDate(entry.preferred_date)}
                        {entry.status === 'offered' && entry.offered_time
                          ? ' · ' + entry.offered_time.slice(0, 5)
                          : entry.preferred_time_start
                            ? ' · ' + entry.preferred_time_start.slice(0, 5)
                            : ''}
                        {entry.status !== 'offered' && entry.preferred_time_end
                          ? '–' + entry.preferred_time_end.slice(0, 5)
                          : ''}
                      </p>
                      {entry.professionals?.name ? (
                        <p className="mt-1 text-[10px] text-zinc-500">
                          {entry.professionals.name}
                        </p>
                      ) : null}
                    </div>
                    <span className="shrink-0 rounded-full border border-amber-200/15 bg-amber-200/[0.06] px-2 py-1 text-[9px] font-semibold text-amber-100">
                      {statusLabel(entry.status)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void leaveWaitlist(entry.id)}
                    disabled={busy !== null}
                    className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[10px] font-semibold text-zinc-300 transition hover:border-rose-300/20 hover:bg-rose-300/[0.05] hover:text-rose-100 disabled:opacity-45"
                  >
                    {busy === entry.id ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : (
                      <X className="size-3" />
                    )}
                    {copy.cancel}
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
      <CustomerInspirationBoard en={en} />
      <p className="flex items-center gap-2 px-1 text-[10px] leading-5 text-zinc-600">
        <Clock3 className="size-3.5 shrink-0" />
        {en
          ? 'Your statistics are calculated from completed appointments associated with your verified account.'
          : 'As estatísticas são calculadas a partir das marcações concluídas associadas à tua conta verificada.'}
      </p>
    </section>
  );
}

function Stat({
  icon,
  value,
  label,
}: {
  icon: ReactNode;
  value: string;
  label: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-white/[0.07] bg-black/10 p-3">
      <div className="flex items-center gap-1.5 text-emerald-200">
        {icon}
        <span className="truncate text-[10px] font-medium text-zinc-500">
          {label}
        </span>
      </div>
      <p className="mt-2 truncate text-lg font-semibold tabular-nums text-white">
        {value}
      </p>
    </div>
  );
}

type InspirationPhoto = {
  id: string;
  displayName: string;
  contentType: string;
  fileSize: number;
  createdAt: string;
  imageUrl: string;
};

function CustomerInspirationBoard({ en }: { en: boolean }) {
  const [photos, setPhotos] = useState<InspirationPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [caption, setCaption] = useState('');

  const copy = {
    title: en ? 'Style inspiration' : 'Inspirações de estilo',
    description: en
      ? 'Save haircut references to show your barber at your next visit.'
      : 'Guarda referências de cortes para mostrares ao teu barbeiro na próxima visita.',
    add: en ? 'Add photo' : 'Adicionar fotografia',
    empty: en
      ? 'Your private inspiration board is empty.'
      : 'Ainda não tens fotografias no teu quadro de inspirações.',
    caption: en
      ? 'Optional note (e.g. low fade)'
      : 'Nota opcional (ex.: low fade)',
    remove: en ? 'Remove photo' : 'Remover fotografia',
    uploadError: en
      ? 'Could not upload this image.'
      : 'Não foi possível carregar esta imagem.',
    removeError: en
      ? 'Could not remove this image.'
      : 'Não foi possível remover esta imagem.',
    size: en ? 'Up to 5 MB · JPG, PNG or WebP' : 'Até 5 MB · JPG, PNG ou WebP',
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/customer-portal/inspirations', {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || copy.uploadError);
      setPhotos(Array.isArray(body.photos) ? body.photos : []);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : copy.uploadError);
    } finally {
      setLoading(false);
    }
  }, [copy.uploadError]);

  useEffect(() => {
    void load();
  }, [load]);

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const form = new FormData();
      form.set('image', file);
      form.set('displayName', caption);
      const response = await fetch('/api/customer-portal/inspirations', {
        method: 'POST',
        body: form,
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || copy.uploadError);
      setCaption('');
      toast.success(en ? 'Inspiration saved.' : 'Inspiração guardada.');
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : copy.uploadError);
    } finally {
      setUploading(false);
    }
  };

  const remove = async (photoId: string) => {
    if (
      !window.confirm(
        en
          ? 'Remove this inspiration photo?'
          : 'Queres remover esta fotografia?',
      )
    )
      return;
    setDeleting(photoId);
    try {
      const response = await fetch('/api/customer-portal/inspirations', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ photoId }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || copy.removeError);
      setPhotos((current) => current.filter((photo) => photo.id !== photoId));
      toast.success(en ? 'Photo removed.' : 'Fotografia removida.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : copy.removeError);
    } finally {
      setDeleting(null);
    }
  };

  return (
    <section
      className="rounded-2xl border border-white/[0.07] bg-white/[0.018] p-4"
      aria-labelledby="customer-inspiration-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3
            id="customer-inspiration-title"
            className="flex items-center gap-2 text-sm font-semibold text-white"
          >
            <Sparkles className="size-4 text-emerald-200" />
            {copy.title}
          </h3>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-500">
            {copy.description}
          </p>
        </div>
        <span className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] tabular-nums text-zinc-500">
          {photos.length}/30
        </span>
      </div>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          value={caption}
          onChange={(event) => setCaption(event.target.value)}
          maxLength={80}
          placeholder={copy.caption}
          aria-label={copy.caption}
          className="min-h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-zinc-950 px-3 text-xs text-zinc-100 outline-none focus:border-emerald-300/50"
        />
        <label
          className={
            'inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl bg-emerald-200 px-4 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-100 ' +
            (uploading || photos.length >= 30
              ? 'pointer-events-none opacity-50'
              : '')
          }
        >
          {uploading ? (
            <Loader2 className="mr-2 size-3.5 animate-spin" />
          ) : (
            <Sparkles className="mr-2 size-3.5" />
          )}
          {uploading ? (en ? 'Uploading…' : 'A carregar…') : copy.add}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={uploading || photos.length >= 30}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void upload(file);
            }}
          />
        </label>
      </div>
      <p className="mt-2 text-[10px] text-zinc-600">{copy.size}</p>
      {loading ? (
        <div
          className="mt-4 flex min-h-20 items-center justify-center gap-2 text-xs text-zinc-500"
          role="status"
        >
          <Loader2 className="size-3.5 animate-spin" />
          {en ? 'Loading inspirations…' : 'A carregar inspirações…'}
        </div>
      ) : photos.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-white/10 p-4 text-xs leading-5 text-zinc-500">
          {copy.empty}
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {photos.map((photo) => (
            <article
              key={photo.id}
              className="group relative overflow-hidden rounded-xl border border-white/10 bg-black/20"
            >
              <div className="relative aspect-[4/5]">
                <Image
                  src={photo.imageUrl}
                  alt={
                    photo.displayName ||
                    (en ? 'Haircut inspiration' : 'Inspiração de corte')
                  }
                  fill
                  unoptimized
                  sizes="(max-width: 640px) 50vw, 20vw"
                  className="object-cover"
                />
              </div>
              <div className="flex min-h-10 items-center justify-between gap-1 px-2">
                <p className="min-w-0 truncate text-[10px] text-zinc-300">
                  {photo.displayName || (en ? 'Inspiration' : 'Inspiração')}
                </p>
                <button
                  type="button"
                  onClick={() => void remove(photo.id)}
                  disabled={deleting !== null}
                  aria-label={copy.remove}
                  title={copy.remove}
                  className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-rose-300/10 hover:text-rose-200 disabled:opacity-40"
                >
                  {deleting === photo.id ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <X className="size-3.5" />
                  )}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
