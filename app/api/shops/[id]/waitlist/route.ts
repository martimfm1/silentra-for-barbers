import { isPaidPlan } from '@/lib/billing/plan-tiers';
import { NextResponse } from 'next/server';
import { createHmac } from 'node:crypto';
import { readJsonObject } from '@/lib/security/request-validation';
import { consumePublicRateLimit } from '@/lib/security/public-rate-limit';
import { withApiObservability } from '@/lib/observability/api';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  getEnterpriseBookingRequestOrigin,
  verifyEnterpriseBookingSessionToken,
} from '@/lib/bookings/enterprise-integration-session';
import { SubscriptionService } from '@/services/billing/subscription.service';
import {
  isSafePublicBookingDate,
  isValidTime,
  normalizeText,
  UUID_PATTERN,
} from '@/lib/validation';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RATE_LIMIT = 8;
const RATE_WINDOW_SECONDS = 10 * 60;
const PUBLIC_BOOKING_WINDOW_DAYS = 14;

function isWithinPublicBookingWindow(date: string) {
  const today = new Date().toLocaleDateString('en-CA', {
    timeZone: 'Europe/Lisbon',
  });
  const lastAllowed = new Date(`${today}T12:00:00Z`);
  lastAllowed.setUTCDate(
    lastAllowed.getUTCDate() + PUBLIC_BOOKING_WINDOW_DAYS - 1,
  );
  return date >= today && date <= lastAllowed.toISOString().slice(0, 10);
}

type WaitlistBody = {
  serviceId?: unknown;
  professionalId?: unknown;
  locationId?: unknown;
  integrationKey?: unknown;
  date?: unknown;
  preferredTimeStart?: unknown;
  preferredTimeEnd?: unknown;
  customerName?: unknown;
  customerEmail?: unknown;
  customerPhone?: unknown;
  consent?: unknown;
};

