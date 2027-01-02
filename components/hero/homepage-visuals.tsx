import type { CSSProperties, ReactNode } from 'react';
import QRCode from 'qrcode';
import { AnimatedNumber } from '@/components/motion/animated-number';
import { REVEAL_MARGIN } from '@/components/motion/reveal-margin';
import { cn } from '@/lib/utils';

/**
 * Small product scenes for the homepage. They are drawn in markup so they stay
 * sharp, translate, and can play their entrance inside a `Reveal`.
 */

type Locale = 'pt' | 'en';

const order = (index: number) => ({ '--i': index }) as CSSProperties;

const euros = (value: number, locale: Locale) =>
  locale === 'pt' ? `${value} €` : `€${value}`;

function Panel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl bg-[var(--bg-surface)] p-5 text-sm sm:p-7',
        className,
      )}
    >
      {children}
    </div>
  );
}

/* ---------------------------------------------------------------- Setup */

export function SetupVisual({ locale }: { locale: Locale }) {
  const pt = locale === 'pt';
  const rows = pt
    ? [
        ['Nome', 'Barbearia Central'],
        ['Cidade', 'Porto'],
        ['Horário', '09:00 às 19:30'],
        ['Primeiro serviço', 'Corte, 30 min'],
      ]
    : [
        ['Name', 'Barbearia Central'],
        ['City', 'Porto'],
        ['Hours', '09:00 to 19:30'],
        ['First service', 'Haircut, 30 min'],
      ];
  return (
    <Panel className="h-full">
      <dl className="flex h-full flex-col justify-between gap-4">
        {rows.map(([label, value], index) => (
          <div
            key={label}
            data-rise=""
            style={order(index)}
            className="flex items-baseline justify-between gap-4 border-b border-[var(--border-subtle)] pb-3 last:border-0 last:pb-0"
          >
            <dt className="text-[var(--text-secondary)]">{label}</dt>
            <dd className="text-right font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

export function ServicesVisual({ locale }: { locale: Locale }) {
  const pt = locale === 'pt';
  const rows: Array<[string, number, number]> = pt
    ? [
        ['Corte', 30, 15],
        ['Corte e barba', 45, 20],
        ['Barba', 20, 10],
        ['Corte de criança', 30, 12],
      ]
    : [
        ['Haircut', 30, 15],
        ['Haircut and beard', 45, 20],
        ['Beard', 20, 10],
        ['Kids haircut', 30, 12],
      ];
  return (
    <Panel className="h-full">
      <ul className="flex h-full flex-col justify-between gap-4">
        {rows.map(([name, minutes, price], index) => (
          <li
            key={name}
            data-rise=""
            style={order(index + 1)}
            className="grid grid-cols-[minmax(0,1fr)_auto_3rem] items-baseline gap-4 border-b border-[var(--border-subtle)] pb-3 last:border-0 last:pb-0"
          >
            <span className="font-medium">{name}</span>
            <span className="tabular-nums text-[var(--text-secondary)]">
              {minutes} min
            </span>
            <span className="text-right font-medium tabular-nums">
              {euros(price, locale)}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function qrPath(text: string) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
  let path = '';
  for (let y = 0; y < modules.size; y += 1)
    for (let x = 0; x < modules.size; x += 1)
      if (modules.get(y, x)) path += `M${x} ${y}h1v1h-1z`;
  return { path, size: modules.size };
}

export function ShareVisual({ locale }: { locale: Locale }) {
  const address = 'barbers.silentra.me/agendadovictor';
  const { path, size } = qrPath(`https://${address}`);
  return (
    <Panel className="flex h-full flex-col justify-between gap-5">
      <p
        data-rise=""
        style={order(2)}
        className="rounded-lg border border-[var(--border-subtle)] px-3 py-2.5 text-[13px] font-medium [overflow-wrap:anywhere]"
      >
        {address}
      </p>
      <div
        data-rise=""
        style={order(3)}
        className="w-32 rounded-lg bg-[#F5F5F5] p-3"
      >
        <svg
          role="img"
          aria-label={
            locale === 'pt'
              ? 'Código QR da página de marcações da AGENDA DO VICTOR'
              : 'QR code of the AGENDA DO VICTOR booking page'
          }
          viewBox={`0 0 ${size} ${size}`}
          shapeRendering="crispEdges"
          className="block h-auto w-full"
        >
          <path d={path} fill="#101010" />
        </svg>
      </div>
    </Panel>
  );
}

/* ------------------------------------------------------------ The day */

function Slot({
  time,
  title,
  detail,
  tone = 'busy',
  index,
}: {
  time: string;
  title: string;
  detail: string;
  tone?: 'busy' | 'new';
  index: number;
}) {
  return (
    <li
      className="grid grid-cols-[3.25rem_minmax(0,1fr)] items-center gap-3"
      {...(tone === 'new' ? { 'data-land': '' } : { 'data-rise': '' })}
      style={order(index)}
    >
      <span className="tabular-nums text-[var(--text-secondary)]">{time}</span>
      <span
        className={cn(
          'flex min-h-14 flex-wrap items-center justify-between gap-x-4 rounded-lg px-4 py-2',
          tone === 'new'
            ? 'bg-[var(--color-primary)] text-[var(--bg-canvas)]'
            : 'bg-[#292929]',
        )}
      >
        <span className="font-semibold">{title}</span>
        <span
          className={
            tone === 'new' ? undefined : 'text-[var(--text-secondary)]'
          }
        >
          {detail}
        </span>
      </span>
    </li>
  );
}

/** 11:20. A booking lands between the ones that were already there. */
export function IncomingVisual({ locale }: { locale: Locale }) {
  const pt = locale === 'pt';
  return (
    <Panel>
      <p className="mb-5 font-semibold">
        {pt ? 'Agenda do Rui, hoje à tarde' : 'Rui’s calendar, this afternoon'}
      </p>
      <ul className="space-y-2">
        <Slot
          index={0}
          time="14:00"
          title="Gonçalo T."
          detail={pt ? 'Corte e barba' : 'Haircut and beard'}
        />
        <Slot
          index={7}
          tone="new"
          time="14:45"
          title="Pedro M."
          detail={pt ? 'Nova marcação, corte' : 'New booking, haircut'}
        />
        <Slot
          index={1}
          time="15:15"
          title="Ivo N."
          detail={pt ? 'Corte' : 'Haircut'}
        />
        <Slot
          index={2}
          time="16:00"
          title="Luís B."
          detail={pt ? 'Barba' : 'Beard'}
        />
      </ul>
    </Panel>
  );
}

/** 15:40. What happens to one slot, in order. */
export function CancelledVisual({ locale }: { locale: Locale }) {
  const pt = locale === 'pt';
  const steps = pt
    ? [
        ['15:40', 'O Nuno cancela o corte das 18:30'],
        ['15:40', 'As 18:30 voltam a aparecer livres na tua página'],
        ['15:52', 'O Hugo marca as 18:30'],
      ]
    : [
        ['15:40', 'Nuno cancels his 18:30 haircut'],
        ['15:40', '18:30 shows up as free on your page again'],
        ['15:52', 'Hugo books 18:30'],
      ];
  return (
    <Panel>
      <ol className="space-y-5">
        {steps.map(([time, text], index) => {
          const last = index === steps.length - 1;
          return (
            <li
              key={text}
              data-rise=""
              style={order(index * 3)}
              className="relative grid grid-cols-[0.75rem_3rem_minmax(0,1fr)] items-baseline gap-3 text-base"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'size-2.5 rounded-full',
                  last ? 'bg-[var(--color-primary)]' : 'bg-[#6F6F6F]',
                )}
              />
              <span className="text-sm tabular-nums text-[var(--text-secondary)]">
                {time}
              </span>
              <span className={last ? 'font-semibold' : undefined}>{text}</span>
            </li>
          );
        })}
      </ol>
      <p
        data-rise=""
        style={order(9)}
        className="mt-6 flex items-baseline justify-between gap-4 border-t border-[var(--border-subtle)] pt-4"
      >
        <span className="text-[var(--text-secondary)]">
          {pt ? 'Prazo de cancelamento' : 'Cancellation notice'}
        </span>
        <span className="font-medium">
          {pt ? 'até 2 horas antes' : 'up to 2 hours before'}
        </span>
      </p>
    </Panel>
  );
}

/** 18:00. The reminder, with the words the customer really receives. */
export function ReminderVisual({ locale }: { locale: Locale }) {
  const pt = locale === 'pt';
  const rows = pt
    ? [
        ['Serviço', 'Corte'],
        ['Barbeiro', 'Tiago'],
        ['Hora', '18:00'],
      ]
    : [
        ['Service', 'Haircut'],
        ['Professional', 'Tiago'],
        ['Time', '18:00'],
      ];
  return (
    <Panel>
      <div
        data-rise=""
        className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-[var(--border-subtle)] pb-4"
      >
        <span className="font-semibold">Barbearia Central</span>
        <span className="text-[var(--text-secondary)]">
          {pt ? 'Email, 24 horas antes' : 'Email, 24 hours before'}
        </span>
      </div>
      <p
        data-rise=""
        style={order(2)}
        className="mt-5 text-xl font-semibold tracking-[-0.02em]"
      >
        {pt ? 'Lembrete de marcação' : 'Appointment reminder'}
      </p>
      <p data-rise="" style={order(3)} className="mt-3 text-base leading-7">
        {pt
          ? 'Olá João, este é um lembrete de que a tua marcação é daqui a 24 horas.'
          : 'Hello João, this is a friendly reminder that your appointment is coming up in 24 hours.'}
      </p>
      <dl className="mt-5 grid gap-2">
        {rows.map(([label, value], index) => (
          <div
            key={label}
            data-rise=""
            style={order(index + 4)}
            className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4"
          >
            <dt className="text-[var(--text-secondary)]">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

/** 19:30. 9 haircuts, 4 with beard and 3 beards add up to the total. */
export function ClosingVisual({ locale }: { locale: Locale }) {
  const pt = locale === 'pt';
  const groups: Array<{ title: string; rows: Array<[string, number]> }> = [
    {
      title: pt ? 'Por serviço' : 'By service',
      rows: [
        [pt ? 'Corte' : 'Haircut', 135],
        [pt ? 'Corte e barba' : 'Haircut and beard', 80],
        [pt ? 'Barba' : 'Beard', 30],
      ],
    },
    {
      title: pt ? 'Por barbeiro' : 'By barber',
      rows: [
        ['Rui', 130],
        ['Tiago', 115],
      ],
    },
  ];
  return (
    <Panel>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[var(--text-secondary)]">
            {pt ? 'Faturação de hoje' : 'Revenue today'}
          </p>
          <p className="mt-2 text-5xl font-semibold leading-none tracking-[-0.05em] tabular-nums sm:text-6xl">
            <AnimatedNumber
              value={euros(245, locale)}
              rootMargin={REVEAL_MARGIN}
            />
          </p>
        </div>
        <p className="text-base">
          <AnimatedNumber value={16} rootMargin={REVEAL_MARGIN} />{' '}
          {pt ? 'atendimentos' : 'visits'}
        </p>
      </div>
      <div className="mt-8 grid gap-8 sm:grid-cols-2">
        {groups.map((group, groupIndex) => (
          <div key={group.title}>
            <p className="text-[var(--text-secondary)]">{group.title}</p>
            <ul className="mt-3 space-y-4">
              {group.rows.map(([label, value], index) => (
                <li key={label}>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="font-medium">{label}</span>
                    <AnimatedNumber
                      value={euros(value, locale)}
                      rootMargin={REVEAL_MARGIN}
                      className="tabular-nums"
                    />
                  </div>
                  <div
                    aria-hidden="true"
                    data-grow=""
                    className="mt-2 h-1.5 rounded-full bg-[#8C8C8C]"
                    style={{
                      width: `${(value / 135) * 100}%`,
                      ...order(groupIndex + index + 1),
                    }}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Panel>
  );
}
