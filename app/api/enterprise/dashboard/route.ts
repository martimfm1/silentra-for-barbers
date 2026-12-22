import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { UUID_PATTERN } from '@/lib/validation';
import {
  addDateOnlyDays,
  getInclusiveDateRangeDays,
  getPreviousDateRange,
  getTodayInTimeZone,
  isValidDateOnly,
} from '@/lib/enterprise/dashboard-date';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
import { resolveLocationAccessScope } from '@/services/modules/location-authorization';

export const runtime = 'nodejs';

const PRIVATE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
} as const;

type AggregateOverview = {
  revenue: number;
  appointments: number;
  completedAppointments: number;
  scheduledAppointments: number;
  cancelledAppointments: number;
  noShows: number;
  clients: number;
  newClients: number;
  returningClients: number;
  capacityMinutes: number;
  bookedMinutes: number;
  occupancyRate: number | null;
};

type LocationBreakdowns = {
  services: Array<{
    locationId: string | null;
    serviceId: string;
    name: string;
    bookings: number;
    revenue: number;
  }>;
  professionals: Array<{
    locationId: string | null;
    professionalId: string;
    name: string;
    appointments: number;
    completedAppointments: number;
    revenue: number;
  }>;
  trend: Array<{
    locationId: string | null;
    weekStart: string;
    revenue: number;
    appointments: number;
  }>;
};

type DashboardAggregate = {
  overview: AggregateOverview;
  previousOverview: {
    revenue: number;
    appointments: number;
    completedAppointments: number;
    cancelledAppointments: number;
    noShows: number;
    clients: number;
  };
  locations: Array<{
    locationId: string | null;
    name: string;
    revenue: number;
    appointments: number;
    completedAppointments: number;
    scheduledAppointments: number;
    cancelledAppointments: number;
    noShows: number;
    clients: number;
    newClients: number;
    returningClients: number;
    occupancyRate: number | null;
    capacityMinutes: number;
    bookedMinutes: number;
  }>;
  topServices: Array<{
    serviceId: string;
    name: string;
    bookings: number;
    revenue: number;
  }>;
  professionals: Array<{
    professionalId: string;
    name: string;
    appointments: number;
    completedAppointments: number;
    revenue: number;
    capacityMinutes: number;
    bookedMinutes: number;
    occupancyRate: number | null;
  }>;
  trend: Array<{ date: string; revenue: number; appointments: number }>;
  occupancyTrend: Array<{
    date: string;
    capacityMinutes: number;
    bookedMinutes: number;
    occupancyRate: number | null;
  }>;
  hourlyDemand: Array<{ hour: number; appointments: number }>;
  productSales: {
    available: boolean;
    totals: {
      quantitySold: number;
      quantityReturned: number;
      netQuantitySold: number;
      grossRevenue: number;
      discounts: number;
      refunds: number;
      netRevenue: number;
    } | null;
    products: Array<{
      productId: string;
      name: string;
      quantitySold: number;
      quantityReturned: number;
      netQuantitySold: number;
      grossRevenue: number;
      discounts: number;
      refunds: number;
      netRevenue: number;
      locationId: string | null;
      locationName: string;
    }>;
  };
};

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: PRIVATE_HEADERS });
}

