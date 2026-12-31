import { NextResponse } from 'next/server';
import { getPlatformMaintenanceState } from '@/lib/internal/platform-maintenance';
import { withApiObservability } from '@/lib/observability/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function GET__unobserved() {
  const state = await getPlatformMaintenanceState();
  const notice = state.notice;
  const startsAt = notice ? Date.parse(notice.starts_at) : Number.NaN;
  const endsAt = notice ? Date.parse(notice.ends_at) : Number.NaN;
  const visible = Boolean(
    notice?.enabled &&
      Number.isFinite(startsAt) &&
      Number.isFinite(endsAt) &&
      (state.scheduled || state.active),
  );

  return NextResponse.json(
    {
      notice: visible && notice
        ? {
            title: notice.title,
            message: notice.message,
            startsAt: notice.starts_at,
            endsAt: notice.ends_at,
            contactUrl: notice.contact_url,
            autoDisable: notice.auto_disable,
            scheduled: state.scheduled,
          }
        : null,
    },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=30',
      },
    },
  );
}

export const GET = withApiObservability(
  '/api/maintenance-notice',
  GET__unobserved,
);
