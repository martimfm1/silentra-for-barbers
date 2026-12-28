import { createAdminClient } from '@/lib/supabase/admin';
import { isIP } from 'node:net';
import {
  getManualPrice,
  type ManualBillingInterval,
} from '@/lib/billing/manual-pricing';
import {
  NEW_MEMBER_PRO_PROMOTION_CODE,
  PLANS,
  type BillingPlan,
} from '@/lib/stripe/constants';
import { sendEmail } from '@/lib/notifications';
import {
  adminPaymentRequestEmail,
  customerPaymentLinkEmail,
  customerSubscriptionActivatedEmail,
  customerFreeTrialActivatedEmail,
  customerPaymentRejectedEmail,
  getBillingEmailBaseUrl,
} from '@/services/billing/email-templates';
import { BillingError } from '@/types/stripe';
import { ManualPaymentDocumentService } from '@/services/billing/manual-payment-document.service';
import {
  quoteManualPrice,
  type ManualPricingQuote,
} from '@/lib/billing/manual-promotions';
import {
  isNewYear2027CampaignActive,
  NEW_YEAR_2027_PRO_CAMPAIGN,
  NEW_YEAR_2027_PROMOTION_CODE,
} from '@/lib/billing/new-year-2027-campaign';
import { isNewYear2027CampaignEnabled } from '@/services/billing/new-year-2027-campaign.service';

export type ManualRequestType = 'NEW' | 'RENEWAL' | 'CHANGE';
export type ManualRequestStatus =
  | 'PENDING'
  | 'PAYMENT_SENT'
  | 'PAID'
  | 'TRIAL'
  | 'REJECTED'
  | 'EXPIRED'
  | 'CANCELLED';

export interface ManualSubscriptionRequest {
  id: string;
  user_id: string;
  barbershop_id: string;
  subscription_id: string | null;
  request_type: ManualRequestType;
  plan: Exclude<BillingPlan, 'free'>;
  billing_interval: ManualBillingInterval;
  status: ManualRequestStatus;
  payment_method: 'MANUAL';
  price: number;
  original_price: number;
  discount_amount: number;
  promotion_code: string | null;
  campaign_id?: string | null;
  campaign_cycle?: number | null;
  plan_catalog_id?: string | null;
  catalog_offer_name?: string | null;
  catalog_price_eur?: number | null;
  currency: 'EUR';
  payment_link: string | null;
  payment_sent_at: string | null;
  paid_at: string | null;
  processed_at: string | null;
  started_at: string | null;
  expires_at: string | null;
  last_email_error: string | null;
  payment_email_message_id: string | null;
  notes: string | null;
  billing_name: string | null;
  tax_id: string | null;
  billing_email: string | null;
  phone: string | null;
  address_line1: string | null;
  address_line2: string | null;
  postal_code: string | null;
  city: string | null;
  country: string;
  website: string | null;
  business_type: string | null;
  location_count: number | null;
  team_size: number | null;
  customer_message: string | null;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

function uuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

export function validatePaymentLink(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new BillingError(
      'O link de pagamento é obrigatório.',
      'INVALID_PRICE',
    );
  }

  if (trimmed.length > 2048) {
    throw new BillingError(
      'O link de pagamento é demasiado longo.',
      'INVALID_PRICE',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new BillingError(
      'Introduz um URL de pagamento válido.',
      'INVALID_PRICE',
    );
  }

  if (parsed.protocol !== 'https:') {
    throw new BillingError(
      'O link de pagamento tem de utilizar HTTPS.',
      'INVALID_PRICE',
    );
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    isIP(hostname) !== 0
  ) {
    throw new BillingError(
      'O link de pagamento não pode apontar para um host local ou endereço IP.',
      'INVALID_PRICE',
    );
  }

  const configuredHosts = (process.env.MANUAL_PAYMENT_ALLOWED_HOSTS ?? '')
    .split(',')
    .map((host) =>
      host.trim().toLowerCase().replace(/^\*\./, '').replace(/\.$/, ''),
    )
    .filter(Boolean);

  if (
    configuredHosts.length > 0 &&
    !configuredHosts.some(
      (allowedHost) =>
        hostname === allowedHost || hostname.endsWith(`.${allowedHost}`),
    )
  ) {
    throw new BillingError(
      'O domínio deste link de pagamento não está autorizado.',
      'INVALID_PRICE',
    );
  }

  if (parsed.username || parsed.password) {
    throw new BillingError(
      'O link de pagamento não pode conter credenciais embutidas.',
      'INVALID_PRICE',
    );
  }

  return trimmed;
}

export class ManualPaymentService {
  /**
   * Manual TRIALPRO eligibility is deliberately database-only. Manual checkout
   * must never need Stripe network calls, and any local billing/request history
   * disqualifies the account, including expired or rejected prior requests.
   */
  static async isEligibleForManualProTrial(
    userId: string,
    barbershopId: string,
  ): Promise<boolean> {
    const admin = createAdminClient();
    const [
      subscriptionsByUser,
      subscriptionsByShop,
      previousRequests,
      existingPlanAssignment,
      billingAccountByUser,
      billingAccountByShop,
      legacyCustomer,
    ] = await Promise.all([
      admin.from('subscriptions').select('id').eq('user_id', userId).limit(1),
      admin
        .from('subscriptions')
        .select('id')
        .eq('barbershop_id', barbershopId)
        .limit(1),
      admin
        .from('subscription_requests')
        .select('id')
        .eq('user_id', userId)
        .limit(1),
      admin
        .from('barbershop_plan_assignments')
        .select('barbershop_id')
        .eq('barbershop_id', barbershopId)
        .limit(1),
      admin
        .from('barbershop_billing_accounts')
        .select('barbershop_id')
        .eq('billing_owner_user_id', userId)
        .limit(1),
      admin
        .from('barbershop_billing_accounts')
        .select('barbershop_id')
        .eq('barbershop_id', barbershopId)
        .limit(1),
      admin.from('customers').select('user_id').eq('user_id', userId).limit(1),
    ]);

    const results = [
      subscriptionsByUser,
      subscriptionsByShop,
      previousRequests,
      existingPlanAssignment,
      billingAccountByUser,
      billingAccountByShop,
      legacyCustomer,
    ];
    if (results.some((result) => result.error)) {
      throw new BillingError(
        'Não foi possível verificar se a oferta de novos clientes está disponível.',
        'DB_READ_FAILED',
        { userId, barbershopId },
      );
    }

    return results.every((result) => !result.data?.length);
  }

