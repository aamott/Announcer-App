-- Invitation lifecycle foundations: nullable recipients/actors + audit actions.
--
-- WHY nullable: the invitation lifecycle emails people who may not have an
-- AnnounceIt account yet (invite sent/resent/revoked) and records token-only
-- transitions that have no authenticated actor (invite declined via emailed
-- link). The `notifications` and `audit_logs` rows must still be writable in
-- those cases so delivery stays logged, auditable, and retryable
-- (plans/features/email.md):
--   - notifications.user_id drops NOT NULL and gains recipient_email: the row
--     always carries the delivery address; user_id stays populated whenever
--     the recipient account is known, null otherwise.
--   - audit_logs.actor_user_id drops NOT NULL: a token-only decline has no
--     authenticated user, so metadata carries the honest recipient-email
--     context instead. Both columns keep their foreign keys — account rows
--     still cascade — only the nullability changes.
--
-- WHY new audit_action values: collaborator.invited / invite_resent /
-- invite_revoked / invite_declined record the invitation lifecycle distinctly
-- from the active-membership actions (collaborator.added / .removed). Values
-- use the dotted namespace style of the existing enum. Postgres 12+ allows
-- ALTER TYPE ... ADD VALUE inside a transaction as long as the new value is
-- not used in the same transaction; nothing here uses them, so no split is
-- needed.
--
-- All statements are idempotent (IF NOT EXISTS / naturally replayable DROP
-- NOT NULL) so the migration may be replayed safely.

alter type audit_action add value if not exists 'collaborator.invited';
alter type audit_action add value if not exists 'collaborator.invite_resent';
alter type audit_action add value if not exists 'collaborator.invite_revoked';
alter type audit_action add value if not exists 'collaborator.invite_declined';

alter table public.notifications alter column user_id drop not null;
alter table public.notifications add column if not exists recipient_email text;

alter table public.audit_logs alter column actor_user_id drop not null;

-- Ask PostgREST to reload schema/privilege metadata when this migration is
-- applied outside the normal Supabase migration tooling.
notify pgrst, 'reload schema';
