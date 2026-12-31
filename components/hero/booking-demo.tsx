'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

type Service = 'cut' | 'cutBeard' | 'beard';
type Barber = 'rui' | 'tiago';
type Block = {
  start: number;
  duration: number;
  client: string;
  service: Service;
};

const DAY_START = 9 * 60;
const DAY_END = 13 * 60;
const HOURS = [9, 10, 11, 12, 13];
const STEP = 15;

const services: Record<
  Service,
  { pt: string; en: string; minutes: number; price: number }
> = {
  cut: { pt: 'Corte', en: 'Haircut', minutes: 30, price: 15 },
  cutBeard: {
    pt: 'Corte e barba',
    en: 'Haircut and beard',
    minutes: 45,
    price: 20,
  },
  beard: { pt: 'Barba', en: 'Beard', minutes: 20, price: 10 },
};

const barbers: Record<Barber, { name: string; blocks: Block[] }> = {
  rui: {
    name: 'Rui',
    blocks: [
      { start: 540, duration: 45, client: 'Gonçalo T.', service: 'cutBeard' },
      { start: 585, duration: 30, client: 'Ivo N.', service: 'cut' },
      { start: 630, duration: 30, client: 'Luís B.', service: 'cut' },
      { start: 735, duration: 45, client: 'Nuno G.', service: 'cutBeard' },
    ],
  },
  tiago: {
    name: 'Tiago',
    blocks: [
      { start: 540, duration: 30, client: 'Hugo V.', service: 'cut' },
      { start: 600, duration: 45, client: 'João C.', service: 'cutBeard' },
      { start: 675, duration: 20, client: 'Miguel A.', service: 'beard' },
    ],
  },
};

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

function freeSlots(barber: Barber, minutes: number) {
  const slots: number[] = [];
  for (let start = DAY_START; start + minutes <= DAY_END; start += STEP) {
    const taken = barbers[barber].blocks.some(
      (block) =>
        start < block.start + block.duration && start + minutes > block.start,
    );
    if (!taken) slots.push(start);
  }
  return slots;
}

const position = (start: number, duration: number) => ({
  top: `${((start - DAY_START) / (DAY_END - DAY_START)) * 100}%`,
  height: `${(duration / (DAY_END - DAY_START)) * 100}%`,
});

const optionFocus =
  'has-focus-visible:outline has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[#174B37]';

