import assert from 'node:assert/strict';
import {
  createEnterpriseBookingSessionToken,
  getEnterpriseBookingRequestOrigin,
  verifyEnterpriseBookingSessionToken,
} from '../../lib/bookings/enterprise-integration-session';

process.env.RATE_LIMIT_SECRET =
  'enterprise-booking-session-test-secret-at-least-32-chars';

const integrationId = '9c9b6b18-2ef3-4f4b-aea3-14b6f1d8dfe1';
const shopId = '6c0d0f0b-9d4f-4f9d-a1a2-5c0f1b6d2e31';
const allowedOrigin = 'https://example-barbershop.pt';
const appOrigin = 'https://barbers.silentra.me';
const token = createEnterpriseBookingSessionToken({
  integrationId,
  shopId,
  allowedOrigins: [allowedOrigin],
  ttlSeconds: 300,
});

const base = {
  token,
  integrationId,
  shopId,
  allowedOrigins: [allowedOrigin],
  requestOrigin: appOrigin,
  expectedRequestOrigin: appOrigin,
};

assert.equal(
  verifyEnterpriseBookingSessionToken(base),
  true,
  'valid signed session should pass',
);

assert.equal(
  getEnterpriseBookingRequestOrigin(
    new Request('https://barbers.silentra.me/api/availability', {
      headers: { 'sec-fetch-site': 'same-origin' },
    }),
  ),
  appOrigin,
  'same-origin GET without Origin should pass browser metadata',
);
assert.equal(
  getEnterpriseBookingRequestOrigin(
    new Request('https://barbers.silentra.me/api/availability', {
      headers: { referer: 'https://barbers.silentra.me/barbershops/demo' },
    }),
  ),
  appOrigin,
  'same-origin GET may use a same-origin Referer fallback',
);
assert.equal(
  getEnterpriseBookingRequestOrigin(
    new Request('https://barbers.silentra.me/api/availability', {
      headers: { referer: 'https://attacker.example/' },
    }),
  ),
  null,
  'cross-origin Referer must not be trusted',
);
assert.equal(
  getEnterpriseBookingRequestOrigin(
    new Request('https://barbers.silentra.me/api/availability'),
  ),
  null,
  'missing browser origin metadata must fail closed',
);

assert.equal(
  verifyEnterpriseBookingSessionToken({
    ...base,
    integrationId: '4a1f2c3d-4e5f-6789-a012-3456789abcde',
  }),
  false,
  'session must be scoped to its integration',
);
assert.equal(
  verifyEnterpriseBookingSessionToken({
    ...base,
    shopId: '4a1f2c3d-4e5f-6789-a012-3456789abcde',
  }),
  false,
  'session must be scoped to its shop',
);
assert.equal(
  verifyEnterpriseBookingSessionToken({
    ...base,
    allowedOrigins: ['https://attacker.example'],
  }),
  false,
  'parent origin must remain allowlisted',
);
assert.equal(
  verifyEnterpriseBookingSessionToken({
    ...base,
    requestOrigin: 'https://attacker.example',
  }),
  false,
  'API request must be same-origin with the Silentra iframe',
);
assert.equal(
  verifyEnterpriseBookingSessionToken({
    ...base,
    expectedRequestOrigin: 'https://attacker.example',
  }),
  false,
  'unexpected application origin must fail',
);
assert.equal(
  verifyEnterpriseBookingSessionToken({
    ...base,
    token: token.slice(0, -1) + (token.endsWith('a') ? 'b' : 'a'),
  }),
  false,
  'tampered signature must fail',
);
assert.equal(
  verifyEnterpriseBookingSessionToken({ ...base, token: null }),
  false,
  'missing token must fail',
);

console.log('Enterprise booking session verification passed.');
