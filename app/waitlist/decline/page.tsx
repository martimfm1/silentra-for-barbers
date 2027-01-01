import WaitlistDeclineClient from './waitlist-decline-client';
import { UUID_PATTERN } from '@/lib/validation';

export const metadata = {
  title: 'Recusar proposta | Silentra for Barbers',
  robots: {
    index: false,
    follow: false,
  },
};

type SearchParams = {
  shop?: string;
  vacancy?: string;
  entry?: string;
  expires?: string;
  signature?: string;
};

export default async function WaitlistDeclinePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const query = await searchParams;
  const valid =
    typeof query.shop === 'string' &&
    UUID_PATTERN.test(query.shop) &&
    typeof query.vacancy === 'string' &&
    UUID_PATTERN.test(query.vacancy) &&
    typeof query.entry === 'string' &&
    UUID_PATTERN.test(query.entry) &&
    typeof query.expires === 'string' &&
    /^\d{10}$/.test(query.expires) &&
    typeof query.signature === 'string' &&
    /^[a-f0-9]{64}$/i.test(query.signature);

  return (
    <WaitlistDeclineClient
      offer={
        valid
          ? {
              shopId: query.shop!,
              vacancyId: query.vacancy!,
              waitlistId: query.entry!,
              expires: query.expires!,
              signature: query.signature!,
            }
          : null
      }
    />
  );
}
