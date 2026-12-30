import { withApiObservability } from '@/lib/observability/api';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
} from 'node:crypto';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getClientIp } from '@/lib/security/public-rate-limit';
import { normalizeText, UUID_PATTERN } from '@/lib/validation';
import {
  findPublicBookingCustomer,
  normalizePublicBookingPhone,
} from '@/lib/bookings/public-customer-profile';
import { readJsonObject } from '@/lib/security/request-validation';

export const runtime = 'nodejs';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function maskCustomerEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) return null;
  const separatorIndex = email.lastIndexOf('@');
  if (separatorIndex < 1) return null;
  const localPart = email.slice(0, separatorIndex);
  const domainPart = email.slice(separatorIndex + 1);
  const domainLabels = domainPart.split('.');
  const domainName = domainLabels[0] ?? '';
  const domainSuffix = domainLabels.slice(1).join('.');
  return (
    localPart.slice(0, 1) +
    '•••@' +
    domainName.slice(0, 1) +
    '•••' +
    (domainSuffix ? '.' + domainSuffix : '')
  );
}

const LOOKUP_TOKEN_TTL_SECONDS = 5 * 60;
const LOOKUP_RATE_LIMIT = 30;
const LOOKUP_RATE_WINDOW_SECONDS = 10 * 60;

type LookupTokenPayload = {
  shopId: string;
  barbershopId: string;
  customerId: string;
  expiresAt: number;
};

function getTokenSecret(): string {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('RATE_LIMIT_SECRET is not configured securely.');
  }
  return secret;
}

function getTokenEncryptionKey(): Buffer {
  return createHash('sha256').update(getTokenSecret()).digest();
}

function signLookupToken(payload: LookupTokenPayload): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getTokenEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(payload), 'utf8'),
    cipher.final(),
  ]);
  return [
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.');
}

function verifyLookupToken(token: string): LookupTokenPayload | null {
  const [encodedIv, encodedTag, encodedPayload, extra] = token.split('.');
  if (
    !encodedIv ||
    !encodedTag ||
    !encodedPayload ||
    extra !== undefined ||
    token.length > 2048
  ) {
    return null;
  }

  try {
    const iv = Buffer.from(encodedIv, 'base64url');
    const authTag = Buffer.from(encodedTag, 'base64url');
    const encrypted = Buffer.from(encodedPayload, 'base64url');
    if (iv.length !== 12 || authTag.length !== 16 || encrypted.length === 0) {
      return null;
    }

    const decipher = createDecipheriv(
      'aes-256-gcm',
      getTokenEncryptionKey(),
      iv,
    );
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);
    const payload = JSON.parse(
      decrypted.toString('utf8'),
    ) as Partial<LookupTokenPayload>;

    if (
      typeof payload.shopId !== 'string' ||
      !UUID_PATTERN.test(payload.shopId) ||
      typeof payload.barbershopId !== 'string' ||
      !UUID_PATTERN.test(payload.barbershopId) ||
      typeof payload.customerId !== 'string' ||
      !UUID_PATTERN.test(payload.customerId) ||
      typeof payload.expiresAt !== 'number' ||
      !Number.isFinite(payload.expiresAt) ||
      payload.expiresAt <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return payload as LookupTokenPayload;
  } catch {
    return null;
  }
}

async function enforceLookupRateLimit(
  request: Request,
  shopId: string,
  admin: ReturnType<typeof createAdminClient>,
): Promise<boolean> {
  const key = createHmac('sha256', getTokenSecret())
    .update(
      'public-booking-customer-profile:' + shopId + ':' + getClientIp(request),
    )
    .digest('hex');
  const { data: allowed, error } = await admin.rpc(
    'consume_public_rate_limit',
    {
      p_key: key,
      p_limit: LOOKUP_RATE_LIMIT,
      p_window_seconds: LOOKUP_RATE_WINDOW_SECONDS,
    },
  );
  if (error) {
    console.error(
      '[API_BOOKING_CUSTOMER_PROFILE_RATE_LIMIT_ERROR]',
      error.code ?? 'UNKNOWN',
    );
    throw new Error('Customer lookup rate limiter unavailable.');
  }
  return allowed === true;
}

