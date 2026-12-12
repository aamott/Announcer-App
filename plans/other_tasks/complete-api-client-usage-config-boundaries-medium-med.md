# Bound dashboard usage reads

The dashboard reads the stored per-widget UTC daily totals for Analytics and monthly view counts. The authenticated RPC returns 500 buckets per page and uses the existing usage visibility rules. Coverage includes histories past the PostgREST row limit, UTC boundaries, and owner and collaborator visibility.

The config review found that migrations and the database default cover the required fields, and consumers handle an absent `restrictedMessage`. Keep the exact persisted config as the JSONB compare-and-swap token and preserve unknown keys. Tombstone predicates were fixed during triage.

The database and dashboard specs describe the new read path. See `DEPLOYMENT.md` for schema-first rollout.
