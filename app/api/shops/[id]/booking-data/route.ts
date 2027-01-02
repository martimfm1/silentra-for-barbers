import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  getEnterpriseBookingRequestOrigin,
  verifyEnterpriseBookingSessionToken,
} from '@/lib/bookings/enterprise-integration-session';
import { isValidDate, UUID_PATTERN } from '@/lib/validation';
import { isBeforeMinimumBookingNotice } from '@/lib/bookings/minimum-notice';
import { getReservedAppointmentMinutes } from '@/lib/bookings/appointment-capacity';
import {
  getZonedDateTimeParts,
  getZonedDayRange,
  getZonedNow,
  getZonedWeekday,
  toZonedDateTimeUtc,
} from '@/lib/bookings/time-zone';
import {
  appointmentsShareProfessionalCapacity,
  getDailySchedule,
  isSlotWithinDailySchedule,
  normalizeWeeklySchedule,
  timeToMinutes as scheduleTimeToMinutes,
} from '@/lib/scheduling/weekly-schedule';

type AppointmentRow = {
  location_id?: string | null;
  date_hour: string | null;
  duration_minutes: number | null;
  buffer_minutes: number | null;
  professional_id: string | null;
  status: string | null;
  payment_status?: string | null;
  payment_expires_at?: string | null;
  payment_reported_at?: string | null;
  services?:
    | { duration?: number | null; buffer_minutes?: number | null }
    | { duration?: number | null; buffer_minutes?: number | null }[]
    | null;
};
type ScheduleBlockRow = {
  id: string;
  location_id?: string | null;
  professional_id: string | null;
  date: string | null;
  start_time: string | null;
  end_time: string | null;
  reason: string | null;
};
function timeToMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours * 60 + minutes;
}
function minutesToTime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}
function addDaysToDate(dateValue: string, days: number): string {
  const date = new Date(`${dateValue}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-');
}
function getLocalDayIntersection(
  intervalStartMs: number,
  intervalEndMs: number,
  date: string,
  timeZone: string,
): { start: number; end: number } | null {
  const day = getZonedDayRange(date, timeZone);
  const dayStartMs = new Date(day.start).getTime();
  const dayEndMs = new Date(day.end).getTime();
  const startMs = Math.max(intervalStartMs, dayStartMs);
  const endMs = Math.min(intervalEndMs, dayEndMs);
  if (
    !Number.isFinite(startMs) ||
    !Number.isFinite(endMs) ||
    endMs <= startMs
  ) {
    return null;
  }

  const start = getZonedDateTimeParts(
    new Date(startMs).toISOString(),
    timeZone,
  );
  const end = getZonedDateTimeParts(new Date(endMs).toISOString(), timeZone);
  if (!start || !end) return null;

  const startMinutes =
    start.date < date ? 0 : start.date > date ? 1440 : start.minutes;
  const endMinutes = end.date > date ? 1440 : end.date < date ? 0 : end.minutes;
  return endMinutes > startMinutes
    ? { start: startMinutes, end: endMinutes }
    : null;
}

function overlaps(
  start: number,
  end: number,
  otherStart: number,
  otherEnd: number,
): boolean {
  return start < otherEnd && end > otherStart;
}
async function GET__unobserved(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: shopId } = await params;
    const { searchParams } = new URL(request.url);
    const date = searchParams.get('date');
    const serviceId = searchParams.get('serviceId');
    const requestedServiceIds = [
      ...new Set(
        (searchParams.get('serviceIds') ?? serviceId ?? '')
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean),
      ),
    ];
    let requestedServiceQuantities: Record<string, number> = {};
    const rawServiceQuantities = searchParams.get('serviceQuantities');
    if (rawServiceQuantities) {
      try {
        const parsed = JSON.parse(rawServiceQuantities);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid');
        requestedServiceQuantities = parsed as Record<string, number>;
      } catch {
        return NextResponse.json({ error: 'As quantidades dos serviços são inválidas.' }, { status: 400 });
      }
    }
    for (const id of requestedServiceIds) {
      const quantity = requestedServiceQuantities[id] ?? 1;
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 5)
        return NextResponse.json({ error: 'Cada serviço pode ter entre 1 e 5 unidades.' }, { status: 400 });
      requestedServiceQuantities[id] = quantity;
    }
    const requestedServiceQuantityTotal = Object.values(requestedServiceQuantities).reduce((sum, quantity) => sum + quantity, 0);
    if (
      Object.keys(requestedServiceQuantities).some((id) => !requestedServiceIds.includes(id)) ||
      (requestedServiceIds.length > 0 && (requestedServiceQuantityTotal < 1 || requestedServiceQuantityTotal > 10))
    ) return NextResponse.json({ error: 'Podes incluir até 10 unidades por marcação.' }, { status: 400 });
    const requestedProfessionalId = searchParams.get('professionalId');
    const requestedLocationId = searchParams.get('locationId');
    const integrationKey = searchParams.get('integrationKey');
    if (!UUID_PATTERN.test(shopId) || !date || !isValidDate(date))
      return NextResponse.json(
        { error: 'Indica uma data válida.' },
        { status: 400 },
      );
    if (
      requestedServiceIds.length > 10 ||
      requestedServiceIds.some((id) => !UUID_PATTERN.test(id))
    )
      return NextResponse.json(
        { error: 'Seleciona até 10 serviços válidos.' },
        { status: 400 },
      );
    if (requestedProfessionalId && !UUID_PATTERN.test(requestedProfessionalId))
      return NextResponse.json(
        { error: 'Profissional inválido.' },
        { status: 400 },
      );
    if (
      requestedLocationId !== null &&
      requestedLocationId !== '' &&
      !UUID_PATTERN.test(requestedLocationId)
    )
      return NextResponse.json(
        { error: 'Localização inválida.' },
        { status: 400 },
      );
    if (integrationKey !== null && !UUID_PATTERN.test(integrationKey))
      return NextResponse.json(
        { error: 'Integração inválida.' },
        { status: 400 },
      );
    const availabilityOverview =
      searchParams.get('availabilityOverview') === '1';
    const availabilityEndDate = availabilityOverview
      ? addDaysToDate(date, 41)
      : date;

    const admin = createAdminClient();
    const { data: shopRecord, error: shopError } = await admin
      .from('shops')
      .select(
        `id, barbershop_id, barbershops (opening_time, closing_time, lunch_start, lunch_end, closed_days, weekly_schedule, minimum_booking_notice_minutes, address, phone, mbway_enabled, mbway_phone)`,
      )
      .eq('id', shopId)
      .single();
    if (shopError || !shopRecord) {
      console.error('[SHOP_FETCH_ERROR]', shopError?.code ?? 'NOT_FOUND');
      return NextResponse.json(
        { error: 'Barbearia não encontrada.' },
        { status: 404 },
      );
    }

    const barbershopId = shopRecord.barbershop_id;
    const relation = Array.isArray(shopRecord.barbershops)
      ? shopRecord.barbershops[0]
      : shopRecord.barbershops;
    if (!barbershopId || !relation)
      return NextResponse.json(
        { error: 'Configuração da barbearia indisponível.' },
        { status: 503 },
      );

    let integrationLocationIds: string[] | null = null;
    if (integrationKey !== null) {
      const { data: integration, error: integrationError } = await admin
        .from('booking_integrations')
        .select('id,location_ids,allowed_origins')
        .eq('public_key', integrationKey)
        .eq('shop_id', shopId)
        .eq('barbershop_id', barbershopId)
        .eq('active', true)
        .maybeSingle();
      if (integrationError || !integration)
        return NextResponse.json(
          { error: 'Integração indisponível.' },
          { status: 404 },
        );
      const { data: effectivePlan, error: planError } = await admin.rpc(
        'get_effective_billing_plan_for_barbershop',
        { p_barbershop_id: barbershopId },
      );
      if (planError || effectivePlan !== 'enterprise')
        return NextResponse.json(
          {
            success: false,
            code: 'ENTERPRISE_PLAN_REQUIRED',
            error: 'Esta integração requer um plano Enterprise ativo.',
          },
          { status: 403 },
        );
      if (
        !verifyEnterpriseBookingSessionToken({
          token: request.headers.get('x-silentra-embed-session'),
          integrationId: integration.id,
          shopId,
          allowedOrigins: integration.allowed_origins,
          requestOrigin: getEnterpriseBookingRequestOrigin(request),
          expectedRequestOrigin: new URL(request.url).origin,
        })
      )
        return NextResponse.json(
          {
            code: 'EMBED_SESSION_INVALID',
            error: 'A sessão desta integração expirou. Atualiza a página.',
          },
          { status: 403 },
        );
      integrationLocationIds = Array.isArray(integration.location_ids)
        ? integration.location_ids
        : [];
    }

    const { data: allLocations, error: locationsError } = await (admin as any)
      .from('locations')
      .select(
        'id,name,slug,address,phone,timezone,weekly_schedule,opening_time,closing_time,lunch_start,lunch_end,closed_days,minimum_booking_notice_minutes,mbway_enabled,mbway_phone,is_default,public_visibility,booking_enabled,active',
      )
      .eq('parent_barbershop_id', barbershopId)
      .order('name', { ascending: true });
    const activeLocations = (allLocations ?? []).filter(
      (location: any) =>
        location.active === true &&
        (integrationLocationIds === null ||
          integrationLocationIds.length === 0 ||
          integrationLocationIds.includes(location.id)),
    );
    if (locationsError) {
      console.error(
        '[BOOKING_LOCATIONS_ERROR]',
        locationsError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível carregar as localizações.' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    const publicLocations = (activeLocations ?? []).filter(
      (location: any) =>
        location.public_visibility !== false &&
        location.booking_enabled !== false,
    );
    let selectedLocation: any = null;
    if (requestedLocationId) {
      selectedLocation =
        (activeLocations ?? []).find(
          (location: any) => location.id === requestedLocationId,
        ) ?? null;
      if (
        !selectedLocation ||
        selectedLocation.booking_enabled === false ||
        selectedLocation.public_visibility === false
      )
        return NextResponse.json(
          { error: 'A localização selecionada não está disponível.' },
          { status: 404, headers: { 'Cache-Control': 'no-store' } },
        );
    } else if (
      (activeLocations ?? []).length === 1 &&
      activeLocations![0].booking_enabled !== false
    ) {
      selectedLocation = activeLocations![0];
    } else if (publicLocations.length === 1) {
      selectedLocation = publicLocations[0];
    } else if (publicLocations.length > 1) {
      const { data: earlyPlan } = await admin.rpc(
        'get_effective_billing_plan_for_barbershop',
        { p_barbershop_id: barbershopId },
      );
      return NextResponse.json(
        {
          plan: ['free', 'pro', 'team', 'enterprise'].includes(
            String(earlyPlan ?? '').toLowerCase(),
          )
            ? String(earlyPlan).toLowerCase()
            : 'free',
          locations: publicLocations.map((location: any) => ({
            id: location.id,
            name: location.name,
            address: location.address,
            slug: location.slug,
            timezone: location.timezone,
          })),
          selectedLocationId: null,
          requiresLocationSelection: true,
          services: [],
          professionals: [],
          availableSlots: [],
          professionalAvailability: {},
          isClosed: false,
          closedDay: false,
          blockedIntervals: [],
          manualPrepayment: {
            enabled: false,
            mbwayPhone: '',
            whatsappPhone: '',
          },
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    } else if ((activeLocations ?? []).length > 0) {
      return NextResponse.json(
        { error: 'Não existem localizações disponíveis para marcações.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const timeZone = selectedLocation?.timezone || 'Europe/Lisbon';
    const drawerLocations =
      selectedLocation &&
      !publicLocations.some(
        (location: any) => location.id === selectedLocation.id,
      )
        ? [...publicLocations, selectedLocation]
        : publicLocations;
    const requestedDayRange = getZonedDayRange(date, timeZone);
    const appointmentsEndRange = getZonedDayRange(
      addDaysToDate(availabilityEndDate, 1),
      timeZone,
    );
    // A professional may be working in a different timezone at another branch.
    // Read a 24-hour margin and intersect appointments with each local day below.
    const appointmentsStart = new Date(
      new Date(requestedDayRange.start).getTime() - 36 * 60 * 60 * 1000,
    ).toISOString();
    const appointmentsEnd = new Date(
      new Date(appointmentsEndRange.start).getTime() + 36 * 60 * 60 * 1000,
    ).toISOString();
    const blocksStartDate = addDaysToDate(date, -2);
    const blocksEndDate = addDaysToDate(availabilityEndDate, 2);
    const [
      planResult,
      servicesResult,
      professionalsResult,
      blocksResult,
      appointmentsResult,
    ] = await Promise.all([
      admin.rpc('get_effective_billing_plan_for_barbershop', {
        p_barbershop_id: barbershopId,
      }),
      admin
        .from('services')
        .select('*')
        .eq('barbershop_id', barbershopId)
        .eq('is_active', true),
      admin
        .from('professionals')
        .select(
          'id, name, avatar_url, active, weekly_schedule, buffer_minutes, accepts_multiple_services',
        )
        .eq('barbershop_id', barbershopId)
        .eq('active', true)
        .order('name', { ascending: true }),
      availabilityOverview
        ? admin
            .from('schedule_blocks')
            .select(
              'id, location_id, professional_id, date, start_time, end_time, reason',
            )
            .eq('barbershop_id', barbershopId)
            .gte('date', blocksStartDate)
            .lte('date', blocksEndDate)
            .order('start_time', { ascending: true })
        : admin
            .from('schedule_blocks')
            .select(
              'id, location_id, professional_id, date, start_time, end_time, reason',
            )
            .eq('barbershop_id', barbershopId)
            .gte('date', blocksStartDate)
            .lte('date', blocksEndDate)
            .order('start_time', { ascending: true }),
      availabilityOverview
        ? admin
            .from('appointments')
            .select(
              'location_id, date_hour, duration_minutes, buffer_minutes, professional_id, status, payment_status, payment_expires_at, payment_reported_at, services(duration,buffer_minutes)',
            )
            .eq('barbershop_id', barbershopId)
            .gte('date_hour', appointmentsStart)
            .lt('date_hour', appointmentsEnd)
            .in('status', ['pending', 'scheduled'])
        : admin
            .from('appointments')
            .select(
              'location_id, date_hour, duration_minutes, buffer_minutes, professional_id, status, payment_status, payment_expires_at, services(duration,buffer_minutes)',
            )
            .eq('barbershop_id', barbershopId)
            .gte('date_hour', appointmentsStart)
            .lt('date_hour', appointmentsEnd)
            .in('status', ['pending', 'scheduled']),
    ]);
    const effectivePlan = planResult.data;
    const resolvedPlan = ['free', 'pro', 'team', 'enterprise'].includes(
      String(effectivePlan ?? '').toLowerCase(),
    )
      ? (String(effectivePlan).toLowerCase() as 'free' | 'pro' | 'team' | 'enterprise')
      : 'free';
    const { data: blockRows, error: blocksError } = blocksResult;
    const { data: appointments, error: appointmentsError } = appointmentsResult;

    const {
      data: professionalServiceAssignments,
      error: professionalServiceAssignmentsError,
    } = await admin
      .from('professional_service_assignments')
      .select('professional_id, service_id')
      .eq('barbershop_id', barbershopId);
    if (professionalServiceAssignmentsError) {
      console.error(
        '[BOOKING_PROFESSIONAL_SERVICE_ASSIGNMENTS_ERROR]',
        professionalServiceAssignmentsError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível validar os serviços de cada profissional.' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    const assignmentsByProfessional = new Map<string, Set<string>>();
    for (const assignment of professionalServiceAssignments ?? []) {
      const assignedServices =
        assignmentsByProfessional.get(assignment.professional_id) ??
        new Set<string>();
      assignedServices.add(assignment.service_id);
      assignmentsByProfessional.set(
        assignment.professional_id,
        assignedServices,
      );
    }
    const canProfessionalPerformService = (
      professionalId: string,
      serviceId: string,
    ) => {
      const assignedServices = assignmentsByProfessional.get(professionalId);
      return (
        !assignedServices ||
        assignedServices.size === 0 ||
        assignedServices.has(serviceId)
      );
    };

    const [
      locationServiceIds,
      locationProfessionalIds,
      bookingSettings,
      bookingServices,
      bookingProfessionals,
    ] = selectedLocation
      ? await Promise.all([
          admin
            .from('location_services')
            .select('service_id')
            .eq('barbershop_id', barbershopId)
            .eq('location_id', selectedLocation.id)
            .eq('active', true),
          admin
            .from('professional_locations')
            .select('professional_id')
            .eq('barbershop_id', barbershopId)
            .eq('location_id', selectedLocation.id)
            .eq('active', true),
          admin
            .from('location_booking_settings')
            .select('restrict_services,restrict_professionals')
            .eq('barbershop_id', barbershopId)
            .eq('location_id', selectedLocation.id)
            .maybeSingle(),
          admin
            .from('location_booking_services')
            .select('service_id')
            .eq('barbershop_id', barbershopId)
            .eq('location_id', selectedLocation.id),
          admin
            .from('location_booking_professionals')
            .select('professional_id')
            .eq('barbershop_id', barbershopId)
            .eq('location_id', selectedLocation.id),
        ])
      : [null, null, null, null, null];
    if (
      locationServiceIds?.error ||
      locationProfessionalIds?.error ||
      bookingSettings?.error ||
      bookingServices?.error ||
      bookingProfessionals?.error
    ) {
      console.error('[BOOKING_LOCATION_ASSIGNMENTS_ERROR]', {
        services: locationServiceIds?.error?.code ?? null,
        professionals: locationProfessionalIds?.error?.code ?? null,
        settings: bookingSettings?.error?.code ?? null,
        restrictedServices: bookingServices?.error?.code ?? null,
        restrictedProfessionals: bookingProfessionals?.error?.code ?? null,
      });
      return NextResponse.json(
        {
          error:
            'Não foi possível carregar os serviços e profissionais desta localização.',
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    let assignedServiceIds: Set<string> | null = locationServiceIds
      ? new Set(
          (locationServiceIds.data ?? []).map(
            (assignment: any) => assignment.service_id,
          ),
        )
      : null;
    let assignedProfessionalIds: Set<string> | null = locationProfessionalIds
      ? new Set(
          (locationProfessionalIds.data ?? []).map(
            (assignment: any) => assignment.professional_id,
          ),
        )
      : null;
    // Empty base assignment tables mean "no location-level restriction".
    // Explicit empty restrictions are represented by restrict_services /
    // restrict_professionals and the corresponding location_booking_* tables.
    if (assignedServiceIds?.size === 0) assignedServiceIds = null;
    if (assignedProfessionalIds?.size === 0) assignedProfessionalIds = null;
    if (bookingSettings?.data?.restrict_services) {
      const restricted = new Set(
        (bookingServices?.data ?? []).map(
          (assignment: any) => assignment.service_id,
        ),
      );
      assignedServiceIds = assignedServiceIds
        ? new Set([...assignedServiceIds].filter((id) => restricted.has(id)))
        : restricted;
    }
    if (bookingSettings?.data?.restrict_professionals) {
      const restricted = new Set(
        (bookingProfessionals?.data ?? []).map(
          (assignment: any) => assignment.professional_id,
        ),
      );
      assignedProfessionalIds = assignedProfessionalIds
        ? new Set(
            [...assignedProfessionalIds].filter((id) => restricted.has(id)),
          )
        : restricted;
    }
    const bookingRelation = selectedLocation
      ? {
          ...relation,
          address: selectedLocation.address ?? relation.address,
          phone: selectedLocation.phone ?? relation.phone,
          weekly_schedule:
            selectedLocation.weekly_schedule ?? relation.weekly_schedule,
          opening_time: selectedLocation.opening_time ?? relation.opening_time,
          closing_time: selectedLocation.closing_time ?? relation.closing_time,
          lunch_start: selectedLocation.lunch_start ?? relation.lunch_start,
          lunch_end: selectedLocation.lunch_end ?? relation.lunch_end,
          closed_days: selectedLocation.closed_days ?? relation.closed_days,
          minimum_booking_notice_minutes:
            selectedLocation.minimum_booking_notice_minutes ??
            relation.minimum_booking_notice_minutes,
          mbway_enabled:
            selectedLocation.mbway_enabled ?? relation.mbway_enabled,
          mbway_phone: selectedLocation.mbway_phone ?? relation.mbway_phone,
        }
      : relation;
    const mbwayPhone = String(bookingRelation.mbway_phone ?? '').trim();
    const whatsappPhone = String(bookingRelation.phone ?? '').trim();
    const manualPrepaymentEnabled =
      bookingRelation.mbway_enabled === true &&
      ['pro', 'team', 'enterprise'].includes(
        String(effectivePlan ?? '').toLowerCase(),
      ) &&
      mbwayPhone.replace(/\D/g, '').length >= 9 &&
      whatsappPhone.replace(/\D/g, '').length >= 9;
    const manualPrepayment = {
      enabled: manualPrepaymentEnabled,
      // Payment destination numbers are returned only while the feature is
      // configured and available on this shop's current plan.
      mbwayPhone: manualPrepaymentEnabled ? mbwayPhone : '',
      whatsappPhone: manualPrepaymentEnabled ? whatsappPhone : '',
    };
    const shopSchedule = normalizeWeeklySchedule(
      bookingRelation.weekly_schedule,
      bookingRelation,
    );
    const minimumNoticeMinutes = Math.max(
      0,
      Math.min(
        43200,
        Number(bookingRelation.minimum_booking_notice_minutes ?? 0),
      ),
    );
    const selectedWeekday =
      getZonedWeekday(date, timeZone) ?? new Date(`${date}T12:00:00`).getDay();
    const shopDaySchedule = getDailySchedule(shopSchedule, selectedWeekday);

    if (servicesResult.error) {
      console.error(
        '[BOOKING_SERVICES_ERROR]',
        servicesResult.error.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível carregar os serviços.' },
        { status: 503 },
      );
    }
    let servicesData: any[] = servicesResult.data ?? [];
    if (servicesData.length === 0) {
      const legacy = await admin
        .from('services')
        .select('*')
        .eq('shop_id', shopId)
        .eq('is_active', true);
      if (legacy.error && legacy.error.code !== '42703')
        return NextResponse.json(
          { error: 'Não foi possível carregar os serviços.' },
          { status: 503 },
        );
      servicesData = legacy.data ?? [];
    }
    if (assignedServiceIds) {
      servicesData = servicesData.filter((service: any) =>
        assignedServiceIds.has(service.id),
      );
    }
    if (requestedProfessionalId) {
      servicesData = servicesData.filter((service: any) =>
        canProfessionalPerformService(requestedProfessionalId, service.id),
      );
    }
    if (
      requestedProfessionalId &&
      requestedServiceIds.some(
        (id) => !canProfessionalPerformService(requestedProfessionalId, id),
      )
    ) {
      return NextResponse.json(
        { error: 'Este barbeiro não executa o serviço selecionado.' },
        { status: 409, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (professionalsResult.error) {
      console.error(
        '[BOOKING_PROFESSIONALS_ERROR]',
        professionalsResult.error.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível carregar os barbeiros.' },
        { status: 503 },
      );
    }
    const professionalsData: any[] = (professionalsResult.data ?? []).filter(
      (professional: any) =>
        (!assignedProfessionalIds ||
          assignedProfessionalIds.has(professional.id)) &&
        (requestedServiceIds.length === 0 ||
          requestedServiceIds.every((id) =>
            canProfessionalPerformService(professional.id, id),
          )),
    );
    const selectedProfessionalBuffer = requestedProfessionalId
      ? professionalsData.find(
          (professional: any) => professional.id === requestedProfessionalId,
        )?.buffer_minutes
      : null;
    const services = servicesData.map((service: any) => ({
      id: service.id,
      barbershopId: service.barbershop_id || service.shop_id || shopId,
      name: service.name || service.title || 'Serviço',
      price: Number(service.price || service.cost || 0),
      durationMinutes: Math.max(
        1,
        Number(service.duration || service.duration_minutes || 30),
      ),
      bufferMinutes: Math.max(
        0,
        Math.min(120, Number(service.buffer_minutes ?? 0)),
      ),
      prepaymentEnabled: service.prepayment_enabled === true,
      prepaymentScope: service.prepayment_scope ?? 'all',
      prepaymentAmountType: service.prepayment_amount_type ?? 'full',
      prepaymentAmount: Number(service.prepayment_amount ?? 0),
    }));

    const { data: bundleRows, error: bundleError } = await admin
      .from('service_bundles')
      .select('id,name,service_ids,price,is_active')
      .eq('barbershop_id', barbershopId)
      .eq('is_active', true);
    // Keep existing public booking pages available during a staggered deploy:
    // the Supabase migration may land moments after the application release.
    if (bundleError && !['42P01', 'PGRST205'].includes(bundleError.code ?? '')) {
      throw bundleError;
    }
    const activeBundleRows = bundleError ? [] : bundleRows ?? [];
    const activeServicePrices = new Map<string, number>(
      services.map((service: any) => [String(service.id), Number(service.price ?? 0)] as [string, number]),
    );
    const bundles = activeBundleRows
      .filter((bundle: any) => {
        const ids: string[] = bundle.service_ids ?? [];
        if (ids.length < 2 || !ids.every((id) => activeServicePrices.has(id))) return false;
        const regularTotal = ids.reduce((sum, id) => sum + (activeServicePrices.get(id) ?? 0), 0);
        return Number(bundle.price ?? 0) < regularTotal;
      })
      .map((bundle: any) => ({
        id: bundle.id,
        name: bundle.name,
        serviceIds: bundle.service_ids ?? [],
        price: Number(bundle.price ?? 0),
        isActive: bundle.is_active === true,
      }));

    // Read only professional columns that exist in the tenant-scoped schema.
    // The nullable buffer override inherits the selected service when absent.
    const professionals = professionalsData.map((professional: any) => ({
      id: professional.id,
      name: professional.name || 'Barbeiro',
      avatar_url: professional.avatar_url ?? null,
      role: 'Barbeiro Profissional',
      weekly_schedule: professional.weekly_schedule
        ? normalizeWeeklySchedule(professional.weekly_schedule)
        : shopSchedule,
      acceptsMultipleServices: professional.accepts_multiple_services !== false,
      bufferMinutes:
        professional.buffer_minutes == null
          ? null
          : Math.max(0, Math.min(120, Number(professional.buffer_minutes))),
    }));
    const professionalSchedules = new Map<
      string,
      ReturnType<typeof normalizeWeeklySchedule>
    >();
    for (const professional of professionalsData) {
      professionalSchedules.set(
        professional.id,
        professional.weekly_schedule
          ? normalizeWeeklySchedule(professional.weekly_schedule)
          : shopSchedule,
      );
    }
    if (
      requestedProfessionalId &&
      !professionals.some(
        (professional) => professional.id === requestedProfessionalId,
      )
    )
      return NextResponse.json(
        { error: 'O profissional selecionado não pertence a esta barbearia.' },
        { status: 400 },
      );

    if (blocksError && blocksError.code !== '42P01') {
      console.error('[BOOKING_BLOCKS_ERROR]', blocksError.code ?? 'UNKNOWN');
      return NextResponse.json(
        { error: 'Não foi possível carregar os horários bloqueados.' },
        { status: 503 },
      );
    }
    if (appointmentsError) {
      console.error(
        '[BOOKING_APPOINTMENTS_ERROR]',
        appointmentsError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível confirmar a agenda.' },
        { status: 503 },
      );
    }

    const now = new Date();
    const zonedNow = getZonedNow(timeZone, now);
    const todayPortugal = zonedNow.date;
    const timePortugal = zonedNow.time;
    const isToday = date === todayPortugal;
    const currentMinutesNow = timeToMinutes(timePortugal);
    const selectedServiceItems = requestedServiceIds.length
      ? requestedServiceIds
          .map((id) => services.find((item) => item.id === id))
          .filter((item) => Boolean(item))
      : [
          serviceId
            ? services.find((item) => item.id === serviceId)
            : services[0],
        ].filter((item) => Boolean(item));
    if (
      requestedServiceIds.length &&
      selectedServiceItems.length !== requestedServiceIds.length
    )
      return NextResponse.json(
        {
          error:
            'Um ou mais serviços já não estão disponíveis nesta localização.',
        },
        { status: 409, headers: { 'Cache-Control': 'no-store' } },
      );
    const selectedProfessionalForServices = requestedProfessionalId
      ? professionalsData.find(
          (item: any) => item.id === requestedProfessionalId,
        )
      : null;
    if (
      selectedProfessionalForServices?.accepts_multiple_services === false &&
      selectedServiceItems.length > 1
    )
      return NextResponse.json(
        {
          error:
            'Este profissional só aceita um serviço por marcação. Seleciona apenas um serviço.',
        },
        { status: 409, headers: { 'Cache-Control': 'no-store' } },
      );
    const serviceDuration = selectedServiceItems.reduce(
      (total, item) =>
        total + Math.max(Number(item?.durationMinutes ?? 30), 1) * (requestedServiceQuantities[item!.id] ?? 1),
      0,
    );
    if (serviceDuration > 1440)
      return NextResponse.json({ error: 'A duração total da marcação não pode ultrapassar 24 horas.' }, { status: 400 });
    const serviceBuffer =
      selectedProfessionalBuffer == null
        ? Math.min(
            120,
            selectedServiceItems.reduce(
              (total, item) =>
                total + Math.max(0, Number(item?.bufferMinutes ?? 0)) * (requestedServiceQuantities[item!.id] ?? 1),
              0,
            ),
          )
        : Math.max(0, Math.min(120, Number(selectedProfessionalBuffer)));
    const reservedDurationForProfessional = (professionalId: string) => {
      const professional = professionalsData.find(
        (item: any) => item.id === professionalId,
      );
      const effectiveBuffer =
        professional?.buffer_minutes == null
          ? serviceBuffer
          : Math.min(
              Math.max(Math.round(Number(professional.buffer_minutes) || 0), 0),
              120,
            );
      return serviceDuration + effectiveBuffer;
    };
    const activeAppointments = (
      (appointments ?? []) as AppointmentRow[]
    ).filter(
      (appointment) =>
        !(
          appointment.payment_status === 'awaiting_review' &&
          appointment.payment_expires_at &&
          !appointment.payment_reported_at &&
          new Date(appointment.payment_expires_at).getTime() <= Date.now()
        ),
    );
    const locationTimeZoneById = new Map<string, string>(
      (allLocations ?? []).map((location: any): [string, string] => [
        String(location.id),
        typeof location.timezone === 'string' && location.timezone
          ? location.timezone
          : 'Europe/Lisbon',
      ]),
    );
    const buildBlockedIntervalsForDate = (targetDate: string) =>
      ((blockRows ?? []) as ScheduleBlockRow[]).flatMap((block) => {
        if (!block.date) return [];
        const blockDate = block.date;
        const blockTimeZone: string = block.location_id
          ? (locationTimeZoneById.get(block.location_id) ?? 'Europe/Lisbon')
          : 'Europe/Lisbon';
        const allDay = !block.start_time || !block.end_time;
        const blockStart = toZonedDateTimeUtc(
          blockDate,
          allDay ? '00:00' : block.start_time!.slice(0, 5),
          blockTimeZone,
        );
        const blockEnd = allDay
          ? toZonedDateTimeUtc(
              addDaysToDate(blockDate, 1),
              '00:00',
              blockTimeZone,
            )
          : toZonedDateTimeUtc(
              blockDate,
              block.end_time!.slice(0, 5),
              blockTimeZone,
            );
        if (!blockStart || !blockEnd) return [];
        const interval = getLocalDayIntersection(
          blockStart.getTime(),
          blockEnd.getTime(),
          targetDate,
          timeZone,
        );
        if (!interval) return [];
        return [
          {
            id: block.id,
            locationId: block.location_id ?? null,
            professionalId: block.professional_id,
            start: interval.start,
            end: interval.end,
            startTime: minutesToTime(interval.start),
            endTime: minutesToTime(interval.end),
            reason: block.reason?.trim() || 'Horário bloqueado',
            allDay: interval.start === 0 && interval.end === 1440,
          },
        ];
      });
    const blockedIntervals = buildBlockedIntervalsForDate(date);
    const appointmentIntervals = activeAppointments.flatMap((appointment) => {
      if (!appointment.date_hour) return [];
      const startMs = new Date(appointment.date_hour).getTime();
      if (!Number.isFinite(startMs)) return [];
      const endMs =
        startMs + getReservedAppointmentMinutes(appointment) * 60_000;
      const interval = getLocalDayIntersection(startMs, endMs, date, timeZone);
      if (!interval) return [];
      return [
        {
          ...interval,
          professionalId: appointment.professional_id,
          locationId: appointment.location_id ?? null,
        },
      ];
    });
    const isBlockedForProfessional = (
      slotStart: number,
      slotEnd: number,
      professionalId: string | null,
    ) =>
      blockedIntervals.some((block) => {
        const isGlobalBlock = block.professionalId === null;
        const isSameLocation =
          !selectedLocation ||
          !block.locationId ||
          block.locationId === selectedLocation.id;
        const isSameProfessional = block.professionalId === professionalId;
        if (!isSameLocation && !isSameProfessional && !isGlobalBlock)
          return false;
        if (block.professionalId && !isSameProfessional) return false;
        if (block.allDay) return true;
        return overlaps(slotStart, slotEnd, block.start, block.end);
      });
    const isBookedForProfessional = (
      slotStart: number,
      slotEnd: number,
      professionalId: string | null,
    ) =>
      appointmentIntervals.some((appointment) => {
        if (
          selectedLocation &&
          appointment.locationId &&
          appointment.locationId !== selectedLocation.id &&
          appointment.professionalId !== null &&
          appointment.professionalId !== professionalId
        )
          return false;
        if (professionalId)
          return (
            // Legacy/unassigned bookings reserve the time for every barber.
            // This mirrors create_booking_atomic, which treats NULL professional
            // assignments as conflicts for any requested professional.
            appointmentsShareProfessionalCapacity(
              professionalId,
              appointment.professionalId,
            ) &&
            overlaps(slotStart, slotEnd, appointment.start, appointment.end)
          );
        return (
          appointment.professionalId === null &&
          overlaps(slotStart, slotEnd, appointment.start, appointment.end)
        );
      });
    const canProfessionalTakeSlot = (
      slotStart: number,
      slotEnd: number,
      professionalId: string,
    ) =>
      !isBlockedForProfessional(slotStart, slotEnd, professionalId) &&
      !isBookedForProfessional(slotStart, slotEnd, professionalId);
    const professionalAvailability: Record<string, string[]> =
      Object.fromEntries(
        professionals.map((professional) => [professional.id, []]),
      );

    for (const professional of professionals) {
      const reservedDuration = reservedDurationForProfessional(professional.id);
      const schedule =
        professionalSchedules.get(professional.id) ?? shopSchedule;
      const daySchedule = getDailySchedule(schedule, selectedWeekday);
      if (daySchedule.day_off) continue;

      for (const period of daySchedule.work_intervals) {
        const periodStart = scheduleTimeToMinutes(period.start);
        const periodEnd = scheduleTimeToMinutes(period.end);
        for (
          let slotStart = periodStart;
          slotStart + reservedDuration <= periodEnd;
          slotStart += 30
        ) {
          const slotEnd = slotStart + reservedDuration;
          if (
            (isToday && slotStart <= currentMinutesNow) ||
            isBeforeMinimumBookingNotice(
              date,
              minutesToTime(slotStart),
              minimumNoticeMinutes,
              now,
              timeZone,
            ) ||
            !isSlotWithinDailySchedule(daySchedule, slotStart, slotEnd) ||
            !canProfessionalTakeSlot(slotStart, slotEnd, professional.id)
          ) {
            continue;
          }
          professionalAvailability[professional.id].push(
            minutesToTime(slotStart),
          );
        }
      }
    }

    const selectedProfessionalDay = requestedProfessionalId
      ? getDailySchedule(
          professionalSchedules.get(requestedProfessionalId) ?? shopSchedule,
          selectedWeekday,
        )
      : null;
    const isClosedDay = requestedProfessionalId
      ? selectedProfessionalDay?.day_off === true
      : professionals.length > 0
        ? professionals.every(
            (professional) =>
              getDailySchedule(
                professionalSchedules.get(professional.id) ?? shopSchedule,
                selectedWeekday,
              ).day_off,
          )
        : shopDaySchedule.day_off;
    const availableSlots = requestedProfessionalId
      ? (professionalAvailability[requestedProfessionalId] ?? [])
      : professionals.length > 0
        ? (professionalAvailability[professionals[0].id] ?? []).filter((slot) =>
            professionals.every((professional) =>
              (professionalAvailability[professional.id] ?? []).includes(slot),
            ),
          )
        : [];
    const visibleBlockedIntervals = requestedProfessionalId
      ? blockedIntervals.filter(
          (block) =>
            (!selectedLocation ||
              !block.locationId ||
              block.locationId === selectedLocation.id ||
              block.professionalId === requestedProfessionalId) &&
            (!block.professionalId ||
              block.professionalId === requestedProfessionalId),
        )
      : blockedIntervals;
    const isClosed =
      isClosedDay || professionals.length === 0 || availableSlots.length === 0;
    const dayAvailability:
      Record<string, { available: boolean; closedDay: boolean }> | undefined =
      availabilityOverview
        ? Object.fromEntries(
            Array.from({ length: 42 }, (_, index) => {
              const availabilityDate = addDaysToDate(date, index);
              const weekday =
                getZonedWeekday(availabilityDate, timeZone) ??
                new Date(`${availabilityDate}T12:00:00`).getDay();
              const dateIsToday = availabilityDate === todayPortugal;
              const dayBlockedIntervals =
                buildBlockedIntervalsForDate(availabilityDate);
              const dayAppointmentIntervals = activeAppointments.flatMap(
                (appointment) => {
                  if (!appointment.date_hour) return [];
                  const startMs = new Date(appointment.date_hour).getTime();
                  if (!Number.isFinite(startMs)) return [];
                  const endMs =
                    startMs +
                    getReservedAppointmentMinutes(appointment) * 60_000;
                  const interval = getLocalDayIntersection(
                    startMs,
                    endMs,
                    availabilityDate,
                    timeZone,
                  );
                  if (!interval) return [];
                  return [
                    {
                      ...interval,
                      professionalId: appointment.professional_id,
                      locationId: appointment.location_id ?? null,
                    },
                  ];
                },
              );
              const dayIsBlocked = (
                slotStart: number,
                slotEnd: number,
                professionalId: string,
              ) =>
                dayBlockedIntervals.some((block) => {
                  const isGlobalBlock = block.professionalId === null;
                  const isSameLocation =
                    !selectedLocation ||
                    !block.locationId ||
                    block.locationId === selectedLocation.id;
                  const isSameProfessional =
                    block.professionalId === professionalId;
                  if (!isSameLocation && !isSameProfessional && !isGlobalBlock)
                    return false;
                  if (block.professionalId && !isSameProfessional) return false;
                  if (block.allDay) return true;
                  return overlaps(slotStart, slotEnd, block.start, block.end);
                });
              const dayIsBooked = (
                slotStart: number,
                slotEnd: number,
                professionalId: string,
              ) =>
                dayAppointmentIntervals.some(
                  (appointment) =>
                    (!selectedLocation ||
                      !appointment.locationId ||
                      appointment.locationId === selectedLocation.id ||
                      appointment.professionalId === null ||
                      appointment.professionalId === professionalId) &&
                    appointmentsShareProfessionalCapacity(
                      professionalId,
                      appointment.professionalId,
                    ) &&
                    overlaps(
                      slotStart,
                      slotEnd,
                      appointment.start,
                      appointment.end,
                    ),
                );
              const daySlotsByProfessional: Record<string, string[]> = {};
              for (const item of professionals) {
                const reservedDuration = reservedDurationForProfessional(
                  item.id,
                );
                daySlotsByProfessional[item.id] = [];
                const schedule =
                  professionalSchedules.get(item.id) ?? shopSchedule;
                const dailySchedule = getDailySchedule(schedule, weekday);
                if (dailySchedule.day_off) continue;

                for (const period of dailySchedule.work_intervals) {
                  const periodStart = scheduleTimeToMinutes(period.start);
                  const periodEnd = scheduleTimeToMinutes(period.end);
                  for (
                    let slotStart = periodStart;
                    slotStart + reservedDuration <= periodEnd;
                    slotStart += 30
                  ) {
                    const slotEnd = slotStart + reservedDuration;
                    if (
                      (dateIsToday && slotStart <= currentMinutesNow) ||
                      isBeforeMinimumBookingNotice(
                        availabilityDate,
                        minutesToTime(slotStart),
                        minimumNoticeMinutes,
                        new Date(),
                        timeZone,
                      ) ||
                      !isSlotWithinDailySchedule(
                        dailySchedule,
                        slotStart,
                        slotEnd,
                      ) ||
                      dayIsBlocked(slotStart, slotEnd, item.id) ||
                      dayIsBooked(slotStart, slotEnd, item.id)
                    )
                      continue;
                    daySlotsByProfessional[item.id].push(
                      minutesToTime(slotStart),
                    );
                  }
                }
              }
              const selectedDayIsClosed = requestedProfessionalId
                ? getDailySchedule(
                    professionalSchedules.get(requestedProfessionalId) ??
                      shopSchedule,
                    weekday,
                  ).day_off
                : professionals.length > 0
                  ? professionals.every(
                      (item) =>
                        getDailySchedule(
                          professionalSchedules.get(item.id) ?? shopSchedule,
                          weekday,
                        ).day_off,
                    )
                  : getDailySchedule(shopSchedule, weekday).day_off;
              const availableSlotsCount = requestedProfessionalId
                ? (daySlotsByProfessional[requestedProfessionalId] ?? []).length
                : daySlotsByProfessional &&
                  professionals.reduce(
                    (total, item) =>
                      total + (daySlotsByProfessional[item.id] ?? []).length,
                    0,
                  );
              return [
                availabilityDate,
                {
                  available: availableSlotsCount > 0,
                  availableSlotsCount,
                  closedDay: selectedDayIsClosed,
                },
              ] as const;
            }),
          )
        : undefined;
    return NextResponse.json(
      {
        plan: resolvedPlan,
        locations: (drawerLocations ?? []).map((location: any) => ({
          id: location.id,
          name: location.name,
          address: location.address,
          slug: location.slug,
          timezone: location.timezone,
        })),
        selectedLocationId: selectedLocation?.id ?? null,
        requiresLocationSelection: false,
        services,
        bundles,
        professionals,
        availableSlots,
        professionalAvailability,
        isClosed,
        closedDay: isClosedDay,
        blockedIntervals: visibleBlockedIntervals,
        selectedProfessionalId: requestedProfessionalId,
        manualPrepayment,
        ...(dayAvailability ? { dayAvailability } : {}),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[BOOKING_DATA_ERROR]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      {
        error: 'Não foi possível carregar a disponibilidade. Tenta novamente.',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability(
  '/api/shops/[id]/booking-data',
  GET__unobserved,
);
