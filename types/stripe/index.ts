import type Stripe from 'stripe';

export type BillingPlan = 'free' | 'pro' | 'enterprise';
export type SubscriptionStatus = Stripe.Subscription.Status;

export interface SubscriptionRecord {
  id: string;
  user_id: string;
  barbershop_id: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  stripe_price_id: string | null;
  plan: BillingPlan;
  /** Optional support/admin override managed directly in Supabase. */
  plan_override: BillingPlan | null;
  status: SubscriptionStatus;
  trial_end: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  payment_method: 'MANUAL' | 'STRIPE';
  /** Manual New Year 2027 campaign entitlement, if applicable. */
  new_year_2027_campaign_id?: string | null;
  /** Confirmed paid promotional cycles (0–3). */
  new_year_2027_promotional_cycles_paid?: number;
  /** New Year 2027 Pro campaign entitlement, when the campaign migration is applied. */
  new_year_2027_campaign_id?: string | null;
  /** Number of promotional monthly payments confirmed for the campaign. */
  new_year_2027_promotional_cycles_paid?: number;
  canceled_at: string | null;
  canceled_by_user_id: string | null;
  cancellation_requested_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CustomerRecord {
  user_id: string;
  stripe_customer_id: string;
  email: string | null;
}

export class BillingError extends Error {
  constructor(
    message: string,
    public readonly code: BillingErrorCode,
    public readonly context?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'BillingError';
  }
}

export type BillingErrorCode =
  | 'BILLING_NOT_CONFIGURED'
  | 'INVALID_PRICE'
  | 'CUSTOMER_NOT_FOUND'
  | 'SUBSCRIPTION_NOT_FOUND'
  | 'SUBSCRIPTION_NOT_ACTIVE'
  | 'PAYMENT_MODE_STRIPE_DISABLED'
  | 'PAYMENT_MODE_MANUAL_DISABLED'
  | 'MANUAL_REQUEST_NOT_FOUND'
  | 'MANUAL_REQUEST_INVALID'
  | 'PROMOTION_NOT_ELIGIBLE'
  | 'CHECKOUT_RESOURCE_MISSING'
  | 'CHECKOUT_FAILED'
  | 'CSRF_VALIDATION_FAILED'
  | 'CHECKOUT_INTENT_INVALID'
  | 'DB_READ_FAILED'
  | 'DB_WRITE_FAILED'
  | 'WEBHOOK_VERIFICATION_FAILED'
  | 'WEBHOOK_PROCESSING_FAILED';
