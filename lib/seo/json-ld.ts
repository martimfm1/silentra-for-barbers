import { OFFICIAL_PROFILES, SITE_NAME, SITE_URL, absoluteUrl } from './site';

export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const SOFTWARE_ID = `${SITE_URL}/#software`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

export type JsonLdNode = Record<string, unknown>;

export function breadcrumbs(
  items: readonly { name: string; path: string }[],
): JsonLdNode {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: [{ name: SITE_NAME, path: '/' }, ...items].map(
      (item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: item.name,
        item: absoluteUrl(item.path),
      }),
    ),
  };
}

export function siteGraph(): JsonLdNode[] {
  return [
    {
      '@type': 'WebSite',
      '@id': WEBSITE_ID,
      url: `${SITE_URL}/`,
      name: SITE_NAME,
      alternateName: 'Silentra',
      inLanguage: 'pt-PT',
      publisher: { '@id': ORGANIZATION_ID },
    },
    {
      '@type': 'Organization',
      '@id': ORGANIZATION_ID,
      url: `${SITE_URL}/`,
      name: SITE_NAME,
      alternateName: 'Silentra',
      logo: absoluteUrl('/icon-round-1024.png'),
      description:
        'Software de agenda, marcações online e gestão para barbearias em Portugal.',
      areaServed: { '@type': 'Country', name: 'Portugal' },
      sameAs: [...OFFICIAL_PROFILES],
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: 'support@silentra.me',
        availableLanguage: ['pt-PT', 'en'],
      },
    },
    {
      '@type': 'SoftwareApplication',
      '@id': SOFTWARE_ID,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      image: absoluteUrl('/og/home.png'),
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web browser',
      description:
        'Agenda online, marcações sem conta do cliente, lembretes por email, gestão de clientes e fidelização para barbearias.',
      inLanguage: ['pt-PT', 'en'],
      audience: { '@type': 'Audience', audienceType: 'Barbearias' },
      provider: { '@id': ORGANIZATION_ID },
      offers: [
        {
          '@type': 'Offer',
          name: 'Free, 1 barbeiro',
          price: '0',
          priceCurrency: 'EUR',
          url: absoluteUrl('/plans'),
        },
        {
          '@type': 'Offer',
          name: 'Pro mensal, até 5 barbeiros',
          price: '9.90',
          priceCurrency: 'EUR',
          url: absoluteUrl('/plans'),
          priceSpecification: {
            '@type': 'UnitPriceSpecification',
            price: '9.90',
            priceCurrency: 'EUR',
            unitCode: 'MON',
            billingIncrement: 1,
          },
        },
      ],
    },
  ];
}

const SCHEMA_DAYS = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
} as const;

type DaySchedule = {
  day_off: boolean;
  work_intervals: readonly { start: string; end: string }[];
};

export type BarbershopForJsonLd = {
  name: string;
  url: string;
  bookingUrl: string;
  address?: string | null;
  city?: string | null;
  phone?: string | null;
  image?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  schedule?: Partial<Record<keyof typeof SCHEMA_DAYS, DaySchedule>> | null;
  services?: readonly {
    name: string;
    price: number | null;
    duration?: number | null;
  }[];
  rating?: number | null;
  reviewsCount?: number | null;
};

/** Only facts the visitor can also see on the profile go in here. */
export function barbershopNode(shop: BarbershopForJsonLd): JsonLdNode {
  const services = (shop.services ?? []).filter((service) => service.name);
  const prices = services
    .map((service) => Number(service.price))
    .filter((price) => Number.isFinite(price) && price > 0);
  const openingHours = Object.entries(SCHEMA_DAYS).flatMap(([key, day]) => {
    const schedule = shop.schedule?.[key as keyof typeof SCHEMA_DAYS];
    if (!schedule || schedule.day_off) return [];
    return schedule.work_intervals.map((interval) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: day,
      opens: interval.start,
      closes: interval.end,
    }));
  });
  const hasGeo =
    Number.isFinite(shop.latitude) &&
    Number.isFinite(shop.longitude) &&
    (shop.latitude !== 0 || shop.longitude !== 0);

  return {
    // schema.org has no barbershop type; HairSalon is the closest LocalBusiness.
    '@type': 'HairSalon',
    '@id': `${shop.url}#business`,
    name: shop.name,
    url: shop.url,
    ...(shop.phone ? { telephone: shop.phone } : {}),
    ...(shop.image ? { image: [shop.image] } : {}),
    ...(shop.address || shop.city
      ? {
          address: {
            '@type': 'PostalAddress',
            ...(shop.address ? { streetAddress: shop.address } : {}),
            ...(shop.city ? { addressLocality: shop.city } : {}),
            addressCountry: 'PT',
          },
        }
      : {}),
    ...(hasGeo
      ? {
          geo: {
            '@type': 'GeoCoordinates',
            latitude: shop.latitude,
            longitude: shop.longitude,
          },
        }
      : {}),
    ...(openingHours.length ? { openingHoursSpecification: openingHours } : {}),
    ...(prices.length
      ? {
          priceRange:
            Math.min(...prices) === Math.max(...prices)
              ? `${Math.min(...prices)} €`
              : `${Math.min(...prices)} € a ${Math.max(...prices)} €`,
          currenciesAccepted: 'EUR',
        }
      : {}),
    ...(services.length
      ? {
          hasOfferCatalog: {
            '@type': 'OfferCatalog',
            name: 'Serviços',
            itemListElement: services.slice(0, 50).map((service) => ({
              '@type': 'Offer',
              itemOffered: { '@type': 'Service', name: service.name },
              ...(Number(service.price) > 0
                ? {
                    price: Number(service.price).toFixed(2),
                    priceCurrency: 'EUR',
                  }
                : {}),
            })),
          },
        }
      : {}),
    ...(shop.reviewsCount && shop.rating
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: shop.rating,
            reviewCount: shop.reviewsCount,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
    potentialAction: {
      '@type': 'ReserveAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: shop.bookingUrl,
        actionPlatform: [
          'https://schema.org/DesktopWebPlatform',
          'https://schema.org/MobileWebPlatform',
        ],
      },
    },
  };
}
