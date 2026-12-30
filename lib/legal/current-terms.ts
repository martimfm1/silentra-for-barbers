import { termsAndConditions } from '@/lib/legal/terms-and-conditions';

// Keep the public Terms page and the in-product acceptance drawer on the
// exact same reviewed version. Historical addenda are not appended here because
// their checkout and payment descriptions are superseded by the current policy.
export const currentTerms = termsAndConditions;
