import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import { sendEmail } from '@/lib/email/transport';
import { silentraEmail } from '@/lib/email/templates';
import {
  buildMarketplaceTrackingUrl,
  createMarketplaceTrackingToken,
  hashMarketplaceTrackingToken,
} from '@/lib/marketplace/tracking';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

const STATUSES = [
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'shipped',
  'delivered',
  'completed',
  'cancelled',
] as const;
type Status = (typeof STATUSES)[number];

const canCancel = (status: Status) =>
  ['pending', 'confirmed', 'preparing', 'ready'].includes(status);

/** What the new status means for the customer. */
const customerMessage = (status: Status) => {
  switch (status) {
    case 'confirmed':
      return 'A barbearia aceitou a encomenda e vai começar a tratar dela.';
    case 'preparing':
      return 'A barbearia está a juntar os teus artigos. Recebes outro email quando estiver pronta.';
    case 'ready':
      return 'Se escolheste levantamento, já podes passar na barbearia dentro do horário.';
    case 'shipped':
      return 'Vai a caminho da morada que indicaste.';
    case 'delivered':
      return 'Está registada como entregue. Se não a recebeste, contacta a barbearia.';
    case 'completed':
      return 'Está tudo tratado. Obrigado pela compra.';
    case 'cancelled':
      return 'Se já tinhas pago, contacta a barbearia para tratares do reembolso.';
    default:
      return null;
  }
};

function sanitizeOrderPayload(order: Record<string, unknown>) {
  const safe = { ...order };
  delete safe.tracking_token_hash;
  return safe;
}

async function notifyCustomer(
  admin: Awaited<ReturnType<typeof requireModuleContext>>['admin'],
  order: {
    id: string;
    customer_name: string;
    customer_email: string;
    status: Status;
  },
  barbershopId: string,
) {
  const message = customerMessage(order.status);
  if (!message) return;

  const { data: shop } = await admin
    .from('barbershops')
    .select('name')
    .eq('id', barbershopId)
    .maybeSingle();
  const shopName = shop?.name?.trim() || 'a tua barbearia';

  const subjectByStatus: Partial<Record<Status, string>> = {
    confirmed: 'A tua encomenda foi confirmada',
    preparing: 'A tua encomenda está a ser preparada',
    ready: 'A tua encomenda está pronta',
    shipped: 'A tua encomenda foi enviada',
    delivered: 'A tua encomenda foi entregue',
    completed: 'A tua encomenda foi concluída',
    cancelled: 'A tua encomenda foi cancelada',
  };
  const subject =
    subjectByStatus[order.status] || 'Atualização da tua encomenda';

  // Issue a fresh capability per status notification. Old receipt and status
  // links remain valid because each hash has its own row.
  let trackingUrl: string | null = null;
  const token = createMarketplaceTrackingToken();
  const candidateUrl = buildMarketplaceTrackingUrl(token);
  if (candidateUrl) {
    const { error: tokenError } = await admin
      .from('marketplace_order_tracking_tokens')
      .insert({
        order_id: order.id,
        token_hash: hashMarketplaceTrackingToken(token),
      });
    if (tokenError) {
      console.error('[MARKETPLACE_STATUS_TRACKING_TOKEN_SAVE_FAILED]', {
        orderId: order.id,
        status: order.status,
        code: tokenError.code ?? 'UNKNOWN',
      });
    } else {
      trackingUrl = candidateUrl;
    }
  } else {
    console.error('[MARKETPLACE_STATUS_TRACKING_LINK_UNAVAILABLE]', {
      orderId: order.id,
      status: order.status,
    });
  }

  try {
    const result = await sendEmail({
      to: order.customer_email,
      toName: order.customer_name,
      senderName: shopName,
      barbershopId,
      // Capability links must not be used for recipient click/open analytics.
      contactPixelTrackingConsent: false,
      ...silentraEmail('marketplace-order-status', {
        CUSTOMER_NAME: order.customer_name || 'Cliente',
        BARBERSHOP_NAME: shopName,
        ORDER_REFERENCE: order.id.slice(0, 8).toUpperCase(),
        STATUS_SUBJECT: subject,
        STATUS_MESSAGE: message,
        TRACKING_URL: trackingUrl || 'https://barbers.silentra.me/marketplace',
        TRACKING_NOTE: trackingUrl
          ? 'Link privado, sem criar conta'
          : 'Contacta a barbearia',
      }),
    });

    if (!result.success) {
      console.error('[MARKETPLACE_STATUS_EMAIL_FAILED]', {
        orderId: order.id,
        status: order.status,
        reason: 'provider_rejected',
      });
    }
  } catch {
    // The status transition is already committed; an email outage must not
    // make the API report that the order update itself failed.
    console.error('[MARKETPLACE_STATUS_EMAIL_FAILED]', {
      orderId: order.id,
      status: order.status,
      reason: 'provider_unavailable',
    });
  }
}