async function POST__unobserved(request: Request) {
  try {
    const payloadResult = await readJsonObject(request, {
      maxBytes: 4 * 1024,
      allowedKeys: [
        'action',
        'shopId',
        'lookupBy',
        'value',
        'lookupToken',
        'serviceId',
        'serviceIds',
        'serviceQuantities',
        'bundleId',
        'bundlePrice',
        'bundleServiceIds',
        'email',
        'phone',
      ],
    });
    if (!payloadResult.ok) return payloadResult.response;
    const payload = payloadResult.value;

    const action = payload.action === 'confirm' ? 'confirm' : payload.action;
    const shopId = typeof payload.shopId === 'string' ? payload.shopId : '';
    if (
      !UUID_PATTERN.test(shopId) ||
      !['lookup', 'confirm', 'prepayment-preview'].includes(String(action))
    ) {
      return NextResponse.json(
        { success: false, error: 'Pedido de pesquisa inválido.' },
        { status: 400 },
      );
    }

    const admin = createAdminClient();
    if (!(await enforceLookupRateLimit(request, shopId, admin))) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Demasiadas tentativas. Tenta novamente dentro de alguns minutos.',
        },
        {
          status: 429,
          headers: { 'Retry-After': String(LOOKUP_RATE_WINDOW_SECONDS) },
        },
      );
    }

    const { data: shop, error: shopError } = await admin
      .from('shops')
      .select('barbershop_id,is_active')
      .eq('id', shopId)
      .maybeSingle();

    if (shopError) throw shopError;
    if (!shop?.barbershop_id || !shop.is_active) {
      return NextResponse.json(
        { success: false, error: 'Barbearia indisponível.' },
        { status: 404 },
      );
    }

    if (action === 'prepayment-preview') {
      const serviceIds = Array.isArray(payload.serviceIds)
        ? payload.serviceIds
        : [payload.serviceId];
      const normalizedServiceIds = [
        ...new Set(
          serviceIds.filter((id): id is string => typeof id === 'string'),
        ),
      ];
      const rawQuantities = payload.serviceQuantities && typeof payload.serviceQuantities === 'object' && !Array.isArray(payload.serviceQuantities)
        ? payload.serviceQuantities as Record<string, unknown>
        : {};
      if (payload.serviceQuantities !== undefined && (!payload.serviceQuantities || typeof payload.serviceQuantities !== 'object' || Array.isArray(payload.serviceQuantities)))
        return NextResponse.json({ success: false, error: 'Quantidade de serviço inválida.' }, { status: 400 });
      const quantities: Record<string, number> = {};
      for (const id of normalizedServiceIds) {
        const quantity = rawQuantities[id] ?? 1;
        if (!Number.isInteger(quantity) || Number(quantity) < 1 || Number(quantity) > 5)
          return NextResponse.json({ success: false, error: 'Quantidade de serviço inválida.' }, { status: 400 });
        quantities[id] = Number(quantity);
      }
      const totalQuantity = Object.values(quantities).reduce((sum, quantity) => sum + quantity, 0);
      const bundleId = typeof payload.bundleId === 'string' ? payload.bundleId : null;
      const bundlePrice = typeof payload.bundlePrice === 'number' ? payload.bundlePrice : null;
      const submittedBundleServiceIds = Array.isArray(payload.bundleServiceIds) ? payload.bundleServiceIds.filter((id): id is string => typeof id === 'string') : [];
      const email = normalizeText(payload.email, 254)?.toLowerCase() ?? '';
      const phone = normalizeText(payload.phone, 30) ?? '';
      const lookupToken =
        typeof payload.lookupToken === 'string' ? payload.lookupToken : '';
      const tokenPayload = lookupToken ? verifyLookupToken(lookupToken) : null;
      if (
        (payload.lookupToken !== undefined &&
          (typeof payload.lookupToken !== 'string' ||
            payload.lookupToken.length > 2048)) ||
        (lookupToken &&
          (!tokenPayload ||
            tokenPayload.shopId !== shopId ||
            tokenPayload.barbershopId !== shop.barbershop_id))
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
      if (
        normalizedServiceIds.length < 1 ||
        normalizedServiceIds.length > 10 ||
        normalizedServiceIds.some((id) => !UUID_PATTERN.test(id)) ||
        normalizedServiceIds.length !== serviceIds.length ||
        totalQuantity < 1 || totalQuantity > 10 ||
        Object.keys(rawQuantities).some((id) => !normalizedServiceIds.includes(id)) ||
        (bundleId && (!UUID_PATTERN.test(bundleId) || !Number.isFinite(bundlePrice) || !submittedBundleServiceIds.length || submittedBundleServiceIds.some((id) => !normalizedServiceIds.includes(id)))) ||
        (!tokenPayload && !EMAIL_PATTERN.test(email)) ||
        phone.replace(/\D/g, '').length < 7
      ) {
        return NextResponse.json(
          {
            success: false,
            error: 'Indica um telemóvel e serviço válidos.',
          },
          { status: 400 },
        );
      }

      const { data: services, error: serviceError } = await admin
        .from('services')
        .select(
          'id,price,prepayment_enabled,prepayment_scope,prepayment_amount_type,prepayment_amount',
        )
        .in('id', normalizedServiceIds)
        .eq('barbershop_id', shop.barbershop_id)
        .eq('is_active', true);
      if (
        serviceError ||
        (services ?? []).length !== normalizedServiceIds.length
      ) {
        return NextResponse.json(
          { success: false, error: 'Serviço indisponível.' },
          { status: 404 },
        );
      }

      let matchedCustomer: { id: string; birthDate: string | null } | null = null;
      if (tokenPayload) {
        const { data: customer, error: customerError } = await admin
          .from('users')
          .select('id,birth_date,num_phone')
          .eq('id', tokenPayload.customerId)
          .eq('barbershop_id', shop.barbershop_id)
          .eq('role', 'client')
          .maybeSingle();
        if (customerError) throw customerError;
        if (
          !customer ||
          normalizePublicBookingPhone(String(customer.num_phone ?? '')) !==
            normalizePublicBookingPhone(phone)
        ) {
          return NextResponse.json(
            {
              success: false,
              code: 'CUSTOMER_PROFILE_CONFIRMATION_EXPIRED',
              error: 'Não foi possível confirmar este perfil. Introduz novamente o teu telemóvel.',
            },
            { status: 410 },
          );
        }
        matchedCustomer = {
          id: customer.id,
          birthDate: customer.birth_date ?? null,
        };
      } else {
        matchedCustomer = await findPublicBookingCustomer({
          barbershopId: shop.barbershop_id,
          email,
          phone,
        });
      }
      let hasCompletedVisit = false;
      if (matchedCustomer?.id) {
        const { data: previousVisit, error: previousVisitError } = await admin
          .from('appointments')
          .select('id')
          .eq('barbershop_id', shop.barbershop_id)
          .eq('client_id', matchedCustomer.id)
          .eq('status', 'completed')
          .limit(1)
          .maybeSingle();
        if (previousVisitError) throw previousVisitError;
        hasCompletedVisit = Boolean(previousVisit);
      }

      const requiredServices = (services ?? []).filter((service: any) => {
        const scope = service.prepayment_scope ?? 'all';
        return (
          service.prepayment_enabled === true &&
          (scope === 'all' ||
            (scope === 'new_clients' && !hasCompletedVisit) ||
            (scope === 'returning_clients' && hasCompletedVisit))
        );
      });
      const required = requiredServices.length > 0;
      let amountCents = 0;
      for (const service of services ?? []) {
        const priceCents = Math.round(Number(service.price ?? 0) * 100);
        const isRequired = requiredServices.some(
          (item: any) => item.id === service.id,
        );
        let serviceAmountCents = priceCents;
        if (isRequired) {
          const configuredAmount = Number(service.prepayment_amount ?? 0);
          switch (service.prepayment_amount_type ?? 'full') {
            case 'full':
              serviceAmountCents = priceCents;
              break;
            case 'percentage':
              if (
                !Number.isFinite(configuredAmount) ||
                configuredAmount <= 0 ||
                configuredAmount > 100
              )
                return NextResponse.json(
                  {
                    success: false,
                    error: 'Percentagem de pré-pagamento inválida.',
                  },
                  { status: 409 },
                );
              serviceAmountCents = Math.round(
                (priceCents * configuredAmount) / 100,
              );
              break;
            case 'fixed':
              serviceAmountCents = Math.round(configuredAmount * 100);
              break;
            default:
              return NextResponse.json(
                {
                  success: false,
                  error: 'Configuração de pré-pagamento inválida.',
                },
                { status: 409 },
              );
          }
          if (
            priceCents <= 0 ||
            serviceAmountCents <= 0 ||
            serviceAmountCents > priceCents
          )
            return NextResponse.json(
              {
                success: false,
                error: 'O pré-pagamento de um serviço não tem um valor válido.',
              },
              { status: 409 },
            );
        }
        amountCents += serviceAmountCents * quantities[service.id];
      }

      if (bundleId) {
        const { data: bundle, error: bundleError } = await admin
          .from('service_bundles')
          .select('id,service_ids,price,is_active')
          .eq('id', bundleId)
          .eq('barbershop_id', shop.barbershop_id)
          .eq('is_active', true)
          .maybeSingle();
        const configuredIds = (bundle as any)?.service_ids ?? [];
        const bundleCount = configuredIds.length
          ? Math.min(3, ...configuredIds.map((id: string) => quantities[id] ?? 0))
          : 0;
        const regularBundleCents = configuredIds.reduce((sum: number, id: string) => {
          const item = (services ?? []).find((service: any) => service.id === id);
          return sum + Math.round(Number(item?.price ?? 0) * 100);
        }, 0);
        const regularTotalCents = (services ?? []).reduce((sum: number, item: any) => sum + Math.round(Number(item.price ?? 0) * 100) * quantities[item.id], 0);
        if (bundleError || !bundle || Number(bundle.price) !== bundlePrice ||
          configuredIds.length < 2 || configuredIds.length !== submittedBundleServiceIds.length || configuredIds.some((id: string) => !submittedBundleServiceIds.includes(id)) ||
          bundleCount < 1 || regularBundleCents <= Math.round(Number(bundle.price) * 100))
          return NextResponse.json({ success: false, error: 'Bundle indisponível.' }, { status: 409 });
        const discountedTotalCents = regularTotalCents - bundleCount * (regularBundleCents - Math.round(Number(bundle.price) * 100));
        amountCents = regularTotalCents > 0 ? Math.round(amountCents * discountedTotalCents / regularTotalCents) : amountCents;
      }
      return NextResponse.json(
        {
          success: true,
          required,
          amount: Number((amountCents / 100).toFixed(2)),
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (action === 'lookup') {
      const normalizedPhone = normalizeText(payload.value, 30) ?? '';

      if (normalizedPhone.replace(/\D/g, '').length < 7) {
        return NextResponse.json(
          { success: false, error: 'Indica um número de telemóvel válido.' },
          { status: 400 },
        );
      }

      const { data, error } = await admin.rpc(
        'lookup_public_booking_customer',
        {
          p_barbershop_id: shop.barbershop_id,
          p_email: null,
          p_phone: normalizedPhone,
        },
      );
      if (error) {
        console.error(
          '[API_BOOKING_CUSTOMER_PROFILE_LOOKUP_ERROR]',
          error.code ?? 'UNKNOWN',
        );
        throw new Error('Customer profile lookup failed.');
      }

      const customer = Array.isArray(data) ? data[0] : data;
      if (!customer?.customer_id) {
        return NextResponse.json(
          { success: true, matched: false },
          { headers: { 'Cache-Control': 'no-store' } },
        );
      }

      const displayCustomerName =
        typeof customer.customer_name === 'string'
          ? customer.customer_name
              .replace(/[\x00-\x1f\x7f]/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 80)
          : '';

      const customerEmailHint = maskCustomerEmail(customer.customer_email);

      const lookupToken = signLookupToken({
        shopId,
        barbershopId: shop.barbershop_id,
        customerId: customer.customer_id,
        expiresAt: Math.floor(Date.now() / 1000) + LOOKUP_TOKEN_TTL_SECONDS,
      });

      return NextResponse.json(
        {
          success: true,
          matched: true,
          matchedBy: 'phone',
          customerName: displayCustomerName || null,
          customerEmailHint,
          lookupToken,
          expiresInSeconds: LOOKUP_TOKEN_TTL_SECONDS,
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const lookupToken =
      typeof payload.lookupToken === 'string' ? payload.lookupToken : '';
    const tokenPayload = lookupToken ? verifyLookupToken(lookupToken) : null;
    if (
      !tokenPayload ||
      tokenPayload.shopId !== shopId ||
      tokenPayload.barbershopId !== shop.barbershop_id
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Esta confirmação expirou. Volta a introduzir o teu contacto.',
        },
        { status: 410 },
      );
    }

    const { data: customer, error: customerError } = await admin
      .from('users')
      .select('name_complete,email,birth_date')
      .eq('id', tokenPayload.customerId)
      .eq('barbershop_id', tokenPayload.barbershopId)
      .eq('role', 'client')
      .maybeSingle();

    if (customerError) throw customerError;
    if (!customer) {
      return NextResponse.json(
        {
          success: false,
          error:
            'O perfil já não está disponível. Confirma os teus dados manualmente.',
        },
        { status: 404 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        profile: {
          name: customer.name_complete ?? '',
          hasEmail: typeof customer.email === 'string' && EMAIL_PATTERN.test(customer.email),
          hasBirthDate: Boolean(customer.birth_date),
        },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[API_BOOKING_CUSTOMER_PROFILE_ERROR]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      {
        success: false,
        error: 'Não foi possível verificar os dados do cliente.',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const POST = withApiObservability(
  '/api/bookings/customer-profile',
  POST__unobserved,
);
