import assert from 'node:assert/strict';
import { getDeploymentEnvironment } from '../../lib/runtime/deployment-environment';
import { getClientIp } from '../../lib/security/public-rate-limit';

const request = (headers: Record<string, string>) =>
  new Request('https://barbers.silentra.me/api/bookings', { headers });
const reset = () => {
  delete process.env.SILENTRA_RUNTIME;
  delete process.env.SILENTRA_DEPLOYMENT_ENV;
  delete process.env.VERCEL_ENV;
};

reset();
assert.equal(getDeploymentEnvironment(), null);
process.env.VERCEL_ENV = 'preview';
assert.equal(getDeploymentEnvironment(), 'preview');
process.env.SILENTRA_DEPLOYMENT_ENV = 'production';
assert.equal(getDeploymentEnvironment(), 'production');

reset();
// Off Workers, a caller-supplied CF header must never change the identity.
assert.equal(
  getClientIp(
    request({ 'cf-connecting-ip': '203.0.113.9', 'x-real-ip': '198.51.100.7' }),
  ),
  '198.51.100.7',
);

process.env.SILENTRA_RUNTIME = 'cloudflare';
// On Workers, caller-supplied proxy headers must never win.
assert.equal(
  getClientIp(
    request({
      'cf-connecting-ip': '203.0.113.9',
      'x-real-ip': '198.51.100.7',
      'x-forwarded-for': '192.0.2.1',
    }),
  ),
  '203.0.113.9',
);
assert.equal(getClientIp(request({ 'x-real-ip': '198.51.100.7' })), 'unknown');

reset();
console.log('Deployment environment and client IP contracts passed.');
