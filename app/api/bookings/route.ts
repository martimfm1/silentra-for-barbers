import { withApiObservability } from '@/lib/observability/api';
import {
  classifyEmailDelivery,
  noRecipientCustomerWebPushDelivery,
  recordAppointmentActivity,
  recordAppointmentNotificationDelivery,
  summarizeCustomerWebPushDelivery,
  unknownCustomerWebPushDelivery,
} from '@/lib/appointments/activity';
import { readJsonObject } from '@/lib/security/request-validation';
import { getClientIp } from '@/lib/security/public-rate-limit';
import { createHmac } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  getEnterpriseBookingRequestOrigin,
  verifyEnterpriseBookingSessionToken,
} from '@/lib/bookings/enterprise-integration-session';
import { sendBookingConfirmationEmail } from '@/lib/email/booking-confirmation';
import { notifyBarbersOfNewBooking } from '@/lib/email/barber-booking-notification';
import { sendEmail } from '@/lib/email/transport';
import { sendWebPushToCustomerEmail } from '@/lib/notifications/providers/push';
import { dispatchAppointmentAutomations } from '@/lib/automations/dispatch-appointment';
import {
  findPublicBookingCustomer,
  normalizePublicBookingPhone,
  verifyPublicBookingCustomerLookupToken,
} from '@/lib/bookings/public-customer-profile';
import { BOOKING_POLICY_VERSION } from '@/lib/legal/additional-policies';
import { getZonedWeekday, toZonedDateTimeUtc } from '@/lib/bookings/time-zone';
import { isBeforeMinimumBookingNotice } from '@/lib/bookings/minimum-notice';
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

type BookingRequestBody = {
  shopId?: unknown;
  locationId?: unknown;
  integrationKey?: unknown;
  service?: unknown;
  serviceIds?: unknown;
  serviceQuantities?: unknown;
  bundleServiceIds?: unknown;
  date?: unknown;
  slot?: unknown;
  professionalId?: unknown;
  customerName?: unknown;
  customerPhone?: unknown;
  customerEmail?: unknown;
  customerBirthDate?: unknown;
  customerProfileLookupToken?: unknown;
  customerTermsAccepted?: unknown;
  customerMarketingEmailConsent?: unknown;
  customerNote?: unknown;
  prepayment?: unknown;
  bundleId?: unknown;
  bundlePrice?: unknown;
};
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BIRTH_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const PUBLIC_BOOKING_RATE_LIMIT = 20;
const PUBLIC_BOOKING_RATE_WINDOW_SECONDS = 10 * 60;
const AGENDA_DO_VICTOR_BARBERSHOP_ID = 'f9cf1bca-22ec-4782-87ca-c338d51fc30d';
function isValidBirthDate(value: string): boolean {
  if (!BIRTH_DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return false;
  if (parsed > new Date()) return false;
  return parsed.getFullYear() >= 1900;
}
function timeToMinutes(value: string): number {
  const [hours, minutes] = value.slice(0, 5).split(':').map(Number);
  return hours * 60 + minutes;
}
function overlaps(
  start: number,
  end: number,
  otherStart: number,
  otherEnd: number,
): boolean {
  return start < otherEnd && end > otherStart;
}
function getRateLimitKey(request: Request, shopId: string): string {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32)
    throw new Error(
      'RATE_LIMIT_SECRET is not configured with sufficient entropy.',
    );
  return createHmac('sha256', secret)
    .update(`public-booking:${shopId}:${getClientIp(request)}`)
    .digest('hex');
}
async function enforcePublicBookingRateLimit(
  request: Request,
  shopId: string,
): Promise<boolean> {
  const key = getRateLimitKey(request, shopId);
  const admin = createAdminClient();
  const { data: allowed, error } = await admin.rpc(
    'consume_public_rate_limit',
    {
      p_key: key,
      p_limit: PUBLIC_BOOKING_RATE_LIMIT,
      p_window_seconds: PUBLIC_BOOKING_RATE_WINDOW_SECONDS,
    },
  );
  if (error) {
    console.error('[API_BOOKING_RATE_LIMIT_ERROR]', error.code ?? 'UNKNOWN');
    throw new Error('Public booking rate limiter unavailable.');
  }
  return allowed === true;
}

