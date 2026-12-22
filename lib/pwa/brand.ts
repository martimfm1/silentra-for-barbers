import { getCurrentUser } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export type PwaBrand = 'barbers' | 'silentra';
export type EffectivePlan = 'free' | 'pro' | 'enterprise';

export async function resolvePwaBrandAccess(request: Request): Promise<{
  userId: string | null;
  plan: EffectivePlan;
  canChoose: boolean;
}> {
  const user = await getCurrentUser(request);
  if (!user) return { userId: null, plan: 'free', canChoose: false };

  const admin = createAdminClient();
  const { data: profile, error: profileError } = await admin
    .from('users')
    .select('barbershop_id')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError || !profile?.barbershop_id) {
    return { userId: user.id, plan: 'free', canChoose: false };
  }

  const now = new Date().toISOString();
  const [subscriptionResult, assignmentResult] = await Promise.all([
    admin
      .from('subscriptions')
      .select('plan,plan_override,status')
      .eq('barbershop_id', profile.barbershop_id)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin
      .from('barbershop_plan_assignments')
      .select('plan,expires_at')
      .eq('barbershop_id', profile.barbershop_id)
      .or(`expires_at.is.null,expires_at.gt.${now}`)
      .maybeSingle(),
  ]);

  // Fail closed: a database error must never grant the paid-only brand option.
  if (subscriptionResult.error || assignmentResult.error) {
    return { userId: user.id, plan: 'free', canChoose: false };
  }

  const subscription = subscriptionResult.data;
  const assignment = assignmentResult.data;
  const assignmentActive = Boolean(
    assignment &&
    (!assignment.expires_at ||
      new Date(assignment.expires_at).getTime() > Date.now()),
  );

  const rawPlan = assignmentActive
    ? assignment?.plan
    : (subscription?.plan_override ??
      (subscription &&
      ['active', 'trialing'].includes(subscription.status) &&
      ['pro', 'enterprise'].includes(subscription.plan)
        ? subscription.plan
        : 'free'));

  const plan: EffectivePlan =
    rawPlan === 'enterprise'
      ? 'enterprise'
      : rawPlan === 'pro'
        ? 'pro'
        : 'free';

  return {
    userId: user.id,
    plan,
    canChoose: plan === 'pro' || plan === 'enterprise',
  };
}

export function normalizePwaBrand(value: unknown): PwaBrand {
  return value === 'silentra' ? 'silentra' : 'barbers';
}

export function pwaBrandAssets(brand: PwaBrand) {
  if (brand === 'silentra') {
    return {
      name: 'Silentra',
      shortName: 'Silentra',
      description: 'A aplicação Silentra.',
      icons: [
        {
          src: '/icons/silentra-192.webp',
          sizes: '192x192',
          type: 'image/webp',
          purpose: 'any',
        },
        {
          src: '/icons/silentra-512.webp',
          sizes: '512x512',
          type: 'image/webp',
          purpose: 'any',
        },
      ],
      appleTouchIcon: '/icons/silentra-180.webp',
    };
  }

  return {
    name: 'Silentra for Barbers',
    shortName: 'Silentra Barbers',
    description:
      'A aplicação de gestão da Silentra for Barbers para agenda, clientes, serviços e equipa.',
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
    appleTouchIcon: '/apple-touch-icon.png',
  };
}
