import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACTIVE_STATUSES = ['pending', 'scheduled'] as const;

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

    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const startOfTomorrow = new Date(startOfToday);
    startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

    const [
      shopResult,
      ownerResult,
      membersResult,
      todayResult,
      upcomingResult,
      completedResult,
      cancelledResult,
      assignmentResult,
      professionalsResult,
      teamMembersResult,
    ] = await Promise.all([
      admin
        .from('barbershops')
        .select(
          'id,name,slug,created_at,address,phone,allow_online_bookings,is_public_in_directory',
        )
        .eq('id', barbershopId)
        .maybeSingle(),
      admin
        .from('users')
        .select('id,email,name_complete,role')
        .eq('barbershop_id', barbershopId)
        .eq('role', 'owner')
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle(),
      admin
        .from('users')
        .select('id', { count: 'exact', head: true })
        .eq('barbershop_id', barbershopId),
      admin
        .from('appointments')
        .select('id', { count: 'exact', head: true })
        .eq('barbershop_id', barbershopId)
        .gte('date_hour', startOfToday.toISOString())
        .lt('date_hour', startOfTomorrow.toISOString()),
      admin
        .from('appointments')
        .select('id', { count: 'exact', head: true })
        .eq('barbershop_id', barbershopId)
        .in('status', ACTIVE_STATUSES)
        .gte('date_hour', now.toISOString()),
      admin
        .from('appointments')
        .select('id', { count: 'exact', head: true })
        .eq('barbershop_id', barbershopId)
        .eq('status', 'completed'),
      admin
        .from('appointments')
        .select('id', { count: 'exact', head: true })
        .eq('barbershop_id', barbershopId)
        .eq('status', 'cancelled'),
      admin
        .from('barbershop_plan_assignments')
        .select('plan,reason,assigned_at,expires_at,assigned_by')
        .eq('barbershop_id', barbershopId)
        .or(`expires_at.is.null,expires_at.gt.${now.toISOString()}`)
        .order('assigned_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin
        .from('professionals')
        .select('id,name,active,commission_percentage,user_id')
        .eq('barbershop_id', barbershopId)
        .order('name', { ascending: true }),
      admin
        .from('users')
        .select('id,name_complete,email,num_phone,role')
        .eq('barbershop_id', barbershopId)
        .in('role', ['owner','admin','manager','barber','receptionist','staff'])
        .order('role', { ascending: true })
        .order('name_complete', { ascending: true }),
    ]);

    for (const result of [
      shopResult,
      ownerResult,
      membersResult,
      todayResult,
      upcomingResult,
      completedResult,
      cancelledResult,
      assignmentResult,
      professionalsResult,
      teamMembersResult,
    ]) {
      if (result.error) throw result.error;
    }

    const shop = shopResult.data;
    if (!shop) {
      return NextResponse.json(
        { ok: false, error: 'Barbearia não encontrada.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const owner = ownerResult.data ?? null;
    let subscription: {
      plan: string | null;
      plan_override: string | null;
      status: string;
      current_period_end: string | null;
      cancel_at_period_end: boolean;
      stripe_price_id: string | null;
    } | null = null;

    if (owner?.id) {
      const { data, error } = await admin
        .from('subscriptions')
        .select(
          'plan,plan_override,status,current_period_end,cancel_at_period_end,stripe_price_id,updated_at,created_at',
        )
        .eq('user_id', owner.id)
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
        new Date(assignment.expires_at).getTime() > now.getTime()),
    );
    const subscriptionOverride =
      subscription?.plan_override &&
      ['free', 'pro', 'enterprise'].includes(subscription.plan_override)
        ? subscription.plan_override
        : null;
    const stripePlan =
      subscription?.plan &&
      ['pro', 'enterprise'].includes(subscription.plan) &&
      ['active', 'trialing'].includes(subscription.status)
        ? subscription.plan
        : null;
    const effectivePlan = assignmentActive
      ? assignment!.plan
      : (subscriptionOverride ?? stripePlan ?? 'free');
    const source = assignmentActive
      ? 'admin'
      : subscriptionOverride
        ? 'subscription_override'
        : stripePlan
          ? 'stripe'
          : 'free';

    const [
      commercialContract,
      commercialCatalog,
      commercialQuotes,
      commercialInvoices,
      commercialPayments,
    ] = await Promise.all([
      admin
        .from('enterprise_contracts')
        .select(
          'id,contract_number,status,current_version_id,billing_interval,recurring_amount_cents,monthly_equivalent_cents,discount_amount_cents,locations_contracted,professionals_contracted,starts_at,renews_at,ends_at,last_payment_status',
        )
        .eq('barbershop_id', barbershopId)
        .order('created_at', { ascending: false })
        .limit(1),
      admin
        .from('enterprise_pricing_catalogs')
        .select('id,name,status,updated_at')
        .eq('barbershop_id', barbershopId)
        .order('updated_at', { ascending: false })
        .limit(1),
      admin
        .from('enterprise_quotes')
        .select(
          'id,quote_number,status,recipient_name,recipient_email,valid_until,created_at,current_version_id',
        )
        .eq('barbershop_id', barbershopId)
        .order('created_at', { ascending: false })
        .limit(10),
      admin
        .from('enterprise_contract_invoices')
        .select(
          'id,contract_id,invoice_number,external_reference,status,total_cents,amount_paid_cents,amount_remaining_cents,due_at,paid_at,created_at',
        )
        .eq('barbershop_id', barbershopId)
        .order('created_at', { ascending: false })
        .limit(10),
      admin
        .from('enterprise_contract_payments')
        .select(
          'id,contract_id,status,amount_cents,amount_refunded_cents,reference,paid_at,created_at',
        )
        .eq('barbershop_id', barbershopId)
        .order('created_at', { ascending: false })
        .limit(10),
    ]);
    const commercialAvailable = ![
      commercialContract,
      commercialCatalog,
      commercialQuotes,
      commercialInvoices,
      commercialPayments,
    ].some((result) => result.error);
    let commercialVersion: {
      snapshot: Record<string, unknown>;
      pricing_result: Record<string, unknown>;
    } | null = null;
    const currentVersionId = commercialContract.data?.[0]?.current_version_id;
    if (commercialAvailable && currentVersionId) {
      const { data: version, error: versionError } = await admin
        .from('enterprise_contract_versions')
        .select('snapshot,pricing_result')
        .eq('id', currentVersionId)
        .eq('barbershop_id', barbershopId)
        .maybeSingle();
      if (!versionError) commercialVersion = version;
    }
    const [contractHistory, quoteHistory, amendmentHistory, adjustmentHistory] =
      await Promise.all([
        admin
          .from('enterprise_contract_events')
          .select('id,event_type,created_at,metadata')
          .eq('barbershop_id', barbershopId)
          .order('created_at', { ascending: false })
          .limit(10),
        admin
          .from('enterprise_quote_events')
          .select('id,event_type,created_at,message')
          .eq('barbershop_id', barbershopId)
          .order('created_at', { ascending: false })
          .limit(10),
        admin
          .from('enterprise_contract_amendments')
          .select('id,amendment_type,status,created_at,reason')
          .eq('barbershop_id', barbershopId)
          .order('created_at', { ascending: false })
          .limit(10),
        admin
          .from('enterprise_contract_adjustments')
          .select('id,adjustment_type,amount_cents,created_at,reason')
          .eq('barbershop_id', barbershopId)
          .order('created_at', { ascending: false })
          .limit(10),
      ]);
    const commercialHistory = [
      ...(contractHistory.data ?? []).map((item) => ({
        id: 'contract-' + item.id,
        type: 'contract',
        label: item.event_type,
        detail: JSON.stringify(item.metadata ?? {}),
        created_at: item.created_at,
      })),
      ...(quoteHistory.data ?? []).map((item) => ({
        id: 'quote-' + item.id,
        type: 'quote',
        label: item.event_type,
        detail: item.message ?? '',
        created_at: item.created_at,
      })),
      ...(amendmentHistory.data ?? []).map((item) => ({
        id: 'amendment-' + item.id,
        type: 'amendment',
        label: item.amendment_type,
        detail: item.status + ' · ' + item.reason,
        created_at: item.created_at,
      })),
      ...(adjustmentHistory.data ?? []).map((item) => ({
        id: 'adjustment-' + item.id,
        type: 'adjustment',
        label: item.adjustment_type,
        detail: String(item.amount_cents) + ' cêntimos · ' + item.reason,
        created_at: item.created_at,
      })),
    ]
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      )
      .slice(0, 20);
    return NextResponse.json(
      {
        ok: true,
        shop: {
          ...shop,
          email: owner?.email ?? null,
        },
        owner,
        professionals: professionalsResult.data ?? [],
        members: teamMembersResult.data ?? [],
        plan: {
          effective: effectivePlan,
          source,
          assignment: assignmentActive ? assignment : null,
          subscription: subscription
            ? {
                status: subscription.status,
                current_period_end: subscription.current_period_end,
                cancel_at_period_end: subscription.cancel_at_period_end,
                plan: subscription.plan,
                plan_override: subscription.plan_override,
                stripe_price_id: subscription.stripe_price_id,
              }
            : null,
        },
        commercial: {
          available: commercialAvailable,
          contract: commercialContract.data?.[0] ?? null,
          currentVersion: commercialVersion,
          history: commercialHistory,
          catalog: commercialCatalog.data?.[0] ?? null,
          quotes: commercialQuotes.data ?? [],
          invoices: commercialInvoices.data ?? [],
          payments: commercialPayments.data ?? [],
          stripe: subscription
            ? {
                status: subscription.status,
                plan: subscription.plan,
                priceId: subscription.stripe_price_id,
              }
            : null,
        },
        metrics: {
          members: membersResult.count ?? 0,
          todayAppointments: todayResult.count ?? 0,
          upcomingAppointments: upcomingResult.count ?? 0,
          completedAppointments: completedResult.count ?? 0,
          cancelledAppointments: cancelledResult.count ?? 0,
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

    console.error('[SILENTRA_ADMIN_SHOP]', error);
    return NextResponse.json(
      { ok: false, error: 'Não foi possível carregar o tenant.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/shop',
  GET__unobserved,
);