  static async getRequestForUser(
    userId: string,
  ): Promise<ManualSubscriptionRequest | null> {
    const { data, error } = await createAdminClient()
      .from('subscription_requests')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new BillingError(
        'Não foi possível carregar o pedido de subscrição.',
        'DB_READ_FAILED',
        { userId },
      );
    }

    return (data as ManualSubscriptionRequest | null) ?? null;
  }

  static async listRequests(
    status?: ManualRequestStatus,
  ): Promise<ManualSubscriptionRequest[]> {
    let query = createAdminClient()
      .from('subscription_requests')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (status) query = query.eq('status', status);

    const { data, error } = await query;
    if (error)
      throw new BillingError(
        'Não foi possível carregar os pedidos de subscrição.',
        'DB_READ_FAILED',
      );

    return (data ?? []) as ManualSubscriptionRequest[];
  }

  static async getNewYear2027CampaignOffer(
    userId: string,
    barbershopId: string,
    promotionCode: string,
  ): Promise<ManualPricingQuote | null> {
    if (
      promotionCode.trim().toUpperCase() !== NEW_YEAR_2027_PROMOTION_CODE ||
      !(await isNewYear2027CampaignEnabled()) ||
      !isNewYear2027CampaignActive() ||
      getManualPrice('pro', 'month')?.unitAmount !==
        NEW_YEAR_2027_PRO_CAMPAIGN.regularMonthlyPrice
    ) {
      return null;
    }

    const admin = createAdminClient();
    const [
      { data: subscription, error: subscriptionError },
      { data: history, error: historyError },
      { data: legacyCustomer, error: legacyCustomerError },
      { data: billingAccount, error: billingAccountError },
      { data: planAssignment, error: planAssignmentError },
    ] = await Promise.all([
      admin
        .from('subscriptions')
        .select(
          'id, plan, status, payment_method, stripe_customer_id, stripe_subscription_id, new_year_2027_campaign_id',
        )
        .or(`user_id.eq.${userId},barbershop_id.eq.${barbershopId}`),
      admin
        .from('subscription_requests')
        .select('id')
        .or(`user_id.eq.${userId},barbershop_id.eq.${barbershopId}`)
        .in('status', ['PAID', 'TRIAL', 'EXPIRED'])
        .limit(1),
      admin
        .from('customers')
        .select('user_id')
        .eq('user_id', userId)
        .limit(1),
      admin
        .from('barbershop_billing_accounts')
        .select('barbershop_id')
        .or(`billing_owner_user_id.eq.${userId},barbershop_id.eq.${barbershopId}`)
        .limit(1),
      admin
        .from('barbershop_plan_assignments')
        .select('plan')
        .eq('barbershop_id', barbershopId)
        .neq('plan', 'free')
        .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
        .limit(1),
    ]);

    if (
      subscriptionError ||
      historyError ||
      legacyCustomerError ||
      billingAccountError ||
      planAssignmentError
    ) {
      throw new BillingError(
        'Não foi possível validar a elegibilidade para a campanha de Ano Novo.',
        'DB_READ_FAILED',
      );
    }

    const hasExistingPaidPlanRecord = Boolean(
      subscription?.some((record) => record.plan !== PLANS.FREE),
    );
    const hasExistingStripeSubscription = Boolean(
      subscription?.some(
        (record) =>
          record.payment_method === 'STRIPE' ||
          record.stripe_customer_id ||
          record.stripe_subscription_id,
      ),
    );
    const hasPreviousCampaignEntitlement = Boolean(
      subscription?.some((record) => record.new_year_2027_campaign_id),
    );
    if (
      hasExistingPaidPlanRecord ||
      hasExistingStripeSubscription ||
      hasPreviousCampaignEntitlement ||
      history?.length ||
      legacyCustomer?.length ||
      billingAccount?.length ||
      planAssignment?.length
    ) {
      return null;
    }

    return {
      promotionCode: NEW_YEAR_2027_PROMOTION_CODE,
      originalPrice: NEW_YEAR_2027_PRO_CAMPAIGN.regularMonthlyPrice,
      discountAmount:
        NEW_YEAR_2027_PRO_CAMPAIGN.regularMonthlyPrice -
        NEW_YEAR_2027_PRO_CAMPAIGN.promotionalMonthlyPrice,
      finalPrice: NEW_YEAR_2027_PRO_CAMPAIGN.promotionalMonthlyPrice,
      currency: NEW_YEAR_2027_PRO_CAMPAIGN.currency,
      discountDescription: 'Campanha Ano Novo 2027 — 3 primeiros meses',
      freeTrial: false,
    };
  }