async function PATCH__unobserved(
  request: Request,
  { params }: { params: Promise<{ orderId: string }> },
) {
  try {
    const { admin, barbershopId } = await requireModuleContext(
      'pos',
      'pos',
      request,
    );
    const { orderId } = await params;
    const bodyResult = await readJsonObject(request, {
      maxBytes: 2 * 1024,
      allowedKeys: ['status'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;
    const status = typeof body.status === 'string' ? body.status : '';

    if (!STATUSES.includes(status as Status)) {
      return NextResponse.json({ error: 'Estado inválido.' }, { status: 400 });
    }

    const { data: current, error: currentError } = await admin
      .from('marketplace_orders')
      .select('*')
      .eq('id', orderId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();

    if (currentError) {
      console.error(
        '[MARKETPLACE_ORDER_READ_ERROR]',
        currentError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível carregar a encomenda.' },
        { status: 503 },
      );
    }
    if (!current) {
      return NextResponse.json(
        { error: 'Encomenda não encontrada.' },
        { status: 404 },
      );
    }
    if (current.status === status) {
      return NextResponse.json(
        { order: sanitizeOrderPayload(current) },
        { headers: { 'Cache-Control': 'no-store, private' } },
      );
    }

    let updated: unknown;
    if (status === 'cancelled') {
      if (!canCancel(current.status as Status)) {
        return NextResponse.json(
          { error: 'Esta encomenda já não pode ser cancelada neste estado.' },
          { status: 409 },
        );
      }
      const result = await admin.rpc('cancel_marketplace_order_atomic', {
        p_order_id: orderId,
        p_barbershop_id: barbershopId,
      });
      if (result.error || !result.data) {
        console.error(
          '[MARKETPLACE_ORDER_CANCEL_ERROR]',
          result.error?.code ?? 'UNKNOWN',
        );
        return NextResponse.json(
          { error: 'Não foi possível cancelar a encomenda.' },
          { status: 409 },
        );
      }
      updated = result.data;
    } else {
      const result = await admin.rpc('update_marketplace_order_status_atomic', {
        p_order_id: orderId,
        p_barbershop_id: barbershopId,
        p_next_status: status,
      });
      if (result.error || !result.data) {
        if (result.error?.code === 'P0001')
          return NextResponse.json(
            {
              error:
                'Esta encomenda não pode passar diretamente para esse estado.',
            },
            { status: 409 },
          );
        if (result.error?.code === 'P0002')
          return NextResponse.json(
            { error: 'Encomenda não encontrada.' },
            { status: 404 },
          );
        if (result.error?.code === '22023')
          return NextResponse.json(
            { error: 'Estado de encomenda inválido.' },
            { status: 400 },
          );
        console.error(
          '[MARKETPLACE_ORDER_STATUS_ERROR]',
          result.error?.code ?? 'UNKNOWN',
        );
        return NextResponse.json(
          { error: 'Não foi possível atualizar a encomenda.' },
          { status: 503 },
        );
      }
      updated = result.data;
    }

    const order = updated as typeof current;
    try {
      await notifyCustomer(admin, order, barbershopId);
    } catch (notificationError) {
      // A committed status transition must remain successful even if preparing
      // its notification unexpectedly throws. The seller can safely retry the
      // notification separately rather than repeating the transition.
      console.error('[MARKETPLACE_STATUS_NOTIFICATION_FAILED]', {
        orderId: order.id,
        status: order.status,
        reason:
          notificationError instanceof Error
            ? notificationError.name
            : 'UNKNOWN',
      });
    }
    return NextResponse.json(
      { order: sanitizeOrderPayload(order as Record<string, unknown>) },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Não foi possível atualizar a encomenda.' },
      { status: 500 },
    );
  }
}

export const PATCH = withApiObservability(
  '/api/marketplace/orders/[orderId]',
  PATCH__unobserved,
);