function percentageChange(current: number, previous: number): number | null {
  if (
    !Number.isFinite(current) ||
    !Number.isFinite(previous) ||
    previous === 0
  ) {
    return null;
  }
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function groupTrend(trend: DashboardAggregate['trend'], periodLength: 4 | 7) {
  const groups = new Map<
    string,
    { period: string; revenue: number; appointments: number }
  >();
  for (const item of trend) {
    const period = item.date.slice(0, periodLength);
    const current = groups.get(period) ?? {
      period,
      revenue: 0,
      appointments: 0,
    };
    current.revenue += Number(item.revenue ?? 0);
    current.appointments += Number(item.appointments ?? 0);
    groups.set(period, current);
  }
  return [...groups.values()]
    .sort((left, right) => left.period.localeCompare(right.period))
    .map((item) => ({
      ...item,
      revenue: Math.round(item.revenue * 100) / 100,
    }));
}

function buildAlerts(data: DashboardAggregate) {
  const alerts: Array<{
    id: string;
    severity: 'warning' | 'info';
    title: string;
    description: string;
    locationId?: string | null;
  }> = [];
  const revenueChange = percentageChange(
    Number(data.overview.revenue ?? 0),
    Number(data.previousOverview.revenue ?? 0),
  );
  if (revenueChange !== null && revenueChange <= -15) {
    alerts.push({
      id: 'revenue-drop',
      severity: 'warning',
      title: 'Quebra de faturação',
      description:
        'A receita caiu ' +
        Math.abs(revenueChange).toFixed(1) +
        '% face ao período anterior.',
    });
  }

  const cancellationRate =
    data.overview.appointments > 0
      ? (data.overview.cancelledAppointments / data.overview.appointments) * 100
      : 0;
  const previousCancellationRate =
    data.previousOverview.appointments > 0
      ? (data.previousOverview.cancelledAppointments /
          data.previousOverview.appointments) *
        100
      : 0;
  if (
    cancellationRate >= 15 ||
    cancellationRate - previousCancellationRate >= 5
  ) {
    alerts.push({
      id: 'cancellations',
      severity: 'warning',
      title: 'Cancelamentos elevados',
      description:
        'Os cancelamentos representam ' +
        cancellationRate.toFixed(1) +
        '% das marcações do período.',
    });
  }

  if (
    data.overview.occupancyRate !== null &&
    data.overview.occupancyRate < 30
  ) {
    alerts.push({
      id: 'low-occupancy',
      severity: 'info',
      title: 'Ocupação reduzida',
      description:
        'A ocupação global está abaixo de 30% da capacidade horária configurada.',
    });
  }

  for (const location of data.locations) {
    if (location.occupancyRate !== null && location.occupancyRate < 25) {
      alerts.push({
        id: 'location-occupancy-' + (location.locationId ?? 'legacy'),
        severity: 'info',
        title: 'Baixa ocupação · ' + location.name,
        description:
          'A ocupação desta localização está em ' +
          location.occupancyRate.toFixed(1) +
          '%.',
        locationId: location.locationId,
      });
    }
  }

  const lowDemand = [...data.hourlyDemand]
    .sort((left, right) => left.appointments - right.appointments)
    .slice(0, 3);
  const averageDemand =
    data.hourlyDemand.length > 0
      ? data.hourlyDemand.reduce(
          (total, item) => total + item.appointments,
          0,
        ) / data.hourlyDemand.length
      : 0;
  const quietHours = lowDemand.filter(
    (item) => item.appointments < averageDemand * 0.5,
  );
  if (quietHours.length > 0) {
    alerts.push({
      id: 'quiet-hours',
      severity: 'info',
      title: 'Horários com pouca procura',
      description:
        'Menor procura observada: ' +
        quietHours
          .map((item) => String(item.hour).padStart(2, '0') + ':00')
          .join(', ') +
        '.',
    });
  }

  const highAvailability = data.professionals.filter(
    (professional) =>
      professional.capacityMinutes > 0 &&
      professional.occupancyRate !== null &&
      professional.occupancyRate < 20,
  );
  if (highAvailability.length > 0) {
    alerts.push({
      id: 'professional-availability',
      severity: 'info',
      title: 'Disponibilidade elevada na equipa',
      description:
        highAvailability
          .slice(0, 3)
          .map((professional) => professional.name)
          .join(', ') + ' têm ocupação inferior a 20%.',
    });
  }

  const noShowRate =
    data.overview.appointments > 0
      ? (data.overview.noShows / data.overview.appointments) * 100
      : 0;
  if (noShowRate >= 5) {
    alerts.push({
      id: 'no-shows',
      severity: 'warning',
      title: 'Faltas a acompanhar',
      description:
        'As faltas classificadas representam ' +
        noShowRate.toFixed(1) +
        '% das marcações.',
    });
  }

  return alerts;
}

async function GET__unobserved(request: Request) {
  try {
    const context = await requireModuleContext(
      'enterprise_reports',
      'analytics',
      request,
    );
    const scope = await resolveLocationAccessScope(
      context.admin,
      context.barbershopId,
      context.userId,
      context.role,
    );
    const locationsQuery = context.admin
      .from('locations')
      .select('id,name,timezone,is_default')
      .eq('parent_barbershop_id', context.barbershopId)
      .eq('active', true)
      .order('name')
      .limit(200);
    const locationsResult =
      context.role === 'owner'
        ? await locationsQuery
        : scope.locationIds.length > 0
          ? await locationsQuery.in('id', scope.locationIds)
          : null;

    if (
      scope.hasLocations &&
      scope.locationIds.length === 0 &&
      context.role !== 'owner'
    ) {
      return json(
        { error: 'Não tens acesso a localizações desta organização.' },
        403,
      );
    }
    if (locationsResult?.error) throw locationsResult.error;

    const locations = (locationsResult?.data ?? []) as Array<{
      id: string;
      name: string;
      timezone: string;
      is_default: boolean;
    }>;
    const permittedLocationIds = locations.map((location) => location.id);
    const url = new URL(request.url);
    const today = getTodayInTimeZone('Europe/Lisbon');
    const from = url.searchParams.get('from') ?? addDateOnlyDays(today, -29);
    const to = url.searchParams.get('to') ?? today;
    if (!isValidDateOnly(from) || !isValidDateOnly(to) || to < from) {
      return json({ error: 'Intervalo de datas inválido.' }, 400);
    }
    const currentRangeDays = getInclusiveDateRangeDays({ from, to });
    if (currentRangeDays < 1 || currentRangeDays > 366) {
      return json({ error: 'O intervalo máximo é de 366 dias.' }, 400);
    }
    const previous = getPreviousDateRange({ from, to });

    const rawLocationIds = url.searchParams.get('locationIds');
    let selectedLocationIds = permittedLocationIds;
    if (rawLocationIds !== null && rawLocationIds.trim() !== '') {
      const requested = rawLocationIds.split(',').map((value) => value.trim());
      if (
        requested.length > 200 ||
        requested.some((value) => !UUID_PATTERN.test(value)) ||
        new Set(requested).size !== requested.length
      ) {
        return json({ error: 'Filtro de localizações inválido.' }, 400);
      }
      if (requested.some((id) => !permittedLocationIds.includes(id))) {
        return json(
          { error: 'Não tens acesso a uma das localizações selecionadas.' },
          403,
        );
      }
      selectedLocationIds = requested;
    }

    if (selectedLocationIds.length === 0 && scope.hasLocations) {
      return json(
        { error: 'Seleciona pelo menos uma localização acessível.' },
        400,
      );
    }

    const professionalId = url.searchParams.get('professionalId');
    const serviceId = url.searchParams.get('serviceId');
    if (
      (professionalId && !UUID_PATTERN.test(professionalId)) ||
      (serviceId && !UUID_PATTERN.test(serviceId))
    ) {
      return json({ error: 'Filtro de equipa ou serviço inválido.' }, 400);
    }

    const [professionalResult, serviceResult] = await Promise.all([
      professionalId
        ? context.admin
            .from('professionals')
            .select('id')
            .eq('id', professionalId)
            .eq('barbershop_id', context.barbershopId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      serviceId
        ? context.admin
            .from('services')
            .select('id')
            .eq('id', serviceId)
            .eq('barbershop_id', context.barbershopId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (professionalResult.error || serviceResult.error)
      throw professionalResult.error ?? serviceResult.error;
    if (professionalId && !professionalResult.data)
      return json({ error: 'Profissional não encontrado.' }, 404);
    if (serviceId && !serviceResult.data)
      return json({ error: 'Serviço não encontrado.' }, 404);

    const [professionalAssignmentsResult, serviceAssignmentsResult] =
      selectedLocationIds.length > 0
        ? await Promise.all([
            context.admin
              .from('professional_locations')
              .select('professional_id')
              .eq('barbershop_id', context.barbershopId)
              .eq('active', true)
              .in('location_id', selectedLocationIds)
              .limit(5000),
            context.admin
              .from('location_services')
              .select('service_id')
              .eq('barbershop_id', context.barbershopId)
              .eq('active', true)
              .in('location_id', selectedLocationIds)
              .limit(5000),
          ])
        : [
            { data: [] as Array<{ professional_id: string }>, error: null },
            { data: [] as Array<{ service_id: string }>, error: null },
          ];

    if (professionalAssignmentsResult.error || serviceAssignmentsResult.error) {
      throw (
        professionalAssignmentsResult.error ?? serviceAssignmentsResult.error
      );
    }

    const assignedProfessionalIds = [
      ...new Set(
        (professionalAssignmentsResult.data ?? []).map(
          (assignment) => assignment.professional_id,
        ),
      ),
    ];
    const assignedServiceIds = [
      ...new Set(
        (serviceAssignmentsResult.data ?? []).map(
          (assignment) => assignment.service_id,
        ),
      ),
    ];

    const professionalsQuery =
      selectedLocationIds.length === 0
        ? context.admin
            .from('professionals')
            .select('id,name')
            .eq('barbershop_id', context.barbershopId)
            .eq('active', true)
            .order('name')
            .limit(200)
        : assignedProfessionalIds.length > 0
          ? context.admin
              .from('professionals')
              .select('id,name')
              .eq('barbershop_id', context.barbershopId)
              .eq('active', true)
              .in('id', assignedProfessionalIds)
              .order('name')
              .limit(200)
          : Promise.resolve({
              data: [] as Array<{ id: string; name: string }>,
              error: null,
            });

    const servicesQuery =
      selectedLocationIds.length === 0
        ? context.admin
            .from('services')
            .select('id,name')
            .eq('barbershop_id', context.barbershopId)
            .eq('is_active', true)
            .order('name')
            .limit(200)
        : assignedServiceIds.length > 0
          ? context.admin
              .from('services')
              .select('id,name')
              .eq('barbershop_id', context.barbershopId)
              .eq('is_active', true)
              .in('id', assignedServiceIds)
              .order('name')
              .limit(200)
          : Promise.resolve({
              data: [] as Array<{ id: string; name: string }>,
              error: null,
            });

    const [
      aggregateResult,
      breakdownsResult,
      professionalsResult,
      servicesResult,
      productSalesResult,
    ] = await Promise.all([
      context.admin.rpc('get_enterprise_dashboard_aggregates', {
        p_barbershop_id: context.barbershopId,
        p_location_ids: selectedLocationIds,
        p_from: from,
        p_to: to,
        p_previous_from: previous.from,
        p_previous_to: previous.to,
        p_professional_id: professionalId || null,
        p_service_id: serviceId || null,
      }),
      context.admin.rpc('get_enterprise_dashboard_location_breakdowns', {
        p_barbershop_id: context.barbershopId,
        p_location_ids: selectedLocationIds,
        p_from: from,
        p_to: to,
        p_professional_id: professionalId || null,
        p_service_id: serviceId || null,
      }),
      professionalsQuery,
      servicesQuery,
      context.admin.rpc('get_enterprise_product_sales_metrics', {
        p_barbershop_id: context.barbershopId,
        p_location_ids: selectedLocationIds,
        p_from: from,
        p_to: to,
        p_professional_id: professionalId || null,
      }),
    ]);

    if (aggregateResult.error || breakdownsResult.error) {
      throw aggregateResult.error ?? breakdownsResult.error;
    }
    if (professionalsResult.error || servicesResult.error) {
      throw professionalsResult.error ?? servicesResult.error;
    }

    const aggregate = aggregateResult.data as DashboardAggregate;
    const locationBreakdowns = (breakdownsResult.data ?? {
      services: [],
      professionals: [],
      trend: [],
    }) as LocationBreakdowns;
    const response = {
      ...aggregate,
      productSales:
        productSalesResult.error || !productSalesResult.data
          ? { available: false, totals: null, products: [] }
          : {
              available: true,
              totals: productSalesResult.data.totals ?? null,
              products: productSalesResult.data.products ?? [],
            },
      overview: {
        ...aggregate.overview,
        revenueChangePercent: percentageChange(
          Number(aggregate.overview.revenue ?? 0),
          Number(aggregate.previousOverview.revenue ?? 0),
        ),
        appointmentChangePercent: percentageChange(
          Number(aggregate.overview.appointments ?? 0),
          Number(aggregate.previousOverview.appointments ?? 0),
        ),
        cancellationRate:
          aggregate.overview.appointments > 0
            ? Math.round(
                (aggregate.overview.cancelledAppointments /
                  aggregate.overview.appointments) *
                  1000,
              ) / 10
            : 0,
        noShowRate:
          aggregate.overview.appointments > 0
            ? Math.round(
                (aggregate.overview.noShows / aggregate.overview.appointments) *
                  1000,
              ) / 10
            : 0,
      },
      previousOverview: aggregate.previousOverview,
      monthlyTrend: groupTrend(aggregate.trend, 7),
      annualTrend: groupTrend(aggregate.trend, 4),
      locationBreakdowns,
      alerts: buildAlerts(aggregate),
      filters: {
        from,
        to,
        previousFrom: previous.from,
        previousTo: previous.to,
        locationIds: selectedLocationIds,
        professionalId,
        serviceId,
      },
      options: {
        locations,
        professionals: professionalsResult.data ?? [],
        services: servicesResult.data ?? [],
      },
    };

    return json(response);
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    const message = error instanceof Error ? error.message : '';
    if (
      message.includes('ENTERPRISE_DASHBOARD_INVALID') ||
      message.includes('ENTERPRISE_DASHBOARD_LOCATION_SCOPE')
    ) {
      return json(
        { error: 'Os filtros enviados não são válidos para esta organização.' },
        400,
      );
    }
    console.error('[ENTERPRISE_DASHBOARD_API_ERROR]', error);
    return json(
      { error: 'Não foi possível carregar o dashboard Enterprise.' },
      500,
    );
  }
}

export const GET = withApiObservability(
  '/api/enterprise/dashboard',
  GET__unobserved,
);
