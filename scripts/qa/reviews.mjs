import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const reviewsApi = read('app/api/reviews/route.ts');
const publicReviewApi = read('app/api/public/reviews/route.ts');
const dashboard = read('app/dashboard/reviews/page.tsx');
const analyticsApi = read('app/api/analytics/route.ts');
const analyticsPage = read('app/dashboard/analytics/page.tsx');
const sidebar =
  read('app/dashboard/_components/DashboardSidebar.tsx') +
  read('app/dashboard/_components/dashboard-plan-navigation.ts');
const notificationProvider = read(
  'app/dashboard/_components/DashboardNotificationsProvider.tsx',
);
const notificationPage = read('app/dashboard/notificacoes/page.tsx');
const reviewMigration = read(
  'supabase/migrations/20261221190000_reviews_management.sql',
);
const publicReviewPage = read(
  'app/barbershops/[slug]/reviews/public-reviews-page.tsx',
);
const publicBarbershopApi = read('app/api/public/barbershops/[slug]/route.ts');

assert.match(
  reviewsApi,
  /requireModuleContext\('clients',\s*'clients',\s*request\)/,
);
assert.match(reviewsApi, /tenant\.barbershopId/);
assert.match(reviewsApi, /tenant\.scopeType === 'locations'/);
assert.match(reviewsApi, /\.in\('barbershop_id',\s*shopIds\)/);
assert.match(reviewsApi, /Math\.min\([\s\S]*?,\s*100\)/);
assert.match(reviewsApi, /Math\.max\(Math\.trunc\(parsedOffset\),\s*0\)/);
assert.match(reviewsApi, /rating/);
assert.match(reviewsApi, /search/);
assert.match(reviewsApi, /moduleErrorResponse/);
assert.match(reviewsApi, /export const PATCH/);
assert.match(reviewsApi, /assertSameOrigin/);
assert.match(reviewsApi, /owner_reply/);
assert.match(reviewsApi, /moderation_status/);
assert.match(reviewsApi, /UUID_PATTERN/);

assert.match(publicReviewApi, /submit_public_review_with_token/);
assert.match(publicReviewApi, /sendWebPushToUsers/);
assert.match(publicReviewApi, /review\.received/);
assert.match(publicReviewApi, /barbershop_id/);

assert.match(dashboard, /Avaliações/);
assert.match(dashboard, /distribution/);
assert.match(dashboard, /PAGE_SIZE/);
assert.match(dashboard, /aria-label/);
assert.match(dashboard, /setPage\(0\)/);
assert.match(dashboard, /copy\.noResults/);

assert.match(analyticsApi, /reviewStats/);
assert.match(analyticsPage, /reviewStats/);
assert.match(sidebar, /\/dashboard\/reviews/);
assert.match(notificationProvider, /review\.received/);
assert.match(notificationProvider, /\/dashboard\/reviews/);
assert.match(notificationPage, /\/dashboard\/reviews/);

assert.match(dashboard, /updateReview/);
assert.match(dashboard, /moderationStatus/);
assert.match(dashboard, /copy\.saveReply/);

assert.match(reviewMigration, /add column if not exists owner_reply/);
assert.match(reviewMigration, /add column if not exists moderation_status/);
assert.match(
  reviewMigration,
  /drop policy if exists "Leitura pública de avaliações"/,
);
assert.match(
  reviewMigration,
  /create policy reviews_public_read[\s\S]*using \(moderation_status = 'published'\)/,
);
assert.match(reviewMigration, /professional\.created_at asc/);
assert.match(reviewMigration, /select shop\.barbershop_id/);
assert.match(reviewMigration, /private\.user_has_barbershop_permission/);
assert.match(
  reviewMigration,
  /with current_profile as \([\s\S]*profile\.auth_user_id = \(select auth\.uid\(\)\)[\s\S]*profile\.barbershop_id = p_barbershop_id/i,
);
assert.match(
  reviewMigration,
  /private\.user_has_barbershop_permission\(\s*\(select id from current_profile\)/i,
);
assert.match(reviewMigration, /professional\.user_id/);
assert.match(publicReviewApi, /professionalUser\.auth_user_id/);
assert.match(reviewMigration, /profile\.auth_user_id as user_id/);
assert.match(reviewMigration, /professional_user\.auth_user_id/);
assert.doesNotMatch(
  reviewMigration,
  /professional\.user_id = \(select auth\.uid\(\)\)/,
);
assert.match(publicReviewPage, /review\.owner_reply/);
assert.match(publicBarbershopApi, /moderation_status', 'published'/);
assert.match(analyticsApi, /moderation_status', 'published'/);

console.log(
  'Reviews dashboard, tenant scope, secure submission, analytics and notification contracts passed.',
);