async function POST__unobserved(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id: shopId } = await context.params;
    if (!UUID_PATTERN.test(shopId))
      return NextResponse.json(
        { success: false, error: 'Barbearia inválida.' },
        { status: 400 },
      );

    const payload = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: [
        'serviceId',
        'professionalId',
        'locationId',
        'integrationKey',
        'date',
        'preferredTimeStart',
        'preferredTimeEnd',
        'customerName',
        'customerEmail',
        'customerPhone',
        'consent',
      ],
    });
    if (!payload.ok) return payload.response;
    const body = payload.value as WaitlistBody;

    const serviceId = typeof body.serviceId === 'string' ? body.serviceId : '';
    const professionalId =
      typeof body.professionalId === 'string' && body.professionalId
        ? body.professionalId
        : null;
    const requestedLocationId =
      typeof body.locationId === 'string' && body.locationId
        ? body.locationId
        : null;
    const date = typeof body.date === 'string' ? body.date : '';
    const timeStart =
      typeof body.preferredTimeStart === 'string'
        ? body.preferredTimeStart.slice(0, 5)
        : null;
    const timeEnd =
      typeof body.preferredTimeEnd === 'string'
        ? body.preferredTimeEnd.slice(0, 5)
        : null;
    const name = normalizeText(body.customerName, 120);
    const email = normalizeText(body.customerEmail, 254)?.toLowerCase();
    const phone = normalizeText(body.customerPhone, 30);

    if (
      !UUID_PATTERN.test(serviceId) ||
      (professionalId && !UUID_PATTERN.test(professionalId)) ||
      (body.integrationKey !== undefined &&
        body.integrationKey !== null &&
        body.integrationKey !== '' &&
        (typeof body.integrationKey !== 'string' ||
          !UUID_PATTERN.test(body.integrationKey))) ||
      (body.locationId !== undefined &&
        body.locationId !== null &&
        body.locationId !== '' &&
        (typeof body.locationId !== 'string' ||
          !UUID_PATTERN.test(body.locationId))) ||
      !isSafePublicBookingDate(date) ||
      !isWithinPublicBookingWindow(date) ||
      !name ||
      name.length < 2 ||
      !email ||
      !EMAIL_PATTERN.test(email) ||
      !phone ||
      phone.replace(/\D/g, '').length < 7 ||
      body.consent !== true ||
      (timeStart && !isValidTime(timeStart)) ||
      (timeEnd && !isValidTime(timeEnd)) ||
      Boolean(timeStart) !== Boolean(timeEnd) ||
      (timeStart && timeEnd && timeStart >= timeEnd)
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Verifica os teus dados e aceita o aviso para entrar na lista de espera.',
        },
        { status: 400 },
      );
    }

    const allowed = await consumePublicRateLimit(
      request,
      'customer-waitlist',
      shopId,
      RATE_LIMIT,
      RATE_WINDOW_SECONDS,
    );
    if (!allowed)
      return NextResponse.json(
        {
          success: false,
          error: 'Demasiados pedidos. Tenta novamente mais tarde.',
        },
        {
          status: 429,
          headers: { 'Retry-After': String(RATE_WINDOW_SECONDS) },
        },
      );

    const admin = createAdminClient();

    const { data: shop, error: shopError } = await admin
      .from('shops')
      .select('id,barbershop_id,is_active')
      .eq('id', shopId)
      .maybeSingle();
    if (shopError || !shop || shop.is_active !== true || !shop.barbershop_id)
      return NextResponse.json(
        { success: false, error: 'Barbearia indisponível.' },
        { status: 404 },
      );

    let integrationLocationIds: string[] | null = null;
    let integrationId: string | null = null;
    let integrationIdempotencyKey: string | null = null;
    if (typeof body.integrationKey === 'string' && body.integrationKey) {
      const { data: integration, error: integrationError } = await admin
        .from('booking_integrations')
        .select('id,location_ids,allowed_origins')
        .eq('public_key', body.integrationKey)
        .eq('shop_id', shopId)
        .eq('barbershop_id', shop.barbershop_id)
        .eq('active', true)
        .maybeSingle();
      if (integrationError || !integration)
        return NextResponse.json(
          {
            success: false,
            error: 'Esta integração de marcação já não está disponível.',
          },
          { status: 404 },
        );
      const { data: effectivePlan, error: planError } = await admin.rpc(
        'get_effective_billing_plan_for_barbershop',
        { p_barbershop_id: shop.barbershop_id },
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
            success: false,
            code: 'EMBED_SESSION_INVALID',
            error: 'A sessão desta integração expirou. Atualiza a página.',
          },
          { status: 403 },
        );
      const headerKey = request.headers.get('idempotency-key')?.trim() ?? '';
      if (!UUID_PATTERN.test(headerKey))
        return NextResponse.json(
          {
            success: false,
            code: 'IDEMPOTENCY_KEY_REQUIRED',
            error: 'Atualiza a integração e tenta novamente.',
          },
          { status: 400 },
        );
      integrationId = integration.id;
      integrationIdempotencyKey = headerKey;
      integrationLocationIds = Array.isArray(integration.location_ids)
        ? integration.location_ids
        : [];
    }

    const { data: activeLocations, error: locationsError } = await (
      admin as any
    )
      .from('locations')
      .select('id,waitlist_enabled')
      .eq('parent_barbershop_id', shop.barbershop_id)
      .eq('active', true)
      .order('name')
      .limit(100);
    if (locationsError) throw new Error('WAITLIST_LOCATION_LOOKUP_FAILED');
    const activeLocationRows = (activeLocations ?? []) as Array<{
      id: string;
      waitlist_enabled: boolean | null;
    }>;
    const isMultiLocation = activeLocationRows.length > 1;
    const availableLocationIds = activeLocationRows
      .filter((item) => !isMultiLocation || item.waitlist_enabled === true)
      .map((item) => item.id)
      .filter(
        (id) =>
          integrationLocationIds === null ||
          integrationLocationIds.length === 0 ||
          integrationLocationIds.includes(id),
      );
    let resolvedLocationId = requestedLocationId;
    if (
      resolvedLocationId &&
      !availableLocationIds.includes(resolvedLocationId)
    ) {
      return NextResponse.json(
        { success: false, error: 'Localização indisponível.' },
        { status: 400 },
      );
    }
    if (!resolvedLocationId && availableLocationIds.length === 1) {
      resolvedLocationId = availableLocationIds[0];
    } else if (!resolvedLocationId && availableLocationIds.length > 1) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Escolhe a localização onde pretendes entrar na lista de espera.',
        },
        { status: 400 },
      );
    }

    const plan = await SubscriptionService.getAccessPlanForBarbershop(
      shop.barbershop_id,
    );
    if (!isPaidPlan(plan))
      return NextResponse.json(
        {
          success: false,
          error: 'A lista de espera está disponível a partir do plano Pro.',
        },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );

    const serviceQuery = await admin
      .from('services')
      .select('id')
      .eq('id', serviceId)
      .eq('barbershop_id', shop.barbershop_id)
      .eq('is_active', true)
      .maybeSingle();
    if (serviceQuery.error && serviceQuery.error.code !== '42703')
      throw new Error('WAITLIST_SERVICE_LOOKUP_FAILED');

    let serviceExists = Boolean(serviceQuery.data);
    if (!serviceExists) {
      const legacyServiceQuery = await admin
        .from('services')
        .select('id')
        .eq('id', serviceId)
        .eq('shop_id', shopId)
        .eq('is_active', true)
        .maybeSingle();
      if (legacyServiceQuery.error && legacyServiceQuery.error.code !== '42703')
        throw new Error('WAITLIST_LEGACY_SERVICE_LOOKUP_FAILED');
      serviceExists = Boolean(legacyServiceQuery.data);
    }
    if (!serviceExists)
      return NextResponse.json(
        { success: false, error: 'Serviço indisponível.' },
        { status: 400 },
      );

    let locationSettings: {
      restrict_services: boolean;
      restrict_professionals: boolean;
    } | null = null;
    let assignedServiceIds: string[] = [];
    let assignedProfessionalIds: string[] = [];
    if (resolvedLocationId) {
      const [
        settingsResult,
        serviceAssignmentsResult,
        professionalAssignmentsResult,
      ] = await Promise.all([
        admin
          .from('location_booking_settings')
          .select('restrict_services,restrict_professionals')
          .eq('barbershop_id', shop.barbershop_id)
          .eq('location_id', resolvedLocationId)
          .maybeSingle(),
        admin
          .from('location_booking_services')
          .select('service_id')
          .eq('barbershop_id', shop.barbershop_id)
          .eq('location_id', resolvedLocationId),
        admin
          .from('location_booking_professionals')
          .select('professional_id')
          .eq('barbershop_id', shop.barbershop_id)
          .eq('location_id', resolvedLocationId),
      ]);
      if (
        settingsResult.error ||
        serviceAssignmentsResult.error ||
        professionalAssignmentsResult.error
      ) {
        throw new Error('WAITLIST_LOCATION_AVAILABILITY_LOOKUP_FAILED');
      }
      locationSettings = settingsResult.data;
      assignedServiceIds = (serviceAssignmentsResult.data ?? []).map(
        (item) => item.service_id,
      );
      assignedProfessionalIds = (professionalAssignmentsResult.data ?? []).map(
        (item) => item.professional_id,
      );
    }

    if (
      locationSettings?.restrict_services &&
      !assignedServiceIds.includes(serviceId)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Este serviço não está disponível nesta localização.',
        },
        { status: 400 },
      );
    }

    if (professionalId) {
      const { data: professional, error: professionalError } = await admin
        .from('professionals')
        .select('id')
        .eq('id', professionalId)
        .eq('barbershop_id', shop.barbershop_id)
        .eq('active', true)
        .maybeSingle();
      if (professionalError || !professional)
        return NextResponse.json(
          { success: false, error: 'Profissional indisponível.' },
          { status: 400 },
        );
      if (
        locationSettings?.restrict_professionals &&
        !assignedProfessionalIds.includes(professionalId)
      ) {
        return NextResponse.json(
          {
            success: false,
            error: 'Este profissional não está disponível nesta localização.',
          },
          { status: 400 },
        );
      }
    } else if (
      locationSettings?.restrict_professionals &&
      assignedProfessionalIds.length === 0
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Não existem profissionais disponíveis nesta localização.',
        },
        { status: 400 },
      );
    }

    if (resolvedLocationId) {
      const { data: locationService, error: locationServiceError } = await (
        admin as any
      )
        .from('location_services')
        .select('service_id')
        .eq('barbershop_id', shop.barbershop_id)
        .eq('location_id', resolvedLocationId)
        .eq('service_id', serviceId)
        .eq('active', true)
        .maybeSingle();
      if (locationServiceError)
        throw new Error('WAITLIST_LOCATION_SERVICE_LOOKUP_FAILED');
      if (!locationService)
        return NextResponse.json(
          {
            success: false,
            error: 'Este serviço não está disponível nesta localização.',
          },
          { status: 400 },
        );

      let professionalAssignments = (admin as any)
        .from('professional_locations')
        .select('professional_id')
        .eq('barbershop_id', shop.barbershop_id)
        .eq('location_id', resolvedLocationId)
        .eq('active', true);
      if (professionalId)
        professionalAssignments = professionalAssignments.eq(
          'professional_id',
          professionalId,
        );
      const {
        data: assignedProfessionals,
        error: professionalAssignmentsError,
      } = await professionalAssignments.limit(100);
      if (professionalAssignmentsError)
        throw new Error('WAITLIST_LOCATION_PROFESSIONAL_LOOKUP_FAILED');
      if (!assignedProfessionals?.length)
        return NextResponse.json(
          {
            success: false,
            error: professionalId
              ? 'Este profissional não está disponível nesta localização.'
              : 'Não existem profissionais disponíveis nesta localização.',
          },
          { status: 400 },
        );
    }

    let integrationRequestHash: string | null = null;
    if (integrationId && integrationIdempotencyKey) {
      const rateLimitSecret = process.env.RATE_LIMIT_SECRET;
      if (!rateLimitSecret || rateLimitSecret.length < 32)
        return NextResponse.json(
          {
            success: false,
            code: 'IDEMPOTENCY_UNAVAILABLE',
            error:
              'O serviço de lista de espera está temporariamente indisponível.',
          },
          { status: 503 },
        );
      integrationRequestHash = createHmac('sha256', rateLimitSecret)
        .update(
          JSON.stringify({
            shopId,
            serviceId,
            professionalId,
            locationId: resolvedLocationId,
            date,
            timeStart,
            timeEnd,
            customerName: name,
            customerEmail: email,
            customerPhone: phone,
          }),
        )
        .digest('hex');
      const { data: replayedEntry, error: replayLookupError } = await admin
        .from('booking_waitlist')
        .select('id,status,integration_request_hash')
        .eq('integration_id', integrationId)
        .eq('integration_idempotency_key', integrationIdempotencyKey)
        .maybeSingle();
      if (replayLookupError)
        throw new Error('WAITLIST_IDEMPOTENCY_LOOKUP_FAILED');
      if (replayedEntry) {
        if (replayedEntry.integration_request_hash !== integrationRequestHash)
          return NextResponse.json(
            {
              success: false,
              code: 'IDEMPOTENCY_KEY_CONFLICT',
              error:
                'Esta tentativa de lista de espera já foi utilizada com dados diferentes.',
            },
            { status: 409 },
          );
        return NextResponse.json(
          {
            success: true,
            replayed: true,
            entry: { id: replayedEntry.id, status: replayedEntry.status },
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
    }

    let duplicateQuery = admin
      .from('booking_waitlist')
      .select('id')
      .eq('shop_id', shopId)
      .eq('service_id', serviceId)
      .eq('customer_email', email)
      .eq('preferred_date', date)
      .in('status', ['waiting', 'offered']);
    duplicateQuery = resolvedLocationId
      ? duplicateQuery.eq('location_id', resolvedLocationId)
      : duplicateQuery.is('location_id', null);
    duplicateQuery = professionalId
      ? duplicateQuery.eq('professional_id', professionalId)
      : duplicateQuery.is('professional_id', null);
    const { data: existing, error: duplicateError } =
      await duplicateQuery.maybeSingle();
    if (duplicateError) throw new Error('WAITLIST_DUPLICATE_CHECK_FAILED');
    if (existing)
      return NextResponse.json(
        {
          success: false,
          error: 'Já estás na lista de espera para este serviço e dia.',
        },
        { status: 409 },
      );

    const { data: entry, error: insertError } = await admin
      .from('booking_waitlist')
      .insert({
        barbershop_id: shop.barbershop_id,
        shop_id: shopId,
        service_id: serviceId,
        professional_id: professionalId,
        location_id: resolvedLocationId,
        customer_name: name,
        customer_email: email,
        customer_phone: phone,
        preferred_date: date,
        preferred_time_start: timeStart,
        preferred_time_end: timeEnd,
        status: 'waiting',
        consented_at: new Date().toISOString(),
        ...(integrationId && integrationIdempotencyKey && integrationRequestHash
          ? {
              integration_id: integrationId,
              integration_idempotency_key: integrationIdempotencyKey,
              integration_request_hash: integrationRequestHash,
            }
          : {}),
      })
      .select('id,status')
      .single();
    if (insertError) {
      if (insertError.code === '23505') {
        if (
          integrationId &&
          integrationIdempotencyKey &&
          integrationRequestHash
        ) {
          const { data: concurrentEntry } = await admin
            .from('booking_waitlist')
            .select('id,status,integration_request_hash')
            .eq('integration_id', integrationId)
            .eq('integration_idempotency_key', integrationIdempotencyKey)
            .maybeSingle();
          if (concurrentEntry) {
            if (
              concurrentEntry.integration_request_hash !==
              integrationRequestHash
            )
              return NextResponse.json(
                {
                  success: false,
                  code: 'IDEMPOTENCY_KEY_CONFLICT',
                  error:
                    'Esta tentativa de lista de espera já foi utilizada com dados diferentes.',
                },
                { status: 409 },
              );
            return NextResponse.json(
              {
                success: true,
                replayed: true,
                entry: {
                  id: concurrentEntry.id,
                  status: concurrentEntry.status,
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
        }
        return NextResponse.json(
          {
            success: false,
            code: 'WAITLIST_DUPLICATE',
            error: 'Já estás na lista de espera para este serviço e dia.',
          },
          { status: 409 },
        );
      }
      throw new Error('WAITLIST_INSERT_FAILED');
    }

    return NextResponse.json(
      {
        success: true,
        replayed: false,
        entry: { id: entry.id, status: entry.status },
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[PUBLIC_WAITLIST_CREATE_ERROR]',
      error instanceof Error ? error.message : 'UNKNOWN',
    );
    return NextResponse.json(
      { success: false, error: 'Não foi possível entrar na lista de espera.' },
      { status: 503 },
    );
  }
}

export const POST = withApiObservability(
  '/api/shops/[id]/waitlist',
  POST__unobserved,
);
