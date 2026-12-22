import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { getPublicProfileBySlug } from '@/lib/barbershops/public-profile';
import { UUID_PATTERN } from '@/lib/validation';
import AgendaDoVictorPage from './agenda-do-victor-page';

const SLUG = 'silveira-salon-6f1e9637';

export const dynamic = 'force-dynamic';

const SEO_TITLE = 'Agenda do Victor';
const SEO_DESCRIPTION =
  'Faz a tua marcação online na Agenda do Victor. Escolhe o serviço e encontra o melhor horário para ti.';

export const metadata: Metadata = {
  title: SEO_TITLE,
  description: SEO_DESCRIPTION,
  alternates: { canonical: 'https://barbers.silentra.me/agendadovictor' },
  openGraph: {
    type: 'website',
    title: SEO_TITLE,
    description: SEO_DESCRIPTION,
    url: 'https://barbers.silentra.me/agendadovictor',
    siteName: SEO_TITLE,
    locale: 'pt_PT',
    images: [
      {
        url: '/images/agenda-do-victor-og.png',
        width: 1200,
        height: 630,
        alt: 'Agenda do Victor — marcações online',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SEO_TITLE,
    description: SEO_DESCRIPTION,
    images: ['/images/agenda-do-victor-og.png'],
  },
  robots: { index: true, follow: true },
};

type AgendaSearchParams = {
  booking?: string;
  rebook?: string;
  service?: string;
  services?: string;
  professional?: string;
};

export default async function AgendaDoVictorRoute({
  searchParams,
}: {
  searchParams?: Promise<AgendaSearchParams>;
}) {
  const query = (await searchParams) ?? {};
  const bookingDefaults =
    query.booking === '1' &&
    query.rebook === '1' &&
    query.service &&
    UUID_PATTERN.test(query.service)
      ? {
          serviceId: query.service,
          serviceIds:
            typeof query.services === 'string'
              ? [
                  ...new Set(
                    query.services
                      .split(',')
                      .map((id) => id.trim())
                      .filter((id) => UUID_PATTERN.test(id)),
                  ),
                ].slice(0, 10)
              : [query.service],
          professionalId:
            query.professional && UUID_PATTERN.test(query.professional)
              ? query.professional
              : null,
        }
      : null;
  const profile = await getPublicProfileBySlug(SLUG);
  if (
    !profile ||
    profile.barbershop_id !== 'f9cf1bca-22ec-4782-87ca-c338d51fc30d' ||
    !['pro', 'enterprise'].includes(profile.plan)
  ) {
    notFound();
  }
  if (profile.plan === 'enterprise') {
    permanentRedirect('/site/' + encodeURIComponent(profile.slug));
  }

  const database = createAdminClient();
  const [
    { data: services, error: servicesError },
    { data: shop, error: shopError },
    { data: hours, error: hoursError },
  ] = await Promise.all([
    database
      .from('services')
      .select('id,name,price,duration')
      .eq('barbershop_id', profile.barbershop_id)
      .eq('is_active', true)
      .order('name', { ascending: true }),
    database
      .from('shops')
      .select('id,slug,city,address,lat,lng')
      .eq('barbershop_id', profile.barbershop_id)
      .maybeSingle(),
    database
      .from('barbershops')
      .select(
        'opening_time,closing_time,closed_days,time_limit_cancellation_hours,minimum_booking_notice_minutes',
      )
      .eq('id', profile.barbershop_id)
      .maybeSingle(),
  ]);

  if (
    servicesError ||
    shopError ||
    hoursError ||
    !shop ||
    !services ||
    !hours
  ) {
    console.error('[AGENDA_DO_VICTOR]', {
      services: servicesError?.code ?? null,
      shop: shopError?.code ?? null,
      hours: hoursError?.code ?? null,
    });
    notFound();
  }

  const { owner_user_id: _ownerUserId, ...publicProfile } = profile;
  return (
    <AgendaDoVictorPage
      profile={publicProfile}
      bookingDefaults={bookingDefaults}
      shop={{
        ...shop,
        opening_time: hours.opening_time,
        closing_time: hours.closing_time,
        closed_days: hours.closed_days,
        time_limit_cancellation_hours: hours.time_limit_cancellation_hours,
        minimum_booking_notice_minutes: hours.minimum_booking_notice_minutes,
      }}
      services={services.map((service) => ({
        id: service.id,
        name: service.name,
        price: Number(service.price ?? 0),
        duration: Number(service.duration ?? 30),
      }))}
    />
  );
}
