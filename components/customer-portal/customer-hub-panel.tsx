'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Image from 'next/image';
import {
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
        className="flex min-h-32 items-center justify-center gap-2 text-sm text-[var(--text-secondary)]"
        role="status"
      >
        <Loader2 className="size-4 animate-spin" />
        {copy.loading}
      </div>
    );

  return (
    <section className="space-y-4" aria-labelledby="customer-hub-title">
      <div className="silentra-panel">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="customer-hub-title"
              className="mt-2 text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl"
            >
              {copy.title}
            </h2>
            <p className="mt-1 max-w-xl text-sm leading-5 text-[var(--text-secondary)]">
              {copy.subtitle}
            </p>
          </div>
        </div>

        {data.stats.completedVisits === 0 ? (
          <p className="mt-5 rounded-2xl border border-[var(--border-subtle)] bg-[#191919] p-4 text-sm text-[var(--text-primary)]">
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
              <p className="mt-3 flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                <Scissors className="size-3.5 text-[var(--text-primary)]" />
                {copy.service}:{' '}
                <span className="font-medium text-[var(--text-primary)]">
                  {data.stats.favoriteService}
                </span>
              </p>
            ) : null}
          </>
        )}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="silentra-panel">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Heart className="size-4 text-[var(--text-primary)]" />
            {copy.favorite}
          </div>
          <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
            {copy.favoriteHint}
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <select
              aria-label={copy.favorite}
              value={favoriteId}
              onChange={(event) => setFavoriteId(event.target.value)}
              className="min-h-11 min-w-0 flex-1 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)] focus:ring-2 focus:ring-[var(--color-primary)]"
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
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-4 text-sm font-semibold text-[#101010] transition hover:bg-[#9AF2C7] disabled:cursor-not-allowed disabled:opacity-45"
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
        <div className="silentra-panel">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Trophy className="size-4 text-[var(--text-primary)]" />
            {en ? 'Milestones' : 'Conquistas'}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {data.milestones.map((milestone) => (
              <div
                key={milestone.id}
                className={
                  'rounded-[var(--silentra-radius-control)] border p-3 ' +
                  (milestone.unlocked
                    ? 'border-[var(--border-subtle)] bg-[#202020]'
                    : 'border-[var(--border-subtle)] bg-[#191919]')
                }
              >
                <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                  {milestone.unlocked ? (
                    <Check className="size-3.5 text-[var(--text-primary)]" />
                  ) : (
                    <Star className="size-3.5 text-[var(--text-secondary)]" />
                  )}
                  {milestone.title}
                </div>
                <p className="mt-1 text-sm leading-4 text-[var(--text-secondary)]">
                  {milestone.description}
                </p>
                <p
                  className={
                    'mt-2 text-sm font-semibold ' +
                    (milestone.unlocked
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]')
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
        <div className="silentra-panel">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Star className="size-4 text-[var(--text-primary)]" />
              {copy.reviewHistory}
            </h3>
            <span className="text-sm tabular-nums text-[var(--text-secondary)]">
              {data.reviews.length}
            </span>
          </div>
          {data.reviews.length === 0 ? (
            <p className="silentra-empty mt-3 text-sm leading-5 text-[var(--text-secondary)]">
              {copy.noReviews}
            </p>
          ) : (
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
              {data.reviews.map((review) => (
                <article key={review.id} className="silentra-tile">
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
                              ? 'fill-[#36E6A0] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)]')
                          }
                        />
                      ))}
                    </div>
                    <time className="text-sm text-[var(--text-secondary)]">
                      {formatDate(review.created_at)}
                    </time>
                  </div>
                  {review.professional_id ? (
                    <p className="mt-2 text-sm text-[var(--text-primary)]">
                      {en ? 'Barber: ' : 'Barbeiro: '}
                      {data.professionals.find(
                        (professional) =>
                          professional.id === review.professional_id,
                      )?.name ?? (en ? 'Previous barber' : 'Barbeiro anterior')}
                    </p>
                  ) : null}
                  {review.comment ? (
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-5 text-[var(--text-primary)]">
                      {review.comment}
                    </p>
                  ) : (
                    <p className="mt-2 text-sm text-[var(--text-secondary)]">
                      {en ? 'Rating only' : 'Avaliação sem comentário'}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="silentra-panel">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              {copy.waitlist}
            </h3>
            <span className="text-sm tabular-nums text-[var(--text-secondary)]">
              {activeWaitlist.length} {en ? 'active' : 'ativas'}
            </span>
          </div>
          {activeWaitlist.length === 0 ? (
            <p className="silentra-empty mt-3 text-sm leading-5 text-[var(--text-secondary)]">
              {copy.noWaitlist}
            </p>
          ) : (
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
              {activeWaitlist.map((entry) => (
                <article key={entry.id} className="silentra-tile">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {entry.services?.name ?? (en ? 'Service' : 'Serviço')} ·{' '}
                        {entry.barbershops?.name ??
                          (en ? 'Barbershop' : 'Barbearia')}
                      </p>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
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
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">
                          {entry.professionals.name}
                        </p>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-[#FCD58A]">
                      {statusLabel(entry.status)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void leaveWaitlist(entry.id)}
                    disabled={busy !== null}
                    className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-subtle)] hover:bg-[#202020] hover:text-[#FDA4A4] disabled:opacity-45"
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
      <p className="flex items-center gap-2 px-1 text-sm leading-5 text-[var(--text-secondary)]">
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
    <div className="silentra-tile min-w-0">
      <div className="flex items-center gap-1.5 text-[var(--text-primary)]">
        {icon}
        <span className="truncate text-sm font-medium text-[var(--text-secondary)]">
          {label}
        </span>
      </div>
      <p className="mt-2 truncate text-lg font-semibold tabular-nums text-[var(--text-primary)]">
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
      className="silentra-panel"
      aria-labelledby="customer-inspiration-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3
            id="customer-inspiration-title"
            className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]"
          >
            {copy.title}
          </h3>
          <p className="mt-1 max-w-2xl text-sm leading-5 text-[var(--text-secondary)]">
            {copy.description}
          </p>
        </div>
        <span className="text-sm tabular-nums text-[var(--text-secondary)]">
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
          className="min-h-11 min-w-0 flex-1 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
        />
        <label
          className={
            'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-4 text-sm font-semibold text-[#101010] transition hover:bg-[#9AF2C7] ' +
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
      <p className="mt-2 text-sm text-[var(--text-secondary)]">{copy.size}</p>
      {loading ? (
        <div
          className="mt-4 flex min-h-20 items-center justify-center gap-2 text-sm text-[var(--text-secondary)]"
          role="status"
        >
          <Loader2 className="size-3.5 animate-spin" />
          {en ? 'Loading inspirations…' : 'A carregar inspirações…'}
        </div>
      ) : photos.length === 0 ? (
        <p className="silentra-empty mt-4 text-sm leading-5 text-[var(--text-secondary)]">
          {copy.empty}
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {photos.map((photo) => (
            <article
              key={photo.id}
              className="group relative overflow-hidden rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#191919]"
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
              <div className="flex min-h-11 items-center justify-between gap-1 px-2">
                <p className="min-w-0 truncate text-sm text-[var(--text-primary)]">
                  {photo.displayName || (en ? 'Inspiration' : 'Inspiração')}
                </p>
                <button
                  type="button"
                  onClick={() => void remove(photo.id)}
                  disabled={deleting !== null}
                  aria-label={copy.remove}
                  title={copy.remove}
                  className="inline-flex size-7 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] text-[var(--text-secondary)] transition hover:bg-[#202020] hover:text-[#FDA4A4] disabled:opacity-40"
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
