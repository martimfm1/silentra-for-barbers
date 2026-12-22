import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
export const runtime = 'nodejs';
const KEYS = [
  'discount_bps',
  'minimum_recurring_cents',
  'special_terms',
  'custom_component',
] as const;
async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, role } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    if (role !== 'owner')
      return NextResponse.json(
        { error: 'Owner access required' },
        { status: 403 },
      );
    const { data, error } = await admin
      .from('enterprise_quote_approval_rules')
      .select('*')
      .eq('barbershop_id', barbershopId)
      .order('created_at');
    if (error) throw error;
    return NextResponse.json(
      { rules: data ?? [] },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to load quote approval rules' },
      { status: 500 },
    );
  }
}
async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    if (role !== 'owner')
      return NextResponse.json(
        { error: 'Owner access required' },
        { status: 403 },
      );
    const parsed = await readJsonObject(request, {
      maxBytes: 4096,
      allowedKeys: ['ruleKey', 'threshold', 'active'],
    });
    if (!parsed.ok) return parsed.response;
    const { ruleKey, threshold, active } = parsed.value;
    if (
      !KEYS.includes(ruleKey as never) ||
      !Number.isSafeInteger(threshold) ||
      Number(threshold) < 0 ||
      Number(threshold) > 100000000 ||
      (ruleKey === 'discount_bps' && Number(threshold) > 10000) ||
      (active !== undefined && typeof active !== 'boolean')
    )
      return NextResponse.json(
        { error: 'Invalid approval rule' },
        { status: 400 },
      );
    const { data, error } = await admin
      .from('enterprise_quote_approval_rules')
      .upsert(
        {
          barbershop_id: barbershopId,
          rule_key: ruleKey,
          threshold,
          active: active !== false,
          created_by: userId,
        },
        { onConflict: 'barbershop_id,rule_key' },
      )
      .select('*')
      .single();
    if (error) throw error;
    return NextResponse.json({ rule: data }, { status: 200 });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to save quote approval rule' },
      { status: 500 },
    );
  }
}
export const GET = withApiObservability(
  '/api/enterprise/quotes/approval-rules',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/quotes/approval-rules',
  POST__unobserved,
);
