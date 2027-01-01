import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function GET__unobserved(request: Request) {
  try {
    const { admin } = await requirePlatformAdmin();
    const barbershopId =
      new URL(request.url).searchParams.get('barbershopId')?.trim() ?? '';

    if (!UUID_RE.test(barbershopId)) {
      return NextResponse.json(
        { ok: false, error: 'barbershopId inválido.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    // Only public organization identity, professional display names/status
    // and the effective plan tier are returned. No account identities,
    // customer/appointment data, messages, billing, payments or secrets.
    const [shopResult, professionalsResult, assignmentResult, ownerResult] =
      await Promise.all([
        admin
          .from('barbershops')
          .select('id,name,slug,address,phone,allow_online_bookings,is_public_in_directory')
          .eq('id', barbershopId)
          .maybeSingle(),
        admin
          .from('professionals')
          .select('id,name,active')
          .eq('barbershop_id', barbershopId)
          .order('name', { ascending: true }),
        admin
          .from('barbershop_plan_assignments')
          .select('plan,expires_at')
          .eq('barbershop_id', barbershopId)
          .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
          .order('assigned_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        admin
          .from('users')
          .select('id')
          .eq('barbershop_id', barbershopId)
          .eq('role', 'owner')
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle(),
      ]);

    for (const result of [shopResult, professionalsResult, assignmentResult, ownerResult]) {
      if (result.error) throw result.error;
    }

    if (!shopResult.data) {
      return NextResponse.json(
        { ok: false, error: 'Barbearia não encontrada.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const ownerId = ownerResult.data?.id ?? null;
    let subscription: {
      plan: string | null;
      plan_override: string | null;
      status: string;
    } | null = null;

    if (ownerId) {
      const { data, error } = await admin
        .from('subscriptions')
        .select('plan,plan_override,status')
        .eq('user_id', ownerId)
        .order('updated_at', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      subscription = data;
    }

    const assignment = assignmentResult.data;
    const assignmentActive = Boolean(
      assignment &&
        (!assignment.expires_at ||
          new Date(assignment.expires_at).getTime() > Date.now()),
    );
    const subscriptionOverride =
      subscription?.plan_override &&
      ['free', 'pro', 'team', 'enterprise'].includes(subscription.plan_override)
        ? subscription.plan_override
        : null;
    const subscriptionPlan =
      subscription?.plan &&
      ['pro', 'team', 'enterprise'].includes(subscription.plan) &&
      ['active', 'trialing'].includes(subscription.status)
        ? subscription.plan
        : null;
    const effectivePlan = assignmentActive
      ? assignment!.plan
      : (subscriptionOverride ?? subscriptionPlan ?? 'free');

    return NextResponse.json(
      {
        ok: true,
        shop: {
          ...shopResult.data,
          allow_online_bookings: shopResult.data.allow_online_bookings !== false,
          is_public_in_directory: shopResult.data.is_public_in_directory !== false,
        },
        professionals: professionalsResult.data ?? [],
        plan: {
          effective: effectivePlan,
          source: assignmentActive
            ? 'admin'
            : subscriptionOverride
              ? 'subscription_override'
              : subscriptionPlan
                ? 'subscription'
                : 'free',
        },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json(
        { ok: false, error: 'Not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    console.error('[SILENTRA_ADMIN_SHOP]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { ok: false, error: 'Não foi possível carregar a organização.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/shop',
  GET__unobserved,
);
