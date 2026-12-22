import { createHmac } from 'node:crypto';
import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { createAdminClient } from '@/lib/supabase/admin';
import { getClientIp } from '@/lib/security/public-rate-limit';
import { readJsonObject } from '@/lib/security/request-validation';
import { getZonedWeekday, toZonedDateTimeUtc } from '@/lib/bookings/time-zone';
import { isBeforeMinimumBookingNotice } from '@/lib/bookings/minimum-notice';
import { findPublicBookingCustomer } from '@/lib/bookings/public-customer-profile';
import {
  getDailySchedule,
  isSlotWithinDailySchedule,
  normalizeWeeklySchedule,
} from '@/lib/scheduling/weekly-schedule';
import {
  isSafePublicBookingDate,
  isValidTime,
  normalizeText,
  UUID_PATTERN,
} from '@/lib/validation';
import { notifyBarbersOfNewBooking } from '@/lib/brevo/barber-booking-notification';
import { sendBrevoEmail } from '@/lib/email/brevo';
import { sendWebPushToCustomerEmail } from '@/lib/notifications/providers/push';
import { dispatchAppointmentAutomations } from '@/lib/automations/dispatch-appointment';
import {
  recordAppointmentActivity,
  recordAppointmentNotificationDelivery,
  summarizeCustomerWebPushDelivery,
  unknownCustomerWebPushDelivery,
  noRecipientCustomerWebPushDelivery,
} from '@/lib/appointments/activity';

const RATE_LIMIT = 8;
const RATE_WINDOW_SECONDS = 10 * 60;
const AGENDA_DO_VICTOR_BARBERSHOP_ID = 'f9cf1bca-22ec-4782-87ca-c338d51fc30d';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BIRTH_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

type GroupMemberInput = {
  serviceIds: unknown;
  professionalId: unknown;
  slot: unknown;
  customerName: unknown;
  customerPhone: unknown;
  customerEmail: unknown;
  customerBirthDate?: unknown;
  customerMarketingEmailConsent?: unknown;
};

function timeToMinutes(value: string) {
  const [hours, minutes] = value.slice(0, 5).split(':').map(Number);
  return hours * 60 + minutes;
}

