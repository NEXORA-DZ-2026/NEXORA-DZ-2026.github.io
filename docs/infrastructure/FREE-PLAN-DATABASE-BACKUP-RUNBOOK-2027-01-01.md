# NEXORA Free-Plan Database Backup Runbook
Date: 2027-01-01
Project: axobukkkzamsejlemzhn
Status: design/runbook only — no backup file has been exported and no restore has been tested.

## Current verified state

- Supabase project is on the Free plan; Dashboard reports no scheduled backups.
- Point-in-Time Recovery and restore-to-new-project require paid features.
- Read-only query on 2027-01-01 reported PostgreSQL 17.12 and database size 26 MB.
- The same query counted 105 ordinary/partitioned tables in the public/private schemas. This is not the same count as all relations/views in the schema catalog snapshot.
- No production settings, schema, data, auth, storage, functions, or DNS were changed during this inspection.

## Supported logical export path

Supabase recommends that Free-plan projects regularly export data with the Supabase CLI and keep off-site copies:
https://supabase.com/docs/guides/platform/backups

The documented CLI workflow uses a machine with Supabase CLI, Docker, and PostgreSQL client tools, plus a database connection string:

1. Export custom roles:
   `supabase db dump --remote="$SUPABASE_DB_URL" -f roles.sql --role-only`
2. Export application schema:
   `supabase db dump --remote="$SUPABASE_DB_URL" -f schema.sql`
3. Export table data:
   `supabase db dump --remote="$SUPABASE_DB_URL" -f data.sql --use-copy --data-only -x "storage.buckets_vectors" -x "storage.vector_indexes"`

Official instructions:
https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore

Important exclusions and separate recovery work:
- These logical dumps do not include Vault secrets.
- The standard dump excludes Supabase-managed auth/storage schemas and extension-managed schemas.
- Migration history is not included by the standard schema/data dump; preserve it separately if needed.
- Customizations inside auth/storage (such as custom triggers and RLS policies) need a separate reviewed diff/export.
- Storage object bytes are not database rows. Back up Storage objects separately.
- Edge Functions, Auth configuration/API keys, Realtime configuration, database settings/extensions, integrations, and project settings require separate inventory/recovery.
- Do not place database dumps, user data, credentials, database URLs, access tokens, Vault secrets, or encryption keys in this public GitHub repository.

## Restore safety

- Restore only into a separate, isolated test project/environment, never into production as an experiment.
- Review and sanitize roles, grants, ownership, extensions, managed-schema customizations, and triggers before restore.
- Verify row counts, constraints, indexes, RLS policies, representative application flows, and storage object availability after restore.
- A dump is not a proven backup until a restore test succeeds.
- Never reset the database password solely to perform a backup without an approved credential-handling plan.
- Never commit a plaintext dump or a secret-bearing file to GitHub.

## Current blocker / next implementation decision

The user operates from an Android phone and has no PC. The documented Supabase CLI path requires CLI/Docker tooling; the connected Supabase tools available in this workspace can inspect/query the database but do not provide a native full logical-dump download action.

A secure remote-runner workflow may be designed next, but it must:
1. keep the repository public without publishing readable dumps;
2. use a strong client-side encryption scheme before artifact upload;
3. keep the decryption key outside GitHub and outside the workflow logs;
4. avoid printing the database URL or any credentials;
5. use a manually triggered, read-only export job;
6. have an explicit artifact retention and off-site copy policy;
7. separately handle Storage object bytes and managed-schema customizations.

Do not enable or run such a workflow until its security design and secret setup are reviewed. No credentials are requested or stored in this repository by this runbook.
