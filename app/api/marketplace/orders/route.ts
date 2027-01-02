import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email/transport';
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

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function formatMoney(value: number, language: 'pt' | 'en' = 'pt'): string {
  return new Intl.NumberFormat(language === 'en' ? 'en-GB' : 'pt-PT', {
    style: 'currency',
    currency: 'EUR',
  }).format(value);
}

function buildOrderReceiptEmail(input: {
  customerName: string;
  shopName: string;
  orderId: string;
  total: number;
  fulfillmentMethod: FulfillmentMethod;
  shippingAddress?: string | null;
  shippingCity?: string | null;
  shippingPostalCode?: string | null;
  items: Array<{ product_name: string; quantity: number; total: number }>;
  trackingUrl?: string;
  language?: 'pt' | 'en';
}) {
  const isEnglish = input.language === 'en';
  const copy = isEnglish
    ? {
        fulfillment:
          input.fulfillmentMethod === 'delivery'
            ? 'Delivery'
            : 'Collection at the barbershop',
        delivery: 'Delivery',
        collection: 'Collection',
        shippingHandled: 'Shipping is handled directly by the barbershop.',
        collectionReady: `${escapeHtml(input.shopName)} will contact you when the order is ready.`,
        title: 'Order received',
        greeting: `Hello ${escapeHtml(input.customerName)}, we received your order at`,
        order: 'Order',
        method: 'Method',
        total: 'Total',
        track: 'Track order',
        trackHelp:
          'Keep this link to check the status without creating an account.',
        receiptNote:
          'This email is an order receipt, not an invoice. Questions about payment, delivery or returns should be handled directly with the barbershop.',
      }
    : {
        fulfillment:
          input.fulfillmentMethod === 'delivery'
            ? 'Entrega'
            : 'Levantamento na barbearia',
        delivery: 'Entrega',
        collection: 'Levantamento',
        shippingHandled: 'O envio é tratado diretamente pela barbearia.',
        collectionReady: `A ${escapeHtml(input.shopName)} vai contactar-te quando a encomenda estiver pronta.`,
        title: 'Encomenda recebida',
        greeting: `Olá ${escapeHtml(input.customerName)}, recebemos a tua encomenda na`,
        order: 'Pedido',
        method: 'Forma',
        total: 'Total',
        track: 'Acompanhar encomenda',
        trackHelp:
          'Guarda este link. Permite consultar o estado sem criar conta.',
        receiptNote:
          'Este email é um comprovativo da encomenda, não uma fatura. Qualquer questão sobre pagamento, entrega ou devolução deve ser tratada diretamente com a barbearia.',
      };
  const fulfillmentLabel = copy.fulfillment;
  const itemsHtml = input.items
    .map(
      (item) =>
        `<tr><td style="padding:12px 0;border-bottom:1px solid #27272a;color:#f4f4f5;">${escapeHtml(item.product_name)} <span style="color:#71717a;">× ${item.quantity}</span></td><td style="padding:12px 0;border-bottom:1px solid #27272a;text-align:right;color:#f4f4f5;">${formatMoney(Number(item.total), input.language)}</td></tr>`,
    )
    .join('');
  const shippingHtml =
    input.fulfillmentMethod === 'delivery'
      ? `<div style="margin-top:20px;padding:16px;border:1px solid #27272a;border-radius:14px;background:#18181b;"><div style="font-size:12px;font-weight:700;color:#a1a1aa;text-transform:uppercase;letter-spacing:.08em;" >${copy.delivery}</div><div style="margin-top:8px;color:#f4f4f5;line-height:1.6;">${escapeHtml(input.shippingAddress ?? '')}<br>${escapeHtml(input.shippingPostalCode ?? '')} ${escapeHtml(input.shippingCity ?? '')}</div><div style="margin-top:8px;font-size:12px;color:#a1a1aa;">${copy.shippingHandled}</div></div>`
      : `<div style="margin-top:20px;padding:16px;border:1px solid #27272a;border-radius:14px;background:#18181b;"><div style="font-size:12px;font-weight:700;color:#a1a1aa;text-transform:uppercase;letter-spacing:.08em;" >${copy.collection}</div><div style="margin-top:8px;color:#f4f4f5;">${copy.collectionReady}</div></div>`;

  return `<!doctype html><html lang="${isEnglish ? 'en' : 'pt-PT'}"><body style="margin:0;background:#09090b;font-family:Arial,Helvetica,sans-serif;color:#f4f4f5;"><div style="max-width:620px;margin:0 auto;padding:40px 20px;"><div style="border:1px solid #27272a;border-radius:24px;background:#0f0f11;padding:28px;"><div style="font-size:13px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#34d399;">SILENTRA · ${isEnglish ? 'ORDER RECEIPT' : 'COMPROVATIVO'}</div><h1 style="margin:10px 0 0;font-size:28px;line-height:1.15;color:#fff;">${copy.title}</h1><p style="margin:14px 0 0;color:#a1a1aa;line-height:1.6;">${copy.greeting} <strong style="color:#e4e4e7;">${escapeHtml(input.shopName)}</strong>.</p><div style="margin-top:24px;padding:14px 16px;border-radius:14px;background:#18181b;border:1px solid #27272a;"><div style="font-size:12px;color:#71717a;text-transform:uppercase;letter-spacing:.08em;" >${copy.order}</div><div style="margin-top:5px;font-family:monospace;color:#fff;">${escapeHtml(input.orderId)}</div><div style="margin-top:12px;font-size:12px;color:#71717a;text-transform:uppercase;letter-spacing:.08em;" >${copy.method}</div><div style="margin-top:5px;color:#fff;">${fulfillmentLabel}</div></div><table style="width:100%;margin-top:24px;border-collapse:collapse;"><tbody>${itemsHtml}</tbody></table><div style="display:flex;justify-content:space-between;margin-top:16px;padding-top:16px;border-top:1px solid #27272a;font-size:18px;"><span style="color:#a1a1aa;" >${copy.total}</span><strong style="color:#fff;">${formatMoney(input.total, input.language)}</strong></div>${shippingHtml}${input.trackingUrl ? `<div style="margin-top:22px;text-align:center;"><a href="${escapeHtml(input.trackingUrl)}" style="display:inline-block;padding:13px 18px;border-radius:12px;background:#34d399;color:#052e24;font-weight:700;text-decoration:none;" >${copy.track}</a><p style="margin:10px 0 0;font-size:11px;color:#71717a;">${copy.trackHelp}</p></div>` : ''}<p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#71717a;">${copy.receiptNote}</p></div><p style="padding:20px 8px 0;text-align:center;font-size:11px;color:#52525b;">SILENTRA · You think. We do.</p></div></body></html>`;
}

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

    let emailSent = false;
    try {
      const email = await sendEmail({
        to: customerEmail,
        toName: customerName,
        subject: `${shopRelation?.default_language === 'en' ? 'Order receipt' : 'Comprovativo da encomenda'} #${order.id.slice(0, 8)} · ${shopName}`,
        senderName: shopName,
        // Capability links must not be used for recipient click/open analytics.
        contactPixelTrackingConsent: false,
        htmlContent: buildOrderReceiptEmail({
          customerName,
          shopName,
          orderId: order.id,
          total: Number(order.total),
          fulfillmentMethod: fulfillmentMethod as FulfillmentMethod,
          shippingAddress: order.shipping_address,
          shippingCity: order.shipping_city,
          shippingPostalCode: order.shipping_postal_code,
          trackingUrl,
          language: shopRelation?.default_language === 'en' ? 'en' : 'pt',
          items: itemsForEmail.map(
            (item: {
              product_name: string;
              quantity: number;
              total: number;
            }) => ({
              product_name: item.product_name,
              quantity: Number(item.quantity),
              total: Number(item.total),
            }),
          ),
        }),
        ...(shopRelation?.default_language === 'en' ? {} : {
          templateId: 'marketplace-order-receipt',
          templateVariables: {
            CUSTOMER_NAME: customerName,
            BARBERSHOP_NAME: shopName,
            ORDER_REFERENCE: order.id.slice(0, 8).toUpperCase(),
            ORDER_DATE: new Intl.DateTimeFormat('pt-PT', { dateStyle: 'medium' }).format(new Date(order.created_at)),
            ORDER_ITEMS_HTML: itemsForEmail.map((item: { product_name: string; quantity: number; total: number }) => `<tr><td>${escapeHtml(item.product_name)}</td><td>${Number(item.quantity)}</td><td>${Number(item.total).toFixed(2)} €</td></tr>`).join(''),
            ORDER_TOTAL: `${Number(order.total).toFixed(2)} €`,
            FULFILLMENT_METHOD: fulfillmentMethod === 'delivery' ? 'Entrega ao domicílio' : 'Levantamento na barbearia',
            SHIPPING_ADDRESS: order.shipping_address || '—',
            SHIPPING_CITY: order.shipping_city || '—',
            SHIPPING_POSTAL_CODE: order.shipping_postal_code || '—',
            TRACKING_URL: trackingUrl || '',
          },
        }),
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