async function POST__unobserved(request: Request) {
  try {
    const payloadResult = await readJsonObject(request, {
      maxBytes: 16 * 1024,
      allowedKeys: [
        'shopId',
        'locationId',
        'integrationKey',
        'service',
        'serviceIds',
        'serviceQuantities',
        'bundleServiceIds',
        'date',
        'slot',
        'professionalId',
        'customerName',
        'customerPhone',
        'customerEmail',
        'customerBirthDate',
        'customerProfileLookupToken',
        'customerTermsAccepted',
        'customerMarketingEmailConsent',
        'customerNote',
        'prepayment',
        'bundleId',
        'bundlePrice',
      ],
    });
    if (!payloadResult.ok) return payloadResult.response;
    const payload = payloadResult.value;
    const {
      shopId,
      locationId,
      integrationKey,
      service,
      serviceIds,
      serviceQuantities,
      bundleServiceIds,
      date,
      slot,
      professionalId,
      customerName,
      customerPhone,
      customerEmail,
      customerBirthDate,
      customerProfileLookupToken,
      customerTermsAccepted,
      customerMarketingEmailConsent,
      customerNote,
      prepayment,
      bundleId,
      bundlePrice,
    } = payload as BookingRequestBody;
    const normalizedServiceIds: string[] = (
      Array.isArray(serviceIds)
        ? serviceIds
        : typeof service === 'string'
          ? [service]
          : []
    ).map((id) => (typeof id === 'string' ? id : ''));
    const rawServiceQuantities =
      serviceQuantities && typeof serviceQuantities === 'object' && !Array.isArray(serviceQuantities)
        ? (serviceQuantities as Record<string, unknown>)
        : null;
    if (serviceQuantities !== undefined && rawServiceQuantities === null)
      return NextResponse.json({ success: false, error: 'As quantidades dos serviços são inválidas.' }, { status: 400 });
    const normalizedServiceQuantities: Record<string, number> = {};
    for (const id of normalizedServiceIds) {
      const quantity = rawServiceQuantities?.[id] ?? 1;
      if (!Number.isInteger(quantity) || Number(quantity) < 1 || Number(quantity) > 5)
        return NextResponse.json({ success: false, error: 'Cada serviço pode ter entre 1 e 5 unidades.' }, { status: 400 });
      normalizedServiceQuantities[id] = Number(quantity);
    }
    const totalServiceQuantity = Object.values(normalizedServiceQuantities).reduce((sum, quantity) => sum + quantity, 0);
    const submittedBundleServiceIds = Array.isArray(bundleServiceIds)
      ? bundleServiceIds.filter((id): id is string => typeof id === 'string')
      : [];
    if (
      (rawServiceQuantities && Object.keys(rawServiceQuantities).some((id) => !normalizedServiceIds.includes(id))) ||
      totalServiceQuantity < 1 || totalServiceQuantity > 10 ||
      (bundleServiceIds !== undefined && (
        submittedBundleServiceIds.length < 2 || submittedBundleServiceIds.length > 10 ||
        new Set(submittedBundleServiceIds).size !== submittedBundleServiceIds.length ||
        submittedBundleServiceIds.some((id) => !normalizedServiceIds.includes(id))
      ))
    ) return NextResponse.json({ success: false, error: 'A quantidade de serviços ou o bundle é inválido.' }, { status: 400 });
    let isPrepayment = prepayment === true;
    if (
      customerMarketingEmailConsent !== undefined &&
      typeof customerMarketingEmailConsent !== 'boolean'
    )
      return NextResponse.json(
        { success: false, error: 'Preferência de email inválida.' },
        { status: 400 },
      );
    const marketingEmailConsent = customerMarketingEmailConsent === true;
    if (customerNote !== undefined && typeof customerNote !== 'string')
      return NextResponse.json(
        { success: false, error: 'A nota da marcação é inválida.' },
        { status: 400 },
      );
    const normalizedCustomerNote = normalizeText(customerNote, 500);
    if (prepayment !== undefined && typeof prepayment !== 'boolean')
      return NextResponse.json(
        { success: false, error: 'Opção de pré-pagamento inválida.' },
        { status: 400 },
      );
    let name = normalizeText(customerName, 120);
    const phone = normalizeText(customerPhone, 30);
    let email = normalizeText(customerEmail, 254)?.toLowerCase();
    const profileLookupToken =
      typeof customerProfileLookupToken === 'string'
        ? customerProfileLookupToken
        : '';
    if (
      (customerProfileLookupToken !== undefined &&
        (typeof customerProfileLookupToken !== 'string' ||
          customerProfileLookupToken.length > 2048)) ||
      customerTermsAccepted !== true
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            customerTermsAccepted !== true
              ? 'Aceita os termos e condições da marcação para continuar.'
              : 'A confirmação do perfil do cliente é inválida.',
        },
        { status: 400 },
      );
    }
    const birthDateInput =
      typeof customerBirthDate === 'string' ? customerBirthDate.trim() : '';
    if (birthDateInput && !isValidBirthDate(birthDateInput))
      return NextResponse.json(
        { success: false, error: 'Introduz uma data de nascimento válida.' },
        { status: 400 },
      );
    const bookingDate =
      typeof date === 'string' ? date : new Date().toISOString().slice(0, 10);
    const bookingTime = typeof slot === 'string' ? slot.slice(0, 5) : '';
    const normalizedProfessionalId =
      typeof professionalId === 'string' && professionalId
        ? professionalId
        : null;
    if (
      typeof shopId !== 'string' ||
      !UUID_PATTERN.test(shopId) ||
      (locationId !== undefined &&
        locationId !== null &&
        locationId !== '' &&
        (typeof locationId !== 'string' || !UUID_PATTERN.test(locationId))) ||
      (bundleId !== undefined && bundleId !== null && bundleId !== '' && (typeof bundleId !== 'string' || !UUID_PATTERN.test(bundleId))) ||
      (bundlePrice !== undefined && (typeof bundlePrice !== 'number' || !Number.isFinite(bundlePrice) || bundlePrice < 0 || Math.round(bundlePrice * 100) / 100 !== bundlePrice)) ||
      ((typeof bundleId === 'string' && bundleId.length > 0) !== (bundlePrice !== undefined)) ||
      (integrationKey !== undefined &&
        integrationKey !== null &&
        integrationKey !== '' &&
        (typeof integrationKey !== 'string' ||
          !UUID_PATTERN.test(integrationKey))) ||
      typeof service !== 'string' ||
      !UUID_PATTERN.test(service) ||
      normalizedServiceIds.length < 1 ||
      normalizedServiceIds.length > 10 ||
      normalizedServiceIds.some(
        (id) => typeof id !== 'string' || !UUID_PATTERN.test(id),
      ) ||
      new Set(normalizedServiceIds).size !== normalizedServiceIds.length ||
      normalizedServiceIds[0] !== service ||
      (!profileLookupToken && !name) ||
      !phone ||
      (!email && !profileLookupToken) ||
      (email && !EMAIL_PATTERN.test(email)) ||
      !isSafePublicBookingDate(bookingDate) ||
      !isValidTime(bookingTime) ||
      (normalizedProfessionalId && !UUID_PATTERN.test(normalizedProfessionalId))
    )
      return NextResponse.json(
        {
          success: false,
          error:
            'Confirma os dados, email, telefone e escolhe uma data e hora válidas.',
        },
        { status: 400 },
      );

    if (!(await enforcePublicBookingRateLimit(request, shopId)))
      return NextResponse.json(
        {
          success: false,
          error:
            'Demasiadas tentativas de marcação. Tenta novamente dentro de alguns minutos.',
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(PUBLIC_BOOKING_RATE_WINDOW_SECONDS),
          },
        },
      );
    const admin = createAdminClient();
    const { data: shop, error: shopError } = await admin
      .from('shops')
      .select(
        `barbershop_id,is_active,barbershops(name,address,opening_time,closing_time,lunch_start,lunch_end,closed_days,weekly_schedule,minimum_booking_notice_minutes,require_birth_date,phone,mbway_enabled,mbway_phone)`,
      )
      .eq('id', shopId)
      .maybeSingle();
    if (shopError || !shop?.barbershop_id || !shop.is_active) {
      console.error('[API_BOOKING_SHOP_ERROR]', shopError?.code ?? 'UNKNOWN');
      return NextResponse.json(
        { success: false, error: 'Barbearia indisponível.' },
        { status: 404 },
      );
    }
    const barbershopId = shop.barbershop_id;
    let tokenMatchedCustomer: {
      id: string;
      name: string;
      email: string;
      birthDate: string | null;
    } | null = null;

    if (profileLookupToken) {
      const tokenPayload =
        verifyPublicBookingCustomerLookupToken(profileLookupToken);
      if (
        !tokenPayload ||
        tokenPayload.shopId !== shopId ||
        tokenPayload.barbershopId !== barbershopId
      ) {
        return NextResponse.json(
          {
            success: false,
            code: 'CUSTOMER_PROFILE_CONFIRMATION_EXPIRED',
            error: 'A confirmação do perfil expirou. Introduz novamente o teu telemóvel.',
          },
          { status: 410 },
        );
      }

      const { data: matchedCustomer, error: matchedCustomerError } = await admin
        .from('users')
        .select('id,name_complete,email,num_phone,birth_date')
        .eq('id', tokenPayload.customerId)
        .eq('barbershop_id', barbershopId)
        .eq('role', 'client')
        .maybeSingle();

      if (matchedCustomerError) throw matchedCustomerError;
      if (
        !matchedCustomer ||
        normalizePublicBookingPhone(String(matchedCustomer.num_phone ?? '')) !==
          normalizePublicBookingPhone(phone)
      ) {
        return NextResponse.json(
          {
            success: false,
            code: 'CUSTOMER_PROFILE_CONFIRMATION_EXPIRED',
            error: 'Não foi possível confirmar este perfil. Introduz os teus dados manualmente.',
          },
          { status: 410 },
        );
      }

      const storedName = normalizeText(matchedCustomer.name_complete, 120);
      const storedEmail = normalizeText(matchedCustomer.email, 254)?.toLowerCase();
      if (!storedName || !storedEmail || !EMAIL_PATTERN.test(storedEmail)) {
        return NextResponse.json(
          {
            success: false,
            code: 'CUSTOMER_PROFILE_DETAILS_INCOMPLETE',
            error: 'Este perfil precisa de ser atualizado. Introduz os teus dados manualmente.',
          },
          { status: 409 },
        );
      }

      tokenMatchedCustomer = {
        id: matchedCustomer.id,
        name: storedName,
        email: storedEmail,
        birthDate: matchedCustomer.birth_date ?? null,
      };
      // Never send stored contact details back to the browser. The server uses
      // the tenant-scoped profile only after the customer confirms its name.
      name = storedName;
      email = storedEmail;
    }

    if (!name || !email || !EMAIL_PATTERN.test(email)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Introduz um nome e um email válidos para concluir a marcação.',
        },
        { status: 400 },
      );
    }

    let integrationLocationIds: string[] | null = null;
    let integrationId: string | null = null;
    let integrationIdempotencyKey: string | null = null;
    if (typeof integrationKey === 'string' && integrationKey) {
      const { data: integration, error: integrationError } = await admin
        .from('booking_integrations')
        .select('id,location_ids,allowed_origins')
        .eq('public_key', integrationKey)
        .eq('shop_id', shopId)
        .eq('barbershop_id', barbershopId)
        .eq('active', true)
        .maybeSingle();
      if (integrationError || !integration) {
        return NextResponse.json(
          {
            success: false,
            error: 'Esta integração de marcação já não está disponível.',
          },
          { status: 404 },
        );
      }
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
      integrationId = integration.id;
      if (
        !verifyEnterpriseBookingSessionToken({
          token: request.headers.get('x-silentra-embed-session'),
          integrationId: integration.id,
          shopId,
          allowedOrigins: integration.allowed_origins,
          requestOrigin: getEnterpriseBookingRequestOrigin(request),
          expectedRequestOrigin: new URL(request.url).origin,
        })
      ) {
        return NextResponse.json(
          {
            success: false,
            code: 'EMBED_SESSION_INVALID',
            error:
              'A sessão desta integração expirou. Atualiza a página e tenta novamente.',
          },
          { status: 403 },
        );
      }
      integrationLocationIds = Array.isArray(integration.location_ids)
        ? integration.location_ids
        : [];
      const headerKey = request.headers.get('idempotency-key')?.trim() ?? '';
      if (!UUID_PATTERN.test(headerKey)) {
        return NextResponse.json(
          {
            success: false,
            code: 'IDEMPOTENCY_KEY_REQUIRED',
            error: 'Atualiza a integração e tenta novamente.',
          },
          { status: 400 },
        );
      }
      integrationIdempotencyKey = headerKey;
    }
    const shopRelation = Array.isArray(shop.barbershops)
      ? shop.barbershops[0]
      : shop.barbershops;
    const requestedLocationId =
      typeof locationId === 'string' && locationId.trim()
        ? locationId.trim()
        : null;
    const { data: activeLocations, error: locationsError } = await (
      admin as any
    )
      .from('locations')
      .select(
        'id,name,address,phone,timezone,weekly_schedule,opening_time,closing_time,lunch_start,lunch_end,closed_days,minimum_booking_notice_minutes,auto_confirm_bookings,auto_confirm_manual_bookings,mbway_enabled,mbway_phone,is_default,public_visibility,booking_enabled,active',
      )
      .eq('parent_barbershop_id', barbershopId)
      .eq('active', true)
      .order('name', { ascending: true });
    if (locationsError) {
      console.error(
        '[API_BOOKING_LOCATIONS_ERROR]',
        locationsError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { success: false, error: 'Não foi possível carregar as localizações.' },
        { status: 503 },
      );
    }

    const eligibleLocations = (activeLocations ?? []).filter(
      (location: any) =>
        integrationLocationIds === null ||
        integrationLocationIds.length === 0 ||
        integrationLocationIds.includes(location.id),
    );
    const publicLocations = eligibleLocations.filter(
      (location: any) =>
        location.public_visibility !== false &&
        location.booking_enabled !== false,
    );
    let bookingLocation: any = null;

    if (requestedLocationId) {
      bookingLocation =
        eligibleLocations.find(
          (location: any) => location.id === requestedLocationId,
        ) ?? null;
      if (
        !bookingLocation ||
        bookingLocation.booking_enabled === false ||
        bookingLocation.public_visibility === false
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              'A localização selecionada não está disponível para marcações.',
          },
          { status: 404 },
        );
      }
    } else if (
      eligibleLocations.length === 1 &&
      eligibleLocations[0].booking_enabled !== false
    ) {
      // Preserve current single-location URLs without requiring a new query parameter.
      bookingLocation = activeLocations![0];
    } else if (publicLocations.length === 1) {
      bookingLocation = publicLocations[0];
    } else if (publicLocations.length > 1) {
      return NextResponse.json(
        {
          success: false,
          code: 'BOOKING_LOCATION_REQUIRED',
          error: 'Escolhe a localização onde pretendes fazer a marcação.',
        },
        { status: 409 },
      );
    } else if (eligibleLocations.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'Não existem localizações disponíveis para marcações.',
        },
        { status: 404 },
      );
    }

    if (integrationLocationIds?.length && eligibleLocations.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Esta integração não tem localizações disponíveis para marcações.',
        },
        { status: 404 },
      );
    }

    const bookingTimeZone = bookingLocation?.timezone || 'Europe/Lisbon';
    const bookingDateTime = toZonedDateTimeUtc(
      bookingDate,
      bookingTime,
      bookingTimeZone,
    );
    if (!bookingDateTime)
      return NextResponse.json(
        {
          success: false,
          error:
            'Este horário não existe neste fuso horário devido à mudança da hora. Escolhe outro horário.',
        },
        { status: 400 },
      );

    if (bookingLocation) {
      const { data: serviceAssignment, error: serviceAssignmentError } = await (
        admin as any
      )
        .from('location_services')
        .select('id')
        .eq('barbershop_id', barbershopId)
        .eq('location_id', bookingLocation.id)
        .in('service_id', normalizedServiceIds)
        .eq('active', true);
      if (
        serviceAssignmentError ||
        (serviceAssignment?.length ?? 0) !== normalizedServiceIds.length
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              'O serviço selecionado não está disponível nesta localização.',
          },
          { status: 409 },
        );
      }
      if (normalizedProfessionalId) {
        const {
          data: professionalAssignment,
          error: professionalAssignmentError,
        } = await (admin as any)
          .from('professional_locations')
          .select('id')
          .eq('barbershop_id', barbershopId)
          .eq('location_id', bookingLocation.id)
          .eq('professional_id', normalizedProfessionalId)
          .eq('active', true)
          .maybeSingle();
        if (professionalAssignmentError || !professionalAssignment) {
          return NextResponse.json(
            {
              success: false,
              error:
                'O profissional selecionado não trabalha nesta localização.',
            },
            { status: 409 },
          );
        }
      }
    }

    const bookingRelation = bookingLocation
      ? {
          ...shopRelation,
          address: bookingLocation.address ?? shopRelation?.address,
          phone: bookingLocation.phone ?? shopRelation?.phone,
          weekly_schedule:
            bookingLocation.weekly_schedule ?? shopRelation?.weekly_schedule,
          opening_time:
            bookingLocation.opening_time ?? shopRelation?.opening_time,
          closing_time:
            bookingLocation.closing_time ?? shopRelation?.closing_time,
          lunch_start: bookingLocation.lunch_start ?? shopRelation?.lunch_start,
          lunch_end: bookingLocation.lunch_end ?? shopRelation?.lunch_end,
          closed_days: bookingLocation.closed_days ?? shopRelation?.closed_days,
          minimum_booking_notice_minutes:
            bookingLocation.minimum_booking_notice_minutes ??
            shopRelation?.minimum_booking_notice_minutes,
          mbway_enabled:
            bookingLocation.mbway_enabled ?? shopRelation?.mbway_enabled,
          mbway_phone: bookingLocation.mbway_phone ?? shopRelation?.mbway_phone,
        }
      : shopRelation;
    const requiresBirthDate =
      barbershopId !== AGENDA_DO_VICTOR_BARBERSHOP_ID &&
      bookingRelation?.require_birth_date !== false;
    let prepaymentSettings: {
      mbwayPhone: string;
      whatsappPhone: string;
    } | null = null;
    let birthDate: string | null = null;
    let existingCustomerId: string | null = tokenMatchedCustomer?.id ?? null;
    try {
      if (tokenMatchedCustomer) {
        birthDate =
          tokenMatchedCustomer.birthDate &&
          isValidBirthDate(tokenMatchedCustomer.birthDate)
            ? tokenMatchedCustomer.birthDate
            : null;
      } else {
        const existingCustomer = await findPublicBookingCustomer({
          barbershopId,
          email,
          phone,
        });
        existingCustomerId = existingCustomer?.id ?? null;
        if (
          existingCustomer?.birthDate &&
          isValidBirthDate(existingCustomer.birthDate)
        ) {
          birthDate = existingCustomer.birthDate;
        }
      }

      if (!birthDate && birthDateInput && isValidBirthDate(birthDateInput)) {
        birthDate = birthDateInput;
      }
    } catch (error) {
      console.error(
        '[API_BOOKING_CUSTOMER_LOOKUP_ERROR]',
        error instanceof Error ? error.name : 'UNKNOWN',
      );
      return NextResponse.json(
        {
          success: false,
          error: 'Não foi possível verificar os dados do cliente.',
        },
        { status: 503 },
      );
    }

    if (requiresBirthDate && (!birthDate || !isValidBirthDate(birthDate)))
      return NextResponse.json(
        {
          success: false,
          error:
            'Precisamos da tua data de nascimento para concluir a marcação.',
        },
        { status: 400 },
      );

    if (existingCustomerId && !birthDateInput) {
      // The client already has a birth date stored in the barbershop profile.
      // No need to expose that value back to the browser.
    } else if (existingCustomerId && birthDateInput && birthDate) {
      const { error: birthDateUpdateError } = await admin
        .from('users')
        .update({ birth_date: birthDate })
        .eq('id', existingCustomerId)
        .eq('barbershop_id', barbershopId)
        .eq('role', 'client')
        .is('birth_date', null);
      if (birthDateUpdateError) {
        console.error(
          '[API_BOOKING_CUSTOMER_BIRTHDATE_UPDATE_ERROR]',
          birthDateUpdateError.code ?? 'UNKNOWN',
        );
      }
    }

    const barbershopName = shopRelation?.name || 'Barbearia';
    const barbershopAddress =
      bookingLocation?.address ||
      shopRelation?.address ||
      'Endereço sob consulta';
    const minimumNoticeMinutes = Math.max(
      0,
      Math.min(
        43200,
        Number(bookingRelation?.minimum_booking_notice_minutes ?? 0),
      ),
    );
    if (
      isBeforeMinimumBookingNotice(
        bookingDate,
        bookingTime,
        minimumNoticeMinutes,
        new Date(),
        bookingTimeZone,
      )
    )
      return NextResponse.json(
        {
          success: false,
          error:
            'Este horário não respeita a antecedência mínima da barbearia. Escolhe um horário mais distante.',
        },
        { status: 409 },
      );
    const selectedWeekday = getZonedWeekday(bookingDate, bookingTimeZone);
    if (selectedWeekday === null)
      return NextResponse.json(
        {
          success: false,
          error: 'Data inválida para a localização selecionada.',
        },
        { status: 400 },
      );
    const { data: selectedProfessional, error: selectedProfessionalError } =
      normalizedProfessionalId
        ? await admin
            .from('professionals')
            .select(
              'id,weekly_schedule,buffer_minutes,accepts_multiple_services',
            )
            .eq('id', normalizedProfessionalId)
            .eq('barbershop_id', barbershopId)
            .maybeSingle()
        : { data: null, error: null };
    if (
      selectedProfessionalError ||
      (normalizedProfessionalId && !selectedProfessional)
    )
      return NextResponse.json(
        {
          success: false,
          error: 'O barbeiro selecionado não está disponível nesta barbearia.',
        },
        { status: 400 },
      );
    const shopSchedule = normalizeWeeklySchedule(
      bookingRelation?.weekly_schedule,
      bookingRelation,
    );
    const effectiveSchedule = selectedProfessional?.weekly_schedule
      ? normalizeWeeklySchedule(selectedProfessional.weekly_schedule)
      : shopSchedule;
    const daySchedule = getDailySchedule(effectiveSchedule, selectedWeekday);
    const requestedStart = timeToMinutes(bookingTime);
    const { data: selectedServiceRows, error: serviceError } = await admin
      .from('services')
      .select(
        'id,name,duration,buffer_minutes,price,prepayment_enabled,prepayment_scope,prepayment_amount_type,prepayment_amount',
      )
      .in('id', normalizedServiceIds)
      .eq('barbershop_id', barbershopId)
      .eq('is_active', true);
    const selectedServices = normalizedServiceIds
      .map((id) =>
        (selectedServiceRows ?? []).find((item: any) => item.id === id),
      )
      .filter(Boolean) as any[];
    const selectedService = selectedServices[0] ?? null;
    let selectedBundle: { id: string; price: number; serviceIds: string[]; bundleCount: number } | null = null;
    if (typeof bundleId === 'string' && bundleId) {
      let configuredIds: string[] = submittedBundleServiceIds;
      let verifiedBundle: any = null;
      if (!(integrationId && integrationIdempotencyKey)) {
        const { data: bundle, error: bundleLookupError } = await admin
          .from('service_bundles')
          .select('id,service_ids,price,is_active')
          .eq('id', bundleId)
          .eq('barbershop_id', barbershopId)
          .eq('is_active', true)
          .maybeSingle();
        verifiedBundle = bundle;
        configuredIds = [...((bundle as any)?.service_ids ?? [])];
        const regularBundleTotal = configuredIds.reduce((sum, id) => {
          const item = selectedServices.find((serviceItem) => serviceItem.id === id);
          return sum + Number(item?.price ?? 0);
        }, 0);
        if (
          bundleLookupError || !bundle || configuredIds.length < 2 ||
          configuredIds.some((id) => !normalizedServiceIds.includes(id)) ||
          Number(bundle.price) !== bundlePrice || Number(bundle.price) >= regularBundleTotal
        ) {
          return NextResponse.json(
            { success: false, error: 'Este bundle foi atualizado ou já não está disponível. Atualiza a página e tenta novamente.' },
            { status: 409 },
          );
        }
      }
      const bundleRegularTotal = configuredIds.reduce((sum, id) => {
        const item = selectedServices.find((serviceItem) => serviceItem.id === id);
        return sum + Number(item?.price ?? 0);
      }, 0);
      const bundleCount = configuredIds.length
        ? Math.min(3, ...configuredIds.map((id) => normalizedServiceQuantities[id] ?? 0))
        : 0;
      if (
        configuredIds.length < 2 || configuredIds.some((id) => !normalizedServiceIds.includes(id)) ||
        !Number.isInteger(bundleCount) || bundleCount < 1 ||
        !Number.isFinite(bundleRegularTotal) || bundleRegularTotal <= Number(bundlePrice)
      ) return NextResponse.json({ success: false, error: 'O bundle não corresponde às quantidades selecionadas.' }, { status: 409 });
      selectedBundle = {
        id: bundleId,
        price: Number(verifiedBundle?.price ?? bundlePrice),
        serviceIds: configuredIds,
        bundleCount,
      };
    }
    if (
      selectedProfessional?.accepts_multiple_services === false &&
      selectedServices.length > 1
    )
      return NextResponse.json(
        {
          success: false,
          error:
            'Este profissional só aceita um serviço por marcação. Seleciona apenas um serviço.',
        },
        { status: 409 },
      );
    if (
      serviceError ||
      selectedServices.length !== normalizedServiceIds.length ||
      !selectedService
    )
      return NextResponse.json(
        {
          success: false,
          error: 'Um ou mais serviços estão indisponíveis nesta barbearia.',
        },
        { status: 400 },
      );
    if (normalizedProfessionalId) {
      const {
        data: professionalAssignments,
        error: professionalAssignmentsError,
      } = await admin
        .from('professional_service_assignments')
        .select('service_id')
        .eq('barbershop_id', barbershopId)
        .eq('professional_id', normalizedProfessionalId);
      if (professionalAssignmentsError)
        return NextResponse.json(
          {
            success: false,
            error: 'Não foi possível validar os serviços deste profissional.',
          },
          { status: 503 },
        );
      const assignedIds = new Set(
        (professionalAssignments ?? []).map((item: any) => item.service_id),
      );
      if (
        assignedIds.size > 0 &&
        normalizedServiceIds.some((id) => !assignedIds.has(id))
      )
        return NextResponse.json(
          {
            success: false,
            error:
              'O profissional escolhido não realiza todos os serviços selecionados.',
          },
          { status: 409 },
        );
    }
    let hasCompletedVisit = false;
    if (existingCustomerId) {
      const { data: previousVisit, error: previousVisitError } = await admin
        .from('appointments')
        .select('id')
        .eq('barbershop_id', barbershopId)
        .eq('client_id', existingCustomerId)
        .eq('status', 'completed')
        .limit(1)
        .maybeSingle();
      if (previousVisitError) {
        console.error(
          '[API_BOOKING_PREPAYMENT_HISTORY_ERROR]',
          previousVisitError.code ?? 'UNKNOWN',
        );
        return NextResponse.json(
          {
            success: false,
            error: 'Não foi possível verificar o histórico do cliente.',
          },
          { status: 503 },
        );
      }
      hasCompletedVisit = Boolean(previousVisit);
    }

    const regularServicePriceCents = selectedServices.reduce(
      (total, item) => total + Math.round(Number(item.price ?? 0) * 100) * normalizedServiceQuantities[item.id],
      0,
    );
    const bundleRegularPriceCents = selectedBundle
      ? selectedBundle.serviceIds.reduce((total, id) => {
          const item = selectedServices.find((serviceItem) => serviceItem.id === id);
          return total + Math.round(Number(item?.price ?? 0) * 100);
        }, 0)
      : 0;
    const totalServicePriceCents = selectedBundle
      ? regularServicePriceCents - selectedBundle.bundleCount * (bundleRegularPriceCents - Math.round(selectedBundle.price * 100))
      : regularServicePriceCents;
    const requiredPrepaymentServices = selectedServices.filter((item) => {
      const scope = item.prepayment_scope ?? 'all';
      return (
        item.prepayment_enabled === true &&
        (scope === 'all' ||
          (scope === 'new_clients' && !hasCompletedVisit) ||
          (scope === 'returning_clients' && hasCompletedVisit))
      );
    });
    isPrepayment = isPrepayment || requiredPrepaymentServices.length > 0;

    let expectedPrepaymentAmountCents: number | null = null;
    if (isPrepayment) {
      if (
        !Number.isFinite(totalServicePriceCents) ||
        totalServicePriceCents <= 0
      )
        return NextResponse.json(
          {
            success: false,
            error: 'O total dos serviços não permite pré-pagamento.',
          },
          { status: 409 },
        );

      expectedPrepaymentAmountCents = 0;
      for (const item of selectedServices) {
        const itemPriceCents = Math.round(Number(item.price ?? 0) * 100);
        if (!Number.isFinite(itemPriceCents) || itemPriceCents < 0)
          return NextResponse.json(
            { success: false, error: 'O preço de um dos serviços é inválido.' },
            { status: 409 },
          );
        const isRequired = requiredPrepaymentServices.some(
          (required) => required.id === item.id,
        );
        const amountType = isRequired
          ? (item.prepayment_amount_type ?? 'full')
          : 'full';
        const configuredAmount = Number(item.prepayment_amount ?? 0);
        let itemPrepaymentCents = itemPriceCents;
        if (isRequired && amountType === 'percentage') {
          if (
            !Number.isFinite(configuredAmount) ||
            configuredAmount <= 0 ||
            configuredAmount > 100
          )
            return NextResponse.json(
              {
                success: false,
                error:
                  'A percentagem de pré-pagamento de um serviço é inválida.',
              },
              { status: 409 },
            );
          itemPrepaymentCents = Math.round(
            (itemPriceCents * configuredAmount) / 100,
          );
        } else if (isRequired && amountType === 'fixed') {
          if (!Number.isFinite(configuredAmount) || configuredAmount <= 0)
            return NextResponse.json(
              {
                success: false,
                error:
                  'O valor fixo de pré-pagamento de um serviço é inválido.',
              },
              { status: 409 },
            );
          itemPrepaymentCents = Math.round(configuredAmount * 100);
        } else if (isRequired && amountType !== 'full') {
          return NextResponse.json(
            {
              success: false,
              error:
                'A configuração de pré-pagamento de um serviço é inválida.',
            },
            { status: 409 },
          );
        }
        if (
          isRequired &&
          (itemPrepaymentCents <= 0 || itemPrepaymentCents > itemPriceCents)
        )
          return NextResponse.json(
            {
              success: false,
              error: 'O valor de pré-pagamento de um serviço não é válido.',
            },
            { status: 409 },
          );
        expectedPrepaymentAmountCents += itemPrepaymentCents * normalizedServiceQuantities[item.id];
      }
      if (selectedBundle && regularServicePriceCents > 0) {
        expectedPrepaymentAmountCents = Math.round(
          expectedPrepaymentAmountCents * totalServicePriceCents / regularServicePriceCents,
        );
      }
    }

    if (isPrepayment) {
      const { data: effectivePlan, error: planError } = await admin.rpc(
        'get_effective_billing_plan_for_barbershop',
        { p_barbershop_id: barbershopId },
      );
      const mbwayPhone = String(shopRelation?.mbway_phone ?? '').trim();
      const whatsappPhone = String(shopRelation?.phone ?? '').trim();
      const validPhone = (value: string) => {
        const digits = value.replace(/\D/g, '');
        return digits.length >= 9 && digits.length <= 15;
      };
      if (
        planError ||
        !['pro', 'team', 'enterprise'].includes(
          String(effectivePlan ?? '').toLowerCase(),
        )
      )
        return NextResponse.json(
          {
            success: false,
            error:
              'O pré-pagamento MB WAY está disponível apenas nos planos Pro e Enterprise.',
          },
          { status: 403 },
        );
      if (shopRelation?.mbway_enabled !== true || !validPhone(mbwayPhone))
        return NextResponse.json(
          {
            success: false,
            error:
              'O pré-pagamento MB WAY não está configurado nesta barbearia.',
          },
          { status: 409 },
        );
      if (!validPhone(whatsappPhone))
        return NextResponse.json(
          {
            success: false,
            error:
              'A barbearia ainda não configurou o número de telefone/WhatsApp.',
          },
          { status: 409 },
        );
      prepaymentSettings = { mbwayPhone, whatsappPhone };
    }

    if (
      isPrepayment &&
      (!Number.isFinite(totalServicePriceCents) || totalServicePriceCents <= 0)
    )
      return NextResponse.json(
        {
          success: false,
          error: 'Este serviço não tem um valor válido para pré-pagamento.',
        },
        { status: 409 },
      );
    const durationMinutes = selectedServices.reduce(
      (total, item) => total + Math.max(1, Number(item.duration ?? 30)) * normalizedServiceQuantities[item.id],
      0,
    );
    if (durationMinutes > 1440)
      return NextResponse.json({ success: false, error: 'A duração total da marcação não pode ultrapassar 24 horas.' }, { status: 400 });
    const serviceBufferMinutes = Math.min(
      120,
      selectedServices.reduce(
        (total, item) => total + Math.max(0, Number(item.buffer_minutes ?? 0)) * normalizedServiceQuantities[item.id],
        0,
      ),
    );
    const bufferMinutes =
      selectedProfessional?.buffer_minutes == null
        ? serviceBufferMinutes
        : Math.max(
            0,
            Math.min(120, Number(selectedProfessional.buffer_minutes ?? 0)),
          );
    const requestedEnd = requestedStart + durationMinutes + bufferMinutes;
    if (daySchedule.day_off)
      return NextResponse.json(
        {
          success: false,
          error: normalizedProfessionalId
            ? 'O barbeiro está de folga neste dia. Escolhe outro horário.'
            : 'A barbearia está fechada neste dia. Escolhe outro dia.',
        },
        { status: 409 },
      );
    if (!isSlotWithinDailySchedule(daySchedule, requestedStart, requestedEnd))
      return NextResponse.json(
        {
          success: false,
          error:
            'Este horário está fora dos períodos de trabalho ou coincide com uma pausa.',
        },
        { status: 409 },
      );
    const { data: blocks, error: blocksError } = await admin
      .from('schedule_blocks')
      .select('location_id,professional_id,start_time,end_time,reason')
      .eq('barbershop_id', barbershopId)
      .eq('date', bookingDate);
    if (blocksError && blocksError.code !== '42P01') {
      console.error(
        '[API_BOOKING_BLOCKS_ERROR]',
        blocksError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        {
          success: false,
          error: 'Não foi possível validar os horários bloqueados.',
        },
        { status: 503 },
      );
    }
    const matchingBlock = (blocks ?? []).find((block: any) => {
      if (
        bookingLocation &&
        block.location_id &&
        block.location_id !== bookingLocation.id &&
        (!normalizedProfessionalId ||
          block.professional_id !== normalizedProfessionalId)
      )
        return false;
      if (
        normalizedProfessionalId &&
        block.professional_id &&
        block.professional_id !== normalizedProfessionalId
      )
        return false;
      if (!block.start_time || !block.end_time) return true;
      return overlaps(
        requestedStart,
        requestedEnd,
        timeToMinutes(block.start_time),
        timeToMinutes(block.end_time),
      );
    });
    if (matchingBlock) {
      const interval =
        matchingBlock.start_time && matchingBlock.end_time
          ? ` (${matchingBlock.start_time.slice(0, 5)}–${matchingBlock.end_time.slice(0, 5)})`
          : ' (todo o dia)';
      return NextResponse.json(
        {
          success: false,
          error: `${matchingBlock.reason?.trim() || 'Este horário está bloqueado.'}${interval}`,
        },
        { status: 409 },
      );
    }
    const bookingStatus = isPrepayment ? 'prepayment_pending' : 'pending';
    const bookingPrimaryServiceId =
      requiredPrepaymentServices[0]?.id ??
      (isPrepayment
        ? selectedServices.find((item) => Number(item.price ?? 0) > 0)?.id
        : null) ??
      selectedService.id;
    const bookingServiceNames = selectedServices
      .map((item) => `${item.name || 'Serviço'}${normalizedServiceQuantities[item.id] > 1 ? ` × ${normalizedServiceQuantities[item.id]}` : ''}`)
      .join(' + ');
    const totalServicePrice = totalServicePriceCents / 100;
    const rateLimitSecret = process.env.RATE_LIMIT_SECRET;
    if (
      integrationId &&
      integrationIdempotencyKey &&
      (!rateLimitSecret || rateLimitSecret.length < 32)
    ) {
      return NextResponse.json(
        {
          success: false,
          code: 'IDEMPOTENCY_UNAVAILABLE',
          error: 'O serviço de marcações está temporariamente indisponível.',
        },
        { status: 503 },
      );
    }
    const requestFingerprint =
      integrationId && integrationIdempotencyKey
        ? createHmac('sha256', rateLimitSecret!)
            .update(
              JSON.stringify({
                shopId,
                locationId: bookingLocation?.id ?? null,
                serviceIds: normalizedServiceIds,
                serviceQuantities: normalizedServiceQuantities,
                bundleId: selectedBundle?.id ?? null,
                bundlePrice: selectedBundle?.price ?? null,
                bundleServiceIds: selectedBundle?.serviceIds ?? null,
                date: bookingDate,
                slot: bookingTime,
                professionalId: normalizedProfessionalId,
                customerName: name,
                customerPhone: phone,
                customerEmail: email,
                customerBirthDate: birthDate,
                customerNote: normalizedCustomerNote,
                marketingEmailConsent,
                prepayment: isPrepayment,
              }),
            )
            .digest('hex')
        : null;
    const multiServiceBookingArgs = {
      p_barbershop_id: barbershopId,
      p_location_id: bookingLocation?.id ?? null,
      p_service_ids: normalizedServiceIds,
      p_primary_service_id: bookingPrimaryServiceId,
      p_professional_id: normalizedProfessionalId,
      p_date_hour: bookingDateTime.toISOString(),
      p_duration_minutes: durationMinutes,
      p_buffer_minutes: bufferMinutes,
      p_manual_name: name,
      p_manual_phone: phone,
      p_manual_email: email,
      p_manual_birth_date: birthDate,
      p_status: bookingStatus,
      p_customer_note: normalizedCustomerNote || null,
      p_service_quantities: normalizedServiceQuantities,
      p_bundle_service_ids: selectedBundle?.serviceIds ?? null,
      p_bundle_price: selectedBundle?.price ?? null,
      p_bundle_id: selectedBundle?.id ?? null,
      p_prepayment_amount:
        isPrepayment && expectedPrepaymentAmountCents !== null
          ? expectedPrepaymentAmountCents / 100
          : null,
    };
    const bookingRpcResult =
      integrationId && integrationIdempotencyKey && requestFingerprint
        ? await (admin as any).rpc(
            selectedBundle
              ? 'create_multi_service_booking_for_integration_with_quantities_atomic'
              : 'create_multi_service_booking_for_integration_with_quantities_atomic',
            {
              ...multiServiceBookingArgs,
              p_integration_id: integrationId,
              p_idempotency_key: integrationIdempotencyKey,
              p_request_hash: requestFingerprint,
              p_shop_id: shopId,
            },
          )
        : await (admin as any).rpc(
            'create_multi_service_booking_with_quantities_atomic',
            multiServiceBookingArgs,
          );
    const rpcData = bookingRpcResult.data as any;
    const appointment = integrationId ? rpcData?.appointment : rpcData;
    const replayed = integrationId && rpcData?.replayed === true;
    const createError = bookingRpcResult.error;
    if (createError || !appointment) {
      if (integrationId) {
        const errorMessage = String(createError?.message ?? '');
        const safeErrorCode = errorMessage.includes(
          'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST',
        )
          ? 'IDEMPOTENCY_KEY_CONFLICT'
          : errorMessage.includes('BOOKING_INTEGRATION_UNAVAILABLE')
            ? 'INTEGRATION_UNAVAILABLE'
            : createError?.code === '23P01' ||
                createError?.code === '23505' ||
                errorMessage.includes('BOOKING_CONFLICT')
              ? 'BOOKING_CONFLICT'
              : 'BOOKING_CREATE_FAILED';
        await admin.from('booking_integration_events').insert({
          integration_id: integrationId,
          event_type: 'booking.failed',
          outcome: 'error',
          error_code: safeErrorCode,
          location_id: bookingLocation?.id ?? null,
        });
      }
      if (
        createError?.message?.includes(
          'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST',
        )
      ) {
        return NextResponse.json(
          {
            success: false,
            code: 'IDEMPOTENCY_KEY_CONFLICT',
            error:
              'Esta tentativa de marcação já foi utilizada com dados diferentes. Atualiza o formulário e tenta novamente.',
          },
          { status: 409 },
        );
      }
      if (
        createError?.message?.includes('SERVICE_BUNDLE_CHANGED') ||
        createError?.message?.includes('SERVICE_BUNDLE_NOT_AVAILABLE') ||
        createError?.message?.includes('SERVICE_BUNDLE_PRICE_NOT_DISCOUNTED') ||
        createError?.message?.includes('SERVICE_BUNDLE_NOT_APPLICABLE') ||
        createError?.message?.includes('SERVICE_BUNDLE_REQUEST_INVALID')
      ) {
        return NextResponse.json(
          {
            success: false,
            code: 'BUNDLE_UNAVAILABLE',
            error: 'Este bundle foi atualizado ou já não está disponível. Atualiza a página e tenta novamente.',
          },
          { status: 409 },
        );
      }
      if (
        createError?.message?.includes('IDEMPOTENT_BOOKING_NO_LONGER_AVAILABLE')
      ) {
        return NextResponse.json(
          {
            success: false,
            code: 'IDEMPOTENT_BOOKING_UNAVAILABLE',
            error:
              'Não foi possível recuperar esta marcação. Contacta a barbearia antes de submeter novamente.',
          },
          { status: 409 },
        );
      }
      if (createError?.message?.includes('BOOKING_DURATION_INVALID'))
        return NextResponse.json({ success: false, error: 'A duração da marcação é inválida.' }, { status: 400 });
      if (createError?.message?.includes('BOOKING_SERVICE_QUANTITIES_INVALID'))
        return NextResponse.json({ success: false, error: 'A quantidade de serviços é inválida.' }, { status: 400 });
      if (createError?.message?.includes('BOOKING_SERVICE_QUANTITIES_MISMATCH'))
        return NextResponse.json({ success: false, error: 'As quantidades já não correspondem aos serviços selecionados. Atualiza e tenta novamente.' }, { status: 409 });
      if (
        createError?.code === '23P01' ||
        createError?.code === '23505' ||
        createError?.message?.includes('BOOKING_CONFLICT')
      )
        return NextResponse.json(
          {
            success: false,
            error: 'Este horário acabou de ser reservado por outra pessoa.',
          },
          { status: 409 },
        );
      if (
        createError?.message === 'PROFESSIONAL_DAY_OFF' ||
        createError?.message === 'BOOKING_OUTSIDE_WORKING_HOURS' ||
        createError?.message === 'BOOKING_OVERLAPS_BREAK'
      )
        return NextResponse.json(
          {
            success: false,
            error:
              'O horário já não está disponível de acordo com o horário definido para este barbeiro.',
          },
          { status: 409 },
        );
      if (
        createError?.message === 'BOOKING_BARBERSHOP_CLOSED_DAY' ||
        createError?.message === 'BARBERSHOP_CLOSED_DAY'
      )
        return NextResponse.json(
          {
            success: false,
            error: 'A barbearia está fechada neste dia. Escolhe outro dia.',
          },
          { status: 409 },
        );
      if (
        createError?.message === 'BOOKING_LOCATION_REQUIRED' ||
        createError?.message === 'BOOKING_LOCATION_NOT_AVAILABLE'
      )
        return NextResponse.json(
          {
            success: false,
            error: 'Escolhe uma localização válida para esta marcação.',
          },
          { status: 409 },
        );
      if (
        createError?.message === 'BOOKING_SERVICE_NOT_AVAILABLE' ||
        createError?.message === 'BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION' ||
        createError?.message === 'PROFESSIONAL_SERVICE_NOT_ASSIGNED'
      )
        return NextResponse.json(
          {
            success: false,
            error: 'O serviço selecionado já não está disponível.',
          },
          { status: 409 },
        );
      if (
        createError?.message === 'BOOKING_PROFESSIONAL_NOT_AVAILABLE' ||
        createError?.message ===
          'BOOKING_PROFESSIONAL_NOT_AVAILABLE_AT_LOCATION'
      )
        return NextResponse.json(
          {
            success: false,
            error: 'O profissional selecionado já não está disponível.',
          },
          { status: 409 },
        );
      if (
        createError?.message === 'BOOKING_PREPAYMENT_REQUIRED' ||
        createError?.message === 'BOOKING_PREPAYMENT_NOT_CONFIGURED' ||
        createError?.message === 'BOOKING_PREPAYMENT_PRO_REQUIRED'
      )
        return NextResponse.json(
          {
            success: false,
            error:
              'Este serviço exige pré-pagamento MB WAY. Verifica a configuração da barbearia e tenta novamente.',
          },
          { status: 409 },
        );
      if (createError?.message === 'BOOKING_PREPAYMENT_AMOUNT_INVALID')
        return NextResponse.json(
          {
            success: false,
            error:
              'Este serviço já não tem um valor válido para pré-pagamento.',
          },
          { status: 409 },
        );
      // Keep database diagnostics actionable without logging the rejected row,
      // which contains customer PII such as name, email and phone.
      const notNullViolation = createError?.message?.match(
        /null value in column "([^"]+)" of relation "([^"]+)" violates not-null constraint/i,
      );
      console.error('[API_BOOKING_ATOMIC_CREATE_ERROR]', {
        code: createError?.code ?? 'UNKNOWN',
        failedColumn: notNullViolation?.[1] ?? null,
        failedRelation: notNullViolation?.[2] ?? null,
      });
      return NextResponse.json(
        {
          success: false,
          error: 'Não foi possível efetuar a marcação. Tenta novamente.',
        },
        { status: 500 },
      );
    }
    if (replayed) {
      const replayPaymentExpiresAt = isPrepayment
        ? (appointment.payment_expires_at as string | null)
        : null;
      const replayPaymentAmount = isPrepayment
        ? Number(appointment.payment_amount ?? 0)
        : 0;
      const replayPaymentInvalid =
        isPrepayment &&
        (appointment.status !== 'pending' ||
          appointment.payment_status !== 'awaiting_review' ||
          !replayPaymentExpiresAt ||
          replayPaymentAmount <= 0 ||
          (!selectedBundle &&
            (expectedPrepaymentAmountCents === null ||
              Math.round(replayPaymentAmount * 100) !== expectedPrepaymentAmountCents)) ||
          appointment.payment_method !== 'mbway');
      if (replayPaymentInvalid) {
        return NextResponse.json(
          {
            success: false,
            code: 'PREPAYMENT_REPLAY_UNAVAILABLE',
            error:
              'Não foi possível recuperar o estado do pré-pagamento. Contacta a barbearia antes de repetir a marcação.',
          },
          {
            status: 409,
            headers: {
              'Cache-Control': 'no-store',
              'Idempotency-Replayed': 'true',
            },
          },
        );
      }
      return NextResponse.json(
        {
          success: true,
          replayed: true,
          message: isPrepayment
            ? appointment.payment_reported_at
              ? 'O pagamento já foi comunicado. Aguarda a validação da barbearia.'
              : 'Pedido MB WAY recebido. Efetua o pagamento em 15 minutos e comunica-o na área As minhas marcações.'
            : appointment.status === 'scheduled'
              ? 'Marcação confirmada com sucesso!'
              : 'Pedido de marcação recebido. Aguarda a confirmação da barbearia.',
          payment: isPrepayment
            ? {
                method: 'mbway',
                amount: replayPaymentAmount,
                mbwayPhone: prepaymentSettings!.mbwayPhone,
                whatsappPhone: prepaymentSettings!.whatsappPhone,
                expiresAt: replayPaymentExpiresAt,
              }
            : null,
          booking: {
            id: appointment.id,
            barbershopId: appointment.barbershop_id,
            serviceId: appointment.service_id,
            serviceIds: normalizedServiceIds,
            serviceNames: selectedServices.map(
              (item) => `${item.name || 'Serviço'}${normalizedServiceQuantities[item.id] > 1 ? ` × ${normalizedServiceQuantities[item.id]}` : ''}`,
            ),
            totalPrice: Number(appointment.service_price ?? totalServicePrice),
            durationMinutes,
            dateHour: appointment.date_hour,
            status: appointment.status,
            locationId: appointment.location_id ?? bookingLocation?.id ?? null,
          },
        },
        {
          status: 200,
          headers: {
            'Cache-Control': 'no-store',
            'Idempotency-Replayed': 'true',
          },
        },
      );
    }
    // The database RPC reserves the slot and stores all payment metadata in the same transaction.
    await recordAppointmentActivity(admin, {
      barbershopId,
      appointmentId: appointment.id,
      event: 'created',
      actorType: 'customer',
      actorId: existingCustomerId,
      actorName: name,
      metadata: {
        newStatus: appointment.status ?? 'pending',
        bookingTermsAccepted: true,
        bookingTermsVersion: BOOKING_POLICY_VERSION,
        bookingTermsAcceptedAt: new Date().toISOString(),
      },
    });

    if (marketingEmailConsent && email) {
      const { error: consentError } = await admin
        .from('marketing_contact_preferences')
        .upsert(
          {
            barbershop_id: barbershopId,
            client_id: existingCustomerId,
            email: email.toLowerCase(),
            email_consent_at: new Date().toISOString(),
            email_consent_source: 'public_booking',
            email_unsubscribed_at: null,
            email_preference_updated_by: null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'barbershop_id,email' },
        );
      if (consentError) {
        // Marketing consent is optional: do not undo an already-created booking.
        console.error(
          '[API_BOOKING_MARKETING_CONSENT_ERROR]',
          consentError.code ?? 'UNKNOWN',
        );
      }
    }

    const paymentExpiresAt = isPrepayment
      ? (appointment.payment_expires_at as string | null)
      : null;
    const paymentAmount = isPrepayment
      ? Number(appointment.payment_amount ?? 0)
      : 0;
    const paymentAmountChanged =
      isPrepayment &&
      expectedPrepaymentAmountCents !== null &&
      Math.round(paymentAmount * 100) !== expectedPrepaymentAmountCents;
    if (
      isPrepayment &&
      (appointment.status !== 'pending' ||
        appointment.payment_status !== 'awaiting_review' ||
        !paymentExpiresAt ||
        paymentAmount <= 0 ||
        expectedPrepaymentAmountCents === null ||
        paymentAmountChanged ||
        appointment.payment_method !== 'mbway')
    ) {
      const cancelledAt = new Date().toISOString();
      const { error: cleanupError } = await admin
        .from('appointments')
        .update({
          status: 'cancelled',
          payment_status: 'rejected',
          payment_reviewed_at: cancelledAt,
          cancelled_at: cancelledAt,
          cancellation_reason: paymentAmountChanged
            ? 'As condições de pré-pagamento foram alteradas durante a reserva.'
            : 'Metadados de pré-pagamento MB WAY não foram preparados.',
          cancellation_actor: 'system',
          cancellation_actor_name: 'Sistema',
        })
        .eq('id', appointment.id)
        .eq('barbershop_id', barbershopId)
        .in('status', ['pending', 'scheduled']);

      if (cleanupError) {
        console.error('[BOOKING_PREPAYMENT_CLEANUP_ERROR]', {
          appointmentId: appointment.id,
          code: cleanupError.code ?? 'UNKNOWN',
        });
      }
      console.error('[BOOKING_PREPAYMENT_METADATA_MISSING]', {
        appointmentId: appointment.id,
        appointmentStatus: appointment.status,
        hasPaymentExpiry: Boolean(paymentExpiresAt),
        hasPaymentAmount: paymentAmount > 0,
        paymentMethod: appointment.payment_method ?? null,
        paymentStatus: appointment.payment_status ?? null,
        paymentAmountChanged,
        expectedPaymentAmountCents: expectedPrepaymentAmountCents,
        actualPaymentAmountCents: Math.round(paymentAmount * 100),
      });
      return NextResponse.json(
        {
          success: false,
          error: paymentAmountChanged
            ? 'O valor do pré-pagamento foi atualizado. Atualiza a página e confirma novamente.'
            : 'Não foi possível preparar o pré-pagamento. Tenta novamente.',
        },
        { status: paymentAmountChanged ? 409 : 503 },
      );
    }

    try {
      await notifyBarbersOfNewBooking({
        appointmentId: appointment.id,
        barbershopId,
        professionalId: normalizedProfessionalId,
        customerName: name,
        customerPhone: phone,
        customerEmail: email,
        serviceName: bookingServiceNames,
        date: bookingDate,
        time: bookingTime,
        durationMinutes,
        status: appointment.status === 'scheduled' ? 'confirmed' : 'pending',
        prepaymentReview: isPrepayment
          ? {
              amount: paymentAmount,
              expiresAt: paymentExpiresAt!,
              method: 'mbway' as const,
            }
          : undefined,
      });
    } catch (error) {
      console.error(
        '[BARBER_BOOKING_NOTIFICATION_ERROR]',
        error instanceof Error ? error.name : 'UNKNOWN',
      );
    }

    let pushDelivery = email
      ? unknownCustomerWebPushDelivery()
      : noRecipientCustomerWebPushDelivery();
    if (email) {
      try {
        const pushResult = await sendWebPushToCustomerEmail(email, {
          title:
            appointment.status === 'scheduled'
              ? 'Marcação confirmada · ' + barbershopName
              : isPrepayment
                ? 'Pedido MB WAY recebido · ' + barbershopName
                : 'Pedido recebido · ' + barbershopName,
          body: isPrepayment
            ? 'Efetua o pagamento em 15 minutos e comunica-o na área de cliente.'
            : bookingServiceNames + ' · ' + bookingDate + ' às ' + bookingTime,
          url: '/my-bookings',
          tag: 'customer-booking-' + appointment.id,
        });
        pushDelivery = summarizeCustomerWebPushDelivery(pushResult);
      } catch (pushError) {
        pushDelivery = unknownCustomerWebPushDelivery();
        console.error(
          '[CUSTOMER_BOOKING_PUSH_ERROR]',
          pushError instanceof Error ? pushError.name : 'UNKNOWN',
        );
      }
    }

    let emailDeliveryStatus:
      'accepted' | 'failed' | 'unknown' | 'deferred' | 'no_recipient' = email
      ? isPrepayment
        ? 'deferred'
        : 'failed'
      : 'no_recipient';
    let emailAttempted = false;
    let emailSentCount = 0;
    let emailFailedCount = 0;

    if (appointment.status === 'scheduled') {
      emailAttempted = true;
      try {
        const emailResult = await sendBookingConfirmationEmail({
          to: email,
          clientName: name,
          serviceName: bookingServiceNames,
          servicePrice: totalServicePrice,
          date: bookingDate,
          time: bookingTime,
          durationMinutes,
          appointmentId: appointment.id,
          barbershopId,
          barbershopName,
          barbershopAddress,
        });
        emailDeliveryStatus = classifyEmailDelivery(emailResult);
        if (!emailResult.success) {
          emailFailedCount = emailDeliveryStatus === 'failed' ? 1 : 0;
          console.error('[BOOKING_CONFIRMATION_EMAIL_FAILED]', {
            appointmentId: appointment.id,
            error: emailResult.error,
          });
        } else {
          emailDeliveryStatus = 'accepted';
          emailSentCount = 1;
        }
      } catch (error) {
        emailDeliveryStatus = 'unknown';
        console.error('[BOOKING_CONFIRMATION_EMAIL_ERROR]', {
          appointmentId: appointment.id,
          error: error instanceof Error ? error.message : 'UNKNOWN',
        });
      }
    } else if (isPrepayment && email) {
      emailDeliveryStatus = 'failed';
      emailAttempted = true;
      const paymentDeadline = new Intl.DateTimeFormat('pt-PT', {
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone: bookingLocation?.timezone || 'Europe/Lisbon',
      }).format(new Date(paymentExpiresAt!));
      try {
        const emailResult = await sendEmail({
          to: email,
          toName: name,
          subject: `Conclui o pagamento da tua marcação — ${barbershopName}`,
          htmlContent: '<p>Conclui o pagamento MB WAY e acompanha o pedido na tua área de cliente.</p>',
          templateId: 'mbway-payment-request',
          idempotencyKey: `mbway-request-${appointment.id}`,
          templateVariables: {
            CUSTOMER_NAME: name,
            BARBERSHOP_NAME: barbershopName,
            SERVICE_NAME: bookingServiceNames,
            SERVICE_PRICE: new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(paymentAmount),
            BOOKING_DATE: bookingDate,
            BOOKING_TIME: bookingTime,
            BARBERSHOP_ADDRESS: barbershopAddress || '—',
            APPOINTMENT_ID: appointment.id,
            CUSTOMER_PORTAL_URL: 'https://barbers.silentra.me/my-bookings',
            MBWAY_PHONE: prepaymentSettings!.mbwayPhone,
            PAYMENT_DEADLINE: paymentDeadline,
            PAYMENT_REPORT_URL: 'https://barbers.silentra.me/my-bookings',
          },
        });
        emailDeliveryStatus = classifyEmailDelivery(emailResult);
        if (!emailResult.success) {
          emailFailedCount = emailDeliveryStatus === 'failed' ? 1 : 0;
          console.error('[MBWAY_PAYMENT_REQUEST_EMAIL_FAILED]', {
            appointmentId: appointment.id,
            error: emailResult.error,
          });
        } else {
          emailDeliveryStatus = 'accepted';
          emailSentCount = 1;
        }
      } catch (error) {
        emailDeliveryStatus = 'unknown';
        console.error('[MBWAY_PAYMENT_REQUEST_EMAIL_ERROR]', {
          appointmentId: appointment.id,
          error: error instanceof Error ? error.name : 'UNKNOWN',
        });
      }
    } else if (!isPrepayment) {
      emailDeliveryStatus = 'failed';
      emailAttempted = true;
      const escapeEmailHtml = (value: string) =>
        value.replace(
          /[&<>"']/g,
          (character) =>
            ({
              '&': '&amp;',
              '<': '&lt;',
              '>': '&gt;',
              '"': '&quot;',
              "'": '&#39;',
            })[character] ?? character,
        );
      try {
        const emailResult = await sendEmail({
          to: email,
          toName: name,
          senderName: barbershopName,
          subject: `Pedido de marcação recebido — ${barbershopName}`,
          htmlContent: `<!doctype html><html lang="pt"><body style="font-family:Arial,sans-serif;line-height:1.6;color:#18181b"><h1>Recebemos o teu pedido de marcação</h1><p>Olá ${escapeEmailHtml(name)},</p><p>Recebemos o teu pedido para <strong>${escapeEmailHtml(bookingServiceNames)}</strong> no dia <strong>${escapeEmailHtml(bookingDate)}</strong> às <strong>${escapeEmailHtml(bookingTime)}</strong>.</p><p>A marcação ainda não está confirmada. A barbearia irá analisar o pedido e receberás a confirmação quando for aceite.</p><p>Obrigado,<br>${escapeEmailHtml(barbershopName)}</p></body></html>`,
          templateId: 'booking-pending-confirmation',
          templateVariables: {
            CUSTOMER_NAME: name,
            BARBERSHOP_NAME: barbershopName,
            SERVICE_NAME: bookingServiceNames,
            SERVICE_PRICE: new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(totalServicePrice),
            BOOKING_DATE: bookingDate,
            BOOKING_TIME: bookingTime,
            BARBERSHOP_ADDRESS: barbershopAddress || '—',
            APPOINTMENT_ID: appointment.id,
            RECURRING_NOTE: '—',
            CUSTOMER_PORTAL_URL: 'https://barbers.silentra.me/my-bookings',
          },
        });
        emailDeliveryStatus = classifyEmailDelivery(emailResult);
        if (!emailResult.success) {
          emailFailedCount = emailDeliveryStatus === 'failed' ? 1 : 0;
          console.error('[BOOKING_REQUEST_EMAIL_FAILED]', {
            appointmentId: appointment.id,
            error: emailResult.error,
          });
        } else {
          emailDeliveryStatus = 'accepted';
          emailSentCount = 1;
        }
      } catch (error) {
        emailDeliveryStatus = 'unknown';
        console.error('[BOOKING_REQUEST_EMAIL_ERROR]', {
          appointmentId: appointment.id,
          error: error instanceof Error ? error.message : 'UNKNOWN',
        });
      }
    }

    await recordAppointmentNotificationDelivery(admin, {
      barbershopId,
      appointmentId: appointment.id,
      channel: 'email',
      type:
        appointment.status === 'scheduled'
          ? 'booking_confirmation'
          : isPrepayment
            ? 'mbway_payment_request'
            : 'booking_request',
      provider: 'resend',
      status: emailDeliveryStatus,
      attemptedCount: emailAttempted ? 1 : 0,
      sentCount: emailSentCount,
      failedCount: emailFailedCount,
      errorCode:
        emailDeliveryStatus === 'failed'
          ? 'EMAIL_SEND_FAILED'
          : emailDeliveryStatus === 'unknown'
            ? 'EMAIL_OUTCOME_UNKNOWN'
            : null,
    });
    await recordAppointmentNotificationDelivery(admin, {
      barbershopId,
      appointmentId: appointment.id,
      channel: 'push',
      type:
        appointment.status === 'scheduled'
          ? 'booking_confirmation'
          : isPrepayment
            ? 'mbway_payment_request'
            : 'booking_request',
      provider: 'web_push',
      status: pushDelivery.status,
      attemptedCount: pushDelivery.attemptedCount,
      sentCount: pushDelivery.sentCount,
      failedCount: pushDelivery.failedCount,
      subscriptionCount: pushDelivery.subscriptionCount,
      errorCode: pushDelivery.errorCode,
    });

    if (!isPrepayment) {
      void dispatchAppointmentAutomations('booking_created', {
        appointmentId: appointment.id,
        barbershopId,
        manualEmail: email,
        manualName: name,
        serviceName: bookingServiceNames,
      });
    }
    console.info('[API_BOOKING_SUCCESS]');
    return NextResponse.json(
      {
        success: true,
        message: isPrepayment
          ? 'Pedido MB WAY recebido. Efetua o pagamento em 15 minutos e comunica-o na área As minhas marcações.'
          : appointment.status === 'scheduled'
            ? 'Marcação confirmada com sucesso!'
            : 'Pedido de marcação recebido. Aguarda a confirmação da barbearia.',
        payment: isPrepayment
          ? {
              method: 'mbway',
              amount: paymentAmount,
              mbwayPhone: prepaymentSettings!.mbwayPhone,
              whatsappPhone: prepaymentSettings!.whatsappPhone,
              expiresAt: paymentExpiresAt,
            }
          : null,
        booking: {
          id: appointment.id,
          barbershopId: appointment.barbershop_id,
          serviceId: appointment.service_id,
          serviceIds: normalizedServiceIds,
          serviceNames: selectedServices.map((item) => `${item.name || 'Serviço'}${normalizedServiceQuantities[item.id] > 1 ? ` × ${normalizedServiceQuantities[item.id]}` : ''}`),
          totalPrice: selectedBundle ? Number(appointment.service_price ?? totalServicePrice) : totalServicePrice,
          durationMinutes,
          dateHour: appointment.date_hour,
          status: appointment.status,
          locationId: appointment.location_id ?? bookingLocation?.id ?? null,
        },
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[API_BOOKING_ERROR]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      { success: false, error: 'Erro interno no servidor. Tenta novamente.' },
      { status: 500 },
    );
  }
}

export const POST = withApiObservability('/api/bookings', POST__unobserved);
