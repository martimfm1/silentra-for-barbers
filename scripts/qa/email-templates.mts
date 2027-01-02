import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resendTemplateId } from '../../lib/email/resend';
import { EMAIL_TEMPLATES, resendTemplate, silentraEmail, type EmailTemplateAlias } from '../../lib/email/templates/index';
import { sampleValues } from '../../lib/email/templates/samples';
import { renderSupabaseAuthEmail, SUPABASE_AUTH_EMAILS } from '../../lib/email/templates/supabase-auth';
import { sendEmail } from '../../lib/email/transport';
import { publishResendTemplate } from '../../services/admin/resend-templates.service';

const aliases = Object.keys(EMAIL_TEMPLATES) as EmailTemplateAlias[];
const placeholders = (text: string) => new Set([...text.matchAll(/\{\{\{(\w+)\}\}\}/g)].map((match) => match[1]));
const RESERVED = ['FIRST_NAME', 'LAST_NAME', 'EMAIL', 'RESEND_UNSUBSCRIBE_URL'];

const sources = ['app', 'lib', 'services']
  .flatMap((folder) => readdirSync(folder, { recursive: true }).map((file) => join(folder, String(file))))
  .filter((file) => /\.tsx?$/.test(file) && !/^lib\/email\/(templates\/|resend\.ts)|email-test\.service/.test(file))
  .map((file) => readFileSync(file, 'utf8'))
  .join('\n');
// Sent by team-account-setup-invitation today; kept because Resend still has it.
const NOT_SENT = new Set(['enterprise-team-invitation']);

for (const alias of aliases) {
  const template = resendTemplate(alias);
  const declared = template.variables.map(({ key }) => key);
  for (const key of placeholders(template.subject + template.html + template.text))
    assert.ok(declared.includes(key), `${alias}: ${key} is used but not declared`);
  assert.equal(new Set(declared).size, declared.length, `${alias}: repeated variable`);
  assert.ok(declared.length <= 50, `${alias}: Resend accepts 50 variables`);
  assert.ok(template.name.length <= 50, `${alias}: name too long`);
  assert.ok(!declared.some((key) => RESERVED.includes(key)), `${alias}: reserved variable`);
  if (!NOT_SENT.has(alias)) assert.ok(sources.includes(`'${alias}'`), `${alias}: no flow sends it`);

  const email = silentraEmail(alias, sampleValues(alias));
  const sent = Object.keys(email.templateVariables ?? {});
  for (const { key, fallbackValue } of template.variables)
    if (fallbackValue === undefined) assert.ok(sent.includes(key), `${alias}: ${key} is required but not sent`);
  for (const key of sent) assert.ok(declared.includes(key), `${alias}: ${key} is sent but not declared`);
  for (const content of [email.subject, email.htmlContent, email.textContent]) {
    assert.ok(content.trim(), `${alias}: empty content`);
    assert.doesNotMatch(content, /\{\{\{|undefined|\bnull\b|NaN|\[object/, `${alias}: unfinished content`);
  }
  assert.ok(Buffer.byteLength(email.htmlContent) < 102_000, `${alias}: Gmail clips emails above 102 KB`);
  if (!/Aviso interno da equipa Silentra/.test(email.htmlContent))
    assert.match(email.htmlContent, /href="https:\/\/barbers\.silentra\.me\/help"/, `${alias}: no help link`);

  // Names, notes and messages are written by people: none may become markup.
  const hostile = Object.fromEntries(
    Object.entries(sampleValues(alias)).map(([key, value]) => [
      key,
      /_HTML$/.test(key) ? value : `${value}<img src=x>"'\r\nBcc: x`,
    ]),
  );
  for (const language of ['pt', 'en'] as const) {
    const attacked = silentraEmail(alias, hostile, { language });
    assert.ok(!attacked.htmlContent.includes('<img src=x>'), `${alias}: value not escaped`);
    assert.doesNotMatch(attacked.subject, /[\r\n]/, `${alias}: line break in the subject`);
  }
}

for (const name of Object.keys(SUPABASE_AUTH_EMAILS))
  assert.equal(
    readFileSync(`supabase/templates/${name}.html`, 'utf8'),
    `${renderSupabaseAuthEmail(name)}\n`,
    `supabase/templates/${name}.html is out of date: npx tsx scripts/emails/export.mts --supabase`,
  );

// Requests to Resend, without a network.
type Call = { method: string; path: string; body: Record<string, unknown> | null };
const realFetch = globalThis.fetch;
const realError = console.error;
let calls: Call[] = [];
const respondWith = (answer: (call: Call) => [number, unknown]) => {
  calls = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const call = {
      method: init.method ?? 'GET',
      path: new URL(url).pathname,
      body: init.body ? JSON.parse(String(init.body)) : null,
    };
    calls.push(call);
    const [status, body] = answer(call);
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
};
process.env.RESEND_API_KEY = 'test';
console.error = () => {};
try {
  respondWith(() => [200, { id: 'existing' }]);
  assert.deepEqual(await publishResendTemplate('booking-confirmation'), { ok: true, created: false });
  assert.deepEqual(calls.map(({ method, path }) => `${method} ${path}`), [
    `PATCH /templates/${resendTemplateId('booking-confirmation')}`,
    'POST /templates/existing/publish',
  ]);
  assert.ok(!('name' in calls[0].body!), 'renaming a template changes its alias');

  respondWith(({ method }) => (method === 'PATCH' ? [404, { name: 'not_found' }] : [200, { id: 'new' }]));
  assert.deepEqual(await publishResendTemplate('special-hour-accepted'), { ok: true, created: true });
  assert.equal(calls[1].path, '/templates');
  assert.equal(calls[1].body!.alias, 'special-hour-accepted');
  assert.equal(calls[2].path, '/templates/new/publish');

  respondWith(() => [401, { name: 'restricted_api_key' }]);
  const refused = await publishResendTemplate('booking-confirmation');
  assert.ok(!refused.ok && /acesso total/.test(refused.error));
  assert.equal(calls.length, 1, 'nothing is published when saving fails');

  const message = {
    to: 'teste@example.com',
    idempotencyKey: 'booking:1',
    ...silentraEmail('booking-confirmation', sampleValues('booking-confirmation')),
  };
  respondWith(({ body }) => (body && 'template' in body ? [422, {}] : [200, { id: 'sent' }]));
  assert.ok((await sendEmail(message)).success, 'a refused template still sends the email');
  assert.equal(calls.length, 2);
  assert.match(String(calls[1].body!.html), /data-silentra-email-shell/);

  respondWith(() => [500, {}]);
  assert.ok(!(await sendEmail(message)).success);
  assert.equal(calls.length, 1, 'an unknown failure is never sent twice');
} finally {
  globalThis.fetch = realFetch;
  console.error = realError;
}

console.log(`[EMAIL_TEMPLATES_QA] ${aliases.length} templates and ${Object.keys(SUPABASE_AUTH_EMAILS).length} account emails passed.`);
