import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import {
  requireModuleContext,
  moduleErrorResponse,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';

async function GET__unobserved() {
  try {
    const { admin, barbershopId } = await requireModuleContext(
      'loyalty',
      'loyalty',
    );
    const { error: expiryError } = await admin.rpc(
      'expire_loyalty_redemptions',
    );
    if (expiryError) {
      console.error('[LOYALTY_OVERVIEW_EXPIRY]', {
        code: expiryError.code ?? 'UNKNOWN',
      });
      return NextResponse.json(
        { error: 'Não foi possível atualizar os resgates da fidelização.' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const [
      membersCount,
      rewardsCount,
      pendingCount,
      settingsResult,
      membersResult,
      activityResult,
    ] = await Promise.all([
      admin
        .from('loyalty_members')
        .select('id', { count: 'exact', head: true })
        .eq('barbershop_id', barbershopId)
        .eq('status', 'active'),
      admin
        .from('loyalty_rewards')
        .select('id', { count: 'exact', head: true })
        .eq('barbershop_id', barbershopId)
        .eq('active', true),
      admin
        .from('loyalty_redemptions')
        .select('id', { count: 'exact', head: true })
        .eq('barbershop_id', barbershopId)
        .eq('status', 'pending'),
      admin
        .from('loyalty_settings')
        .select('enabled')
        .eq('barbershop_id', barbershopId)
        .maybeSingle(),
      admin
        .from('loyalty_members')
        .select('id,name,email,points_balance,joined_at')
        .eq('barbershop_id', barbershopId)
        .eq('status', 'active')
        .order('points_balance', { ascending: false })
        .order('updated_at', { ascending: false })
        .limit(5),
      admin
        .from('loyalty_member_transactions')
        .select('id,member_id,points,type,description,created_at')
        .eq('barbershop_id', barbershopId)
        .order('created_at', { ascending: false })
        .limit(8),
    ]);

    const failed = [
      membersCount.error,
      rewardsCount.error,
      pendingCount.error,
      settingsResult.error,
      membersResult.error,
      activityResult.error,
    ].some(Boolean);
    if (failed) {
      console.error('[LOYALTY_OVERVIEW_QUERY]', {
        members: membersCount.error?.code ?? null,
        rewards: rewardsCount.error?.code ?? null,
        pending: pendingCount.error?.code ?? null,
        settings: settingsResult.error?.code ?? null,
        membersList: membersResult.error?.code ?? null,
        activity: activityResult.error?.code ?? null,
      });
      return NextResponse.json(
        { error: 'Não foi possível carregar o resumo da fidelização.' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const activity = activityResult.data ?? [];
    const memberIds = [
      ...new Set(
        activity
          .map((item) => item.member_id)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const memberNamesResult =
      memberIds.length > 0
        ? await admin
            .from('loyalty_members')
            .select('id,name,email')
            .eq('barbershop_id', barbershopId)
            .in('id', memberIds)
        : { data: [], error: null };
    if (memberNamesResult.error) {
      console.error('[LOYALTY_OVERVIEW_MEMBER_NAMES]', {
        code: memberNamesResult.error.code ?? 'UNKNOWN',
      });
      return NextResponse.json(
        { error: 'Não foi possível carregar a atividade da fidelização.' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const names = new Map(
      (memberNamesResult.data ?? []).map((member) => [
        member.id,
        member.name || member.email,
      ]),
    );
    return NextResponse.json(
      {
        stats: {
          activeMembers: membersCount.count ?? 0,
          activeRewards: rewardsCount.count ?? 0,
          pendingRedemptions: pendingCount.count ?? 0,
        },
        programEnabled: settingsResult.data?.enabled === true,
        topMembers: membersResult.data ?? [],
        recentActivity: activity.map((item) => ({
          ...item,
          memberName: names.get(item.member_id) ?? 'Cliente',
        })),
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    console.error(
      '[LOYALTY_OVERVIEW]',
      error instanceof Error ? error.name : 'UnknownError',
    );
    return NextResponse.json(
      { error: 'Não foi possível carregar o resumo da fidelização.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability(
  '/api/loyalty/overview',
  GET__unobserved,
);
