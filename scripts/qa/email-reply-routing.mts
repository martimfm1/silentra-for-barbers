import assert from 'node:assert/strict';

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://database.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
process.env.RESEND_API_KEY = 'test-key';

type Sent = { from: string; reply_to: string };
let contactEmail: string | null = null;
let databaseFails = false;
let campaignDomainRefused = false;
let sent: Sent[] = [];

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  if (url.startsWith('https://database.test'))
    return databaseFails
      ? json({ code: '42703', message: 'column does not exist' }, 400)
      : json([{ contact_email: contactEmail }]);
  assert.equal(url, 'https://api.resend.com/emails');
  const email = JSON.parse(String(init?.body)) as Sent;
  sent.push(email);
  return campaignDomainRefused && email.from.includes('@novidades.')
    ? json({ name: 'validation_error' }, 403)
    : json({ id: 'email-id' });
}) as typeof fetch;

const { sendEmail } = await import('@/lib/email/transport');

const send = async (input: Partial<Parameters<typeof sendEmail>[0]> = {}) => {
  sent = [];
  const result = await sendEmail({
    to: 'cliente@example.com',
    subject: 'Assunto',
    htmlContent: '<p>Olá</p>',
    ...input,
  });
  assert.equal(result.success, true);
  return sent;
};
const shop = { barbershopId: 'shop-id', senderName: 'Barbearia Central' };

// Platform emails keep the Silentra name and support as the reply address.
let [email] = await send({ senderPurpose: 'billing', senderName: 'Ignored' });
assert.equal(email.from, 'Silentra for Barbers | Billing <billing@silentra.me>');
assert.equal(email.reply_to, 'support@silentra.me');

// Without a contact email, replies go to support.
[email] = await send(shop);
assert.equal(email.from, 'Barbearia Central via Silentra <noreply@silentra.me>');
assert.equal(email.reply_to, 'support@silentra.me');

// With one, they go to the barbershop, for templates and rendered emails.
contactEmail = 'ola@barbearia.example';
for (const template of [{}, { templateId: 'booking-confirmation' }]) {
  [email] = await send({ ...shop, ...template });
  assert.equal(email.from, 'Barbearia Central via Silentra <noreply@silentra.me>');
  assert.equal(email.reply_to, 'ola@barbearia.example');
}

// A barbershop name cannot change the address the email is sent from.
[email] = await send({ ...shop, senderName: 'Corte, "Barba" <x@y.pt>\r\nBcc: z' });
assert.match(email.from, /^[^<>"',:;@\r\n]+ via Silentra <noreply@silentra\.me>$/);

// A database problem never blocks the email.
databaseFails = true;
[email] = await send(shop);
assert.equal(email.reply_to, 'support@silentra.me');
databaseFails = false;

// Campaigns use their own subdomain, and the main one if Resend refuses it.
const campaign = { ...shop, senderPurpose: 'marketing' as const };
assert.deepEqual(
  (await send(campaign)).map(({ from }) => from),
  ['Barbearia Central via Silentra <campanhas@novidades.silentra.me>'],
);
campaignDomainRefused = true;
assert.deepEqual(
  (await send(campaign)).map(({ from }) => from),
  [
    'Barbearia Central via Silentra <campanhas@novidades.silentra.me>',
    'Barbearia Central via Silentra <noreply@silentra.me>',
  ],
);

console.log('Email reply routing passed.');