function isValidBirthDate(value: string) {
  if (!BIRTH_DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T12:00:00`);
  return (
    !Number.isNaN(date.getTime()) &&
    date <= new Date() &&
    date.getFullYear() >= 1900
  );
}

async function enforceRateLimit(request: Request, shopId: string) {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32)
    throw new Error('Public booking rate limiter unavailable.');
  const key = createHmac('sha256', secret)
    .update(`public-group-booking:${shopId}:${getClientIp(request)}`)
    .digest('hex');
  const admin = createAdminClient();
  const { data, error } = await admin.rpc('consume_public_rate_limit', {
    p_key: key,
    p_limit: RATE_LIMIT,
    p_window_seconds: RATE_WINDOW_SECONDS,
  });
  if (error) throw new Error('Public booking rate limiter unavailable.');
  return data === true;
}

async function POST__unobserved(request: Request) {
  try {
    const parsed = await readJsonObject(request, {
      maxBytes: 24 * 1024,
      allowedKeys: [
        'shopId',
        'locationId',
        'date',
        'arrangement',
        'bookings',
        'prepayment',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const payload = parsed.value;
    const shopId = payload.shopId;
    const requestedLocationId =
      typeof payload.locationId === 'string' ? payload.locationId : null;
    const bookingDate = payload.date;
    const arrangement = payload.arrangement;
    const prepaymentRequested = payload.prepayment === true;
    const rawBookings = payload.bookings as GroupMemberInput[] | undefined;

    if (
      typeof shopId !== 'string' ||
      !UUID_PATTERN.test(shopId) ||
      (payload.locationId !== undefined &&
        payload.locationId !== null &&
        (typeof payload.locationId !== 'string' ||
          !UUID_PATTERN.test(payload.locationId))) ||
      typeof bookingDate !== 'string' ||
      !isSafePublicBookingDate(bookingDate) ||
      !['together', 'sequential'].includes(String(arrangement)) ||
      (payload.prepayment !== undefined &&
        typeof payload.prepayment !== 'boolean') ||
      !Array.isArray(rawBookings) ||
      rawBookings.length !== 2 ||
      rawBookings.some(
        (item) => !item || typeof item !== 'object' || Array.isArray(item),
      ) ||
      rawBookings.some(
        (item) => !item || typeof item !== 'object' || Array.isArray(item),
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Os dados da marcação acompanhada são inválidos.',
        },
        { status: 400 },
      );
    }

    const bookings = rawBookings.map((item) => {
      const serviceIds = Array.isArray(item.serviceIds)
        ? item.serviceIds.map((id) => (typeof id === 'string' ? id : ''))
        : [];
      const professionalId =
        typeof item.professionalId === 'string' ? item.professionalId : '';
      const slot = typeof item.slot === 'string' ? item.slot.trim() : '';
      const customerName = normalizeText(item.customerName, 120) ?? '';
      const customerPhone = normalizeText(item.customerPhone, 30) ?? '';
      const customerEmail =
        normalizeText(item.customerEmail, 254)?.toLowerCase() ?? '';
      const customerBirthDate =
        typeof item.customerBirthDate === 'string'
          ? item.customerBirthDate.trim()
          : '';
      const customerMarketingEmailConsent =
        item.customerMarketingEmailConsent === true;
      return {
        serviceIds,
        professionalId,
        slot,
        customerName,
        customerPhone,
        customerEmail,
        customerBirthDate,
        customerMarketingEmailConsent,
      };
    });

    for (let index = 0; index < bookings.length; index += 1) {
      const booking = bookings[index];
      const rawConsent = rawBookings[index]?.customerMarketingEmailConsent;
      if (rawConsent !== undefined && typeof rawConsent !== 'boolean') {
        return NextResponse.json(
          { success: false, error: 'A preferência de email é inválida.' },
          { status: 400 },
        );
      }
      if (
        booking.serviceIds.length < 1 ||
        booking.serviceIds.length > 10 ||
        booking.serviceIds.some((id) => !UUID_PATTERN.test(id)) ||
        new Set(booking.serviceIds).size !== booking.serviceIds.length ||
        !booking.professionalId ||
        !UUID_PATTERN.test(booking.professionalId) ||
        !isValidTime(booking.slot) ||
        booking.customerName.trim().length < 2 ||
        booking.customerPhone.replace(/\D/g, '').length < 7 ||
        !booking.customerEmail ||
        !EMAIL_PATTERN.test(booking.customerEmail) ||
        (booking.customerBirthDate &&
          !isValidBirthDate(booking.customerBirthDate))
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Confirma os serviços e os dados individuais de cada pessoa.',
          },
          { status: 400 },
        );
      }
    }

    if (
      arrangement === 'together' &&
      (bookings[0].slot !== bookings[1].slot ||
        bookings[0].professionalId === bookings[1].professionalId)
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Para marcações em simultâneo, escolhe a mesma hora e dois profissionais diferentes.',
        },
        { status: 400 },
      );
    }

    const idempotencyKey = request.headers.get('idempotency-key')?.trim() ?? '';
    if (!UUID_PATTERN.test(idempotencyKey)) {
      return NextResponse.json(
        {
          success: false,
          code: 'IDEMPOTENCY_KEY_REQUIRED',
          error: 'Atualiza a página e tenta novamente.',
        },
        { status: 400 },
      );
    }
    const idempotencySecret = process.env.RATE_LIMIT_SECRET;
    if (!idempotencySecret || idempotencySecret.length < 32) {
      return NextResponse.json(
        {
          success: false,
          error: 'O serviço de marcações está temporariamente indisponível.',
        },
        { status: 503 },
      );
    }
    const requestFingerprint = createHmac('sha256', idempotencySecret)
      .update(
        JSON.stringify({
          shopId,
          locationId: requestedLocationId,
          bookingDate,
          arrangement,
          prepaymentRequested,
          bookings,
        }),
      )
      .digest('hex');

    if (!(await enforceRateLimit(request, shopId))) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Demasiadas tentativas de marcação. Tenta novamente dentro de alguns minutos.',
        },
        {
          status: 429,
          headers: { 'Retry-After': String(RATE_WINDOW_SECONDS) },
        },
      );
    }

    const admin = createAdminClient();
    const { data: shop, error: shopError } = await admin
      .from('shops')
      .select(
        'barbershop_id,is_active,barbershops(name,address,weekly_schedule,opening_time,closing_time,lunch_start,lunch_end,closed_days,minimum_booking_notice_minutes,require_birth_date,phone)',
      )
      .eq('id', shopId)
      .maybeSingle();
    if (shopError || !shop?.barbershop_id || !shop.is_active) {
      return NextResponse.json(
        { success: false, error: 'Barbearia indisponível.' },
        { status: 404 },
      );
    }
    const { data: effectivePlan, error: planError } = await admin.rpc(
      'get_effective_billing_plan_for_barbershop',
      { p_barbershop_id: shop.barbershop_id },
    );
    if (planError || String(effectivePlan ?? '').toLowerCase() !== 'pro') {
      return NextResponse.json(
        {
          success: false,
          code: 'PRO_PLAN_REQUIRED',
          error:
            'As marcações acompanhadas estão disponíveis nas páginas públicas Pro.',
        },
        { status: 403 },
      );
    }
    const barbershopId = shop.barbershop_id;
    const shopRelation = Array.isArray(shop.barbershops)
      ? shop.barbershops[0]
      : shop.barbershops;

    const { data: locations, error: locationsError } = await admin
      .from('locations')
      .select(
        'id,name,timezone,weekly_schedule,opening_time,closing_time,lunch_start,lunch_end,closed_days,minimum_booking_notice_minutes,public_visibility,booking_enabled,active',
      )
      .eq('parent_barbershop_id', barbershopId)
      .eq('active', true);
    if (locationsError)
      return NextResponse.json(
        { success: false, error: 'Não foi possível validar a localização.' },
        { status: 503 },
      );
    const location = requestedLocationId
      ? (locations ?? []).find(
          (item: any) =>
            item.id === requestedLocationId &&
            item.public_visibility !== false &&
            item.booking_enabled !== false,
        )
      : null;
    if (requestedLocationId && !location)
      return NextResponse.json(
        {
          success: false,
          error: 'A localização selecionada não está disponível.',
        },
        { status: 404 },
      );
    if (
      !requestedLocationId &&
      (locations ?? []).filter(
        (item: any) =>
          item.public_visibility !== false && item.booking_enabled !== false,
      ).length > 1
    ) {
      return NextResponse.json(
        {
          success: false,
          code: 'BOOKING_LOCATION_REQUIRED',
          error: 'Escolhe primeiro a localização.',
        },
        { status: 409 },
      );
    }
    const selectedLocation =
      location ??
      (locations ?? []).find(
        (item: any) =>
          item.public_visibility !== false && item.booking_enabled !== false,
      ) ??
      null;
    const timeZone = selectedLocation?.timezone || 'Europe/Lisbon';
    const bookingRelation = selectedLocation
      ? {
          ...shopRelation,
          weekly_schedule:
            selectedLocation.weekly_schedule ?? shopRelation?.weekly_schedule,
          opening_time:
            selectedLocation.opening_time ?? shopRelation?.opening_time,
          closing_time:
            selectedLocation.closing_time ?? shopRelation?.closing_time,
          lunch_start:
            selectedLocation.lunch_start ?? shopRelation?.lunch_start,
          lunch_end: selectedLocation.lunch_end ?? shopRelation?.lunch_end,
          closed_days:
            selectedLocation.closed_days ?? shopRelation?.closed_days,
          minimum_booking_notice_minutes:
            selectedLocation.minimum_booking_notice_minutes ??
            shopRelation?.minimum_booking_notice_minutes,
        }
      : shopRelation;
    const minimumNotice = Math.max(
      0,
      Math.min(
        43200,
        Number(bookingRelation?.minimum_booking_notice_minutes ?? 0),
      ),
    );
    const requiresBirthDate =
      barbershopId !== AGENDA_DO_VICTOR_BARBERSHOP_ID &&
      shopRelation?.require_birth_date !== false;
    if (
      requiresBirthDate &&
      bookings.some((booking) => !isValidBirthDate(booking.customerBirthDate))
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Indica a data de nascimento válida de cada pessoa.',
        },
        { status: 400 },
      );
    }
    const weekday = getZonedWeekday(bookingDate, timeZone);
    if (weekday === null)
      return NextResponse.json(
        { success: false, error: 'Data inválida.' },
        { status: 400 },
      );

    const allServiceIds = [
      ...new Set(bookings.flatMap((item) => item.serviceIds)),
    ];
    const [
      { data: serviceRows, error: servicesError },
      { data: professionalRows, error: professionalsError },
      { data: assignments, error: assignmentsError },
      { data: blocks, error: blocksError },
    ] = await Promise.all([
      admin
        .from('services')
        .select(
          'id,name,price,duration,buffer_minutes,is_active,prepayment_enabled,prepayment_scope',
        )
        .eq('barbershop_id', barbershopId)
        .in('id', allServiceIds),
      admin
        .from('professionals')
        .select(
          'id,name,active,weekly_schedule,buffer_minutes,accepts_multiple_services',
        )
        .eq('barbershop_id', barbershopId)
        .in(
          'id',
          bookings.map((item) => item.professionalId),
        ),
      admin
        .from('professional_service_assignments')
        .select('professional_id,service_id')
        .eq('barbershop_id', barbershopId)
        .in(
          'professional_id',
          bookings.map((item) => item.professionalId),
        ),
      admin
        .from('schedule_blocks')
        .select('location_id,professional_id,start_time,end_time,reason')
        .eq('barbershop_id', barbershopId)
        .eq('date', bookingDate),
    ]);
    if (
      servicesError ||
      professionalsError ||
      assignmentsError ||
      blocksError
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Não foi possível validar os serviços e profissionais.',
        },
        { status: 503 },
      );
    }
    if (
      (serviceRows ?? []).length !== allServiceIds.length ||
      (serviceRows ?? []).some((item: any) => item.is_active !== true)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Um dos serviços selecionados já não está disponível.',
        },
        { status: 409 },
      );
    }
    const serviceById = new Map(
      (serviceRows ?? []).map((item: any) => [item.id, item]),
    );

    const professionalById = new Map(
      (professionalRows ?? []).map((item: any) => [item.id, item]),
    );
    const assignmentsByProfessional = new Map<string, Set<string>>();
    for (const assignment of assignments ?? []) {
      const set =
        assignmentsByProfessional.get(assignment.professional_id) ??
        new Set<string>();
      set.add(assignment.service_id);
      assignmentsByProfessional.set(assignment.professional_id, set);
    }

    const existingCustomers = [];
    for (const booking of bookings) {
      let existingCustomer = null;
      try {
        existingCustomer = await findPublicBookingCustomer({
          barbershopId,
          email: booking.customerEmail,
          phone: booking.customerPhone,
        });
      } catch {
        return NextResponse.json(
          {
            success: false,
            error: 'Não foi possível verificar os dados dos clientes.',
          },
          { status: 503 },
        );
      }
      let hasCompletedVisit = false;
      if (existingCustomer?.id) {
        const { data: previousVisit, error: previousVisitError } = await admin
          .from('appointments')
          .select('id')
          .eq('barbershop_id', barbershopId)
          .eq('client_id', existingCustomer.id)
          .eq('status', 'completed')
          .limit(1)
          .maybeSingle();
        if (previousVisitError) {
          return NextResponse.json(
            {
              success: false,
              error: 'Não foi possível verificar o histórico de cada cliente.',
            },
            { status: 503 },
          );
        }
        hasCompletedVisit = Boolean(previousVisit);
      }
      const memberServices = booking.serviceIds.map(
        (id) => serviceById.get(id) as any,
      );
      const requiredPrepayment = memberServices.some((item) => {
        if (item.prepayment_enabled !== true) return false;
        const scope = item.prepayment_scope ?? 'all';
        return (
          scope === 'all' ||
          (scope === 'new_clients' && !hasCompletedVisit) ||
          (scope === 'returning_clients' && hasCompletedVisit)
        );
      });
      if (prepaymentRequested || requiredPrepayment) {
        return NextResponse.json(
          {
            success: false,
            code: 'GROUP_PREPAYMENT_UNSUPPORTED',
            error:
              'Uma das marcações exige pré-pagamento. Para respeitar as regras da barbearia, faz estas marcações separadamente.',
          },
          { status: 409 },
        );
      }
      existingCustomers.push(existingCustomer);
    }

    const groupRpcBookings = [];
    for (const booking of bookings) {
      const professional = professionalById.get(booking.professionalId) as any;
      if (!professional || professional.active !== true)
        return NextResponse.json(
          {
            success: false,
            error: 'Um dos profissionais já não está disponível.',
          },
          { status: 409 },
        );
      if (
        professional.accepts_multiple_services === false &&
        booking.serviceIds.length > 1
      ) {
        return NextResponse.json(
          {
            success: false,
            error: 'Um dos profissionais só aceita um serviço por marcação.',
          },
          { status: 409 },
        );
      }
      const assigned = assignmentsByProfessional.get(booking.professionalId);
      if (
        assigned?.size &&
        booking.serviceIds.some((id) => !assigned.has(id))
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Um dos profissionais não realiza todos os serviços escolhidos.',
          },
          { status: 409 },
        );
      }
      if (selectedLocation) {
        const [
          { data: professionalLocation, error: professionalLocationError },
          { data: locationServiceRows, error: locationServicesError },
          { data: locationSettings, error: locationSettingsError },
          { data: restrictedServiceRows, error: restrictedServicesError },
          {
            data: restrictedProfessionalRows,
            error: restrictedProfessionalsError,
          },
        ] = await Promise.all([
          admin
            .from('professional_locations')
            .select('id')
            .eq('barbershop_id', barbershopId)
            .eq('location_id', selectedLocation.id)
            .eq('professional_id', booking.professionalId)
            .eq('active', true)
            .maybeSingle(),
          admin
            .from('location_services')
            .select('service_id')
            .eq('barbershop_id', barbershopId)
            .eq('location_id', selectedLocation.id)
            .in('service_id', booking.serviceIds)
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
        ]);
        if (
          professionalLocationError ||
          locationServicesError ||
          locationSettingsError ||
          restrictedServicesError ||
          restrictedProfessionalsError
        ) {
          return NextResponse.json(
            {
              success: false,
              error:
                'Não foi possível validar as restrições desta localização.',
            },
            { status: 503 },
          );
        }
        const restrictedServiceIds = new Set(
          (restrictedServiceRows ?? []).map((item: any) => item.service_id),
        );
        const restrictedProfessionalIds = new Set(
          (restrictedProfessionalRows ?? []).map(
            (item: any) => item.professional_id,
          ),
        );
        const violatesRestrictedServices =
          locationSettings?.restrict_services === true &&
          booking.serviceIds.some((id) => !restrictedServiceIds.has(id));
        const violatesRestrictedProfessionals =
          locationSettings?.restrict_professionals === true &&
          !restrictedProfessionalIds.has(booking.professionalId);
        if (
          !professionalLocation ||
          (locationServiceRows ?? []).length !== booking.serviceIds.length ||
          violatesRestrictedServices ||
          violatesRestrictedProfessionals
        ) {
          return NextResponse.json(
            {
              success: false,
              error:
                'Um dos serviços ou profissionais não está disponível nesta localização.',
            },
            { status: 409 },
          );
        }
      }

      const selectedServices = booking.serviceIds.map(
        (id) => serviceById.get(id) as any,
      );
      const durationMinutes = Math.min(
        1440,
        selectedServices.reduce(
          (total, item) => total + Math.max(1, Number(item.duration ?? 30)),
          0,
        ),
      );
      const serviceBufferMinutes = Math.min(
        120,
        selectedServices.reduce(
          (total, item) =>
            total + Math.max(0, Number(item.buffer_minutes ?? 0)),
          0,
        ),
      );
      const bufferMinutes =
        professional.buffer_minutes == null
          ? serviceBufferMinutes
          : Math.max(0, Math.min(120, Number(professional.buffer_minutes)));
      const start = timeToMinutes(booking.slot);
      const end = start + durationMinutes + bufferMinutes;
      if (
        isBeforeMinimumBookingNotice(
          bookingDate,
          booking.slot,
          minimumNotice,
          new Date(),
          timeZone,
        )
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Um dos horários não respeita a antecedência mínima da barbearia.',
          },
          { status: 409 },
        );
      }
      const dateHour = toZonedDateTimeUtc(bookingDate, booking.slot, timeZone);
      if (!dateHour)
        return NextResponse.json(
          {
            success: false,
            error: 'Um dos horários não existe neste fuso horário.',
          },
          { status: 400 },
        );
      const schedule = normalizeWeeklySchedule(
        professional.weekly_schedule ?? bookingRelation?.weekly_schedule,
        bookingRelation,
      );
      const daySchedule = getDailySchedule(schedule, weekday);
      if (
        daySchedule.day_off ||
        !isSlotWithinDailySchedule(daySchedule, start, end)
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Um dos horários está fora do horário de trabalho ou coincide com uma pausa.',
          },
          { status: 409 },
        );
      }
      const matchingBlock = (blocks ?? []).find((block: any) => {
        if (
          block.location_id &&
          selectedLocation &&
          block.location_id !== selectedLocation.id &&
          block.professional_id !== booking.professionalId
        )
          return false;
        if (
          block.professional_id &&
          block.professional_id !== booking.professionalId
        )
          return false;
        if (!block.start_time || !block.end_time) return true;
        return (
          start < timeToMinutes(block.end_time) &&
          end > timeToMinutes(block.start_time)
        );
      });
      if (matchingBlock)
        return NextResponse.json(
          {
            success: false,
            error: matchingBlock.reason || 'Um dos horários está bloqueado.',
          },
          { status: 409 },
        );
      groupRpcBookings.push({
        serviceIds: booking.serviceIds,
        primaryServiceId: booking.serviceIds[0],
        professionalId: booking.professionalId,
        dateHour: dateHour.toISOString(),
        durationMinutes,
        bufferMinutes,
        customerName: booking.customerName,
        customerPhone: booking.customerPhone,
        customerEmail: booking.customerEmail,
        customerBirthDate: booking.customerBirthDate || null,
      });
    }

    if (arrangement === 'sequential') {
      const first = groupRpcBookings[0];
      const second = groupRpcBookings[1];
      const firstStart = new Date(first.dateHour).getTime();
      const secondStart = new Date(second.dateHour).getTime();
      const sameProfessional =
        bookings[0].professionalId === bookings[1].professionalId;
      const firstEnd =
        firstStart +
        (first.durationMinutes + (sameProfessional ? first.bufferMinutes : 0)) *
          60000;
      if (secondStart < firstEnd) {
        return NextResponse.json(
          {
            success: false,
            error:
              'A segunda marcação tem de começar depois da primeira e do intervalo do profissional, quando partilham o mesmo profissional.',
          },
          { status: 409 },
        );
      }
    }

    const { data: groupResult, error: groupError } = await (admin as any).rpc(
      'create_group_booking_atomic',
      {
        p_barbershop_id: barbershopId,
        p_location_id: selectedLocation?.id ?? null,
        p_bookings: groupRpcBookings,
        p_idempotency_key: idempotencyKey,
        p_request_hash: requestFingerprint,
      },
    );
    if (
      groupError ||
      !groupResult?.groupId ||
      !Array.isArray(groupResult?.appointments) ||
      groupResult.appointments.length !== 2
    ) {
      const message = String(groupError?.message ?? '');
      console.error(
        '[API_GROUP_BOOKING_CREATE_ERROR]',
        groupError?.code ?? 'UNKNOWN',
      );
      const idempotencyConflict = message.includes(
        'GROUP_BOOKING_IDEMPOTENCY_CONFLICT',
      );
      const conflict =
        idempotencyConflict ||
        groupError?.code === '23P01' ||
        groupError?.code === '23505' ||
        message.includes('BOOKING_CONFLICT');
      return NextResponse.json(
        {
          success: false,
          code: idempotencyConflict ? 'IDEMPOTENCY_KEY_CONFLICT' : undefined,
          error: idempotencyConflict
            ? 'Esta tentativa já foi utilizada com dados diferentes. Atualiza a página e tenta novamente.'
            : conflict
              ? 'Um dos horários acabou de ficar indisponível. Escolhe outra combinação.'
              : 'Não foi possível criar as duas marcações. Tenta novamente.',
        },
        { status: conflict ? 409 : 503 },
      );
    }

    const appointmentResults = [];
    for (let index = 0; index < groupResult.appointments.length; index += 1) {
      const appointment = groupResult.appointments[index];
      const booking = bookings[index];
      const selectedServices = booking.serviceIds.map(
        (id) => serviceById.get(id) as any,
      );
      const serviceName = selectedServices
        .map((item) => item.name || 'Serviço')
        .join(' + ');
      const durationMinutes = groupRpcBookings[index].durationMinutes;
      if (groupResult.replayed !== true) {
        try {
          try {
            await notifyBarbersOfNewBooking({
              appointmentId: appointment.id,
              barbershopId,
              professionalId: booking.professionalId,
              customerName: booking.customerName,
              customerPhone: booking.customerPhone,
              customerEmail: booking.customerEmail,
              serviceName,
              date: bookingDate,
              time: booking.slot,
              durationMinutes,
              status:
                appointment.status === 'scheduled' ? 'confirmed' : 'pending',
            });
          } catch (error) {
            console.error(
              '[GROUP_BOOKING_BARBER_NOTIFICATION_ERROR]',
              error instanceof Error ? error.name : 'UNKNOWN',
            );
          }
          let emailStatus: 'accepted' | 'failed' | 'unknown' = 'failed';
          try {
            const result = await sendBrevoEmail({
              to: booking.customerEmail,
              toName: booking.customerName,
              senderName: shopRelation?.name || 'Barbearia',
              subject:
                appointment.status === 'scheduled'
                  ? `Marcação confirmada — ${shopRelation?.name || 'Barbearia'}`
                  : `Pedido de marcação recebido — ${shopRelation?.name || 'Barbearia'}`,
              htmlContent: `<!doctype html><html lang="pt"><body style="font-family:Arial,sans-serif;line-height:1.6;color:#18181b"><h1>${appointment.status === 'scheduled' ? 'A tua marcação está confirmada' : 'Recebemos o teu pedido de marcação'}</h1><p>Olá ${booking.customerName.replace(/[&<>"']/g, '')},</p><p>Recebemos o teu pedido para <strong>${serviceName.replace(/[&<>"']/g, '')}</strong> no dia <strong>${bookingDate}</strong> às <strong>${booking.slot}</strong>.</p><p>${appointment.status === 'scheduled' ? 'A tua marcação está confirmada.' : 'A marcação ainda não está confirmada. A barbearia irá analisar o pedido e receberás a confirmação quando for aceite.'}</p><p>Obrigado,<br>${(shopRelation?.name || 'Barbearia').replace(/[&<>"']/g, '')}</p></body></html>`,
            });
            emailStatus = result.success ? 'accepted' : 'failed';
          } catch (error) {
            emailStatus = 'unknown';
            console.error(
              '[GROUP_BOOKING_CUSTOMER_EMAIL_ERROR]',
              error instanceof Error ? error.name : 'UNKNOWN',
            );
          }
          let pushDelivery = noRecipientCustomerWebPushDelivery();
          try {
            const pushResult = await sendWebPushToCustomerEmail(
              booking.customerEmail,
              {
                title:
                  (appointment.status === 'scheduled'
                    ? 'Marcação confirmada · '
                    : 'Pedido recebido · ') +
                  (shopRelation?.name || 'Barbearia'),
                body: serviceName + ' · ' + bookingDate + ' às ' + booking.slot,
                url: '/my-bookings',
                tag: 'customer-booking-' + appointment.id,
              },
            );
            pushDelivery = summarizeCustomerWebPushDelivery(pushResult);
          } catch {
            pushDelivery = unknownCustomerWebPushDelivery();
          }
          const existingCustomer = existingCustomers[index] ?? null;
          try {
            await recordAppointmentActivity(admin, {
              barbershopId,
              appointmentId: appointment.id,
              event: 'created',
              actorType: 'customer',
              actorId: existingCustomer?.id ?? null,
              actorName: booking.customerName,
              metadata: {
                newStatus: appointment.status ?? 'pending',
                groupId: groupResult.groupId,
              },
            });
          } catch (error) {
            console.error(
              '[GROUP_BOOKING_ACTIVITY_ERROR]',
              error instanceof Error ? error.name : 'UNKNOWN',
            );
          }
          if (booking.customerMarketingEmailConsent && booking.customerEmail) {
            const { error: consentError } = await admin
              .from('marketing_contact_preferences')
              .upsert(
                {
                  barbershop_id: barbershopId,
                  client_id: existingCustomer?.id ?? null,
                  email: booking.customerEmail.toLowerCase(),
                  email_consent_at: new Date().toISOString(),
                  email_consent_source: 'public_booking',
                  email_unsubscribed_at: null,
                  email_preference_updated_by: null,
                  updated_at: new Date().toISOString(),
                },
                { onConflict: 'barbershop_id,email' },
              );
            if (consentError)
              console.error(
                '[GROUP_BOOKING_MARKETING_CONSENT_ERROR]',
                consentError.code ?? 'UNKNOWN',
              );
          }
          try {
            await recordAppointmentNotificationDelivery(admin, {
              barbershopId,
              appointmentId: appointment.id,
              channel: 'email',
              type:
                appointment.status === 'scheduled'
                  ? 'booking_confirmation'
                  : 'booking_request',
              provider: 'brevo',
              status: emailStatus,
              attemptedCount: 1,
              sentCount: emailStatus === 'accepted' ? 1 : 0,
              failedCount: emailStatus === 'failed' ? 1 : 0,
              errorCode: emailStatus === 'failed' ? 'EMAIL_SEND_FAILED' : null,
            });
            await recordAppointmentNotificationDelivery(admin, {
              barbershopId,
              appointmentId: appointment.id,
              channel: 'push',
              type:
                appointment.status === 'scheduled'
                  ? 'booking_confirmation'
                  : 'booking_request',
              provider: 'web_push',
              status: pushDelivery.status,
              attemptedCount: pushDelivery.attemptedCount,
              sentCount: pushDelivery.sentCount,
              failedCount: pushDelivery.failedCount,
              subscriptionCount: pushDelivery.subscriptionCount,
              errorCode: pushDelivery.errorCode,
            });
          } catch (error) {
            console.error(
              '[GROUP_BOOKING_NOTIFICATION_LOG_ERROR]',
              error instanceof Error ? error.name : 'UNKNOWN',
            );
          }
          void dispatchAppointmentAutomations('booking_created', {
            appointmentId: appointment.id,
            barbershopId,
            manualEmail: booking.customerEmail,
            manualName: booking.customerName,
            serviceName,
          }).catch((error) => {
            console.error(
              '[GROUP_BOOKING_AUTOMATION_DISPATCH_ERROR]',
              error instanceof Error ? error.name : 'UNKNOWN',
            );
          });
        } catch (error) {
          console.error(
            '[GROUP_BOOKING_SIDE_EFFECTS_ERROR]',
            error instanceof Error ? error.name : 'UNKNOWN',
          );
        }
      }
      appointmentResults.push({
        id: appointment.id,
        status: appointment.status ?? 'pending',
        serviceName,
        date: bookingDate,
        time: booking.slot,
        professionalId: booking.professionalId,
        durationMinutes,
        bufferMinutes: groupRpcBookings[index].bufferMinutes,
      });
    }

    return NextResponse.json({
      success: true,
      group: { id: groupResult.groupId, appointments: appointmentResults },
      message: appointmentResults.every(
        (item: any) => item.status === 'scheduled',
      )
        ? 'As duas marcações foram confirmadas com sucesso.'
        : 'As duas marcações foram enviadas à barbearia para confirmação.',
    });
  } catch (error) {
    console.error(
      '[API_GROUP_BOOKING_ERROR]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      {
        success: false,
        error: 'Não foi possível criar as duas marcações. Tenta novamente.',
      },
      { status: 500 },
    );
  }
}

export const POST = withApiObservability(
  '/api/bookings/group',
  POST__unobserved,
);
