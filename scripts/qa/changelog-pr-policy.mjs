import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const eventName = process.env.GITHUB_EVENT_NAME;
if (eventName !== 'pull_request' && eventName !== 'pull_request_target') {
  console.log('[CHANGELOG_PR_POLICY] Skipped outside pull-request events.');
  process.exit(0);
}

const eventPath = process.env.GITHUB_EVENT_PATH;
assert.ok(eventPath, 'GITHUB_EVENT_PATH is required for pull-request validation.');
const event = JSON.parse(await readFile(eventPath, 'utf8'));
const body = String(event.pull_request?.body ?? '');
const significant = /^\s*-\s*\[x\]\s*Esta PR inclui uma alteração significativa para barbeiros\/clientes e já criei ou atualizei a respetiva entrada no Silentra Admin → Changelog \(pelo menos como rascunho\)\.?\s*$/im.test(body);
const notSignificant = /^\s*-\s*\[x\]\s*Não existem alterações significativas visíveis para barbeiros\/clientes nesta PR\. Motivo:\s*\S[\s\S]*$/im.test(body);

assert.notEqual(significant, notSignificant, 'Select exactly one Changelog declaration in the PR description. Significant user-facing changes require a Changelog entry in Silentra Admin (at least a draft); otherwise explain why no entry is needed.');
console.log('[CHANGELOG_PR_POLICY] Pull request includes exactly one valid Changelog declaration.');
