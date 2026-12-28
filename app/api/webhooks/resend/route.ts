import { withApiObservability } from '@/lib/observability/api';
import { NextRequest } from 'next/server';
import { handleResendWebhook } from '@/lib/marketing/resend-webhook';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function POST__unobserved(request: NextRequest) {
  return handleResendWebhook(request);
}

export const POST = withApiObservability(
  '/api/webhooks/resend',
  POST__unobserved,
);