  static async getRequest(
    requestId: string,
  ): Promise<ManualSubscriptionRequest | null> {
    if (!uuid(requestId)) return null;
    const { data, error } = await createAdminClient()
      .from('subscription_requests')
      .select('*')
      .eq('id', requestId)
      .maybeSingle();

    if (error)
      throw new BillingError(
        'Não foi possível carregar o pedido de subscrição.',
        'DB_READ_FAILED',
        { requestId },
      );

    return (data as ManualSubscriptionRequest | null) ?? null;
  }

  static async getLatestActivatedRequestForSubscription(
    subscriptionId: string,
  ) {
    if (!uuid(subscriptionId)) return null;
    const { data, error } = await createAdminClient()
      .from('subscription_requests')
      .select('plan, billing_interval')
      .eq('subscription_id', subscriptionId)
      .in('status', ['PAID', 'TRIAL'])
      .order('created_at', { ascending: false })
      .order('paid_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new BillingError(
        'Não foi possível confirmar o período da subscrição atual.',
        'DB_READ_FAILED',
        { subscriptionId },
      );
    }

    return data as {
      plan: Exclude<BillingPlan, 'free'>;
      billing_interval: ManualBillingInterval;
    } | null;
  }

  /**
   * Redeems a validated zero-price TRIALPRO request. The database procedure
   * rechecks eligibility and activates the one-month grant atomically.
   */
  static async redeemManualProTrial(requestId: string, actorUserId: string) {
    const row = await this.getRequest(requestId);
    if (
      !row ||
      row.user_id !== actorUserId ||
      row.plan !== 'pro' ||
      row.billing_interval !== 'month' ||
      row.promotion_code !== NEW_MEMBER_PRO_PROMOTION_CODE ||
      row.price !== 0
    ) {
      throw new BillingError(
        'O pedido não é elegível para a oferta TRIALPRO.',
        'PROMOTION_NOT_ELIGIBLE',
      );
    }

    const admin = createAdminClient();
    const { data, error } = await admin.rpc('redeem_manual_pro_trial', {
      p_request_id: requestId,
      p_actor_user_id: actorUserId,
    });

    if (error) {
      const promotionErrors = new Set([
        'TRIAL_REQUEST_INVALID',
        'TRIAL_NOT_ELIGIBLE',
        'TRIAL_HISTORY_EXISTS',
        'ACTIVE_SUBSCRIPTION_EXISTS',
      ]);
      const rejected = promotionErrors.has(error.message ?? '');
      console.error('[MANUAL_PRO_TRIAL_REDEEM_ERROR]', {
        requestId,
        actorUserId,
        code: error.code ?? null,
        reason: error.message ?? null,
      });
      throw new BillingError(
        rejected
          ? 'O código TRIALPRO já não está disponível para esta conta.'
          : 'Não foi possível ativar a oferta TRIALPRO. Tenta novamente ou contacta o suporte.',
        rejected ? 'PROMOTION_NOT_ELIGIBLE' : 'DB_WRITE_FAILED',
      );
    }

    const confirmation = Array.isArray(data) ? data[0] : data;
    if (!confirmation) {
      throw new BillingError(
        'A ativação da oferta TRIALPRO não devolveu o estado da subscrição.',
        'DB_WRITE_FAILED',
      );
    }

    let emailSent = false;
    try {
      const [{ data: customer }, { data: shop }] = await Promise.all([
        admin
          .from('users')
          .select('id, name_complete, email')
          .eq('id', row.user_id)
          .maybeSingle(),
        admin
          .from('barbershops')
          .select('name')
          .eq('id', row.barbershop_id)
          .maybeSingle(),
      ]);

      const recipientEmail = row.billing_email || customer?.email || null;
      if (recipientEmail) {
        const template = customerFreeTrialActivatedEmail({
          customerName:
            row.billing_name || customer?.name_complete || recipientEmail,
          customerEmail: recipientEmail,
          barbershopName: shop?.name ?? 'Barbearia',
          plan: 'pro',
          billingInterval: 'month',
          price: 0,
          currency: 'EUR',
          requestId: row.id,
          startedAt: confirmation.started_at,
          expiresAt: confirmation.expires_at,
          dashboardUrl: new URL(
            '/dashboard/billing',
            getBillingEmailBaseUrl(),
          ).toString(),
        });
        const result = await sendEmail(
          {
            email: recipientEmail,
            userId: row.user_id,
          },
          {
            subject: 'O teu mês grátis do Barbers Pro começou — Silentra',
            body: template.text,
            html: template.html,
            templateId: template.templateId,
            templateVariables: template.templateVariables,
            senderName: 'Silentra Billing',
            senderPurpose: 'billing',
          },
        );
        emailSent = result.success;
        if (!result.success) {
          console.error('[MANUAL_PRO_TRIAL_EMAIL_ERROR]', {
            requestId,
            error: result.error ?? 'EMAIL_SEND_FAILED',
          });
        }
      }
    } catch (emailError) {
      console.error('[MANUAL_PRO_TRIAL_EMAIL_ERROR]', {
        requestId,
        error: emailError instanceof Error ? emailError.name : 'UNKNOWN',
      });
    }

    return {
      ...confirmation,
      emailSent,
    };
  }

  static async createRequest(input: {
    userId: string;
    barbershopId: string;
    plan: Exclude<BillingPlan, 'free'>;
    billingInterval?: ManualBillingInterval;
    promotionCode?: string | null;
    /** Server-validated monthly/yearly amount from the selected manual catalogue offer. */
    catalogPrice?: number | null;
    catalogOfferId?: string | null;
    catalogOfferName?: string | null;
    requestType?: ManualRequestType;
    details?: {
      billingName: string;
      taxId?: string | null;
      billingEmail: string;
      phone: string;
      addressLine1: string;
      addressLine2?: string | null;
      postalCode: string;
      city: string;
      country: string;
      website?: string | null;
      businessType?: string | null;
      locationCount?: number | null;
      teamSize?: number | null;
      customerMessage?: string | null;
    };
  }): Promise<ManualSubscriptionRequest> {
    const interval = input.billingInterval ?? 'month';
    const requestType = input.requestType ?? 'NEW';
    const price = getManualPrice(input.plan, interval);
    const normalizedPromotionCode = input.promotionCode?.trim().toUpperCase() ?? '';
    const isTrialPromotion =
      normalizedPromotionCode === NEW_MEMBER_PRO_PROMOTION_CODE;
    const trialEligible = isTrialPromotion
      ? await ManualPaymentService.isEligibleForManualProTrial(
          input.userId,
          input.barbershopId,
        )
      : false;
    let campaignId: string | null = null;
    let campaignCycle: number | null = null;
    let quote: ManualPricingQuote;

    if (normalizedPromotionCode === NEW_YEAR_2027_PROMOTION_CODE) {
      if (requestType !== 'NEW' || input.plan !== 'pro' || interval !== 'month' || (input.catalogPrice != null && input.catalogPrice !== getManualPrice('pro', 'month')?.unitAmount)) {
        throw new BillingError(
          'O código NEW2027 é exclusivo para novas subscrições Pro mensais.',
          'PROMOTION_NOT_ELIGIBLE',
        );
      }

      const campaignOffer = await ManualPaymentService.getNewYear2027CampaignOffer(
        input.userId,
        input.barbershopId,
        normalizedPromotionCode,
      );
      if (!campaignOffer) {
        throw new BillingError(
          'O código NEW2027 não está ativo ou esta conta não é elegível para a campanha.',
          'PROMOTION_NOT_ELIGIBLE',
        );
      }

      quote = campaignOffer;
      campaignId = NEW_YEAR_2027_PRO_CAMPAIGN.id;
      campaignCycle = 1;
    } else {
      quote = quoteManualPrice(input.plan, interval, input.promotionCode, {
        newMemberEligible: trialEligible,
        ...(input.catalogPrice == null ? {} : { basePrice: input.catalogPrice }),
      });
    }

    if (!price) {
      throw new BillingError(
        'Este plano não está configurado para o período de faturação selecionado.',
        'INVALID_PRICE',
      );
    }

    const admin = createAdminClient();

    const { data: active, error: activeError } = await admin
      .from('subscriptions')
      .select(
        'id, plan, status, payment_method, current_period_end, barbershop_id, new_year_2027_campaign_id, new_year_2027_promotional_cycles_paid',
      )
      .eq('barbershop_id', input.barbershopId)
      .maybeSingle();

    if (activeError)
      throw new BillingError(
        'Não foi possível verificar a subscrição atual.',
        'DB_READ_FAILED',
      );

    const hasActivePaid = Boolean(
      active &&
      active.plan !== PLANS.FREE &&
      ['active', 'trialing'].includes(active.status),
    );

    if (requestType === 'NEW' && hasActivePaid) {
      throw new BillingError(
        'A tua barbearia já tem uma subscrição ativa.',
        'SUBSCRIPTION_NOT_ACTIVE',
      );
    }

    if (
      requestType === 'RENEWAL' &&
      (!active || active.payment_method !== 'MANUAL')
    ) {
      throw new BillingError(
        'Só podes renovar uma subscrição criada através do modo manual.',
        'SUBSCRIPTION_NOT_FOUND',
      );
    }

    if (
      requestType === 'CHANGE' &&
      (!hasActivePaid || active?.payment_method !== 'MANUAL')
    ) {
      throw new BillingError(
        active?.payment_method === 'STRIPE'
          ? 'A subscrição atual é gerida pela Stripe e não pode ser alterada através do pagamento manual.'
          : 'Não foi encontrada uma subscrição manual ativa para alterar.',
        active?.payment_method === 'STRIPE'
          ? 'SUBSCRIPTION_NOT_ACTIVE'
          : 'SUBSCRIPTION_NOT_FOUND',
      );
    }

    if (requestType === 'CHANGE' && active?.plan === input.plan) {
      throw new BillingError(
        'O plano selecionado já é o plano atual.',
        'SUBSCRIPTION_NOT_ACTIVE',
      );
    }

    if (
      requestType === 'RENEWAL' &&
      input.plan === 'pro' &&
      interval === 'month' &&
      active?.payment_method === 'MANUAL' &&
      active.new_year_2027_campaign_id === NEW_YEAR_2027_PRO_CAMPAIGN.id &&
      Number(active.new_year_2027_promotional_cycles_paid ?? 0) <
        NEW_YEAR_2027_PRO_CAMPAIGN.promotionalCycles
    ) {
      campaignId = NEW_YEAR_2027_PRO_CAMPAIGN.id;
      campaignCycle =
        Number(active.new_year_2027_promotional_cycles_paid ?? 0) + 1;
      quote = {
        promotionCode: NEW_YEAR_2027_PROMOTION_CODE,
        originalPrice: NEW_YEAR_2027_PRO_CAMPAIGN.regularMonthlyPrice,
        discountAmount:
          NEW_YEAR_2027_PRO_CAMPAIGN.regularMonthlyPrice -
          NEW_YEAR_2027_PRO_CAMPAIGN.promotionalMonthlyPrice,
        finalPrice: NEW_YEAR_2027_PRO_CAMPAIGN.promotionalMonthlyPrice,
        currency: NEW_YEAR_2027_PRO_CAMPAIGN.currency,
        discountDescription: `Campanha Ano Novo 2027 — mês ${campaignCycle} de 3`,
        freeTrial: false,
      };
    }

    const { data: row, error } = await admin
      .from('subscription_requests')
      .insert({
        user_id: input.userId,
        barbershop_id: input.barbershopId,
        subscription_id: requestType === 'NEW' ? null : (active?.id ?? null),
        request_type: requestType,
        plan: input.plan,
        billing_interval: interval,
        status: 'PENDING',
        payment_method: 'MANUAL',
        price: quote.finalPrice,
        original_price: quote.originalPrice,
        discount_amount: quote.discountAmount,
        promotion_code: quote.promotionCode,
        campaign_id: campaignId,
        campaign_cycle: campaignCycle,
        plan_catalog_id: input.catalogOfferId ?? null,
        catalog_offer_name: input.catalogOfferName ?? null,
        catalog_price_eur: input.catalogPrice ?? null,
        currency: quote.currency,
        billing_name: input.details?.billingName ?? null,
        tax_id: input.details?.taxId ?? null,
        billing_email: input.details?.billingEmail ?? null,
        phone: input.details?.phone ?? null,
        address_line1: input.details?.addressLine1 ?? null,
        address_line2: input.details?.addressLine2 ?? null,
        postal_code: input.details?.postalCode ?? null,
        city: input.details?.city ?? null,
        country: input.details?.country ?? 'PT',
        website: input.details?.website ?? null,
        business_type: input.details?.businessType ?? null,
        location_count: input.details?.locationCount ?? null,
        team_size: input.details?.teamSize ?? null,
        customer_message: input.details?.customerMessage ?? null,
        submitted_at: new Date().toISOString(),
      })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new BillingError(
          'Já existe um pedido de subscrição pendente para esta barbearia.',
          'SUBSCRIPTION_NOT_ACTIVE',
        );
      }
      throw new BillingError(
        'Não foi possível criar o pedido de subscrição.',
        'DB_WRITE_FAILED',
      );
    }

    return row as ManualSubscriptionRequest;
  }

  static async notifyAdmin(
    requestRow: ManualSubscriptionRequest,
    context: {
      customerName: string;
      customerEmail: string;
      barbershopName: string;
      appOrigin?: string;
    },
  ) {
    const adminEmail =
      process.env.SILENTRA_PLATFORM_ADMIN_EMAIL?.trim() ||
      process.env.ADMIN_EMAIL?.trim();
    if (!adminEmail) {
      console.error('[MANUAL_PAYMENT_ADMIN_EMAIL_MISSING]', {
        requestId: requestRow.id,
      });
      return { sent: false, error: 'Admin email is not configured.' };
    }

    const configuredBaseUrl =
      context.appOrigin?.trim() ||
      process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
      process.env.NEXT_PUBLIC_APP_URL?.trim() ||
      process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
      process.env.VERCEL_URL?.trim() ||
      'https://barbers.silentra.me';

    let baseUrl = 'https://barbers.silentra.me';
    try {
      const parsed = new URL(
        configuredBaseUrl.startsWith('http://') ||
          configuredBaseUrl.startsWith('https://')
          ? configuredBaseUrl
          : `https://${configuredBaseUrl}`,
      );
      parsed.pathname = '';
      parsed.search = '';
      parsed.hash = '';
      baseUrl = parsed.toString().replace(/\/$/, '');
    } catch {
      console.warn('[MANUAL_PAYMENT_ADMIN_URL_INVALID]', {
        configuredBaseUrl,
        requestId: requestRow.id,
      });
    }

    const adminUrl = new URL('/silentra-admin', baseUrl);
    adminUrl.searchParams.set('tab', 'payment_requests');
    adminUrl.searchParams.set('request_id', requestRow.id);
    const adminPath = adminUrl.toString();
    const template = adminPaymentRequestEmail({
      customerName: context.customerName,
      customerEmail: context.customerEmail,
      barbershopName: context.barbershopName,
      plan: requestRow.plan,
      billingInterval: requestRow.billing_interval,
      price: requestRow.price,
      originalPrice: requestRow.original_price,
      discountAmount: requestRow.discount_amount,
      promotionCode: requestRow.promotion_code,
      campaignId: requestRow.campaign_id,
      campaignCycle: requestRow.campaign_cycle,
      currency: requestRow.currency,
      requestId: requestRow.id,
      requestType: requestRow.request_type,
      createdAt: requestRow.created_at,
      adminUrl: adminPath,
    });

    const result = await sendEmail(
      { email: adminEmail },
      {
        subject:
          requestRow.request_type === 'RENEWAL'
            ? 'Pedido de renovação antecipada — Silentra'
            : 'Novo pedido de subscrição — Silentra',
        body: template.text,
        html: template.html,
        templateId: template.templateId,
        templateVariables: template.templateVariables,
        senderName: 'Silentra Billing',
        senderPurpose: 'billing',
      },
    );

    return result.success
      ? { sent: true, messageId: result.messageId }
      : { sent: false, error: result.error };
  }

  static async sendPayment(
    requestId: string,
    paymentLink: string,
    actorUserId: string,
  ) {
    const link = validatePaymentLink(paymentLink);
    const row = await this.getRequest(requestId);
    if (!row)
      throw new BillingError(
        'Pedido de subscrição não encontrado.',
        'SUBSCRIPTION_NOT_FOUND',
      );

    if (!['PENDING', 'PAYMENT_SENT'].includes(row.status)) {
      throw new BillingError(
        'Este pedido já não pode receber um pagamento.',
        'SUBSCRIPTION_NOT_ACTIVE',
      );
    }

    const admin = createAdminClient();
    const { data: customer, error: customerError } = await admin
      .from('users')
      .select('id, name_complete, email')
      .eq('id', row.user_id)
      .maybeSingle();
    if (customerError || !customer?.email)
      throw new BillingError(
        'Não foi possível encontrar o email do cliente.',
        'DB_READ_FAILED',
      );

    const { data: shop, error: shopError } = await admin
      .from('barbershops')
      .select('name')
      .eq('id', row.barbershop_id)
      .maybeSingle();
    if (shopError || !shop)
      throw new BillingError(
        'Não foi possível encontrar a barbearia.',
        'DB_READ_FAILED',
      );

    const { error: paymentLinkUpdateError } = await admin
      .from('subscription_requests')
      .update({
        payment_link: link,
        last_email_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', row.id);

    if (paymentLinkUpdateError) {
      console.error('[MANUAL_PAYMENT_LINK_SAVE_ERROR]', {
        requestId: row.id,
        actorUserId,
        code: paymentLinkUpdateError.code,
      });
      return {
        sent: false as const,
        error:
          'Não foi possível guardar o link de pagamento. O email não foi enviado.',
      };
    }

    const recipientEmail = row.billing_email || customer.email;
    const recipientName =
      row.billing_name || customer.name_complete || customer.email;

    const template = customerPaymentLinkEmail({
      customerName: recipientName,
      customerEmail: recipientEmail,
      barbershopName: shop.name,
      plan: row.plan,
      billingInterval: row.billing_interval,
      price: row.price,
      originalPrice: row.original_price,
      discountAmount: row.discount_amount,
      promotionCode: row.promotion_code,
      campaignId: row.campaign_id,
      campaignCycle: row.campaign_cycle,
      currency: row.currency,
      requestId: row.id,
      requestType: row.request_type,
      paymentLink: link,
      dashboardUrl: new URL(
        '/dashboard/billing',
        getBillingEmailBaseUrl(),
      ).toString(),
    });

    const emailResult = await sendEmail(
      {
        email: recipientEmail,
        userId: customer.id,
      },
      {
        subject:
          row.request_type === 'RENEWAL'
            ? 'Pagamento da renovação Silentra'
            : 'Pagamento da tua subscrição Silentra',
        body: template.text,
        html: template.html,
        templateId: template.templateId,
        templateVariables: template.templateVariables,
        senderName: 'Silentra Billing',
        senderPurpose: 'billing',
      },
    );

    if (!emailResult.success) {
      await admin
        .from('subscription_requests')
        .update({
          last_email_error: emailResult.error ?? 'Email failed',
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.id);
      return {
        sent: false as const,
        error: emailResult.error ?? 'Não foi possível enviar o email.',
      };
    }

    const sentAt = new Date().toISOString();
    const { error: markSentError } = await admin
      .from('subscription_requests')
      .update({
        status: 'PAYMENT_SENT',
        payment_sent_at: sentAt,
        payment_email_message_id: emailResult.messageId ?? null,
        last_email_error: null,
        updated_at: sentAt,
      })
      .eq('id', row.id)
      .in('status', ['PENDING', 'PAYMENT_SENT'])
      .select('id')
      .maybeSingle();

    if (markSentError) {
      console.error('[MANUAL_PAYMENT_MARK_SENT_ERROR]', {
        requestId: row.id,
        actorUserId,
      });
      return {
        sent: false as const,
        error:
          'O email foi enviado, mas não foi possível atualizar o estado do pedido. Tenta novamente.',
      };
    }

    await admin.from('audit_logs').insert({
      action: 'PAYMENT_LINK_SENT',
      entity_type: 'subscription_request',
      entity_id: row.id,
      metadata: {
        actor_user_id: actorUserId,
        barbershop_id: row.barbershop_id,
        user_id: row.user_id,
        request_type: row.request_type,
      },
      created_at: sentAt,
    });

    const { error: dashboardNotificationError } = await admin
      .from('dashboard_notifications')
      .insert({
        barbershop_id: row.barbershop_id,
        recipient_user_id: customer.id,
        type: 'billing.alert',
        metadata: {
          title:
            row.request_type === 'RENEWAL'
              ? 'Link da renovação disponível'
              : 'Link de pagamento disponível',
          description:
            row.request_type === 'RENEWAL'
              ? 'O link para pagar a renovação antecipada já está disponível. O período que já tens pago será preservado.'
              : 'O link para concluir o pagamento da tua subscrição já está disponível.',
          href: '/dashboard/billing',
          category: 'payment',
          requestId: row.id,
        },
      });
    if (dashboardNotificationError) {
      console.error('[MANUAL_PAYMENT_DASHBOARD_NOTIFICATION_FAILED]', {
        requestId: row.id,
        code: dashboardNotificationError.code ?? null,
      });
    }

    return { sent: true as const, messageId: emailResult.messageId };
  }

  static async confirmPayment(requestId: string, actorUserId: string) {
    if (!uuid(requestId))
      throw new BillingError(
        'Pedido de subscrição inválido.',
        'SUBSCRIPTION_NOT_FOUND',
      );

    const admin = createAdminClient();
    const { data, error } = await admin.rpc(
      'activate_manual_subscription_payment',
      {
        p_request_id: requestId,
        p_actor_user_id: actorUserId,
      },
    );

    if (error) {
      const known: Record<string, string> = {
        PAYMENT_NOT_READY_FOR_CONFIRMATION:
          'O pagamento ainda não foi enviado ao cliente.',
        PAYMENT_LINK_NOT_SENT:
          'É necessário enviar primeiro o link de pagamento.',
        ACTIVE_MANUAL_SUBSCRIPTION_EXISTS:
          'Esta barbearia já tem uma subscrição manual ativa.',
        ACTIVE_STRIPE_SUBSCRIPTION_EXISTS:
          'Esta barbearia já tem uma subscrição Stripe ativa. Não é seguro convertê-la através deste pedido manual.',
        SUBSCRIPTION_REQUEST_NOT_FOUND: 'Pedido de subscrição não encontrado.',
        MANUAL_SUBSCRIPTION_NOT_FOUND:
          'Não foi encontrada uma subscrição manual válida para esta operação.',
        PLAN_ALREADY_ACTIVE:
          'O plano selecionado já está ativo nesta barbearia.',
        USER_SUBSCRIPTION_TENANT_CONFLICT:
          'A conta já está associada a uma subscrição de outra barbearia. Corrige a associação antes de confirmar este pagamento.',
        INVALID_CONFIRMATION_REQUEST:
          'Os dados de confirmação do pagamento são inválidos.',
        NEW_YEAR_CAMPAIGN_REQUEST_INVALID:
          'Os dados promocionais deste pedido são inválidos. Não confirmes o pagamento e contacta o suporte.',
        NEW_YEAR_CAMPAIGN_NOT_ELIGIBLE:
          'Esta subscrição não é elegível para a campanha de Ano Novo.',
        NEW_YEAR_CAMPAIGN_CYCLE_INVALID:
          'O ciclo promocional não corresponde ao histórico de pagamentos desta subscrição.',
      };

      // PGRST202 means the database function is missing from PostgREST's
      // schema cache. Keep this actionable instead of reporting a generic
      // "subscription not active" error.
      const isRpcUnavailable =
        error.code === 'PGRST202' ||
        /could not find the function|function .*activate_manual_subscription_payment.*does not exist/i.test(
          error.message ?? '',
        );

      console.error('[MANUAL_PAYMENT_CONFIRMATION_RPC_ERROR]', {
        requestId,
        actorUserId,
        code: error.code ?? null,
        message: error.message ?? null,
        details: error.details ?? null,
        hint: error.hint ?? null,
      });

      const rpcMessage = error.message ?? '';
      const knownCode = isRpcUnavailable
        ? 'DB_WRITE_FAILED'
        : rpcMessage === 'SUBSCRIPTION_REQUEST_NOT_FOUND'
          ? 'SUBSCRIPTION_NOT_FOUND'
          : rpcMessage === 'MANUAL_SUBSCRIPTION_NOT_FOUND'
            ? 'SUBSCRIPTION_NOT_FOUND'
            : rpcMessage === 'PAYMENT_NOT_READY_FOR_CONFIRMATION'
              ? 'MANUAL_REQUEST_INVALID'
              : rpcMessage === 'PAYMENT_LINK_NOT_SENT'
                ? 'MANUAL_REQUEST_INVALID'
                : rpcMessage === 'INVALID_CONFIRMATION_REQUEST'
                  ? 'MANUAL_REQUEST_INVALID'
                  : rpcMessage === 'ACTIVE_MANUAL_SUBSCRIPTION_EXISTS'
                    ? 'SUBSCRIPTION_NOT_ACTIVE'
                    : rpcMessage === 'ACTIVE_STRIPE_SUBSCRIPTION_EXISTS'
                      ? 'SUBSCRIPTION_NOT_ACTIVE'
                      : rpcMessage === 'PLAN_ALREADY_ACTIVE'
                        ? 'SUBSCRIPTION_NOT_ACTIVE'
                        : rpcMessage === 'USER_SUBSCRIPTION_TENANT_CONFLICT'
                          ? 'SUBSCRIPTION_NOT_ACTIVE'
                          : rpcMessage.startsWith('NEW_YEAR_CAMPAIGN_')
                             ? 'PROMOTION_NOT_ELIGIBLE'
                             : 'DB_WRITE_FAILED';

      console.error('[MANUAL_PAYMENT_CONFIRMATION_FAILED]', {
        requestId,
        actorUserId,
        rpcCode: error.code ?? null,
        rpcMessage: rpcMessage || null,
        billingCode: knownCode,
      });

      throw new BillingError(
        isRpcUnavailable
          ? 'O serviço de confirmação de pagamentos ainda não está sincronizado com a base de dados. Aplica as migrações pendentes e atualiza o schema do Supabase.'
          : (known[rpcMessage] ??
              'Não foi possível confirmar o pagamento. Verifica os registos de faturação e tenta novamente.'),
        knownCode,
      );
    }

    const confirmation = Array.isArray(data) ? data[0] : data;
    if (!confirmation) {
      throw new BillingError(
        'A confirmação não devolveu o estado da subscrição.',
        'DB_WRITE_FAILED',
      );
    }

    const activatedRequest = await this.getRequest(requestId);
    let emailSent = true;
    let receiptEmailSent = false;
    let receiptDocumentId: string | null = null;

    try {
      const receipt = await ManualPaymentDocumentService.sendReceipt(requestId);
      receiptEmailSent = receipt.sent;
      receiptDocumentId = receipt.document.id;
      if (!receipt.sent) {
        console.error('[MANUAL_PAYMENT_RECEIPT_EMAIL_ERROR]', {
          requestId,
          error: receipt.error ?? null,
        });
      }
    } catch (error) {
      emailSent = false;
      console.error('[MANUAL_PAYMENT_RECEIPT_ERROR]', {
        requestId,
        error: error instanceof Error ? error.message : error,
      });
    }

    if (!receiptEmailSent) {
      const user = await admin
        .from('users')
        .select('name_complete,email')
        .eq('id', confirmation.user_id)
        .maybeSingle();

      if (user.data?.email) {
        const activationEmail = customerSubscriptionActivatedEmail({
              customerName: user.data.name_complete,
              customerEmail: user.data.email,
              plan: confirmation.plan as 'pro' | 'enterprise',
              billingInterval: confirmation.billing_interval as
                'month' | 'year',
              price: Number(confirmation.price),
              campaignId: activatedRequest?.campaign_id,
              campaignCycle: activatedRequest?.campaign_cycle,
              currency: confirmation.currency,
              requestId: confirmation.request_id,
              requestType: activatedRequest?.request_type ?? null,
              startedAt: confirmation.started_at,
              expiresAt: confirmation.expires_at,
              dashboardUrl: new URL(
                '/dashboard/billing',
                getBillingEmailBaseUrl(),
              ).toString(),
            });
        const result = await sendEmail(
          { email: user.data.email, userId: confirmation.user_id },
          {
            subject:
              activatedRequest?.request_type === 'RENEWAL'
                ? 'A tua renovação Silentra foi confirmada'
                : 'A tua subscrição Silentra está ativa',
            body: 'O teu pagamento foi confirmado e a subscrição está ativa.',
            html: activationEmail.html,
            templateId: activationEmail.templateId,
            templateVariables: activationEmail.templateVariables,
            senderName: 'Silentra Billing',
            senderPurpose: 'billing',
          },
        );
        emailSent = result.success;
      }
    }

    return {
      ...confirmation,
      emailSent,
      receiptEmailSent,
      receiptDocumentId,
    };
  }

  static async reject(requestId: string, actorUserId: string, reason?: string) {
    const row = await this.getRequest(requestId);
    if (!row)
      throw new BillingError(
        'Pedido de subscrição não encontrado.',
        'SUBSCRIPTION_NOT_FOUND',
      );

    if (!['PENDING', 'PAYMENT_SENT'].includes(row.status)) {
      throw new BillingError(
        'Este pedido já não está pendente.',
        'SUBSCRIPTION_NOT_ACTIVE',
      );
    }

    const now = new Date().toISOString();
    const { data: rejectedRow, error } = await createAdminClient()
      .from('subscription_requests')
      .update({
        status: 'REJECTED',
        processed_at: now,
        notes: reason?.trim().slice(0, 500) || null,
        updated_at: now,
      })
      .eq('id', row.id)
      .in('status', ['PENDING', 'PAYMENT_SENT'])
      .select('id')
      .maybeSingle();

    if (error || !rejectedRow)
      throw new BillingError(
        'O pedido já foi alterado ou não foi possível rejeitá-lo.',
        error ? 'DB_WRITE_FAILED' : 'SUBSCRIPTION_NOT_ACTIVE',
      );

    await createAdminClient()
      .from('audit_logs')
      .insert({
        action: 'PAYMENT_REJECTED',
        entity_type: 'subscription_request',
        entity_id: row.id,
        metadata: {
          actor_user_id: actorUserId,
          barbershop_id: row.barbershop_id,
          reason: reason?.trim().slice(0, 500) || null,
        },
        created_at: now,
      });

    const admin = createAdminClient();
    const { data: customer } = await admin
      .from('users')
      .select('id,name_complete,email')
      .eq('id', row.user_id)
      .maybeSingle();

    if (customer) {
      const { error: dashboardNotificationError } = await admin
        .from('dashboard_notifications')
        .insert({
          barbershop_id: row.barbershop_id,
          recipient_user_id: customer.id,
          type: 'billing.alert',
          metadata: {
            title: 'Pedido de pagamento não aprovado',
            description: reason?.trim()
              ? `O pedido de subscrição foi rejeitado. Nota da equipa: ${reason.trim().slice(0, 400)}`
              : 'O pedido de subscrição foi rejeitado. Consulta a área de faturação para veres os próximos passos.',
            href: '/dashboard/billing',
            category: 'rejected',
            requestId: row.id,
          },
        });
      if (dashboardNotificationError) {
        console.error(
          '[MANUAL_PAYMENT_REJECTION_DASHBOARD_NOTIFICATION_FAILED]',
          {
            requestId: row.id,
            code: dashboardNotificationError.code ?? null,
          },
        );
      }
    }

    if (customer?.email) {
      const template = customerPaymentRejectedEmail({
        customerName: customer.name_complete,
        customerEmail: customer.email,
        plan: row.plan,
        billingInterval: row.billing_interval,
        price: row.price,
        currency: row.currency,
        requestId: row.id,
        reason: reason?.trim() || null,
        dashboardUrl: new URL(
          '/dashboard/billing',
          getBillingEmailBaseUrl(),
        ).toString(),
      });

      const emailResult = await sendEmail(
        { email: customer.email, userId: customer.id },
        {
          subject: 'Atualização sobre o teu pedido Silentra',
          body: template.text,
          html: template.html,
          templateId: template.templateId,
          templateVariables: template.templateVariables,
          senderName: 'Silentra Billing',
          senderPurpose: 'billing',
        },
      );

      if (!emailResult.success) {
        console.error('[MANUAL_PAYMENT_REJECTION_EMAIL_ERROR]', {
          requestId: row.id,
          error: emailResult.error,
        });
      }
    }

    return { success: true };
  }
}
