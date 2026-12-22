import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const route = readFileSync('app/api/enterprise/pos/route.ts', 'utf8');
const cashSessionRoute = readFileSync(
  'app/api/enterprise/pos/cash-sessions/route.ts',
  'utf8',
);
const reversalRoute = readFileSync(
  'app/api/enterprise/pos/[transactionId]/reversal/route.ts',
  'utf8',
);

assert.match(route, /readJsonObject\(request/);
assert.match(route, /maxBytes: 64 \* 1024/);
assert.match(route, /allowedKeys:/);
assert.match(route, /body\.items\.length > 100/);
assert.match(route, /allowedItemKeys/);
assert.match(route, /UUID_PATTERN\.test/);
assert.match(route, /description\.length > 200/);
assert.match(route, /quantity > 100_000/);
assert.match(route, /unitPrice > 1_000_000_000/);
assert.doesNotMatch(route, /request\.json\(\)/);
assert.doesNotMatch(route, /body\.items\.slice\(/);
assert.match(route, /Cache-Control': 'private, no-store'/);
assert.match(route, /canAccessLocation\(locationScope, locationId\)/);
assert.match(route, /requestedLocationId = optionalUuid/);
assert.match(
  route,
  /transactionsQuery = transactionsQuery\.eq\('location_id', requestedLocationId\)/,
);
assert.match(route, /resolveLocationAccessScope/);
assert.match(reversalRoute, /readJsonObject\(request/);
assert.match(reversalRoute, /maxBytes: 8 \* 1024/);
assert.match(
  reversalRoute,
  /allowedKeys:\s*\[\s*'mode',\s*'cashSessionId',\s*'idempotencyKey',\s*'reason'\s*\]/,
);
assert.match(reversalRoute, /Reversal mode must be a string/);
assert.match(reversalRoute, /reverse_pos_transaction_with_cash_session_atomic/);
assert.match(
  reversalRoute,
  /An open cash session, idempotency key and reason are required/,
);
assert.match(reversalRoute, /p_reason: reason/);
assert.doesNotMatch(reversalRoute, /request\.json\(\)/);
assert.match(reversalRoute, /Cache-Control': 'private, no-store'/);
assert.match(
  reversalRoute,
  /canAccessHistoricalLocation\(scope, transaction\.location_id\)/,
);

assert.match(route, /headerIdempotencyKey !== idempotencyKey/);
assert.match(route, /const \{ data: result, error \} = await admin\.rpc/);

console.log(
  'POS sale API QA passed: bounded JSON, strict fields, UUIDs and item limits.',
);

assert.match(route, /locationScope\.hasLocations && locationId === null/);
assert.match(route, /A location is required for a sale in this organization/);
assert.match(cashSessionRoute, /scope\.hasLocations && locationId === null/);
assert.match(cashSessionRoute, /A location is required to open a cash session/);
