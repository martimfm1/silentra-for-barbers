import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { assertWithinLimit } from '@/lib/billing/entitlements';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STEP_IDS = [
  'organization',
  'business_profile',
  'first_location',
  'more_locations',
  'professionals',
  'assignments',
  'services_hours',
  'team_permissions',
  'website_booking',
  'external_integration',
  'test_booking',
  'final_review',
] as const;

type StepId = (typeof STEP_IDS)[number];

// Additional locations, third-party integrations and a test booking are useful,
// but must not block an organization from finishing its initial setup.
const REQUIRED_STEP_IDS: StepId[] = STEP_IDS.filter(
  (step) =>
    !['more_locations', 'external_integration', 'test_booking'].includes(step),
);
const DRAFT_KEYS = new Set([
  'organizationName',
  'legalName',
  'taxNumber',
  'businessEmail',
  'businessPhone',
  'website',
  'firstLocation',
  'selectedTemplate',
  'lastVisitedStep',
]);

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    {
      status,
      headers: {
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeDraft(value: unknown): Record<string, unknown> | null {
  if (
    !isPlainObject(value) ||
    Object.keys(value).some((key) => !DRAFT_KEYS.has(key))
  )
    return null;
  let serialized: string;
  try {
    serialized = JSON.stringify(value);
  } catch {
    return null;
  }
  if (serialized.length > 24_000) return null;

  const normalized: Record<string, unknown> = {};
  for (const key of [
    'organizationName',
    'legalName',
    'taxNumber',
    'businessEmail',
    'businessPhone',
    'website',
    'selectedTemplate',
  ] as const) {
    const field = value[key];
    if (field !== undefined) {
      if (typeof field !== 'string' || field.length > 500) return null;
      normalized[key] = field.trim();
    }
  }

  if (value.lastVisitedStep !== undefined) {
    if (
      typeof value.lastVisitedStep !== 'string' ||
      !STEP_IDS.includes(value.lastVisitedStep as StepId)
    )
      return null;
    normalized.lastVisitedStep = value.lastVisitedStep;
  }

  if (value.firstLocation !== undefined) {
    if (!isPlainObject(value.firstLocation)) return null;
    const allowed = new Set(['name', 'slug', 'address', 'phone', 'timezone']);
    if (Object.keys(value.firstLocation).some((key) => !allowed.has(key)))
      return null;
    const firstLocation: Record<string, string> = {};
    for (const key of allowed) {
      const field = value.firstLocation[key];
      if (field !== undefined) {
        if (typeof field !== 'string' || field.length > 500) return null;
        firstLocation[key] = field.trim();
      }
    }
    normalized.firstLocation = firstLocation;
  }

  return normalized;
}

async function authorizeOnboarding(request: Request) {
  try {
    const tenant = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    if (tenant.plan !== 'enterprise') {
      return {
        response: jsonError(
          'O onboarding está disponível apenas no plano Enterprise.',
          403,
        ),
      };
    }
    if (!['owner', 'admin'].includes(tenant.role)) {
      return {
        response: jsonError(
          'Apenas o proprietário ou um administrador pode gerir o onboarding Enterprise.',
          403,
        ),
      };
    }
    return { tenant };
  } catch (error) {
    return {
      response:
        moduleErrorResponse(error) ??
        jsonError('Não foi possível autorizar o onboarding Enterprise.', 500),
    };
  }
}

async function GET__unobserved(request: Request) {
  const access = await authorizeOnboarding(request);
  if ('response' in access) return access.response;
  const { tenant } = access;

  const { data, error } = await tenant.admin
    .from('enterprise_onboarding_progress')
    .select('draft,completed_steps,completed_at,created_at,updated_at')
    .eq('barbershop_id', tenant.barbershopId)
    .maybeSingle();

  if (error) {
    console.error(
      '[ENTERPRISE_ONBOARDING_READ_FAILED]',
      error.code ?? 'UNKNOWN',
    );
    return jsonError(
      'Não foi possível carregar o progresso do onboarding.',
      503,
    );
  }

  return NextResponse.json(
    {
      success: true,
      progress: data
        ? {
            draft: data.draft ?? {},
            completedSteps: data.completed_steps ?? [],
            completedAt: data.completed_at,
            createdAt: data.created_at,
            updatedAt: data.updated_at,
          }
        : null,
      steps: STEP_IDS,
    },
    {
      headers: {
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  );
}

async function PUT__unobserved(request: Request) {
  const access = await authorizeOnboarding(request);
  if ('response' in access) return access.response;
  const { tenant } = access;

  const parsed = await readJsonObject(request, {
    maxBytes: 32 * 1024,
    allowedKeys: ['draft', 'completedSteps'],
  });
  if (!parsed.ok) return parsed.response;

  const existing = await tenant.admin
    .from('enterprise_onboarding_progress')
    .select('draft,completed_steps,completed_at,created_by')
    .eq('barbershop_id', tenant.barbershopId)
    .maybeSingle();
  if (existing.error)
    return jsonError('Não foi possível guardar o progresso.', 503);

  const draft =
    parsed.value.draft === undefined
      ? (existing.data?.draft ?? {})
      : normalizeDraft(parsed.value.draft);
  if (!draft) return jsonError('Os dados do rascunho são inválidos.', 400);

  const hasStepUpdate = parsed.value.completedSteps !== undefined;
  const completedSteps = hasStepUpdate
    ? parsed.value.completedSteps
    : (existing.data?.completed_steps ?? []);

  if (
    !Array.isArray(completedSteps) ||
    completedSteps.length > STEP_IDS.length ||
    completedSteps.some(
      (step) => typeof step !== 'string' || !STEP_IDS.includes(step as StepId),
    ) ||
    new Set(completedSteps).size !== completedSteps.length
  ) {
    return jsonError('A lista de etapas concluídas é inválida.', 400);
  }

  if (hasStepUpdate) {
    if (completedSteps.includes('first_location')) {
      const { count, error } = await tenant.admin
        .from('locations')
        .select('id', { count: 'exact', head: true })
        .eq('parent_barbershop_id', tenant.barbershopId)
        .eq('active', true);
      if (error)
        return jsonError(
          'Não foi possível validar a primeira localização.',
          503,
        );
      if (!count)
        return jsonError(
          'Cria primeiro uma localização ativa antes de concluir esta etapa.',
          409,
        );
    }

    if (completedSteps.includes('external_integration')) {
      const { count, error } = await tenant.admin
        .from('booking_integrations')
        .select('id', { count: 'exact', head: true })
        .eq('barbershop_id', tenant.barbershopId)
        .eq('active', true);
      if (error)
        return jsonError('Não foi possível validar a integração externa.', 503);
      if (!count)
        return jsonError(
          'Configura primeiro uma integração de booking ativa.',
          409,
        );
    }

    if (completedSteps.includes('professionals')) {
      const { count, error } = await tenant.admin
        .from('professionals')
        .select('id', { count: 'exact', head: true })
        .eq('barbershop_id', tenant.barbershopId)
        .eq('active', true);
      if (error)
        return jsonError('Não foi possível validar os profissionais.', 503);
      if (!count)
        return jsonError(
          'Adiciona pelo menos um profissional ativo antes de concluir esta etapa.',
          409,
        );
    }

    if (completedSteps.includes('assignments')) {
      const { data: activeLocations, error: locationsError } =
        await tenant.admin
          .from('locations')
          .select('id')
          .eq('parent_barbershop_id', tenant.barbershopId)
          .eq('active', true);
      if (locationsError)
        return jsonError(
          'Não foi possível validar as localizações ativas.',
          503,
        );
      const activeLocationIds = (activeLocations ?? []).map(
        (location) => location.id,
      );
      if (!activeLocationIds.length)
        return jsonError(
          'Cria uma localização ativa antes de associar profissionais.',
          409,
        );
      const { count, error } = await tenant.admin
        .from('professional_locations')
        .select('id', { count: 'exact', head: true })
        .eq('barbershop_id', tenant.barbershopId)
        .eq('active', true)
        .in('location_id', activeLocationIds);
      if (error)
        return jsonError(
          'Não foi possível validar as associações de profissionais.',
          503,
        );
      if (!count)
        return jsonError(
          'Associa pelo menos um profissional ativo a uma localização ativa.',
          409,
        );
    }

    if (completedSteps.includes('services_hours')) {
      const [services, locations] = await Promise.all([
        tenant.admin
          .from('services')
          .select('id', { count: 'exact', head: true })
          .eq('barbershop_id', tenant.barbershopId)
          .eq('is_active', true),
        tenant.admin
          .from('locations')
          .select('id,weekly_schedule,opening_time,closing_time')
          .eq('parent_barbershop_id', tenant.barbershopId)
          .eq('active', true),
      ]);
      if (services.error || locations.error) {
        return jsonError('Não foi possível validar serviços e horários.', 503);
      }
      const activeLocations = locations.data ?? [];
      const activeLocationIds = activeLocations.map((location) => location.id);
      const hasSchedule = activeLocations.some(
        (location) =>
          (isPlainObject(location.weekly_schedule) &&
            Object.keys(location.weekly_schedule).length > 0) ||
          (location.opening_time !== null && location.closing_time !== null),
      );
      const assignments = activeLocationIds.length
        ? await tenant.admin
            .from('location_services')
            .select('id', { count: 'exact', head: true })
            .eq('barbershop_id', tenant.barbershopId)
            .eq('active', true)
            .in('location_id', activeLocationIds)
        : { count: 0, error: null };
      if (assignments.error)
        return jsonError(
          'Não foi possível validar os serviços por localização.',
          503,
        );
      if (!services.count || !assignments.count || !hasSchedule) {
        return jsonError(
          'Confirma pelo menos um serviço ativo, a sua associação a uma localização ativa e os horários de funcionamento.',
          409,
        );
      }
    }

    if (completedSteps.includes('website_booking')) {
      const { count, error } = await tenant.admin
        .from('shops')
        .select('id', { count: 'exact', head: true })
        .eq('barbershop_id', tenant.barbershopId);
      if (error)
        return jsonError('Não foi possível validar o perfil de booking.', 503);
      if (!count)
        return jsonError(
          'Configura primeiro o perfil público e o booking da organização.',
          409,
        );
    }

    if (completedSteps.includes('final_review')) {
      const missingSteps = REQUIRED_STEP_IDS.filter(
        (step) => step !== 'final_review' && !completedSteps.includes(step),
      );
      if (missingSteps.length)
        return jsonError(
          'Conclui todas as etapas antes de finalizar o onboarding.',
          409,
        );
    }
  }
  const allComplete =
    hasStepUpdate &&
    REQUIRED_STEP_IDS.every((step) => completedSteps.includes(step));
  const now = new Date().toISOString();
  const updatePayload: Record<string, unknown> = {
    barbershop_id: tenant.barbershopId,
    created_by: existing.data?.created_by ?? tenant.userId,
    updated_by: tenant.userId,
    draft,
    updated_at: now,
  };
  if (hasStepUpdate) {
    updatePayload.completed_steps = completedSteps;
    updatePayload.completed_at = allComplete ? now : null;
  }
  const { error } = await tenant.admin
    .from('enterprise_onboarding_progress')
    .upsert(updatePayload, { onConflict: 'barbershop_id' });

  if (error) {
    console.error(
      '[ENTERPRISE_ONBOARDING_WRITE_FAILED]',
      error.code ?? 'UNKNOWN',
    );
    return jsonError(
      'Não foi possível guardar o progresso do onboarding.',
      503,
    );
  }

  return NextResponse.json(
    {
      success: true,
      completedSteps: hasStepUpdate
        ? completedSteps
        : (existing.data?.completed_steps ?? []),
      completedAt: hasStepUpdate
        ? allComplete
          ? now
          : null
        : (existing.data?.completed_at ?? null),
      updatedAt: now,
    },
    {
      headers: {
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  );
}

async function POST__unobserved(request: Request) {
  try {
    const tenant = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    if (tenant.plan !== 'enterprise')
      return jsonError(
        'O onboarding está disponível apenas no plano Enterprise.',
        403,
      );
    if (tenant.role !== 'owner') {
      return jsonError(
        'Apenas o proprietário pode copiar configurações entre localizações.',
        403,
      );
    }
    const parsed = await readJsonObject(request, {
      maxBytes: 4 * 1024,
      allowedKeys: ['action', 'sourceLocationId', 'name', 'slug'],
    });
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    if (
      body.action !== 'copy_location' ||
      typeof body.sourceLocationId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        body.sourceLocationId,
      ) ||
      typeof body.name !== 'string' ||
      body.name.trim().length < 2 ||
      body.name.trim().length > 120 ||
      typeof body.slug !== 'string' ||
      !/^[a-z0-9-]{1,120}$/.test(body.slug.trim().toLowerCase())
    ) {
      return jsonError(
        'Os dados para copiar a localização são inválidos.',
        400,
      );
    }

    const { count, error: countError } = await tenant.admin
      .from('locations')
      .select('id', { count: 'exact', head: true })
      .eq('parent_barbershop_id', tenant.barbershopId)
      .eq('active', true);
    if (countError) throw countError;
    try {
      assertWithinLimit(tenant.plan, 'locations', count ?? 0);
    } catch (error) {
      return jsonError(
        error instanceof Error
          ? error.message
          : 'Limite de localizações atingido.',
        403,
      );
    }

    const { data, error } = await (tenant.admin as any).rpc(
      'create_location_from_template_atomic',
      {
        p_parent_barbershop_id: tenant.barbershopId,
        p_source_location_id: body.sourceLocationId,
        p_name: body.name.trim(),
        p_slug: body.slug.trim().toLowerCase(),
      },
    );
    if (error?.code === '23505')
      return jsonError(
        'Já existe uma localização com este identificador.',
        409,
      );
    if (error?.code === '42501')
      return jsonError('Não tens acesso à localização de origem.', 403);
    if (error?.code === '22023')
      return jsonError('Os dados da localização são inválidos.', 400);
    if (error) throw error;
    if (!data) throw new Error('Location copy returned no row');

    return NextResponse.json(
      { success: true, location: data },
      {
        status: 201,
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    console.error(
      '[ENTERPRISE_ONBOARDING_COPY_LOCATION_FAILED]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return jsonError(
      'Não foi possível copiar a configuração da localização.',
      500,
    );
  }
}

export const GET = withApiObservability(
  '/api/enterprise/onboarding',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/onboarding',
  POST__unobserved,
);
export const PUT = withApiObservability(
  '/api/enterprise/onboarding',
  PUT__unobserved,
);
