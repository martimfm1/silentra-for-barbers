import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { withApiObservability } from '@/lib/observability/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function GET__unobserved() {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from('platform_maintenance_notice')
      .select(
        'enabled,title,message,starts_at,ends_at,contact_url,auto_disable,updated_at',
      )
      .eq('singleton', true)
      .maybeSingle();
    if (error) throw error;

    const now = Date.now();
    const startsAt = data?.starts_at ? Date.parse(data.starts_at) : Number.NaN;
    const endsAt = data?.ends_at ? Date.parse(data.ends_at) : Number.NaN;
    const scheduled = Boolean(
      data?.enabled && Number.isFinite(startsAt) && startsAt > now,
    );
    const autoExpired = Boolean(
      data?.auto_disable && Number.isFinite(endsAt) && endsAt <= now,
    );
    const active = Boolean(
      data?.enabled &&
      Number.isFinite(startsAt) &&
      startsAt <= now &&
      !autoExpired,
    );
    const visible = Boolean(
      data?.enabled &&
      Number.isFinite(startsAt) &&
      Number.isFinite(endsAt) &&
      (scheduled || active),
    );

    return NextResponse.json(
      {
        notice: visible
          ? {
              title: data?.title,
              message: data?.message,
              startsAt: data?.starts_at,
              endsAt: data?.ends_at,
              contactUrl: data?.contact_url,
              autoDisable: data?.auto_disable,
              scheduled,
            }
          : null,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } },
    );
  } catch (error) {
    console.error('[MAINTENANCE_NOTICE_GET]', error);
    return NextResponse.json(
      { notice: null },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability(
  '/api/maintenance-notice',
  GET__unobserved,
);