export function BookingDemo({ locale }: { locale: 'pt' | 'en' }) {
  const pt = locale === 'pt';
  const id = useId();
  const [service, setService] = useState<Service>('cutBeard');
  const [barber, setBarber] = useState<Barber>('rui');
  const [chosen, setChosen] = useState(675);
  const [booked, setBooked] = useState(false);
  const calendar = useRef<HTMLDivElement>(null);
  const result = useRef<HTMLParagraphElement>(null);
  const submit = useRef<HTMLButtonElement>(null);
  const restarted = useRef(false);

  const minutes = services[service].minutes;
  const slots = useMemo(() => freeSlots(barber, minutes), [barber, minutes]);
  // Changing service or barber can close the chosen time: fall back to a free one.
  const time = slots.includes(chosen) ? chosen : slots[0];
  const serviceName = services[service][locale];
  const barberName = barbers[barber].name;

  useEffect(() => {
    if (!booked) {
      // "Try again" removes the focused button, so hand focus to the form.
      if (restarted.current) submit.current?.focus({ preventScroll: true });
      restarted.current = false;
      return;
    }
    result.current?.focus({ preventScroll: true });
    const reduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    calendar.current?.scrollIntoView({
      block: 'nearest',
      behavior: reduced ? 'auto' : 'smooth',
    });
  }, [booked]);

  return (
    <figure>
      <div className="grid overflow-hidden rounded-2xl lg:grid-cols-[24rem_minmax(0,1fr)]">
        <div className="bg-[#F5F5F5] p-5 text-[#101010] sm:p-7">
          <p className="text-lg font-semibold tracking-[-0.02em]">
            {pt ? 'O cliente marca' : 'The customer books'}
          </p>

          {booked ? (
            <div className="flex min-h-[20rem] flex-col justify-between gap-8 pt-8 lg:min-h-[27rem]">
              <div>
                <span className="flex size-12 items-center justify-center rounded-full bg-[var(--color-primary)]">
                  <Check className="size-6" aria-hidden="true" />
                </span>
                <p
                  ref={result}
                  tabIndex={-1}
                  className="mt-6 text-balance text-[1.75rem] font-semibold leading-tight tracking-[-0.04em] outline-none"
                >
                  {pt
                    ? `Marcado para as ${clock(time)}.`
                    : `Booked for ${clock(time)}.`}
                </p>
                <p className="mt-3 text-pretty text-base leading-7 text-[#525252]">
                  {pt
                    ? `${serviceName} com o ${barberName}. Já está na agenda, e ninguém teve de pousar a máquina para responder.`
                    : `${serviceName} with ${barberName}. It is already in the calendar, and nobody had to put the clippers down to reply.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  // The demo starts over: example bookings are never kept.
                  restarted.current = true;
                  setBooked(false);
                }}
                className="min-h-12 w-full rounded-[var(--silentra-radius-control)] border border-[#101010]/20 px-4 text-sm font-semibold outline-none transition-colors hover:border-[#101010]/50 focus-visible:ring-2 focus-visible:ring-[#174B37] focus-visible:ring-offset-2"
              >
                {pt ? 'Experimentar outra vez' : 'Try again'}
              </button>
            </div>
          ) : (
            <form
              className="mt-5"
              onSubmit={(event) => {
                event.preventDefault();
                setBooked(true);
              }}
            >
              <fieldset>
                <legend className="text-sm text-[#525252]">
                  {pt ? 'Serviço' : 'Service'}
                </legend>
                <div className="mt-2 grid gap-1.5">
                  {(Object.keys(services) as Service[]).map((key) => (
                    <label
                      key={key}
                      className={cn(
                        'flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--silentra-radius-control)] border px-3.5 text-sm transition-colors',
                        optionFocus,
                        service === key
                          ? 'border-[#174B37] bg-[#DDF7EB]'
                          : 'border-[#101010]/12 hover:border-[#101010]/35',
                      )}
                    >
                      <input
                        type="radio"
                        name={`${id}-service`}
                        checked={service === key}
                        onChange={() => setService(key)}
                        className="sr-only"
                      />
                      <span className="min-w-0 flex-1 font-semibold">
                        {services[key][locale]}
                      </span>
                      <span className="text-[#525252]">
                        {services[key].minutes} min
                      </span>
                      <span className="w-10 text-right font-semibold tabular-nums">
                        {pt
                          ? `${services[key].price} €`
                          : `€${services[key].price}`}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset className="mt-5">
                <legend className="text-sm text-[#525252]">
                  {pt ? 'Barbeiro' : 'Barber'}
                </legend>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {(Object.keys(barbers) as Barber[]).map((key) => (
                    <label
                      key={key}
                      className={cn(
                        'flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--silentra-radius-control)] border text-sm font-semibold transition-colors',
                        optionFocus,
                        barber === key
                          ? 'border-[#174B37] bg-[#DDF7EB]'
                          : 'border-[#101010]/12 hover:border-[#101010]/35',
                      )}
                    >
                      <input
                        type="radio"
                        name={`${id}-barber`}
                        checked={barber === key}
                        onChange={() => setBarber(key)}
                        className="sr-only"
                      />
                      {barbers[key].name}
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset className="mt-5 lg:min-h-[8.25rem]">
                <legend className="text-sm text-[#525252]">
                  {pt
                    ? 'Hora livre, amanhã de manhã'
                    : 'Free times, tomorrow morning'}
                </legend>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {slots.slice(0, 8).map((slot) => (
                    <label
                      key={slot}
                      className={cn(
                        'flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--silentra-radius-control)] border text-sm font-semibold tabular-nums transition-colors',
                        optionFocus,
                        time === slot
                          ? 'border-[#174B37] bg-[#DDF7EB]'
                          : 'border-[#101010]/12 hover:border-[#101010]/35',
                      )}
                    >
                      <input
                        type="radio"
                        name={`${id}-time`}
                        checked={time === slot}
                        onChange={() => setChosen(slot)}
                        className="sr-only"
                      />
                      {clock(slot)}
                    </label>
                  ))}
                </div>
              </fieldset>

              <button
                ref={submit}
                type="submit"
                className="mt-5 min-h-12 w-full rounded-[var(--silentra-radius-control)] bg-[#101010] px-4 text-sm font-semibold text-[#F5F5F5] outline-none transition-colors hover:bg-[#2B2B2B] focus-visible:ring-2 focus-visible:ring-[#174B37] focus-visible:ring-offset-2"
              >
                {pt ? 'Marcar às' : 'Book'} {clock(time)}
              </button>
            </form>
          )}
        </div>

        <div
          ref={calendar}
          className="flex scroll-mb-6 scroll-mt-24 flex-col bg-[var(--bg-surface)] p-5 sm:p-7"
        >
          <p className="text-lg font-semibold tracking-[-0.02em]">
            {pt ? 'Tu vês na agenda' : 'You see it in the calendar'}
          </p>
          <div className="mt-5 grid grid-cols-[2.75rem_1fr_1fr] gap-x-2 text-sm text-[var(--text-secondary)] sm:gap-x-3">
            <span />
            <span>{barbers.rui.name}</span>
            <span>{barbers.tiago.name}</span>
          </div>
          <div className="relative mt-3 min-h-[25rem] flex-1 lg:min-h-[28rem]">
            {HOURS.map((hour) => (
              <div
                key={hour}
                aria-hidden="true"
                className="absolute inset-x-0 border-t border-[var(--border-subtle)]"
                style={{
                  top: `${((hour * 60 - DAY_START) / (DAY_END - DAY_START)) * 100}%`,
                }}
              >
                {hour < 13 ? (
                  <span className="absolute left-0 top-1.5 text-xs tabular-nums text-[var(--text-secondary)]">
                    {clock(hour * 60)}
                  </span>
                ) : null}
              </div>
            ))}
            <div className="absolute inset-0 left-[2.75rem] grid grid-cols-2 gap-x-2 pl-2 sm:gap-x-3 sm:pl-3">
              {(Object.keys(barbers) as Barber[]).map((key) => (
                <ul
                  key={key}
                  className="relative"
                  aria-label={barbers[key].name}
                >
                  {barbers[key].blocks.map((block) => (
                    <li
                      key={block.start}
                      className="absolute inset-x-0 py-[1.5px]"
                      style={position(block.start, block.duration)}
                    >
                      <Appointment
                        start={block.start}
                        duration={block.duration}
                        title={block.client}
                        detail={services[block.service][locale]}
                      />
                    </li>
                  ))}
                  {barber === key ? (
                    <li
                      key={booked ? 'booked' : 'preview'}
                      className="absolute inset-x-0 py-[1.5px] transition-[top,height] duration-300 ease-[var(--motion-ease-out)] motion-reduce:transition-none"
                      style={position(time, minutes)}
                    >
                      <Appointment
                        start={time}
                        duration={minutes}
                        title={
                          booked
                            ? pt
                              ? 'Cliente'
                              : 'Customer'
                            : pt
                              ? 'Livre'
                              : 'Free'
                        }
                        detail={serviceName}
                        tone={booked ? 'booked' : 'preview'}
                      />
                    </li>
                  ) : null}
                </ul>
              ))}
            </div>
          </div>
        </div>
      </div>
      <figcaption className="mt-4 text-sm text-[var(--text-secondary)]">
        {pt
          ? 'Experimenta: é uma demonstração, com nomes e preços de exemplo.'
          : 'Try it: this is a demonstration, with example names and prices.'}
      </figcaption>
      <p className="sr-only" aria-live="polite">
        {booked
          ? pt
            ? `Marcação às ${clock(time)} na agenda do ${barberName}.`
            : `Booking at ${clock(time)} in the calendar of ${barberName}.`
          : ''}
      </p>
    </figure>
  );
}

function Appointment({
  start,
  duration,
  title,
  detail,
  tone = 'busy',
}: {
  start: number;
  duration: number;
  title: string;
  detail: string;
  tone?: 'busy' | 'preview' | 'booked';
}) {
  return (
    <div
      className={cn(
        'flex h-full flex-col justify-center overflow-hidden rounded-lg px-2.5 text-xs leading-[1.35] sm:px-3 sm:text-[13px]',
        tone === 'busy' && 'bg-[#292929] text-[var(--text-primary)]',
        tone === 'preview' &&
          'border border-dashed border-[var(--color-primary)]/70 text-[var(--color-light)]',
        tone === 'booked' &&
          'bg-[var(--color-primary)] text-[var(--bg-canvas)] motion-safe:animate-[booking-land_400ms_var(--motion-ease-out)]',
      )}
    >
      <p className="truncate font-semibold">
        <span
          className={cn(
            'tabular-nums',
            tone === 'busy' && 'max-[22rem]:hidden',
          )}
        >
          {clock(start)}
        </span>{' '}
        {title}
      </p>
      {duration >= 30 ? (
        <p
          className={cn(
            'truncate',
            tone === 'busy' && 'text-[var(--text-secondary)]',
          )}
        >
          {detail}
        </p>
      ) : null}
    </div>
  );
}
