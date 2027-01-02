/**
 * Writes the platform emails to disk, for review or to update Resend.
 *   npx tsx scripts/emails/export.mts <folder>
 * <folder>/resend holds the templates with placeholders; <folder>/preview the
 * same emails with fictional data.
 *   npx tsx scripts/emails/export.mts --supabase
 * writes the Supabase Auth emails to supabase/templates.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  EMAIL_TEMPLATES,
  resendTemplate,
  silentraEmail,
  type EmailTemplateAlias,
} from '../../lib/email/templates/index';
import { sampleValues } from '../../lib/email/templates/samples';
import {
  SUPABASE_AUTH_EMAILS,
  renderSupabaseAuthEmail,
} from '../../lib/email/templates/supabase-auth';

const folder = process.argv[2];
if (!folder) throw new Error('Usage: npx tsx scripts/emails/export.mts <folder> | --supabase');

if (folder === '--supabase') {
  mkdirSync('supabase/templates', { recursive: true });
  for (const name of Object.keys(SUPABASE_AUTH_EMAILS))
    writeFileSync(`supabase/templates/${name}.html`, `${renderSupabaseAuthEmail(name)}\n`);
  process.exit();
}

for (const name of ['resend', 'preview']) mkdirSync(join(folder, name), { recursive: true });

for (const alias of Object.keys(EMAIL_TEMPLATES) as EmailTemplateAlias[]) {
  writeFileSync(
    join(folder, 'resend', `${alias}.json`),
    JSON.stringify(resendTemplate(alias), null, 2),
  );
  const email = silentraEmail(alias, sampleValues(alias));
  writeFileSync(join(folder, 'preview', `${alias}.html`), email.htmlContent);
  writeFileSync(join(folder, 'preview', `${alias}.txt`), `${email.subject}\n\n${email.textContent}`);
}
