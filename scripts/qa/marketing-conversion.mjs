import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [homepage, demo, calculator, metadata] = await Promise.all([
  readFile('components/hero/localized-homepage.tsx', 'utf8'),
  readFile('components/hero/booking-demo.tsx', 'utf8'),
  readFile('components/marketing/savings-calculator.tsx', 'utf8'),
  readFile('app/page.tsx', 'utf8'),
]);

assert.match(homepage, /SavingsCalculator/);
assert.match(homepage, /A Silentra não cobra comissão por marcação/);
assert.match(homepage, /Silentra does not charge a commission on bookings/);
assert.match(homepage, /até 5 barbeiros/);
assert.match(homepage, /wa\.me\/351965671355/);
assert.match(homepage, /whatsappLabel/);
assert.match(homepage, /noopener noreferrer/);
assert.match(homepage, /up to 5 barbers/);
assert.match(homepage, /Passas menos tempo a responder a mensagens/);
assert.match(homepage, /Aniversários automáticos/);
// The loyalty section, birthdays included, must stay labelled as Pro.
assert.match(homepage, /id="return-heading"[\s\S]*?\{t\.pro\}[\s\S]*?t\.returnItems\.map/);
assert.match(homepage, /pro: 'No plano Pro'/);
assert.match(demo, /submit\.current\?\.focus/);
assert.match(homepage, /não enviamos SMS nem mensagens de WhatsApp/);
assert.match(homepage, /we do not send SMS or WhatsApp messages/);
assert.match(demo, /é uma demonstração, com nomes e preços de exemplo/);
assert.match(demo, /this is a demonstration, with example names and prices/);
assert.doesNotMatch(homepage, /Marketplace de barbearias/);
assert.doesNotMatch(homepage, /Barbershop marketplace/);

assert.match(calculator, /PRO_MONTHLY_PRICE = 9\.9/);
assert.match(calculator, /current-booking-cost/);
assert.match(calculator, /comparison\.yearly/);
assert.match(calculator, /aria-live="polite"/);
assert.match(calculator, /Não representa uma cotação de outros fornecedores/);
assert.match(calculator, /type="text"\s+inputMode="decimal"/);
assert.ok(calculator.includes("currentMonthlyCost.trim().replace(',', '.')"));
assert.match(calculator, /hasValidDecimalFormat/);
assert.match(calculator, /current > 100000/);
assert.doesNotMatch(calculator, /Booksy.*[0-9]+[,.][0-9]{2}/);
assert.doesNotMatch(calculator, /Fresha.*[0-9]+[,.][0-9]{2}/);

assert.match(metadata, /não cobra comissão por marcação/);
assert.match(metadata, /9,90 €/);

console.log(
  '[MARKETING_CONVERSION_QA] positioning, marketplace restraint, decimal-comma calculator and SEO metadata passed',
);
