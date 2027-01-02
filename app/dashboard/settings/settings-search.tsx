'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, ArrowUpRight, X } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';

type SearchEntry = {
  id: string;
  title: string;
  description: string;
  keywords: string[];
  group: string;
  href?: string;
};

const ENTRIES: Record<'pt' | 'en', SearchEntry[]> = {
  pt: [
    {
      id: 'settings-shop-name',
      title: 'Nome da barbearia',
      description:
        'Altera o nome apresentado na plataforma e na página pública.',
      keywords: ['nome', 'marca', 'barbearia', 'identidade'],
      group: 'Negócio',
    },
    {
      id: 'settings-shop-phone',
      title: 'Telefone de contacto',
      description: 'Número de telefone associado à barbearia.',
      keywords: ['telefone', 'telemóvel', 'contacto', 'número'],
      group: 'Negócio',
    },
    {
      id: 'settings-contact-email',
      title: 'Email para os clientes',
      description: 'Onde chegam as respostas aos emails de marcação.',
      keywords: ['email', 'contacto', 'resposta', 'responder', 'clientes'],
      group: 'Negócio',
    },
    {
      id: 'settings-default-language',
      title: 'Idioma predefinido',
      description: 'Define o idioma inicial da experiência da barbearia.',
      keywords: ['idioma', 'língua', 'português', 'inglês', 'language'],
      group: 'Negócio',
    },
    {
      id: 'settings-mbway-phone',
      title: 'Pagamentos MB WAY',
      description: 'Configura o número utilizado para pagamentos MB WAY.',
      keywords: ['mbway', 'mb way', 'pagamentos', 'telefone', 'número'],
      group: 'Pagamentos',
    },
    {
      id: 'settings-address',
      title: 'Morada da barbearia',
      description: 'Pesquisa e atualiza a morada pública da barbearia.',
      keywords: ['morada', 'endereço', 'rua', 'código postal', 'localização'],
      group: 'Negócio',
    },
    {
      id: 'settings-minimum-booking-notice',
      title: 'Antecedência mínima das marcações',
      description: 'Define quanto tempo antes um cliente pode marcar.',
      keywords: ['antecedência', 'mínimo', 'aviso', 'marcação', 'reserva'],
      group: 'Marcações',
    },
    {
      id: 'settings-cancellation-notice',
      title: 'Prazo de cancelamento',
      description: 'Define até quando o cliente pode cancelar uma marcação.',
      keywords: ['cancelamento', 'cancelar', 'prazo', 'horas'],
      group: 'Marcações',
    },
    {
      id: 'settings-customer-reschedule-limit',
      title: 'Limite de reagendamentos',
      description: 'Controla quantas vezes um cliente pode reagendar.',
      keywords: ['reagendamento', 'reagendar', 'limite', 'alterar marcação'],
      group: 'Marcações',
    },
    {
      id: 'settings-business',
      title: 'Informações da barbearia',
      description: 'Nome, telefone, idioma e pagamentos MB WAY.',
      keywords: [
        'nome',
        'telefone',
        'contacto',
        'idioma',
        'língua',
        'mbway',
        'pagamentos',
      ],
      group: 'Negócio',
    },
    {
      id: 'settings-location',
      title: 'Localização e morada',
      description: 'Morada e localização pública da barbearia.',
      keywords: ['morada', 'endereço', 'mapa', 'localização', 'cidade'],
      group: 'Negócio',
    },
    {
      id: 'settings-appearance',
      title: 'Aparência e identidade',
      description: 'Logótipo, capa, personalização e vista da agenda.',
      keywords: [
        'logótipo',
        'logo',
        'imagem',
        'fotografia',
        'capa',
        'dashboard',
        'navegação',
        'menu',
        'mobile',
        'telemóvel',
        'agenda',
        'calendário',
      ],
      group: 'Experiência',
    },
    {
      id: 'settings-app-icon',
      title: 'Ícone da aplicação',
      description:
        'Escolhe entre a identidade Silentra e Silentra for Barbers para a PWA.',
      keywords: [
        'pwa',
        'ícone',
        'icon',
        'instalar',
        'ecrã inicial',
        'aplicação',
        'app',
      ],
      group: 'Experiência',
      href: '/dashboard/settings/app-icon',
    },
    {
      id: 'settings-hours',
      title: 'Horário de funcionamento',
      description: 'Horário semanal, pausas e dias de encerramento.',
      keywords: [
        'horário',
        'abertura',
        'fecho',
        'pausa',
        'almoço',
        'dias',
        'semana',
      ],
      group: 'Marcações',
    },
    {
      id: 'settings-rules',
      title: 'Regras de marcação',
      description:
        'Antecedência, cancelamentos, reagendamentos e automatizações.',
      keywords: [
        'marcação',
        'reserva',
        'antecedência',
        'cancelamento',
        'reagendamento',
        'confirmação',
        'automático',
        'nascimento',
        'aniversário',
      ],
      group: 'Marcações',
    },
    {
      id: 'settings-periodic-reports',
      title: 'Relatórios periódicos',
      description: 'Frequência dos relatórios enviados por email.',
      keywords: ['relatórios', 'diário', 'semanal', 'mensal', 'email'],
      group: 'Notificações',
    },
    {
      id: 'settings-notifications',
      title: 'Notificações',
      description: 'Notificações push e preferências de comunicação.',
      keywords: ['push', 'notificações', 'alertas', 'avisos'],
      group: 'Notificações',
    },
    {
      id: 'settings-account',
      title: 'Segurança da conta',
      description: 'Proteção, autenticação e sessões da conta.',
      keywords: [
        'segurança',
        'palavra-passe',
        'password',
        'autenticação',
        'mfa',
        'sessão',
        'conta',
      ],
      group: 'Conta',
    },
    {
      id: 'settings-auth-passkeys',
      title: 'Passkeys e chaves de acesso',
      description: 'Regista, gere e remove as chaves de acesso da tua conta.',
      keywords: [
        'passkey',
        'passkeys',
        'chave de acesso',
        'face id',
        'touch id',
        'webauthn',
        'biometria',
      ],
      group: 'Conta',
    },
    {
      id: 'settings-billing',
      title: 'Faturação e plano',
      description: 'Plano atual, subscrição e gestão de pagamentos.',
      keywords: [
        'faturação',
        'plano',
        'subscrição',
        'pagamento',
        'pro',
        'enterprise',
      ],
      group: 'Conta',
    },
    {
      id: 'public-profile',
      title: 'Perfil público',
      description: 'Informações e apresentação da página pública.',
      keywords: [
        'perfil',
        'página pública',
        'visibilidade',
        'diretório',
        'website',
      ],
      group: 'Presença online',
    },
    {
      id: 'settings-locations-link',
      title: 'Localizações',
      description: 'Gerir espaços e configurações multi-localização.',
      keywords: ['espaços', 'filiais', 'multi-localização', 'enterprise'],
      group: 'Presença online',
      href: '/dashboard/settings/locations',
    },
    {
      id: 'settings-team-access-link',
      title: 'Equipa e permissões Enterprise',
      description: 'Papéis, acessos por localização, convites e auditoria.',
      keywords: [
        'equipa',
        'membros',
        'papéis',
        'permissões',
        'convites',
        'auditoria',
        'enterprise',
        'acessos',
      ],
      group: 'Organização',
      href: '/dashboard/settings/team-access',
    },
    {
      id: 'settings-integrations-link',
      title: 'Integrações de marcação',
      description: 'Incorporar a agenda noutros websites.',
      keywords: ['embed', 'integração', 'website', 'domínio', 'iframe'],
      group: 'Presença online',
      href: '/dashboard/settings/booking-integrations',
    },
    {
      id: 'settings-export-link',
      title: 'Exportação de dados',
      description: 'Descarregar uma cópia dos dados da barbearia.',
      keywords: ['exportar', 'descarregar', 'dados', 'privacidade', 'rgpd'],
      group: 'Dados e privacidade',
      href: '/dashboard/settings/data-export',
    },
    {
      id: 'settings-danger',
      title: 'Zona de perigo',
      description: 'Terminar sessão e ações irreversíveis da conta.',
      keywords: ['eliminar', 'apagar', 'sair', 'terminar sessão', 'destruir'],
      group: 'Conta',
    },
  ],
  en: [
    {
      id: 'settings-shop-name',
      title: 'Barbershop name',
      description: 'Change the name shown across the platform and public page.',
      keywords: ['name', 'brand', 'barbershop', 'identity'],
      group: 'Business',
    },
    {
      id: 'settings-shop-phone',
      title: 'Contact phone',
      description: 'Phone number associated with the barbershop.',
      keywords: ['phone', 'mobile', 'contact', 'number'],
      group: 'Business',
    },
    {
      id: 'settings-contact-email',
      title: 'Email for customers',
      description: 'Where replies to booking emails arrive.',
      keywords: ['email', 'contact', 'reply', 'customers'],
      group: 'Business',
    },
    {
      id: 'settings-default-language',
      title: 'Default language',
      description: 'Set the initial language for the barbershop experience.',
      keywords: ['language', 'portuguese', 'english'],
      group: 'Business',
    },
    {
      id: 'settings-mbway-phone',
      title: 'MB WAY payments',
      description: 'Configure the phone number used for MB WAY payments.',
      keywords: ['mbway', 'mb way', 'payments', 'phone', 'number'],
      group: 'Payments',
    },
    {
      id: 'settings-address',
      title: 'Barbershop address',
      description: 'Search and update the public barbershop address.',
      keywords: ['address', 'street', 'postcode', 'location'],
      group: 'Business',
    },
    {
      id: 'settings-minimum-booking-notice',
      title: 'Minimum booking notice',
      description: 'Set how far in advance clients must book.',
      keywords: ['notice', 'minimum', 'lead time', 'booking', 'reservation'],
      group: 'Bookings',
    },
    {
      id: 'settings-cancellation-notice',
      title: 'Cancellation deadline',
      description: 'Set how late clients can cancel a booking.',
      keywords: ['cancellation', 'cancel', 'deadline', 'hours'],
      group: 'Bookings',
    },
    {
      id: 'settings-customer-reschedule-limit',
      title: 'Rescheduling limit',
      description: 'Control how many times a client can reschedule.',
      keywords: ['reschedule', 'rescheduling', 'limit', 'change booking'],
      group: 'Bookings',
    },
    {
      id: 'settings-business',
      title: 'Business information',
      description: 'Name, phone, language and MB WAY payments.',
      keywords: ['name', 'phone', 'contact', 'language', 'mbway', 'payments'],
      group: 'Business',
    },
    {
      id: 'settings-location',
      title: 'Location and address',
      description: 'Address and public barbershop location.',
      keywords: ['address', 'map', 'location', 'city'],
      group: 'Business',
    },
    {
      id: 'settings-appearance',
      title: 'Appearance and identity',
      description: 'Logo, cover, dashboard customization and agenda view.',
      keywords: [
        'logo',
        'image',
        'photo',
        'cover',
        'dashboard',
        'navigation',
        'menu',
        'mobile',
        'agenda',
        'calendar',
      ],
      group: 'Experience',
    },
    {
      id: 'settings-app-icon',
      title: 'App icon',
      description:
        'Choose between the Silentra and Silentra for Barbers PWA identities.',
      keywords: ['pwa', 'icon', 'install', 'home screen', 'application', 'app'],
      group: 'Experience',
      href: '/dashboard/settings/app-icon',
    },
    {
      id: 'settings-hours',
      title: 'Opening hours',
      description: 'Weekly schedule, breaks and closed days.',
      keywords: [
        'hours',
        'opening',
        'closing',
        'break',
        'lunch',
        'days',
        'week',
      ],
      group: 'Bookings',
    },
    {
      id: 'settings-rules',
      title: 'Booking rules',
      description: 'Notice, cancellations, rescheduling and automations.',
      keywords: [
        'booking',
        'reservation',
        'notice',
        'cancellation',
        'reschedule',
        'confirmation',
        'automation',
        'birthday',
      ],
      group: 'Bookings',
    },
    {
      id: 'settings-periodic-reports',
      title: 'Periodic reports',
      description: 'Frequency of reports sent by email.',
      keywords: ['reports', 'daily', 'weekly', 'monthly', 'email'],
      group: 'Notifications',
    },
    {
      id: 'settings-notifications',
      title: 'Notifications',
      description: 'Push notifications and communication preferences.',
      keywords: ['push', 'notifications', 'alerts'],
      group: 'Notifications',
    },
    {
      id: 'settings-account',
      title: 'Account security',
      description: 'Account protection, authentication and sessions.',
      keywords: [
        'security',
        'password',
        'authentication',
        'mfa',
        'session',
        'account',
      ],
      group: 'Account',
    },
    {
      id: 'settings-auth-passkeys',
      title: 'Passkeys and access keys',
      description: 'Register, manage and remove your account passkeys.',
      keywords: [
        'passkey',
        'passkeys',
        'access key',
        'face id',
        'touch id',
        'webauthn',
        'biometrics',
      ],
      group: 'Account',
    },
    {
      id: 'settings-billing',
      title: 'Billing and plan',
      description: 'Current plan, subscription and payment management.',
      keywords: [
        'billing',
        'plan',
        'subscription',
        'payment',
        'pro',
        'enterprise',
      ],
      group: 'Account',
    },
    {
      id: 'public-profile',
      title: 'Public profile',
      description: 'Public page information and presentation.',
      keywords: [
        'profile',
        'public page',
        'visibility',
        'directory',
        'website',
      ],
      group: 'Online presence',
    },
    {
      id: 'settings-locations-link',
      title: 'Locations',
      description: 'Manage branches and multi-location settings.',
      keywords: ['branches', 'multi-location', 'enterprise'],
      group: 'Online presence',
      href: '/dashboard/settings/locations',
    },
    {
      id: 'settings-team-access-link',
      title: 'Enterprise team and permissions',
      description: 'Roles, location access, invitations and audit history.',
      keywords: [
        'team',
        'members',
        'roles',
        'permissions',
        'invites',
        'audit',
        'enterprise',
        'access',
      ],
      group: 'Organisation',
      href: '/dashboard/settings/team-access',
    },
    {
      id: 'settings-integrations-link',
      title: 'Booking integrations',
      description: 'Embed the booking experience on other websites.',
      keywords: ['embed', 'integration', 'website', 'domain', 'iframe'],
      group: 'Online presence',
      href: '/dashboard/settings/booking-integrations',
    },
    {
      id: 'settings-export-link',
      title: 'Data export',
      description: 'Download a copy of your barbershop data.',
      keywords: ['export', 'download', 'data', 'privacy', 'gdpr'],
      group: 'Data and privacy',
      href: '/dashboard/settings/data-export',
    },
    {
      id: 'settings-danger',
      title: 'Danger zone',
      description: 'Sign out and irreversible account actions.',
      keywords: ['delete', 'remove', 'sign out', 'destroy'],
      group: 'Account',
    },
  ],
};

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const index = normalizeSearchText(text, 'pt-PT').indexOf(
    normalizeSearchText(query, 'pt-PT'),
  );
  if (index < 0 || !query) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded-sm bg-[#202020] text-emerald-100">
        {text.slice(index, index + query.length)}
      </mark>
      {text.slice(index + query.length)}
    </>
  );
}

