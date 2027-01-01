/** Core records returned by the dashboard data layer. */
export interface Client {
  id: string;
  name_complete: string;
  num_phone: string;
  email?: string;
  birth_date?: string | null;
  style_notes?: string | null;
  created_at?: string;
  appointment_count?: number;
  total_spent?: number;
  last_visit?: string | null;
  role?: 'owner' | 'admin' | 'barber' | 'client' | string;
}

export interface Service {
  id: string;
  name: string;
  description?: string | null;
  category?: string | null;
  color?: string | null;
  price: string;
  duration: string | number;
  buffer_minutes?: number;
  min_duration?: string | number;
  is_active?: boolean;
  prepayment_enabled?: boolean;
  prepayment_scope?: 'all' | 'new_clients' | 'returning_clients';
  prepayment_amount_type?: 'full' | 'percentage' | 'fixed';
  prepayment_amount?: number | string;
}

export interface Professional {
  id: string;
  user_id?: string | null;
  name: string;
  avatar_url?: string | null;
  commission_percentage?: number;
  buffer_minutes?: number | null;
  active?: boolean;
}

export interface LocationOption {
  id: string;
  name: string;
  address?: string | null;
  timezone?: string | null;
  active?: boolean;
  is_default?: boolean;
  weekly_schedule?: unknown;
  opening_time?: string | null;
  closing_time?: string | null;
  lunch_start?: string | null;
  lunch_end?: string | null;
  closed_days?: string | null;
  professional_ids?: string[];
  service_ids?: string[];
}

export interface AppointmentProductSale {
  name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
}

export interface Appointment {
  id: string;
  date_hour: string;
  duration_minutes?: number;
  buffer_minutes?: number;
  service_price?: number | null;
  recurrence_series_id?: string | null;
  status: 'pending' | 'scheduled' | 'completed' | 'cancelled';
  manual_name?: string | null;
  manual_phone?: string | null;
  manual_email?: string | null;
  manual_birth_date?: string | null;
  customer_note?: string | null;
  cancelled_at?: string | null;
  cancellation_reason?: string | null;
  cancellation_actor?: 'staff' | 'customer' | string | null;
  cancellation_actor_name?: string | null;
  value_products?: number;
  description_products?: string;
  products_sold?: AppointmentProductSale[] | null;
  payment_method?: 'mbway' | 'card' | string;
  payment_status?:
    'awaiting_review' | 'confirmed' | 'rejected' | 'expired' | null;
  payment_amount?: number | null;
  payment_expires_at?: string | null;
  payment_reported_at?: string | null;
  payment_reviewed_at?: string | null;
  client_id?: string | null;
  service_id?: string | null;
  professional_id?: string | null;
  location_id?: string | null;
  locations?: {
    id?: string;
    name: string;
    address?: string | null;
    timezone?: string | null;
  } | null;
  users?: {
    name_complete: string;
    num_phone: string;
    email?: string;
    birth_date?: string | null;
    style_notes?: string;
  };
  services?: {
    name: string;
    price: number;
    duration?: number | null;
    buffer_minutes?: number | null;
  };
  appointment_service_items?: Array<{
    service_id: string;
    service_name: string;
    quantity?: number;
    service_price: number;
    duration_minutes: number;
    buffer_minutes: number;
    position: number;
  }>;
  professionals?: { name: string };
}
