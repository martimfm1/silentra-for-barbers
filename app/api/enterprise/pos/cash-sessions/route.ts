import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';
import {
  canAccessHistoricalLocation,
  canAccessLocation,
  resolveLocationAccessScope,
} from '@/services/modules/location-authorization';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';

const CASH_HISTORY_PAGE_SIZE = 20;

const PRIVATE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
} as const;

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: PRIVATE_HEADERS });
}

function optionalUuid(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === '') return null;
  return typeof value === 'string' && UUID_PATTERN.test(value)
    ? value
    : undefined;
}

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'pos',
      'pos',
      request,
    );
    const scope = await resolveLocationAccessScope(
      admin,
      barbershopId,
      userId,
      role,
    );
    const url = new URL(request.url);
    const locationId = optionalUuid(url.searchParams.get('locationId'));
    const historySessionId = optionalUuid(
      url.searchParams.get('historySessionId'),
    );
    const historyOffsetRaw = url.searchParams.get('historyOffset') ?? '0';
    const historyOffset = /^\d{1,5}$/.test(historyOffsetRaw)
      ? Number(historyOffsetRaw)
      : Number.NaN;
    if (locationId === undefined) {
      return json({ error: 'Location identifier is invalid' }, 400);
    }
    if (
      !Number.isSafeInteger(historyOffset) ||
      historyOffset < 0 ||
      historyOffset > 10_000
    ) {
      return json({ error: 'Cash history offset is invalid' }, 400);
    }
    if (historySessionId === undefined) {
      return json({ error: 'Cash session identifier is invalid' }, 400);
    }

    if (historySessionId) {
      const { data: selectedSession, error: selectedSessionError } = await admin
        .from('pos_cash_sessions')
        .select('id,location_id,status')
        .eq('barbershop_id', barbershopId)
        .eq('id', historySessionId)
        .maybeSingle();

      if (selectedSessionError) throw selectedSessionError;
      if (!selectedSession) {
        return json({ error: 'Cash session was not found' }, 404);
      }
      if (
        !canAccessHistoricalLocation(scope, selectedSession.location_id) ||
        (locationId !== null && selectedSession.location_id !== locationId)
      ) {
        return json(
          { error: 'You do not have access to this cash session' },
          403,
        );
      }
      if (selectedSession.status !== 'closed') {
        return json(
          { error: 'Only closed cash sessions can be reconciled' },
          409,
        );
      }

      const { data: audit, error: auditError } = await admin.rpc(
        'get_pos_cash_session_reconciliation',
        {
          p_barbershop_id: barbershopId,
          p_cash_session_id: historySessionId,
        },
      );
      if (auditError) throw auditError;
      if (!audit) throw new Error('Cash session reconciliation is unavailable');

      return json({ audit });
    }

    if (!canAccessHistoricalLocation(scope, locationId)) {
      return json({ error: 'You do not have access to this location' }, 403);
    }

    let query = admin
      .from('pos_cash_sessions')
      .select(
        'id,barbershop_id,location_id,register_key,status,opening_float,opened_by,opened_at',
      )
      .eq('barbershop_id', barbershopId)
      .eq('status', 'open')
      .eq('register_key', 'main');

    query = locationId
      ? query.eq('location_id', locationId)
      : query.is('location_id', null);

    const { data: session, error: sessionError } = await query.maybeSingle();
    if (sessionError) throw sessionError;

    let historyQuery = admin
      .from('pos_cash_sessions')
      .select(
        'id,location_id,register_key,status,opening_float,opened_at,closed_at,expected_cash,counted_cash,variance,closing_note',
      )
      .eq('barbershop_id', barbershopId)
      .eq('status', 'closed')
      .eq('register_key', 'main');

    historyQuery = locationId
      ? historyQuery.eq('location_id', locationId)
      : historyQuery.is('location_id', null);

    const { data: historyRows, error: historyError } = await historyQuery
      .order('closed_at', { ascending: false })
      .order('id', { ascending: false })
      .range(historyOffset, historyOffset + CASH_HISTORY_PAGE_SIZE);
    if (historyError) throw historyError;

    const history = historyRows ?? [];
    const historyHasMore =
      history.length > CASH_HISTORY_PAGE_SIZE && historyOffset < 10_000;
    const visibleHistory = history.slice(0, CASH_HISTORY_PAGE_SIZE);

    if (!session) {
      return json({
        session: null,
        movements: [],
        history: visibleHistory,
        historyHasMore,
      });
    }

    const { data: summaryRows, error: summaryError } = await admin.rpc(
      'get_pos_cash_session_summary',
      {
        p_barbershop_id: barbershopId,
        p_cash_session_id: session.id,
      },
    );
    if (summaryError) throw summaryError;
    const summary = Array.isArray(summaryRows) ? summaryRows[0] : summaryRows;
    if (!summary)
      throw new Error('Unable to calculate the cash drawer balance');

    const { data: movements, error: movementsError } = await admin
      .from('pos_cash_movements')
      .select(
        'id,movement_type,amount,reason,pos_transaction_id,created_by,created_at',
      )
      .eq('barbershop_id', barbershopId)
      .eq('cash_session_id', session.id)
      .order('created_at', { ascending: false })
      .limit(100);
    if (movementsError) throw movementsError;

    return json({
      session: { ...session, ...summary },
      movements: movements ?? [],
      history: visibleHistory,
      historyHasMore,
    });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to load the cash session' }, 500);
  }
}

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'pos',
      'pos',
      request,
    );
    const scope = await resolveLocationAccessScope(
      admin,
      barbershopId,
      userId,
      role,
    );
    const bodyResult = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: [
        'action',
        'locationId',
        'registerKey',
        'openingFloat',
        'idempotencyKey',
        'cashSessionId',
        'movementType',
        'amount',
        'reason',
        'countedCash',
        'closingNote',
      ],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;
    const action = typeof body.action === 'string' ? body.action : '';

    if (action === 'open') {
      const locationId = optionalUuid(body.locationId);
      const idempotencyKey = optionalUuid(body.idempotencyKey);
      const registerKey =
        typeof body.registerKey === 'string' ? body.registerKey.trim() : 'main';
      const openingFloat = body.openingFloat;

      if (
        locationId === undefined ||
        !idempotencyKey ||
        registerKey.length < 1 ||
        registerKey.length > 40 ||
        typeof openingFloat !== 'number' ||
        !Number.isFinite(openingFloat) ||
        openingFloat < 0 ||
        openingFloat > 9_999_999_999.99
      ) {
        return json({ error: 'Invalid cash session opening details' }, 400);
      }

      if (scope.hasLocations && locationId === null) {
        return json(
          { error: 'A location is required to open a cash session' },
          400,
        );
      }
      if (!canAccessLocation(scope, locationId)) {
        return json({ error: 'You do not have access to this location' }, 403);
      }

      const { data, error } = await admin.rpc('open_pos_cash_session_atomic', {
        p_barbershop_id: barbershopId,
        p_location_id: locationId,
        p_register_key: registerKey,
        p_opening_float: openingFloat,
        p_opened_by: userId,
        p_idempotency_key: idempotencyKey,
      });
      if (error || !data) {
        const message = error?.message ?? 'Unable to open the cash session';
        if (/already open/i.test(message))
          return json(
            { error: message, code: 'CASH_SESSION_ALREADY_OPEN' },
            409,
          );
        if (/does not belong/i.test(message))
          return json({ error: message }, 403);
        throw error ?? new Error(message);
      }
      return json({ session: data }, 201);
    }

    if (action === 'movement') {
      const cashSessionId = optionalUuid(body.cashSessionId);
      const idempotencyKey = optionalUuid(body.idempotencyKey);
      const movementType =
        typeof body.movementType === 'string' ? body.movementType : '';
      const amount = body.amount;
      const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

      if (
        !cashSessionId ||
        !idempotencyKey ||
        !['cash_in', 'cash_out'].includes(movementType) ||
        typeof amount !== 'number' ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        amount > 9_999_999_999.99 ||
        reason.length < 1 ||
        reason.length > 300
      ) {
        return json({ error: 'Invalid cash movement details' }, 400);
      }

      const { data: session, error: sessionError } = await admin
        .from('pos_cash_sessions')
        .select('location_id')
        .eq('barbershop_id', barbershopId)
        .eq('id', cashSessionId)
        .maybeSingle();
      if (sessionError) throw sessionError;
      if (
        !session ||
        !canAccessHistoricalLocation(scope, session.location_id)
      ) {
        return json(
          { error: 'You do not have access to this cash session' },
          403,
        );
      }

      const { data, error } = await admin.rpc(
        'record_pos_cash_movement_atomic',
        {
          p_barbershop_id: barbershopId,
          p_cash_session_id: cashSessionId,
          p_user_id: userId,
          p_movement_type: movementType,
          p_amount: amount,
          p_reason: reason,
          p_idempotency_key: idempotencyKey,
        },
      );
      if (error || !data) {
        const message = error?.message ?? 'Unable to record cash movement';
        if (/already closed/i.test(message))
          return json({ error: message, code: 'CASH_SESSION_CLOSED' }, 409);
        if (/exceeds/i.test(message))
          return json(
            { error: message, code: 'CASH_BALANCE_INSUFFICIENT' },
            409,
          );
        if (/does not belong/i.test(message))
          return json({ error: message }, 403);
        throw error ?? new Error(message);
      }
      return json({ movement: data }, 201);
    }

    if (action === 'close') {
      const cashSessionId = optionalUuid(body.cashSessionId);
      const countedCash = body.countedCash;
      const closingNote =
        typeof body.closingNote === 'string' ? body.closingNote.trim() : null;

      if (
        !cashSessionId ||
        typeof countedCash !== 'number' ||
        !Number.isFinite(countedCash) ||
        countedCash < 0 ||
        countedCash > 9_999_999_999.99 ||
        (closingNote !== null && closingNote.length > 500)
      ) {
        return json({ error: 'Invalid cash session close details' }, 400);
      }

      const { data: session, error: sessionError } = await admin
        .from('pos_cash_sessions')
        .select('location_id')
        .eq('barbershop_id', barbershopId)
        .eq('id', cashSessionId)
        .maybeSingle();
      if (sessionError) throw sessionError;
      if (
        !session ||
        !canAccessHistoricalLocation(scope, session.location_id)
      ) {
        return json(
          { error: 'You do not have access to this cash session' },
          403,
        );
      }

      const { data, error } = await admin.rpc('close_pos_cash_session_atomic', {
        p_barbershop_id: barbershopId,
        p_cash_session_id: cashSessionId,
        p_user_id: userId,
        p_counted_cash: countedCash,
        p_closing_note: closingNote,
      });
      if (error || !data) {
        const message = error?.message ?? 'Unable to close the cash session';
        if (/already closed/i.test(message))
          return json({ error: message, code: 'CASH_SESSION_CLOSED' }, 409);
        if (/does not belong/i.test(message))
          return json({ error: message }, 403);
        if (/closing note is required/i.test(message))
          return json(
            { error: message, code: 'CASH_VARIANCE_NOTE_REQUIRED' },
            400,
          );
        throw error ?? new Error(message);
      }
      return json({ session: data });
    }

    return json({ error: 'Unsupported cash session action' }, 400);
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to update the cash session' }, 500);
  }
}

export const GET = withApiObservability(
  '/api/enterprise/pos/cash-sessions',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/pos/cash-sessions',
  POST__unobserved,
);
