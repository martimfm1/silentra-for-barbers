import type { MarketplaceService, MarketplaceServiceBundle, MarketplaceShop } from './shops';
import type { WeeklySchedule } from '@/lib/scheduling/weekly-schedule';

/** A selectable day in the booking flow. */
export interface BookingDayOption {
  dateStr: string;
  weekdayShort: string;
  dayNumeric: number;
  fullDateFormatted: string;
  isToday: boolean;
}

export interface MarketplaceProfessional {
  id: string;
  name: string;
  avatar_url?: string | null;
  role?: string;
  weekly_schedule?: WeeklySchedule;
  acceptsMultipleServices?: boolean;
  /** Optional per-professional capacity buffer, in minutes. */
  bufferMinutes?: number | null;
}

export interface MarketplaceBookingLocation {
  id: string;
  name: string;
  slug: string;
  address?: string | null;
  phone?: string | null;
  timezone?: string | null;
}

export interface BookingLocation {
  id: string;
  name: string;
  address?: string | null;
  slug?: string | null;
  timezone?: string | null;
}

export interface BookingBlockedInterval {
  id: string;
  locationId?: string | null;
  professionalId: string | null;
  startTime: string | null;
  endTime: string | null;
  reason: string;
  allDay: boolean;
}

export interface BookingDrawerProps {
  shop: MarketplaceShop | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (data: BookingSuccessData) => void;
  selectedServiceId?: string | null;
  selectedServiceIds?: string[];
  selectedDate?: string | null;
  selectedTime?: string | null;
  selectedProfessionalId?: string | null;
  /** Public identifier for an approved Enterprise website integration. */
  integrationKey?: string | null;
  /** Short-lived signed session minted by the Enterprise embed wrapper. */
  integrationToken?: string | null;
  /** Location selected by a direct public location URL. */
  preselectedLocationId?: string | null;
  appearance?: 'default' | 'agenda';
  /** Independent light/dark color scheme for Pro public booking pages. */
  colorScheme?: 'light' | 'dark';
  /** Hide configured weekly days off from the selectable calendar. */
  hideClosedDays?: boolean;
  /** Whether public booking requires the customer's date of birth. */
  requireBirthDate?: boolean;
  /** Public online-cancellation window configured by the barbershop, in hours. */
  cancellationWindowHours?: number;
  /** Minimum advance notice configured by the barbershop, in minutes. */
  minimumBookingNoticeMinutes?: number;
}

export interface BookingSuccessData {
  shopName: string;
  serviceName: string;
  date: string;
  time: string;
  customerEmail: string;
}

export interface MarketplaceBookingResponse {
  plan?: 'free' | 'pro' | 'team' | 'enterprise';
  locations?: MarketplaceBookingLocation[];
  selectedLocationId?: string | null;
  requiresLocationSelection?: boolean;
  services: MarketplaceService[];
  bundles?: MarketplaceServiceBundle[];
  availableSlots: string[];
  dayAvailability?: Record<string, { available: boolean; closedDay: boolean }>;
  isClosed: boolean;
  closedDay?: boolean;
  blockedIntervals?: BookingBlockedInterval[];
  professionals?: MarketplaceProfessional[];
  professionalAvailability?: Record<string, string[]>;
  manualPrepayment?: {
    enabled: boolean;
    mbwayPhone: string;
    whatsappPhone: string;
  };
}

export interface UseBookingSlotsReturn {
  nextDays: BookingDayOption[];
  selectedDayIndex: number;
  setSelectedDayIndex: (index: number) => void;
  currentDay: BookingDayOption;
  slots: string[];
  isClosed: boolean;
  isLoading: boolean;
  selectedSlot: string | null;
  setSelectedSlot: (slot: string | null) => void;
}
