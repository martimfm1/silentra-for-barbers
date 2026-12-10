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
      .select('enabled,title,message,starts_at,ends_at,updated_at')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;

    const now = Date.now();
    const startsAt = data?.starts_at ? new Date(data.starts_at).getTime() : 0;
    const endsAt = data?.ends_at ? new Date(data.ends_at).getTime() : 0;
    const visible = Boolean(data?.enabled && Number.isFinite(startsAt) && Number.isFinite(endsAt) && now < endsAt);

    return NextResponse.json({
      notice: visible ? {
        title: data?.title,
        message: data?.message,
        startsAt: data?.starts_at,
        endsAt: data?.ends_at,
        scheduled: now < startsAt,
      } : null,
    }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error) {
    console.error('[MAINTENANCE_NOTICE_GET]', error);
    return NextResponse.json({ notice: null }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  }
}

export const GET = withApiObservability('/api/maintenance-notice', GET__unobserved);
