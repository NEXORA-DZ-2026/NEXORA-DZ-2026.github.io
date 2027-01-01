# Migration source recovery audit — 2027-01-01

## Objective

Find trustworthy original SQL migration source for the live NEXORA Supabase database before attempting any database independence migration. This is a source-recovery investigation only. No SQL was reconstructed, applied, or replayed.

## Evidence collected

1. Live Supabase migration history contains **192** version/name records.
2. The repository's `supabase/migrations` directory contains **7** SQL files.
3. Name-based reconciliation found:
   - **2** exact version + name matches.
   - **4** matching migration names whose version numbers differ between repository and live history.
   - **1** repository migration with no matching name in live history: `nexora_social_promotion_requests`.
   - **186** live migration names with no matching SQL file in the current repository tree.
4. The current `main` tree and PR #60 branch tree both contain the same seven migration files.
5. GitHub path history for `supabase/migrations` in the current repository returned the merge commit `fe4a516c34830f187f7f2b2f0712f639c3a0c79b`. The earlier dedicated branch `public-social-promotion-requests` exposes only the commit `4b0804be6044ed5afc6d736a1a11e682d89e64a5`, adding the single repository-only promotion migration.
6. Additional branch-history checks on `independence/platform-inventory`, `ai/production-grade-foundation`, `architecture/cross-device-foundation`, `hosting/portable-static-artifact`, and `public-social-promotion-requests` did not reveal the missing live migration SQL.
7. The older repository `alaeddinelassoui6-lgtm/ALA-EXPRES` has only a small static PWA file tree and no `supabase/migrations` directory.
8. A Library search for the distinctive migration filenames and SQL backup/schema terms did not return a matching SQL dump or migration archive. Search results included unrelated app files and images only.

## Interpretation

The repository does not currently contain enough original migration source to reconstruct the live database's full migration history. The migration ledger is metadata, not SQL. Current schema snapshots are catalog evidence, not a replayable source-of-truth history.

The 186 missing migration names are **not proof that 186 changes are absent from the live database**; they indicate that the corresponding original SQL files were not found in the searched repository sources.

## Recovery priorities

1. Locate a trusted Supabase database backup or export and the original development machine/workspace where migrations were authored.
2. Check Supabase dashboard backup/PITR availability and export options through the project owner. Do not restore over the live project just to inspect a backup.
3. Search any connected deployment archives, CI artifacts, local project ZIPs, and prior private repositories for the original `.sql` files.
4. Preserve all recovered files byte-for-byte and record their origin, commit/blob hash, and matching live version/name.
5. Restore a backup into an isolated PostgreSQL 17 environment and compare schema, policies, function bodies, triggers, grants, extensions, and behavior.
6. Where original source cannot be recovered, create a clearly labelled **baseline reconciliation migration** from reviewed catalog definitions in an isolated environment. Do not pretend it is the original historical migration.
7. Only after parity tests and backup/restore drills, design a staged move to the owned database.

## Safety boundaries observed

- No live database DDL/DML was executed.
- No auth, storage, Edge Function, DNS, or provider configuration was changed.
- No database restore or branch creation was initiated.
- No SQL was inferred from migration names or generated from memory.
- PR #60 remains open, draft, and unmerged.

## Next decision point

The next technically useful action is to inspect the Supabase project's available backup/PITR inventory and, if a downloadable export is available, obtain a copy for isolated restoration. The current connected Supabase tools do not expose a read-only backup-list/download operation, so this step requires the project owner's dashboard export or a supported backup artifact.
