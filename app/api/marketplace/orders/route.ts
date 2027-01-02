import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email/transport';
import { silentraEmail } from '@/lib/email/templates';
import { renderPanelRows } from '@/lib/email/design';
import { formatEmailMoney } from '@/lib/email/format';
import { consumePublicRateLimit } from '@/lib/security/public-rate-limit';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  buildMarketplaceTrackingUrl,
  createMarketplaceTrackingToken,
  hashMarketplaceTrackingToken,
} from '@/lib/marketplace/tracking';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';

const FULFILLMENT_METHODS = ['pickup', 'delivery'] as const;
type FulfillmentMethod = (typeof FULFILLMENT_METHODS)[number];
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type NormalizedOrderItem = {
  productId: string;
  quantity: number;
};

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId } = await requireModuleContext(
      'pos',
      'pos',
      request,
    );
    const { data, error } = await admin
      .from('marketplace_orders')
      .select(
        'id, barbershop_id, customer_name, customer_email, customer_phone, notes, subtotal, total, fulfillment_method, status, created_at, updated_at, shipping_address, shipping_city, shipping_postal_code, shipping_country, marketplace_order_items(*), marketplace_order_events(*)',
      )
      .eq('barbershop_id', barbershopId)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return NextResponse.json(
      { orders: data ?? [] },
      {
        headers: {
          'Cache-Control': 'no-store, private',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Não foi possível carregar as encomendas.' },
      { status: 500, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }
}

async function POST__unobserved(request: Request) {
  try {
    const bodyResult = await readJsonObject(request);
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;
    const customerName =
      typeof body.customerName === 'string' ? body.customerName.trim() : '';
    const customerEmail =
      typeof body.customerEmail === 'string'
        ? body.customerEmail.trim().toLowerCase()
        : '';
    const customerPhone =
      typeof body.customerPhone === 'string' ? body.customerPhone.trim() : '';
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
    const shopId =
      typeof body.barbershopId === 'string' ? body.barbershopId : '';
    const fulfillmentMethod =
      typeof body.fulfillmentMethod === 'string'
        ? body.fulfillmentMethod
        : 'pickup';
    const shipping =
      body.shipping && typeof body.shipping === 'object'
        ? (body.shipping as Record<string, unknown>)
        : {};
    const shippingAddress =
      typeof shipping.address === 'string' ? shipping.address.trim() : '';
    const shippingCity =
      typeof shipping.city === 'string' ? shipping.city.trim() : '';
    const shippingPostalCode =
      typeof shipping.postalCode === 'string' ? shipping.postalCode.trim() : '';
    const shippingCountry =
      typeof shipping.country === 'string' ? shipping.country.trim() : 'PT';
    const items = Array.isArray(body.items) ? body.items.slice(0, 30) : [];

    if (
      customerName.length < 2 ||
      customerName.length > 120 ||
      customerEmail.length < 5 ||
      customerEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) ||
      customerPhone.length < 6 ||
      customerPhone.length > 40 ||
      notes.length > 2000 ||
      !shopId ||
      items.length === 0 ||
      !Array.isArray(body.items) ||
      body.items.length > 30
    )
      return NextResponse.json(
        { error: 'Preenche os teus dados e adiciona pelo menos um produto.' },
        { status: 400 },
      );
    if (!UUID_PATTERN.test(shopId))
      return NextResponse.json(
        { error: 'Barbearia inválida.' },
        { status: 400 },
      );
    if (!FULFILLMENT_METHODS.includes(fulfillmentMethod as FulfillmentMethod))
      return NextResponse.json(
        { error: 'Escolhe uma forma de entrega válida.' },
        { status: 400 },
      );
    if (
      fulfillmentMethod === 'delivery' &&
      (!shippingAddress ||
        shippingAddress.length > 300 ||
        !shippingCity ||
        shippingCity.length > 120 ||
        !shippingPostalCode ||
        shippingPostalCode.length > 20 ||
        shippingCountry.length > 60)
    )
      return NextResponse.json(
        { error: 'Preenche a morada de entrega.' },
        { status: 400 },
      );

    const normalizedItems: NormalizedOrderItem[] = items.map((rawItem) => {
      const item =
        rawItem && typeof rawItem === 'object'
          ? (rawItem as Record<string, unknown>)
          : {};
      return {
        productId: typeof item.productId === 'string' ? item.productId : '',
        quantity: Number(item.quantity),
      };
    });
    if (
      normalizedItems.some(
        (item) =>
          !UUID_PATTERN.test(item.productId) ||
          !Number.isInteger(item.quantity) ||
          item.quantity <= 0 ||
          item.quantity > 50,
      )
    )
      return NextResponse.json(
        { error: 'O carrinho contém produtos inválidos.' },
        { status: 400 },
      );

    const [customerAllowed, visitorAllowed] = await Promise.all([
      consumePublicRateLimit(
        request,
        'marketplace-order-create',
        `${shopId}:${customerEmail}`,
        5,
        300,
      ),
      // The email is typed by the visitor, so it cannot be the only limit.
      consumePublicRateLimit(
        request,
        'marketplace-order-create-shop',
        shopId,
        15,
        300,
      ),
    ]);
    if (!customerAllowed || !visitorAllowed) {
      return NextResponse.json(
        {
          error:
            'Demasiadas tentativas. Aguarda alguns minutos e tenta novamente.',
        },
        { status: 429, headers: { 'Retry-After': '300' } },
      );
    }

    const db = createAdminClient();
    const { data, error } = await db.rpc('create_marketplace_order_atomic', {
      p_barbershop_id: shopId,
      p_customer_name: customerName,
      p_customer_email: customerEmail,
      p_customer_phone: customerPhone,
      p_notes: notes || null,
      p_items: normalizedItems,
      p_fulfillment_method: fulfillmentMethod,
      p_shipping_address:
        fulfillmentMethod === 'delivery' ? shippingAddress : null,
      p_shipping_city: fulfillmentMethod === 'delivery' ? shippingCity : null,
      p_shipping_postal_code:
        fulfillmentMethod === 'delivery' ? shippingPostalCode : null,
      p_shipping_country:
        fulfillmentMethod === 'delivery' ? shippingCountry : null,
    });

    if (error || !data) {
      const databaseMessage = error?.message ?? '';
      const stockConflict = /stock|unavailable/i.test(databaseMessage);

      console.error('[MARKETPLACE_ORDER_CREATE_FAILED]', {
        shopId,
        code: error?.code ?? 'NO_ORDER_RETURNED',
        reason: stockConflict ? 'stock_conflict' : 'order_creation_rejected',
      });

      return NextResponse.json(
        {
          error: stockConflict
            ? 'Um dos produtos deixou de ter stock suficiente. Atualiza o carrinho e tenta novamente.'
            : 'Não foi possível criar a encomenda. Confirma os dados e tenta novamente.',
        },
        { status: 409 },
      );
    }

    const order = Array.isArray(data) ? data[0] : data;
    const candidateTrackingToken = createMarketplaceTrackingToken();
    const candidateTrackingHash = hashMarketplaceTrackingToken(
      candidateTrackingToken,
    );

    // Keep a multi-token capability row for receipts and later status emails.
    // The legacy hash remains populated for backwards compatibility during
    // rolling deployments and for older tracking links.
    const { data: capabilityRow, error: capabilityError } = await db
      .from('marketplace_order_tracking_tokens')
      .insert({
        order_id: order.id,
        token_hash: candidateTrackingHash,
      })
      .select('id')
      .maybeSingle();

    if (capabilityError) {
      console.error('[MARKETPLACE_TRACKING_CAPABILITY_SAVE_FAILED]', {
        orderId: order.id,
        code: capabilityError.code ?? 'UNKNOWN',
      });
    }

    const { data: trackingRow, error: trackingError } = await db
      .from('marketplace_orders')
      .update({ tracking_token_hash: candidateTrackingHash })
      .eq('id', order.id)
      .eq('barbershop_id', shopId)
      .select('id')
      .maybeSingle();

    // The order is already committed. A tracking-token failure must not make
    // checkout look unsuccessful and encourage the customer to place it again.
    const trackingToken =
      (!capabilityError && capabilityRow) || (!trackingError && trackingRow)
        ? candidateTrackingToken
        : null;
    if (trackingError) {
      console.error('[MARKETPLACE_TRACKING_LEGACY_HASH_SAVE_FAILED]', {
        orderId: order.id,
        code: trackingError.code ?? 'NO_ORDER_UPDATED',
      });
    }

    const trackingUrl = trackingToken
      ? (buildMarketplaceTrackingUrl(trackingToken) ?? undefined)
      : undefined;
    if (trackingToken && !trackingUrl) {
      console.error('[MARKETPLACE_TRACKING_LINK_UNAVAILABLE]', {
        orderId: order.id,
      });
    }
    const { data: details } = await db
      .from('marketplace_orders')
      .select(
        '*, marketplace_order_items(*), barbershops(name,default_language)',
      )
      .eq('id', order.id)
      .maybeSingle();
    const itemsForEmail = details?.marketplace_order_items ?? [];
    const shopRelation = Array.isArray(details?.barbershops)
      ? details.barbershops[0]
      : details?.barbershops;
    const shopName =
      typeof shopRelation?.name === 'string'
        ? shopRelation.name
        : 'a tua barbearia';

    const language = shopRelation?.default_language === 'en' ? 'en' : 'pt';
    const t = (pt: string, en: string) => (language === 'en' ? en : pt);

    let emailSent = false;
    try {
      const email = await sendEmail({
        to: customerEmail,
        toName: customerName,
        senderName: shopName,
        barbershopId: shopId,
        // Capability links must not be used for recipient click/open analytics.
        contactPixelTrackingConsent: false,
        ...silentraEmail(
          'marketplace-order-receipt',
          {
            CUSTOMER_NAME: customerName,
            BARBERSHOP_NAME: shopName,
            ORDER_REFERENCE: order.id.slice(0, 8).toUpperCase(),
            ORDER_DATE: new Intl.DateTimeFormat(
              language === 'en' ? 'en-GB' : 'pt-PT',
              { dateStyle: 'long', timeZone: 'Europe/Lisbon' },
            ).format(new Date(order.created_at)),
            ORDER_ITEMS_HTML: renderPanelRows(
              itemsForEmail.map(
                (item: {
                  product_name: string;
                  quantity: number;
                  total: number;
                }) => [
                  `${Number(item.quantity)} × ${item.product_name}`,
                  formatEmailMoney(item.total, language),
                ],
              ),
            ),
            ORDER_TOTAL: formatEmailMoney(order.total, language),
            FULFILLMENT_METHOD:
              fulfillmentMethod === 'delivery'
                ? t('Entrega ao domicílio', 'Home delivery')
                : t('Levantamento na barbearia', 'Collection at the barbershop'),
            SHIPPING_ADDRESS: order.shipping_address || '—',
            SHIPPING_CITY: order.shipping_city || '—',
            SHIPPING_POSTAL_CODE: order.shipping_postal_code || '—',
            TRACKING_URL:
              trackingUrl || 'https://barbers.silentra.me/marketplace',
          },
          { language },
        ),
      });
      emailSent = email.success;
      if (!email.success)
        console.error('[MARKETPLACE_RECEIPT_EMAIL_FAILED]', {
          orderId: order.id,
          reason: 'provider_rejected',
        });
    } catch {
      console.error('[MARKETPLACE_RECEIPT_EMAIL_FAILED]', {
        orderId: order.id,
        reason: 'provider_unavailable',
      });
    }

    return NextResponse.json(
      {
        order: {
          id: order.id,
          status: order.status,
          total: order.total,
          created_at: order.created_at,
        },
        trackingToken: trackingToken ?? undefined,
        emailSent,
      },
      {
        status: 201,
        headers: { 'Cache-Control': 'no-store, private' },
      },
    );
  } catch (error) {
    console.error('[MARKETPLACE_ORDER_API_FAILED]', {
      reason: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { error: 'Não foi possível concluir a encomenda.' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/marketplace/orders',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/marketplace/orders',
  POST__unobserved,
);
