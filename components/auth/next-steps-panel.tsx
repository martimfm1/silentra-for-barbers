'use client';

import { useLanguage } from '@/context/LanguageContext';

type Step = { title: string; detail: string };

/** What happens after the account exists. The order is the real one. */
export function NextStepsPanel({
  invited = false,
  confirmed = false,
}: {
  invited?: boolean;
  /** The email is already confirmed, so that step is behind the person. */
  confirmed?: boolean;
}) {
  const { locale } = useLanguage();
  const pt = locale === 'pt';

  const confirm: Step = pt
    ? {
        title: 'Confirmas o email',
        detail: 'Enviamos-te um link para ativares a conta.',
      }
    : {
        title: 'Confirm your email',
        detail: 'We send you a link to activate the account.',
      };

  const allSteps: Step[] = invited
    ? [
        confirm,
        pt
          ? {
              title: 'Aceitas o convite',
              detail: 'A tua conta fica ligada à barbearia que te convidou.',
            }
          : {
              title: 'Accept the invitation',
              detail: 'Your account is linked to the shop that invited you.',
            },
      ]
    : [
        confirm,
        pt
          ? {
              title: 'Preparas a barbearia',
              detail: 'Nome, morada, primeiro serviço e horário.',
            }
          : {
              title: 'Set up the barbershop',
              detail: 'Name, address, first service and opening hours.',
            },
        pt
          ? {
              title: 'Partilhas a tua página',
              detail:
                'O cliente escolhe a hora e a marcação aparece na tua agenda.',
            }
          : {
              title: 'Share your page',
              detail:
                'Customers pick a time and the booking lands in your calendar.',
            },
      ];
  const steps = confirmed ? allSteps.slice(1) : allSteps;

  return (
    <div className="flex h-full flex-col rounded-3xl bg-[#F5F5F5] p-6 text-[#101010] sm:p-8 lg:gap-10 lg:p-10">
      <h2 className="text-2xl font-semibold leading-tight tracking-[-0.04em] lg:text-[2rem]">
        {confirmed
          ? pt
            ? 'O que se segue'
            : 'What comes next'
          : pt
            ? 'Depois de criares a conta'
            : 'After you create the account'}
      </h2>
      <ol className="mt-6 lg:mt-0 lg:flex lg:flex-1 lg:flex-col">
        {steps.map((step, index) => (
          <li
            key={step.title}
            className="grid grid-cols-[2.75rem_1fr] items-start border-t border-[#101010]/15 py-5 last:pb-0 lg:flex-1 lg:grid-cols-[9rem_1fr] lg:py-8"
          >
            <span
              aria-hidden="true"
              className="text-[2rem] font-semibold leading-none tracking-[-0.06em] lg:-ml-1 lg:text-[8.5rem] lg:leading-[0.76]"
            >
              {index + 1}
            </span>
            <div>
              <h3 className="text-lg font-semibold leading-snug tracking-[-0.02em] lg:text-xl">
                {step.title}
              </h3>
              <p className="mt-1 text-base leading-relaxed text-[#5C5C5C]">
                {step.detail}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
