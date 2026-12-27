import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration = await readFile(
  'supabase/migrations/20261115153000_fix_production_audit_regressions.sql',
  'utf8',
);

assert.match(
  migration,
  /from public\.users as u[\s\S]*u\.role = 'owner'/i,
  'Invite join must qualify users.role to avoid RETURNS TABLE output-variable ambiguity.',
);
assert.match(
  migration,
  /on conflict on constraint subscription_expiry_reminder_outbox_once do nothing/i,
  'Subscription reminder claiming must use the named unique constraint.',
);
assert.match(
  migration,
  /revoke all on function public\.set_manual_booking_auto_confirmation\(uuid, boolean\)[\s\S]*from public, anon/i,
  'Manual booking settings RPC must not be callable by anon or PUBLIC.',
);
assert.match(
  migration,
  /grant execute on function public\.set_manual_booking_auto_confirmation\(uuid, boolean\)[\s\S]*to authenticated/i,
  'Manual booking settings RPC must remain available to authenticated dashboard users.',
);
assert.match(
  migration,
  /revoke all on function public\.apply_manual_booking_confirmation_setting\(\)[\s\S]*from public, anon, authenticated, service_role/i,
  'Trigger function must not be exposed as a callable API function.',
);
assert.match(
  migration,
  /alter default privileges for role postgres in schema public[\s\S]*revoke execute on functions from public, anon/i,
  'Future public functions created by postgres must not receive PUBLIC/anon EXECUTE by default.',
);
assert.match(
  migration,
  /drop trigger if exists trigger_notify_new_review on public\.reviews/i,
  'The orphaned review notification producer must stop creating queue entries.',
);
assert.doesNotMatch(
  migration,
  /delete from public\.notification_queue|truncate table public\.notification_queue/i,
  'Existing legacy notification rows must be preserved.',
);
console.log(
  '[PRODUCTION_HARDENING_QA] production regression remediation contracts passed.',
);


const anonDmlAndUsersPolicy = await readFile(
  'supabase/migrations/20261227202838_revoke_anon_dml_and_consolidate_users_update_policies.sql',
  'utf8',
);
const legacyReviewQueueArchive = await readFile(
  'supabase/migrations/20261227203011_archive_orphaned_legacy_review_notifications.sql',
  'utf8',
);

assert.match(
  anonDmlAndUsersPolicy,
  /revoke insert, update, delete on table[\\s\\S]*public\\.loyalty_accounts[\\s\\S]*public\\.shops[\\s\\S]*from anon/i,
  'Anonymous DML must be revoked from all six production hardening targets.',
);
assert.match(
  anonDmlAndUsersPolicy,
  /create policy users_update_self_or_authorized_clients[\\s\\S]*for update[\\s\\S]*to authenticated/i,
  'Users UPDATE must be consolidated into the authenticated self-or-authorized-client policy.',
);
assert.match(
  anonDmlAndUsersPolicy,
  /id = \\(select auth\\.uid\\(\\)\\)[\\s\\S]*private\\.client_has_location_permission[\\s\\S]*clients\\.manage/i,
  'The consolidated users policy must retain self access and the scoped clients.manage authorization path.',
);
assert.match(
  anonDmlAndUsersPolicy,
  /has_table_privilege\\('anon',[\\s\\S]*'INSERT'[\\s\\S]*'UPDATE'[\\s\\S]*'DELETE'/i,
  'The migration must fail if anonymous DML remains on a target table.',
);
assert.doesNotMatch(
  anonDmlAndUsersPolicy,
  /drop policy if exists .*mfa|drop policy .*mfa/i,
  'The independent MFA restrictive policy must not be removed.',
);

assert.match(
  legacyReviewQueueArchive,
  /update public\\.notification_queue[\\s\\S]*set status = 'archived'[\\s\\S]*type = 'new_review'[\\s\\S]*status = 'pending'[\\s\\S]*created_at < timestamptz '2026-12-01 00:00:00\\+00'/i,
  'Only stale pending new_review notifications must be archived.',
);
assert.match(
  legacyReviewQueueArchive,
  /if exists \\([\\s\\S]*status = 'pending'[\\s\\S]*raise exception/i,
  'The archive migration must verify that no targeted legacy rows remain pending.',
);
assert.doesNotMatch(
  legacyReviewQueueArchive,
  /delete from public\\.notification_queue|truncate table public\\.notification_queue/i,
  'Legacy notification rows must be archived, never deleted.',
);
console.log(
  '[PRODUCTION_HARDENING_QA] production grant, users policy and legacy queue archive contracts passed.',
);