function normalizeSearchText(value: string, locale: string) {
  return value
    .toLocaleLowerCase(locale)
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '');
}

export function SettingsSearch({
  onNavigate,
}: {
  onNavigate?: (entryId: string) => void;
} = {}) {
  const { locale } = useLanguage();
  const { plan, hasFeature } = useFeatureAccess();
  const [query, setQuery] = useState('');
  const isEnglish = locale === 'en';
  const allEntries = ENTRIES[isEnglish ? 'en' : 'pt'];
  const searchLocale = isEnglish ? 'en' : 'pt-PT';
  const entries = useMemo(
    () =>
      allEntries.filter((entry) => {
        if (entry.id === 'settings-locations-link')
          return hasFeature('multi_location');
        if (entry.id === 'settings-integrations-link')
          return plan === 'enterprise';
        return true;
      }),
    [allEntries, hasFeature, plan],
  );
  const normalized = normalizeSearchText(query.trim(), searchLocale);
  const results = useMemo(() => {
    if (!normalized) return [];
    return entries.filter((entry) =>
      normalizeSearchText(
        [entry.title, entry.description, ...entry.keywords, entry.group].join(
          ' ',
        ),
        searchLocale,
      ).includes(normalized),
    );
  }, [entries, normalized, searchLocale]);
  const groups = [...new Set(results.map((entry) => entry.group))];

  return (
    <section
      aria-label={isEnglish ? 'Search settings' : 'Pesquisar definições'}
      className="mb-5"
    >
      <label htmlFor="settings-global-search" className="sr-only">
        {isEnglish ? 'Search all settings' : 'Pesquisar todas as definições'}
      </label>
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
        />
        <input
          id="settings-global-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          placeholder={
            isEnglish
              ? 'Search settings, e.g. opening hours…'
              : 'Pesquisar definições, por exemplo horário…'
          }
          autoComplete="off"
          className="min-h-12 w-full rounded-md border border-white/10 bg-white/[.035] py-3 pl-10 pr-11 text-base text-zinc-100 outline-none transition motion-reduce:transition-none placeholder:text-zinc-400 focus:border-emerald-400/50 focus:ring-2 focus:ring-emerald-400/15 sm:text-sm"
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label={isEnglish ? 'Clear search' : 'Limpar pesquisa'}
            className="absolute right-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-zinc-400 transition motion-reduce:transition-none hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <X className="size-4" />
          </button>
        ) : null}
      </div>
      {normalized ? (
        <div
          className="silentra-tile mt-2 max-h-[min(60dvh,32rem)] overflow-y-auto overscroll-contain"
          role="region"
          aria-live="polite"
          aria-label={isEnglish ? 'Search results' : 'Resultados da pesquisa'}
        >
          {results.length ? (
            groups.map((group) => (
              <div key={group}>
                <p className="px-4 pb-1 pt-3 text-xs font-semibold text-zinc-400">
                  {group}
                </p>
                {results
                  .filter((entry) => entry.group === group)
                  .map((entry) => (
                    <Link
                      key={entry.id}
                      href={entry.href ?? `#${entry.id}`}
                      onClick={() => {
                        if (!entry.href) {
                          onNavigate?.(entry.id);
                          const target = document.getElementById(entry.id);
                          target?.closest('details')?.setAttribute('open', '');
                        }
                        setQuery('');
                      }}
                      className="flex min-h-14 items-center gap-3 px-4 py-2 transition motion-reduce:transition-none hover:bg-white/[.05] focus-visible:bg-white/[.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-zinc-100">
                          <HighlightMatch
                            text={entry.title}
                            query={query.trim()}
                          />
                        </span>
                        <span className="mt-0.5 block text-xs text-zinc-400">
                          <HighlightMatch
                            text={entry.description}
                            query={query.trim()}
                          />
                        </span>
                      </span>
                      <ArrowUpRight
                        aria-hidden="true"
                        className="size-4 shrink-0 text-zinc-400"
                      />
                    </Link>
                  ))}
              </div>
            ))
          ) : (
            <div className="px-4 py-6 text-center">
              <p className="text-sm font-medium text-zinc-200">
                {isEnglish
                  ? 'No settings found'
                  : 'Não foram encontradas definições'}
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                {isEnglish
                  ? 'Try another term or a broader keyword.'
                  : 'Experimenta outro termo ou uma palavra mais abrangente.'}
              </p>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-2 text-xs text-zinc-400">
          {isEnglish
            ? 'Search by setting name, description or keyword.'
            : 'Pesquisa por nome, descrição ou palavra-chave.'}
        </p>
      )}
    </section>
  );
}
