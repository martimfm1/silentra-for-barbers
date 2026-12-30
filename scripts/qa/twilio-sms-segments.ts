import assert from 'node:assert/strict';
import { countSmsSegments } from '../../lib/notifications/twilio/sms-segments';

assert.equal(countSmsSegments('Olá, tudo bem?'), 1);
assert.equal(countSmsSegments('a'.repeat(160)), 1);
assert.equal(countSmsSegments('a'.repeat(161)), 2);
assert.equal(countSmsSegments('^'.repeat(80)), 1);
assert.equal(countSmsSegments('^'.repeat(81)), 2);
assert.equal(countSmsSegments('漢'.repeat(70)), 1);
assert.equal(countSmsSegments('漢'.repeat(71)), 2);
assert.equal(countSmsSegments('😀'.repeat(36)), 2);
assert.equal(countSmsSegments('   '), 0);

console.log('[TWILIO_SMS_SEGMENTS_QA] GSM-7 and UCS-2 segment counting verified.');
