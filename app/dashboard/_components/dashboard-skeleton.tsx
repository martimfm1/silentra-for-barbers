export type DashboardSkeletonVariant =
  | 'overview' | 'table' | 'calendar' | 'analytics' | 'settings' | 'billing'
  | 'marketing' | 'crm' | 'messages' | 'pos' | 'notifications' | 'tools'
  | 'support' | 'website' | 'waitlist' | 'detail';

/** Legacy exports retained for compatibility; skeleton UI is disabled. */
export function DashboardSkeleton(_props: { variant?: DashboardSkeletonVariant }) {
  return null;
}

export function DashboardHomeSkeleton() {
  return null;
}

export function LandingPageSkeleton() {
  return null;
}
